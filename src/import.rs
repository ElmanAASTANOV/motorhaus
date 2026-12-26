//! Builds the database from data/*.json and the pictures from the images folder.
use crate::{model::*, pics};
use anyhow::{Context, Result, bail};
use rusqlite::{Connection, ToSql, Transaction, params};
use serde::de::DeserializeOwned;
use std::{collections::{HashMap, HashSet}, fs, path::{Path, PathBuf}};

fn read<T: DeserializeOwned>(p: &Path) -> Result<T> {
    serde_json::from_slice(&fs::read(p).with_context(|| format!("cannot read {}", p.display()))?).with_context(|| format!("wrong data in {}", p.display()))
}

fn folder<T: DeserializeOwned>(p: &Path) -> Result<Vec<T>> {
    let mut files: Vec<PathBuf> = fs::read_dir(p).with_context(|| format!("no folder {}", p.display()))?.filter_map(|e| Some(e.ok()?.path())).filter(|p| p.extension().is_some_and(|e| e == "json")).collect();
    files.sort();
    files.iter().map(|f| read(f)).collect()
}

/// Adds one row that has a value for every column, in the order of the schema.
fn put(tx: &Transaction, table: &str, row: &[&dyn ToSql]) -> Result<i64> {
    let marks = vec!["?"; row.len()].join(",");
    tx.prepare_cached(&format!("INSERT INTO {table} VALUES ({marks})"))?.execute(row).with_context(|| format!("cannot add to {table}"))?;
    Ok(tx.last_insert_rowid())
}

struct Lists<'a> { tx: &'a Transaction<'a> }
impl Lists<'_> {
    fn pairs(&self, owner: &str, id: i64, section: &str, rows: &[Kv]) -> Result<()> {
        for (i, r) in rows.iter().enumerate() { put(self.tx, "fact", params![owner, id, section, i as i64, r.k, r.v, None::<i64>])?; }
        Ok(())
    }
    fn lines(&self, owner: &str, id: i64, section: &str, rows: &[String]) -> Result<()> {
        for (i, r) in rows.iter().enumerate() { put(self.tx, "fact", params![owner, id, section, i as i64, None::<String>, r, None::<i64>])?; }
        Ok(())
    }
    fn firsts(&self, owner: &str, id: i64, rows: &[First]) -> Result<()> {
        for (i, r) in rows.iter().enumerate() { put(self.tx, "fact", params![owner, id, "first", i as i64, r.model, r.what, r.year])?; }
        Ok(())
    }
}

/// `M3 CSL` becomes `m3-csl`: the part of the address that names a model.
pub fn slugify(s: &str) -> String {
    let mut o = String::new();
    for c in s.chars().flat_map(char::to_lowercase) {
        let c = match c { 'é' | 'è' => 'e', 'ü' => 'u', 'ö' => 'o', 'ä' => 'a', c => c };
        if c.is_ascii_alphanumeric() { o.push(c) } else if !o.ends_with('-') && !o.is_empty() { o.push('-') }
    }
    o.trim_end_matches('-').to_string()
}

/// Every model gets its own address, also when two share a name.
fn model_slugs(models: &mut [Model]) {
    let mut seen = HashSet::new();
    for m in models.iter_mut() {
        let name = slugify(&m.name);
        let engine = slugify(m.engine.as_deref().unwrap_or(""));
        let tries = [name.clone(), format!("{name}-{engine}"), format!("{name}-{}", m.from.unwrap_or(0)), format!("{name}-{engine}-{}", m.from.unwrap_or(0))];
        m.slug = tries.into_iter().find(|t| !t.ends_with('-') && !seen.contains(t)).unwrap_or_else(|| format!("{name}-{}", seen.len()));
        seen.insert(m.slug.clone());
    }
}

pub fn run(root: &Path) -> Result<()> {
    let data = root.join("data");
    let mut engines: Vec<Engine> = folder(&data.join("engines"))?;
    // the units that turn the cams go with the running engine
    let vanos: VanosFile = read(&data.join("vanos.json"))?;
    for v in &vanos.engines {
        let Some(e) = engines.iter_mut().find(|e| e.key == v.engine) else { bail!("vanos.json: no engine {} in data/engines", v.engine) };
        let (Some(u), Some(run)) = (v.units.get(v.run.unwrap_or(0)), e.model.as_mut()) else { continue };
        crate::html::engine::turns(run, u);
        for p in e.parts.iter_mut().filter(|p| p.id == "vanos") { p.shows = Some("vanos".into()) }
    }
    // so does the build of the intake, and the parts that belong to it light it up
    let intakes: VanosFile = read(&data.join("intakes.json"))?;
    for v in &intakes.engines {
        let Some(e) = engines.iter_mut().find(|e| e.key == v.engine) else { bail!("intakes.json: no engine {} in data/engines", v.engine) };
        let (Some(u), Some(run)) = (v.units.first(), e.model.as_mut()) else { continue };
        crate::html::intake::fit(run, u);
        for p in e.parts.iter_mut().filter(|p| p.id == "intake" || p.id == "throttles") { p.shows = Some("intake".into()) }
    }
    // the same for the pumps
    let mut pumps: PumpFile = read(&data.join("pumps.json"))?;
    for p in &mut pumps.engines {
        let Some(e) = engines.iter_mut().find(|e| e.key == p.engine) else { bail!("pumps.json: no engine {} in data/engines", p.engine) };
        if let Some(run) = e.model.as_mut() { crate::html::pumps::fit(run, p); }
    }
    let gearboxes: Vec<Gearbox> = folder(&data.join("gearboxes"))?;
    let kinds: Vec<GearKind> = read(&data.join("gearkinds.json"))?;
    let mut diffs: Vec<Diff> = folder(&data.join("diffs"))?;
    let drives: Vec<Drive> = read(&data.join("drives.json"))?;
    add_known(&mut diffs, &drives);
    let mut cars: Vec<Car> = folder(&data.join("cars"))?;
    for c in &mut cars { add_prices(c, &data.join("prices").join(format!("{}.json", c.slug)))?; }
    let rims: Vec<Rim> = read(&data.join("rims.json"))?;
    let hall: Vec<Hall> = read(&data.join("hall.json"))?;
    let series: Vec<String> = read(&data.join("series.json"))?;
    cars.sort_by_key(|c| c.position);
    // a copy of the project may come without pictures: then the pages leave their places empty
    let images = root.join("images");
    let pictures = if images.is_dir() { pics::prepare(&images)? } else { Vec::new() };
    let bare = pictures.is_empty();
    if bare { println!("no pictures in {}: the pages show words, numbers and running engines only", images.display()); }

    let (path, fresh) = (root.join("motorhaus.db"), root.join("motorhaus.db.new"));
    let _ = fs::remove_file(&fresh);
    let mut db = Connection::open(&fresh)?;
    db.execute_batch("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;")?;
    db.pragma_update(None, "foreign_keys", !bare)?;
    db.execute_batch(include_str!("schema.sql"))?;
    let tx = db.transaction()?;
    let list = Lists { tx: &tx };
    for p in &pictures { put(&tx, "image", params![p.name, p.width, p.height, p.stamp])?; }
    for (i, s) in series.iter().enumerate() { put(&tx, "series", params![i as i64 + 1, s])?; }

    let mut engine_id = HashMap::new();
    for e in &engines {
        let p = e.photo.clone().unwrap_or_default();
        let id = put(&tx, "engine", params![
            None::<i64>, e.key, e.code, e.layout, e.kind, e.turbo, e.fuel, e.years, e.year, e.size, e.story, e.m, e.before, e.after,
            e.photo.as_ref().map(|p| &p.image), p.cutout, p.caption, p.author, p.source, e.model.as_ref().map(serde_json::to_string).transpose()?])?;
        engine_id.insert(e.key.clone(), id);
        list.pairs("engine", id, "spec", &e.specs)?;
        list.lines("engine", id, "known", &e.known_for)?;
        list.firsts("engine", id, &e.firsts)?;
        list.lines("engine", id, "doubt", &e.doubts)?;
        list.lines("engine", id, "source", &e.sources)?;
        for (i, p) in e.parts.iter().enumerate() {
            let part = put(&tx, "engine_part", params![None::<i64>, id, i as i64, p.id, p.name, p.material, p.text, p.shows, p.image, p.caption, p.author, p.source])?;
            list.pairs("engine_part", part, "fact", &p.facts)?;
        }
        for (i, v) in e.versions.iter().enumerate() { put(&tx, "engine_version", params![id, i as i64, v.code, v.cc, v.bore, v.stroke, v.kw, v.rpm, v.nm, v.compression, v.redline, v.cars, v.years, v.differs])?; }
        for (i, l) in e.liquids.iter().enumerate() { put(&tx, "engine_liquid", params![id, i as i64, l.name, l.spec, l.amount, l.every, l.note])?; }
        for (i, s) in e.service.iter().enumerate() { put(&tx, "engine_service", params![id, i as i64, s.what, s.every, s.note])?; }
        for (i, t) in e.torques.iter().enumerate() { put(&tx, "engine_torque", params![id, i as i64, t.what, t.nm])?; }
        for (i, f) in e.faults.iter().enumerate() { put(&tx, "engine_fault", params![id, i as i64, f.what, f.sign, f.fix, f.years])?; }
    }
    let family = |k: &Option<String>| -> Result<Option<i64>> {
        match k { None => Ok(None), Some(k) => match engine_id.get(k) { Some(id) => Ok(Some(*id)), None => bail!("no engine {k} in data/engines") } }
    };

    for k in &vanos.kinds { put(&tx, "vanos_kind", params![k.kind, serde_json::to_string(k)?])?; }
    for k in &intakes.kinds { put(&tx, "intake_kind", params![k.kind, serde_json::to_string(k)?])?; }
    for v in &intakes.engines {
        if let Some(u) = v.units.iter().find(|u| !intakes.kinds.iter().any(|k| k.kind == u.how)) { bail!("intakes.json: {}: no kind {}", v.engine, u.how) }
        put(&tx, "intake", params![engine_id[&v.engine], serde_json::to_string(v)?])?;
    }
    for v in &vanos.engines {
        let Some(id) = engine_id.get(&v.engine) else { bail!("vanos.json: no engine {} in data/engines", v.engine) };
        if let Some(u) = v.units.iter().find(|u| !vanos.kinds.iter().any(|k| k.kind == u.how)) { bail!("vanos.json: {}: no kind {}", v.engine, u.how) }
        put(&tx, "vanos", params![id, serde_json::to_string(v)?])?;
    }

    for (l, name) in [(&pumps.oil, "oil"), (&pumps.water, "water")] { for k in l { put(&tx, "pump_kind", params![format!("{name}:{}", k.kind), serde_json::to_string(k)?])?; } }
    for p in &pumps.engines {
        for (x, l) in [(&p.oil, &pumps.oil), (&p.water, &pumps.water)] { if let (Some(k), Some(_)) = (&x.kind, &x.model) && !l.iter().any(|y| y.kind == *k) { bail!("pumps.json: {}: no kind {k}", p.engine) } }
        put(&tx, "pumps", params![engine_id[&p.engine], serde_json::to_string(p)?])?;
    }

    let mut kinds_known = HashSet::new();
    for k in &kinds { put(&tx, "gear_kind", params![k.kind, serde_json::to_string(k)?])?; kinds_known.insert(k.kind.as_str()); }
    let mut gearbox_id = HashMap::new();
    for g in &gearboxes {
        let p = g.photo.clone().unwrap_or_default();
        let id = put(&tx, "gearbox", params![
            None::<i64>, g.key, g.code, (!g.aka.is_empty()).then(|| g.aka.join(", ")), g.maker, g.kind, g.gears, g.years, g.story, g.max_nm, g.weight_kg, g.before, g.after,
            g.photo.as_ref().map(|p| &p.image), p.caption, p.author, p.source, g.model.as_ref().map(|m| m.to_string()), g.built, g.ratios_for, g.shift_ms])?;
        if let Some(k) = g.model.as_ref().map(|m| m["kind"].as_str().unwrap_or("")) && !kinds_known.contains(k) { bail!("{}: no kind {k} in data/gearkinds.json", g.key) }
        gearbox_id.insert(g.key.clone(), id);
        for (i, r) in g.ratios.iter().enumerate() { put(&tx, "gearbox_ratio", params![id, i as i64, r.gear, r.ratio])?; }
        list.pairs("gearbox", id, "spec", &g.specs)?;
        for o in &g.other_ratios { for (i, r) in o.ratios.iter().enumerate() { put(&tx, "gearbox_other", params![id, i as i64, o.of, r.gear, r.ratio])?; } }
        for (i, l) in g.liquids.iter().enumerate() { put(&tx, "gearbox_liquid", params![id, i as i64, l.name, l.spec, l.amount, l.every, l.note])?; }
        list.pairs("gearbox", id, "element", &g.elements)?;
        list.lines("gearbox", id, "how", &g.how)?;
        list.lines("gearbox", id, "known", &g.known_for)?;
        list.lines("gearbox", id, "doubt", &g.doubts)?;
        list.lines("gearbox", id, "source", &g.sources)?;
    }

    let mut car_id = HashMap::new();
    for c in &mut cars {
        model_slugs(&mut c.models);
        let Some(s) = series.iter().position(|s| *s == c.series) else { bail!("{}: no series {}", c.slug, c.series) };
        let (p, h, f) = (c.photo.clone().unwrap_or_default(), c.hero.clone().unwrap_or_default(), &c.facelift);
        let id = put(&tx, "car", params![
            None::<i64>, c.slug, c.name, s as i64 + 1, c.from, c.to, c.story, c.tone, c.photo.as_ref().map(|p| &p.image), p.caption, p.author, p.source,
            c.hero.as_ref().map(|h| &h.image), h.edge, h.caption, c.hero_tone, f.when, f.known, c.options.as_ref().and_then(|o| o.note.clone())])?;
        car_id.insert(c.slug.clone(), id);
        for (i, k) in c.codes.iter().enumerate() { put(&tx, "car_code", params![id, i as i64, k])?; }
        for (i, b) in c.bodies.iter().enumerate() { put(&tx, "car_body", params![id, i as i64, b, None::<String>, None::<i64>, None::<i64>, None::<i64>, true])?; }
        for (i, b) in c.body_list.iter().enumerate() { put(&tx, "car_body", params![id, 100 + i as i64, b.name, b.code, b.from, b.to, b.made, false])?; }
        for (i, m) in c.models.iter().enumerate() {
            let join = |v: &Vec<String>| (!v.is_empty()).then(|| v.join(", "));
            put(&tx, "model", params![None::<i64>, id, i as i64, m.slug, m.name, m.engine, family(&m.family)?, m.kw, m.from, m.to, m.fuel, m.nm, m.t100, m.vmax, m.kg, join(&m.gearboxes), join(&m.bodies)])?;
        }
        for (i, g) in c.gearboxes.iter().enumerate() {
            let known = match &g.gearbox { None => None, Some(k) => match gearbox_id.get(k) { Some(id) => Some(*id), None => bail!("{}: no gearbox {k} in data/gearboxes", c.slug) } };
            put(&tx, "car_gearbox", params![id, i as i64, known, g.name, g.code, g.gears, g.models, g.years, g.image, g.cutout, true])?;
        }
        for (i, x) in c.special.iter().enumerate() { put(&tx, "car_special", params![id, i as i64, x.name, x.years, x.made, x.what])?; }
        for (i, x) in c.timeline.iter().enumerate() { put(&tx, "car_event", params![id, i as i64, x.when, x.what])?; }
        for (i, x) in c.photos.iter().enumerate() { put(&tx, "car_photo", params![id, i as i64, x.image, x.kind, x.caption, x.author, x.source])?; }
        for (i, x) in c.views.iter().enumerate() { put(&tx, "car_view", params![id, i as i64, x.body, x.version, x.side, x.image, x.caption, x.author, x.source])?; }
        for (i, x) in c.paints.iter().enumerate() { put(&tx, "paint", params![id, i as i64, x.code, x.name, x.hex])?; }
        for (i, x) in f.pairs.iter().enumerate() { put(&tx, "facelift_pair", params![id, i as i64, x.title, x.before, x.after, x.image_before, x.image_after])?; }
        for (i, x) in c.interior.iter().enumerate() { put(&tx, "interior", params![id, i as i64, x.kind, x.name, x.code, x.what, x.hex, x.models, x.years, x.image, x.caption, x.author, x.source])?; }
        for (i, x) in c.chassis_parts.iter().enumerate() {
            let part = put(&tx, "chassis_part", params![None::<i64>, id, i as i64, x.id, x.name, x.intro, x.image, x.cutout, x.caption, x.author, x.source])?;
            list.pairs("chassis_part", part, "fact", &x.facts)?;
            for (i, v) in x.versions.iter().enumerate() { put(&tx, "chassis_version", params![part, i as i64, v.name, v.years, v.what])?; }
        }
        list.pairs("car", id, "fact", &c.facts)?;
        list.pairs("car", id, "chassis", &c.chassis)?;
        list.pairs("car", id, "size", &c.size.rows().into_iter().map(|(k, v)| Kv { k: k.into(), v }).collect::<Vec<_>>())?;
        list.firsts("car", id, &c.firsts)?;
        list.lines("car", id, "changed", &f.changes)?;
        list.lines("car", id, "doubt", &c.doubts)?;
        list.lines("car", id, "source", &c.sources)?;
        if let Some(o) = &c.options {
            for (i, x) in o.cars.iter().enumerate() { put(&tx, "option_car", params![id, i as i64, x.body, x.body_name, x.model])?; }
            for (i, x) in o.items.iter().enumerate() {
                let item = put(&tx, "option_item", params![None::<i64>, id, i as i64, x.code, x.name, x.what, x.needs, x.years, x.group, x.price.map(|p| p[0]), x.price.map(|p| p[1]), x.price_note, x.image, x.shape])?;
                list.lines("option_item", item, "contains", &x.contains)?;
                for &f in &x.fits {
                    if f >= o.cars.len() { bail!("{}: option {} names car {f}, there are {}", c.slug, x.name, o.cars.len()) }
                    let price = x.prices.iter().find(|p| p.car == f).map(|p| p.price).or(x.price);
                    put(&tx, "offer", params![item, f as i64, x.standard.contains(&f), price.map(|p| p[0]), price.map(|p| p[1])])?;
                }
            }
        }
    }
    // a gearbox file may name a car whose own list does not have the gearbox: such rows count for the gearbox page only
    for g in &gearboxes {
        for (i, x) in g.cars.iter().enumerate() {
            let Some(&car) = car_id.get(&x.car) else { bail!("{}: no car {}", g.key, x.car) };
            put(&tx, "car_gearbox", params![car, 1000 + 100 * gearbox_id[&g.key] + i as i64, gearbox_id[&g.key], g.code, g.code, g.gears, x.models, x.years, None::<String>, false, false])?;
        }
    }

    let mut diff_id = HashMap::new();
    for d in &diffs {
        let id = put(&tx, "diff", params![None::<i64>, d.key, d.name, d.short, d.years, serde_json::to_string(d)?])?;
        diff_id.insert(d.key.as_str(), id);
        for (i, x) in d.cars.iter().enumerate() {
            let Some(&car) = car_id.get(&x.car) else { bail!("{}: no car {}", d.key, x.car) };
            put(&tx, "diff_car", params![id, i as i64, car, x.models, x.years, x.ratio])?;
        }
    }
    for d in &drives {
        if !bare && let Some(p) = &d.side && !pictures.iter().any(|x| x.name == p.image && (x.width, x.height) == (1600, 800)) { bail!("drives.json, {} {}: no picture {} of 1600 by 800", d.car, d.model, p.image) }
        let (Some(&e), Some(&g), Some(&f)) = (engine_id.get(&d.engine), gearbox_id.get(&d.gearbox), diff_id.get(d.diff.as_str())) else { bail!("drives.json, {} {}: no engine {}, gearbox {} or differential {}", d.car, d.model, d.engine, d.gearbox, d.diff) };
        // every model of this name with this engine, or only the one with the exact version of it
        let models: Vec<i64> = tx.prepare_cached("SELECT m.id FROM model m JOIN car c ON c.id = car_id WHERE c.slug = ?1 AND m.name = ?2 AND engine_id = ?3 AND (?4 IS NULL OR engine = ?4)")?
            .query_map(params![d.car, d.model, e, d.code], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        if models.is_empty() { bail!("drives.json: {} has no {} with the {}", d.car, d.model, d.code.as_ref().unwrap_or(&d.engine)) }
        for m in models { put(&tx, "drive", params![None::<i64>, m, e, g, f, serde_json::to_string(d)?])?; }
    }

    for r in &rims {
        let id = put(&tx, "rim", params![
            None::<i64>, r.style, r.number, r.name, r.spokes, (!r.sizes.is_empty()).then(|| r.sizes.join(", ")), r.years, r.models, r.bolt, r.maker, r.finish, r.m, r.round,
            r.image, r.caption, r.author, r.source])?;
        for i in &r.inches { tx.execute("INSERT OR IGNORE INTO rim_inch VALUES (?, ?)", params![id, i])?; }
        for (i, c) in r.cars.iter().enumerate() { put(&tx, "rim_car", params![id, i as i64, c])?; }
    }
    for (i, h) in hall.iter().enumerate() {
        let Some(&car) = car_id.get(&h.car) else { bail!("hall: no car {}", h.car) };
        put(&tx, "hall", params![
            i as i64, car, h.name, h.full, h.from, h.to, h.line, h.hp, h.engine, family(&h.family)?, h.engine_text, h.room, h.rise, serde_json::to_string(&h.lights)?,
            h.image, h.edge, h.caption, h.author, h.source])?;
    }
    tx.commit()?;
    db.execute_batch("ANALYZE; PRAGMA journal_mode = DELETE; VACUUM;")?;
    drop(db);
    fs::rename(&fresh, &path)?;
    println!("{} cars, {} models, {} engines, {} gearboxes, {} differentials, {} drive lines, {} rims, {} pictures in {}", cars.len(), cars.iter().map(|c| c.models.len()).sum::<usize>(), engines.len(), gearboxes.len(), diffs.len(), drives.len(), rims.len(), pictures.len(), path.display());
    Ok(())
}

/// Option prices of a car live in a file of their own, which may be missing.
fn add_prices(car: &mut Car, file: &Path) -> Result<()> {
    if !file.exists() { return Ok(()) }
    let list: PriceList = read(file)?;
    let Some(o) = car.options.as_mut() else { bail!("{}: {} has no options", file.display(), car.slug) };
    if list.note.is_some() { o.note = list.note }
    for p in list.items {
        let Some(x) = o.items.iter_mut().find(|x| x.code == p.code && x.name == p.name) else { bail!("{}: no option {} in the car file", file.display(), p.name) };
        (x.price, x.prices, x.price_note) = (p.price, p.prices, p.price_note);
    }
    Ok(())
}

/// A drive line also tells which differential a car had: add the cars that a differential does not name itself.
fn add_known(diffs: &mut [Diff], drives: &[Drive]) {
    for d in diffs {
        let named = d.cars.len();
        for x in drives.iter().filter(|x| x.diff == d.key) {
            match d.cars.iter().position(|c| c.car == x.car) {
                Some(i) if i < named => {}
                Some(i) => { let m = d.cars[i].models.get_or_insert_default(); if !m.split(", ").any(|n| n == x.model) { *m += &format!(", {}", x.model) } }
                None => d.cars.push(DiffCar { car: x.car.clone(), models: Some(x.model.clone()), ..Default::default() }),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_drive_line_adds_its_car_once() {
        let line = |car: &str, model: &str| Drive { car: car.into(), model: model.into(), diff: "open".into(), ..Default::default() };
        let mut l = [Diff { key: "open".into(), cars: vec![DiffCar { car: "E39".into(), models: Some("all but M5".into()), ..Default::default() }], ..Default::default() }];
        add_known(&mut l, &[line("E39", "530i"), line("E31", "850i"), line("E31", "840Ci"), line("E31", "850i")]);
        assert_eq!(l[0].cars.iter().map(|c| (c.car.as_str(), c.models.as_deref().unwrap())).collect::<Vec<_>>(), [("E39", "all but M5"), ("E31", "850i, 840Ci")]);
    }
    #[test]
    fn addresses() {
        assert_eq!(slugify("M3 CSL"), "m3-csl");
        assert_eq!(slugify("325Ci Coupé (US)"), "325ci-coupe-us");
        let m = |n: &str, e: &str| Model { name: n.into(), engine: Some(e.into()), from: Some(2001), ..Default::default() };
        let mut l = [m("316Ci", "N40B16"), m("316Ci", "N45B16"), m("316Ci", "N45B16"), m("316Ci", "N45B16")];
        model_slugs(&mut l);
        let s: Vec<_> = l.iter().map(|m| m.slug.as_str()).collect();
        assert_eq!(s, ["316ci", "316ci-n45b16", "316ci-2001", "316ci-n45b16-2001"]);
    }
}
