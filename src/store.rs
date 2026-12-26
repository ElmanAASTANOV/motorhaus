//! Reads cars, engines, gearboxes and rims from the database.
use crate::model::*;
use anyhow::{Context, Result};
use rusqlite::{Connection, OpenFlags, OptionalExtension, Row, params, types::FromSql};
use std::{collections::HashMap, path::Path};

pub struct Store { db: Connection, pub cards: Vec<Card>, pub images: HashMap<String, Image> }

#[derive(Debug, Clone)]
pub struct Image { pub width: u32, pub height: u32, pub stamp: String }

/// One engine as the lists show it. `turbos`: how many each of its versions has.
pub struct EngineCard {
    pub key: String, pub layout: String, pub kind: String, pub turbo: bool, pub fuel: String, pub years: String, pub year: Option<i64>, pub size: Option<String>, pub m: bool,
    pub image: Option<String>, pub cutout: bool, pub caption: String, pub kw: Option<(i64, i64)>, pub cars: Vec<String>, pub turbos: Vec<i64>,
}
pub struct GearboxCard { pub key: String, pub code: String, pub kind: String, pub maker: String, pub years: String, pub gears: Option<i64>, pub image: Option<String>, pub cars: usize }
/// Engine, gearbox and differential of one model, ready to run.
pub struct DriveLine { pub drive: Drive, pub engine: Running, pub gears: serde_json::Value, pub gearbox_key: String, pub gearbox: String, pub diff_key: String, pub diff: String }
/// A model whose drive line runs; `all_wheels` is that line when it drives all four.
pub struct Runs { pub car: String, pub model: String, pub slug: String, pub engine: Option<String>, pub all_wheels: Option<Drive> }
/// What we know of the rear axle of one model.
pub struct Axle { pub model: String, pub slug: String, pub engine: Option<String>, pub drive: Drive, pub gearbox_key: String, pub gearbox: String, pub diff: String }
/// An option and what it costs on each car it was sold for: (car, standard, price).
pub struct Offer { pub item: OptionItem, pub offers: Vec<(usize, bool, Option<[i64; 2]>)> }
/// A model in the search list.
pub struct SearchModel { pub car: i64, pub name: String, pub slug: String, pub engine: String, pub family: Option<String>, pub from: i64, pub to: i64, pub fuel: String }
pub struct Rims { pub rims: Vec<Rim>, pub inches: Vec<i64> }

fn col<T: FromSql>(r: &Row, i: usize) -> T { r.get(i).expect("the schema and the query fit") }

/// The cars you can pick, the options with the cars they fit, and a note.
pub type Catalogue = (Vec<OptionCar>, Vec<Offer>, String);
/// A car, its models with this engine, and their least and most power.
pub type EngineUse<'a> = (&'a Card, Vec<String>, Option<(i64, i64)>);

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY).with_context(|| format!("cannot open {}: run `motorhaus import` first", path.display()))?;
        db.set_prepared_statement_cache_capacity(128);
        db.execute_batch("PRAGMA mmap_size = 67108864;")?;
        let mut s = Store { db, cards: Vec::new(), images: HashMap::new() };
        s.images = s.all("SELECT name, width, height, stamp FROM image", [], |r| (col(r, 0), Image { width: col(r, 1), height: col(r, 2), stamp: col(r, 3) }))?.into_iter().collect();
        s.cards = s.read_cards()?;
        Ok(s)
    }

    fn all<T>(&self, sql: &str, p: impl rusqlite::Params, f: impl Fn(&Row) -> T) -> Result<Vec<T>> {
        let mut q = self.db.prepare_cached(sql).with_context(|| sql.to_string())?;
        Ok(q.query_map(p, |r| Ok(f(r)))?.collect::<rusqlite::Result<_>>()?)
    }
    fn one<T>(&self, sql: &str, p: impl rusqlite::Params, f: impl Fn(&Row) -> T) -> Result<Option<T>> {
        Ok(self.db.prepare_cached(sql).with_context(|| sql.to_string())?.query_row(p, |r| Ok(f(r))).optional()?)
    }

    fn read_cards(&self) -> Result<Vec<Card>> {
        let group = |sql: &str| -> Result<HashMap<i64, Vec<String>>> {
            let mut m: HashMap<i64, Vec<String>> = HashMap::new();
            for (id, v) in self.all(sql, [], |r| (col::<i64>(r, 0), col::<String>(r, 1)))? { m.entry(id).or_default().push(v) }
            Ok(m)
        };
        let mut codes = group("SELECT car_id, code FROM car_code ORDER BY car_id, pos")?;
        let mut bodies = group("SELECT car_id, name FROM car_body WHERE short ORDER BY car_id, pos")?;
        self.all(
            "SELECT c.id, c.slug, c.name, s.name, c.year_from, c.year_to, c.tone, c.image, c.caption, (SELECT count(*) FROM model WHERE car_id = c.id) FROM car c JOIN series s ON s.id = c.series_id ORDER BY c.id", [],
            |r| Card { id: col(r, 0), slug: col(r, 1), name: col(r, 2), codes: vec![], series: col(r, 3), from: col(r, 4), to: col(r, 5), bodies: vec![], tone: col(r, 6), image: col(r, 7), caption: col::<Option<String>>(r, 8).unwrap_or_default(), models: col::<i64>(r, 9) as usize },
        ).map(|l| l.into_iter().map(|mut c| { c.codes = codes.remove(&c.id).unwrap_or_default(); c.bodies = bodies.remove(&c.id).unwrap_or_default(); c }).collect())
    }

    /// The car with this address, or the one this code belongs to: G80 is part of G20.
    pub fn card(&self, slug: &str) -> Option<&Card> {
        let same = |x: &str| x.eq_ignore_ascii_case(slug);
        self.cards.iter().find(|c| same(&c.slug)).or_else(|| self.cards.iter().find(|c| c.codes.iter().any(|x| same(x))))
    }
    pub fn series(&self) -> Result<Vec<String>> { self.all("SELECT name FROM series ORDER BY id", [], |r| col(r, 0)) }

    fn pairs(&self, owner: &str, id: i64, section: &str) -> Result<Vec<Kv>> {
        self.all("SELECT k, v FROM fact WHERE owner = ? AND owner_id = ? AND section = ? ORDER BY pos", params![owner, id, section], |r| Kv { k: col::<Option<String>>(r, 0).unwrap_or_default(), v: col(r, 1) })
    }
    fn lines(&self, owner: &str, id: i64, section: &str) -> Result<Vec<String>> { Ok(self.pairs(owner, id, section)?.into_iter().map(|x| x.v).collect()) }
    fn firsts(&self, owner: &str, id: i64) -> Result<Vec<First>> {
        self.all("SELECT k, v, year FROM fact WHERE owner = ? AND owner_id = ? AND section = 'first' ORDER BY year, pos", params![owner, id], |r| First { model: col(r, 0), what: col(r, 1), year: col(r, 2) })
    }

    // ---- cars
    pub fn car(&self, c: &Card) -> Result<Car> {
        let id = c.id;
        let mut o = self.one(
            "SELECT c.slug, c.name, s.name, year_from, year_to, story, tone, image, caption, author, source, hero, hero_edge, hero_caption, hero_tone, facelift_when, facelift_known FROM car c JOIN series s ON s.id = series_id WHERE c.id = ?", [id],
            |r| Car {
                slug: col(r, 0), name: col(r, 1), series: col(r, 2), from: col(r, 3), to: col(r, 4), story: col::<Option<String>>(r, 5).unwrap_or_default(), tone: col(r, 6),
                photo: col::<Option<String>>(r, 7).map(|image| Pic { image, caption: col(r, 8), author: col(r, 9), source: col(r, 10), cutout: true }),
                hero: col::<Option<String>>(r, 11).map(|image| Hero { image, edge: col(r, 12), caption: col(r, 13) }), hero_tone: col(r, 14),
                facelift: Facelift { when: col(r, 15), known: col(r, 16), ..Default::default() }, ..Default::default()
            })?.context("the car is in the list")?;
        o.codes = c.codes.clone();
        o.bodies = c.bodies.clone();
        o.facts = self.pairs("car", id, "fact")?;
        o.models = self.models(id)?;
        o.doubts = self.lines("car", id, "doubt")?;
        o.sources = self.lines("car", id, "source")?;
        Ok(o)
    }
    pub fn models(&self, car: i64) -> Result<Vec<Model>> {
        let list = |v: Option<String>| v.map(|v| v.split(", ").map(str::to_string).collect()).unwrap_or_default();
        self.all("SELECT m.slug, m.name, m.engine, e.key, kw, year_from, year_to, m.fuel, nm, t100, vmax, kg, gearboxes, bodies FROM model m LEFT JOIN engine e ON e.id = engine_id WHERE car_id = ? ORDER BY pos", [car], |r| Model {
            slug: col(r, 0), name: col(r, 1), engine: col(r, 2), family: col(r, 3), kw: col(r, 4), from: col(r, 5), to: col(r, 6), fuel: col(r, 7), nm: col(r, 8), t100: col(r, 9), vmax: col(r, 10), kg: col(r, 11),
            gearboxes: list(col(r, 12)), bodies: list(col(r, 13)),
        })
    }
    pub fn car_firsts(&self, car: i64) -> Result<Vec<First>> { self.firsts("car", car) }
    pub fn car_pairs(&self, car: i64, section: &str) -> Result<Vec<Kv>> { self.pairs("car", car, section) }
    pub fn changes(&self, car: i64) -> Result<Vec<String>> { self.lines("car", car, "changed") }
    pub fn body_list(&self, car: i64) -> Result<Vec<Body>> {
        self.all("SELECT name, code, year_from, year_to, made FROM car_body WHERE car_id = ? AND NOT short ORDER BY pos", [car], |r| Body { name: col(r, 0), code: col(r, 1), from: col(r, 2), to: col(r, 3), made: col(r, 4) })
    }
    pub fn special(&self, car: i64) -> Result<Vec<Special>> {
        self.all("SELECT name, years, made, what FROM car_special WHERE car_id = ? ORDER BY pos", [car], |r| Special { name: col(r, 0), years: col(r, 1), made: col(r, 2), what: col(r, 3) })
    }
    pub fn events(&self, car: i64) -> Result<Vec<Event>> { self.all("SELECT happened, what FROM car_event WHERE car_id = ? ORDER BY pos", [car], |r| Event { when: col(r, 0), what: col(r, 1) }) }
    pub fn photos(&self, car: i64) -> Result<Vec<Photo>> {
        self.all("SELECT image, kind, caption, author, source FROM car_photo WHERE car_id = ? ORDER BY pos", [car], |r| Photo { image: col(r, 0), kind: col(r, 1), caption: col(r, 2), author: col(r, 3), source: col(r, 4) })
    }
    pub fn views(&self, car: i64) -> Result<Vec<View>> {
        self.all("SELECT body, version, side, image, caption, author, source FROM car_view WHERE car_id = ? ORDER BY pos", [car], |r| View { body: col(r, 0), version: col(r, 1), side: col(r, 2), image: col(r, 3), caption: col(r, 4), author: col(r, 5), source: col(r, 6) })
    }
    pub fn paints(&self, car: i64) -> Result<Vec<Paint>> { self.all("SELECT code, name, hex FROM paint WHERE car_id = ? ORDER BY pos", [car], |r| Paint { code: col(r, 0), name: col(r, 1), hex: col(r, 2) }) }
    pub fn pairs_before_after(&self, car: i64) -> Result<Vec<Pair>> {
        self.all("SELECT title, before, after, image_before, image_after FROM facelift_pair WHERE car_id = ? ORDER BY pos", [car], |r| Pair { title: col(r, 0), before: col(r, 1), after: col(r, 2), image_before: col(r, 3), image_after: col(r, 4) })
    }
    pub fn car_gearboxes(&self, car: i64) -> Result<Vec<CarGearbox>> {
        self.all("SELECT c.name, c.code, c.gears, c.models, c.years, g.key, coalesce(g.image, c.image), g.image IS NOT NULL OR c.cutout FROM car_gearbox c LEFT JOIN gearbox g ON g.id = gearbox_id WHERE car_id = ? AND listed ORDER BY pos", [car], |r| CarGearbox {
            name: col(r, 0), code: col(r, 1), gears: col(r, 2), models: col(r, 3), years: col(r, 4), gearbox: col(r, 5), image: col(r, 6), cutout: col(r, 7),
        })
    }
    pub fn chassis_parts(&self, car: i64) -> Result<Vec<ChassisPart>> {
        let rows = self.all("SELECT id, key, name, intro, image, cutout, caption, author, source FROM chassis_part WHERE car_id = ? ORDER BY pos", [car], |r| (col::<i64>(r, 0), ChassisPart {
            id: col(r, 1), name: col(r, 2), intro: col(r, 3), image: col(r, 4), cutout: col(r, 5), caption: col(r, 6), author: col(r, 7), source: col(r, 8), ..Default::default()
        }))?;
        rows.into_iter().map(|(id, mut p)| {
            p.facts = self.pairs("chassis_part", id, "fact")?;
            p.versions = self.all("SELECT name, years, what FROM chassis_version WHERE part_id = ? ORDER BY pos", [id], |r| ChassisVersion { name: col(r, 0), years: col(r, 1), what: col(r, 2) })?;
            Ok(p)
        }).collect()
    }
    pub fn interior(&self, car: i64) -> Result<Vec<Inside>> {
        self.all("SELECT kind, name, code, what, hex, models, years, image, caption, author, source FROM interior WHERE car_id = ? ORDER BY pos", [car], |r| Inside {
            kind: col(r, 0), name: col(r, 1), code: col(r, 2), what: col(r, 3), hex: col(r, 4), models: col(r, 5), years: col(r, 6), image: col(r, 7), caption: col(r, 8), author: col(r, 9), source: col(r, 10),
        })
    }
    pub fn options(&self, car: i64) -> Result<Option<Catalogue>> {
        let cars = self.all("SELECT body, body_name, model FROM option_car WHERE car_id = ? ORDER BY pos", [car], |r| OptionCar { body: col(r, 0), body_name: col(r, 1), model: col(r, 2) })?;
        if cars.is_empty() { return Ok(None) }
        let price = |a: Option<i64>, b: Option<i64>| a.zip(b).map(|(a, b)| [a, b]);
        let rows = self.all("SELECT id, code, name, what, needs, years, grp, price_low, price_high, price_note, image, shape FROM option_item WHERE car_id = ? ORDER BY pos", [car], |r| (col::<i64>(r, 0), OptionItem {
            code: col(r, 1), name: col(r, 2), what: col(r, 3), needs: col(r, 4), years: col(r, 5), group: col(r, 6), price: price(col(r, 7), col(r, 8)), price_note: col(r, 9), image: col(r, 10), shape: col(r, 11), ..Default::default()
        }))?;
        let items = rows.into_iter().map(|(id, mut item)| {
            item.contains = self.lines("option_item", id, "contains")?;
            let offers = self.all("SELECT option_car, standard, price_low, price_high FROM offer WHERE option_id = ? ORDER BY option_car", [id], |r| (col::<i64>(r, 0) as usize, col(r, 1), price(col(r, 2), col(r, 3))))?;
            Ok(Offer { item, offers })
        }).collect::<Result<_>>()?;
        let note = self.one("SELECT option_note FROM car WHERE id = ?", [car], |r| col::<Option<String>>(r, 0))?.flatten().unwrap_or_default();
        Ok(Some((cars, items, note)))
    }

    // ---- engines
    pub fn engine_cards(&self) -> Result<Vec<EngineCard>> {
        let mut use_: HashMap<i64, Vec<String>> = HashMap::new();
        for (e, c) in self.all("SELECT DISTINCT engine_id, car_id FROM model WHERE engine_id IS NOT NULL ORDER BY car_id", [], |r| (col::<i64>(r, 0), col::<i64>(r, 1)))? {
            if let Some(c) = self.cards.iter().find(|x| x.id == c) { use_.entry(e).or_default().push(c.big().to_string()) }
        }
        self.all(
            "SELECT e.id, key, layout, kind, turbo, e.fuel, years, year, size, m, image, cutout, caption, min(mo.kw), max(mo.kw), (SELECT min(kw) FROM engine_version v WHERE v.engine_id = e.id), (SELECT max(kw) FROM engine_version v WHERE v.engine_id = e.id), CAST(coalesce((SELECT group_concat(coalesce(json_extract(s.value, '$.count'), json_extract(e.model, '$.spec.turbo.count'))) FROM json_each(e.model, '$.spec.turbo.sets') s), json_extract(e.model, '$.spec.turbo.count')) AS TEXT) FROM engine e LEFT JOIN model mo ON mo.engine_id = e.id GROUP BY e.id ORDER BY year DESC, key", [],
            |r| {
                let kw: Option<(i64, i64)> = col::<Option<i64>>(r, 13).zip(col(r, 14)).or_else(|| col::<Option<f64>>(r, 15).zip(col::<Option<f64>>(r, 16)).map(|(a, b)| (a.round() as i64, b.round() as i64)));
                EngineCard { key: col(r, 1), layout: col(r, 2), kind: col(r, 3), turbo: col(r, 4), fuel: col(r, 5), years: col(r, 6), year: col(r, 7), size: col(r, 8), m: col(r, 9), image: col(r, 10), cutout: col(r, 11), caption: col::<Option<String>>(r, 12).unwrap_or_default(), kw, cars: use_.get(&col(r, 0)).cloned().unwrap_or_default(), turbos: col::<Option<String>>(r, 17).unwrap_or_default().split(',').filter_map(|n| n.parse().ok()).collect() }
            })
    }
    pub fn engine_name(&self, key: &str) -> Result<Option<String>> { self.one("SELECT key FROM engine WHERE key = ?", [key], |r| col(r, 0)) }
    pub fn engine(&self, key: &str) -> Result<Option<(i64, Engine)>> {
        let Some((id, mut e, model)) = self.one("SELECT id, key, code, layout, kind, turbo, fuel, years, year, size, story, m, before, after, image, cutout, caption, author, source, model FROM engine WHERE key = ?", [key], |r| (col::<i64>(r, 0), Engine {
            key: col(r, 1), code: col(r, 2), layout: col(r, 3), kind: col(r, 4), turbo: col(r, 5), fuel: col(r, 6), years: col(r, 7), year: col(r, 8), size: col(r, 9), story: col(r, 10), m: col(r, 11), before: col(r, 12), after: col(r, 13),
            photo: col::<Option<String>>(r, 14).map(|image| Pic { image, cutout: col(r, 15), caption: col(r, 16), author: col(r, 17), source: col(r, 18) }), ..Default::default()
        }, col::<Option<String>>(r, 19)))? else { return Ok(None) };
        e.model = model.map(|m| serde_json::from_str(&m)).transpose()?;
        e.specs = self.pairs("engine", id, "spec")?;
        e.known_for = self.lines("engine", id, "known")?;
        e.firsts = self.firsts("engine", id)?;
        e.doubts = self.lines("engine", id, "doubt")?;
        e.sources = self.lines("engine", id, "source")?;
        let parts = self.all("SELECT id, key, name, material, text, shows, image, caption, author, source FROM engine_part WHERE engine_id = ? ORDER BY pos", [id], |r| (col::<i64>(r, 0), Part {
            id: col(r, 1), name: col(r, 2), material: col(r, 3), text: col(r, 4), shows: col(r, 5), image: col(r, 6), caption: col(r, 7), author: col(r, 8), source: col(r, 9), ..Default::default()
        }))?;
        e.parts = parts.into_iter().map(|(id, mut p)| { p.facts = self.pairs("engine_part", id, "fact")?; Ok(p) }).collect::<Result<_>>()?;
        e.versions = self.all("SELECT code, cc, bore, stroke, kw, rpm, nm, compression, redline, cars, years, differs FROM engine_version WHERE engine_id = ? ORDER BY pos", [id], |r| Version {
            code: col(r, 0), cc: col(r, 1), bore: col(r, 2), stroke: col(r, 3), kw: col(r, 4), rpm: col(r, 5), nm: col(r, 6), compression: col(r, 7), redline: col(r, 8), cars: col(r, 9), years: col(r, 10), differs: col(r, 11),
        })?;
        e.liquids = self.all("SELECT name, spec, amount, every, note FROM engine_liquid WHERE engine_id = ? ORDER BY pos", [id], |r| Liquid { id: None, name: col(r, 0), spec: col(r, 1), amount: col(r, 2), every: col(r, 3), note: col(r, 4) })?;
        e.service = self.all("SELECT what, every, note FROM engine_service WHERE engine_id = ? ORDER BY pos", [id], |r| Service { what: col(r, 0), every: col(r, 1), note: col(r, 2) })?;
        e.torques = self.all("SELECT what, nm FROM engine_torque WHERE engine_id = ? ORDER BY pos", [id], |r| Torque { what: col(r, 0), nm: col(r, 1) })?;
        e.faults = self.all("SELECT what, sign, fix, years FROM engine_fault WHERE engine_id = ? ORDER BY pos", [id], |r| Fault { what: col(r, 0), sign: col(r, 1), fix: col(r, 2), years: col(r, 3) })?;
        Ok(Some((id, e)))
    }
    /// Which cars had this engine, with the names of the models and the least and most power.
    pub fn engine_cars(&self, id: i64) -> Result<Vec<EngineUse<'_>>> {
        let rows = self.all("SELECT car_id, group_concat(name, '|'), min(kw), max(kw) FROM (SELECT car_id, name, kw FROM model WHERE engine_id = ? ORDER BY pos) GROUP BY car_id ORDER BY car_id", [id], |r| (col::<i64>(r, 0), col::<String>(r, 1), col::<Option<i64>>(r, 2).zip(col(r, 3))))?;
        Ok(rows.into_iter().filter_map(|(c, names, kw)| {
            let mut l: Vec<String> = Vec::new();
            for n in names.split('|') { if !l.iter().any(|x| x == n) { l.push(n.to_string()) } }
            Some((self.cards.iter().find(|x| x.id == c)?, l, kw))
        }).collect())
    }

    // ---- gearboxes
    pub fn gearbox_cards(&self) -> Result<Vec<GearboxCard>> {
        self.all("SELECT key, code, kind, maker, years, gears, image, (SELECT count(DISTINCT car_id) FROM car_gearbox c WHERE c.gearbox_id = g.id) FROM gearbox g ORDER BY kind, gears, code", [], |r| {
            let t = |i| col::<Option<String>>(r, i).unwrap_or_default();
            GearboxCard { key: col(r, 0), code: col(r, 1), kind: t(2), maker: t(3), years: t(4), gears: col(r, 5), image: col(r, 6), cars: col::<i64>(r, 7) as usize }
        })
    }
    pub fn gearbox(&self, key: &str) -> Result<Option<(i64, Gearbox)>> {
        let Some((id, mut g)) = self.one("SELECT id, key, code, aka, maker, kind, gears, years, story, max_nm, weight_kg, before, after, image, caption, author, source, model, built, ratios_for, shift_ms FROM gearbox WHERE key = ?", [key], |r| (col::<i64>(r, 0), Gearbox {
            key: col(r, 1), code: col(r, 2), aka: col::<Option<String>>(r, 3).into_iter().collect(), maker: col(r, 4), kind: col(r, 5), gears: col(r, 6), years: col(r, 7), story: col(r, 8), max_nm: col(r, 9), weight_kg: col(r, 10), before: col(r, 11), after: col(r, 12),
            photo: col::<Option<String>>(r, 13).map(|image| Pic { image, cutout: true, caption: col(r, 14), author: col(r, 15), source: col(r, 16) }),
            model: col::<Option<String>>(r, 17).and_then(|m| serde_json::from_str(&m).ok()), built: col(r, 18), ratios_for: col(r, 19), shift_ms: col(r, 20), ..Default::default()
        }))? else { return Ok(None) };
        g.ratios = self.all("SELECT gear, ratio FROM gearbox_ratio WHERE gearbox_id = ? ORDER BY pos", [id], |r| Ratio { gear: col(r, 0), ratio: col(r, 1) })?;
        g.specs = self.pairs("gearbox", id, "spec")?;
        for (of, gear, ratio) in self.all("SELECT version, gear, ratio FROM gearbox_other WHERE gearbox_id = ? ORDER BY version, pos", [id], |r| (col::<String>(r, 0), col(r, 1), col(r, 2)))? {
            if g.other_ratios.last().is_none_or(|o| o.of != of) { g.other_ratios.push(OtherRatios { of, ratios: Vec::new() }) }
            if let Some(o) = g.other_ratios.last_mut() { o.ratios.push(Ratio { gear, ratio }) }
        }
        g.liquids = self.all("SELECT name, spec, amount, every, note FROM gearbox_liquid WHERE gearbox_id = ? ORDER BY pos", [id], |r| Liquid { id: None, name: col(r, 0), spec: col(r, 1), amount: col(r, 2), every: col(r, 3), note: col(r, 4) })?;
        g.elements = self.pairs("gearbox", id, "element")?;
        g.how = self.lines("gearbox", id, "how")?;
        g.known_for = self.lines("gearbox", id, "known")?;
        g.doubts = self.lines("gearbox", id, "doubt")?;
        g.sources = self.lines("gearbox", id, "source")?;
        Ok(Some((id, g)))
    }
    /// The gearbox's own list of cars wins over what the car says about it.
    pub fn gearbox_cars(&self, id: i64) -> Result<Vec<(&Card, String)>> {
        let rows = self.all("SELECT car_id, models FROM car_gearbox WHERE gearbox_id = ? ORDER BY car_id, listed, pos", [id], |r| (col::<i64>(r, 0), col::<Option<String>>(r, 1)))?;
        let mut out: Vec<(&Card, String)> = Vec::new();
        for (c, models) in rows {
            let Some(card) = self.cards.iter().find(|x| x.id == c) else { continue };
            match out.last_mut() {
                Some(l) if l.0.id == c => if l.1.is_empty() { l.1 = models.unwrap_or_default() },
                _ => out.push((card, models.unwrap_or_default())),
            }
        }
        Ok(out)
    }

    /// The VANOS of an engine, with the words for each of its units.
    pub fn vanos(&self, engine: i64) -> Result<Option<(Vanos, Vec<VanosKind>)>> {
        let Some(v) = self.one("SELECT data FROM vanos WHERE engine_id = ?", [engine], |r| col::<String>(r, 0))? else { return Ok(None) };
        let v: Vanos = serde_json::from_str(&v)?;
        let kinds = v.units.iter().map(|u| {
            let k = self.one("SELECT data FROM vanos_kind WHERE kind = ?", [&u.how], |r| col::<String>(r, 0))?;
            Ok(serde_json::from_str(&k.with_context(|| format!("no VANOS kind {}", u.how))?)?)
        }).collect::<Result<_>>()?;
        Ok(Some((v, kinds)))
    }
    /// The intake of an engine, with the words for each way it was built.
    pub fn intake(&self, engine: i64) -> Result<Option<(Vanos, Vec<VanosKind>)>> {
        let Some(v) = self.one("SELECT data FROM intake WHERE engine_id = ?", [engine], |r| col::<String>(r, 0))? else { return Ok(None) };
        let v: Vanos = serde_json::from_str(&v)?;
        let kinds = v.units.iter().map(|u| {
            let k = self.one("SELECT data FROM intake_kind WHERE kind = ?", [&u.how], |r| col::<String>(r, 0))?;
            Ok(serde_json::from_str(&k.with_context(|| format!("no intake kind {}", u.how))?)?)
        }).collect::<Result<_>>()?;
        Ok(Some((v, kinds)))
    }
    /// The oil pump and the water pump of an engine, with the words for each.
    pub fn pumps(&self, engine: i64) -> Result<Option<(Pumps, Vec<VanosKind>, Vec<VanosKind>)>> {
        let Some(p) = self.one("SELECT data FROM pumps WHERE engine_id = ?", [engine], |r| col::<String>(r, 0))? else { return Ok(None) };
        let p: Pumps = serde_json::from_str(&p)?;
        let words = |of: &str, x: &Pump| -> Result<Vec<VanosKind>> {
            let Some(k) = x.kind.as_ref().filter(|_| x.model.is_some()) else { return Ok(Vec::new()) };
            Ok(self.one("SELECT data FROM pump_kind WHERE kind = ?", [format!("{of}:{k}")], |r| col::<String>(r, 0))?.map(|d| serde_json::from_str(&d)).transpose()?.into_iter().collect())
        };
        let (oil, water) = (words("oil", &p.oil)?, words("water", &p.water)?);
        Ok(Some((p, oil, water)))
    }
    pub fn gear_kind(&self, kind: &str) -> Result<Option<GearKind>> {
        Ok(self.one("SELECT data FROM gear_kind WHERE kind = ?", [kind], |r| col::<String>(r, 0))?.map(|d| serde_json::from_str(&d)).transpose()?)
    }
    /// The spelling of a gearbox key, when we have that gearbox.
    pub fn gearbox_name(&self, name: &str) -> Result<Option<String>> { self.one("SELECT key FROM gearbox WHERE key = ?1 OR code = ?1 COLLATE NOCASE", [name], |r| col(r, 0)) }

    // ---- differentials and whole drive lines
    /// Every differential, simplest first.
    pub fn diffs(&self) -> Result<Vec<Diff>> {
        self.all("SELECT data FROM diff", [], |r| col::<String>(r, 0))?.iter().map(|d| Ok(serde_json::from_str::<Diff>(d)?)).collect::<Result<Vec<_>>>().map(|mut l| {
            const ORDER: [&str; 6] = ["open", "plates", "viscous", "variable-m", "active-m", "dpc"];
            l.sort_by_key(|d| ORDER.iter().position(|k| *k == d.key).unwrap_or(ORDER.len()));
            l
        })
    }
    /// The differentials of one car: key, name, models, years, final drive.
    pub fn car_diffs(&self, car: i64) -> Result<Vec<(String, String, DiffCar)>> {
        self.all("SELECT key, name, models, x.years, ratio FROM diff_car x JOIN diff d ON d.id = diff_id WHERE car_id = ? ORDER BY d.id, pos", [car], |r| (col(r, 0), col(r, 1), DiffCar { car: String::new(), models: col(r, 2), years: col(r, 3), ratio: col(r, 4) }))
    }
    /// The models of a car whose rear axle we know: the model, its engine, the gearbox and the differential.
    pub fn car_drives(&self, car: i64) -> Result<Vec<Axle>> {
        self.all("SELECT m.name, m.slug, m.engine, d.data, g.key, g.code, f.key FROM drive d JOIN model m ON m.id = model_id JOIN gearbox g ON g.id = d.gearbox_id JOIN diff f ON f.id = d.diff_id WHERE m.car_id = ? ORDER BY m.kw DESC, d.id", [car], |r| {
            (col::<String>(r, 3), Axle { model: col(r, 0), slug: col(r, 1), engine: col(r, 2), drive: Drive::default(), gearbox_key: col(r, 4), gearbox: col(r, 5), diff: col(r, 6) })
        })?.into_iter().map(|(d, a)| Ok(Axle { drive: serde_json::from_str(&d)?, ..a })).collect()
    }
    /// Every model with a drive line, oldest car first.
    pub fn all_drives(&self) -> Result<Vec<Runs>> {
        self.all("SELECT c.slug, m.name, m.slug, m.engine, (SELECT data FROM drive WHERE model_id = m.id AND data LIKE '%\"xdrive\":{%') FROM model m JOIN car c ON c.id = car_id WHERE m.id IN (SELECT model_id FROM drive) ORDER BY c.year_from, c.slug, m.kw DESC, m.id", [], |r| {
            (Runs { car: col(r, 0), model: col(r, 1), slug: col(r, 2), engine: col(r, 3), all_wheels: None }, col::<Option<String>>(r, 4))
        })?.into_iter().map(|(x, d)| Ok(Runs { all_wheels: d.map(|d| serde_json::from_str(&d)).transpose()?, ..x })).collect()
    }
    /// The drive lines of one model, each with its engine and gearbox as the 3D side wants them.
    pub fn drives(&self, car: i64, slug: &str) -> Result<Vec<DriveLine>> {
        let rows = self.all("SELECT d.data, e.model, g.model, g.key, g.code, f.key, f.name FROM drive d JOIN model m ON m.id = model_id JOIN engine e ON e.id = d.engine_id JOIN gearbox g ON g.id = d.gearbox_id JOIN diff f ON f.id = d.diff_id WHERE m.car_id = ? AND m.slug = ? ORDER BY d.id", params![car, slug], |r| {
            (col::<String>(r, 0), col::<Option<String>>(r, 1), col::<Option<String>>(r, 2), [col::<String>(r, 3), col(r, 4), col(r, 5), col(r, 6)])
        })?;
        let mut out = Vec::new();
        for (d, e, g, [gearbox_key, gearbox, diff_key, diff]) in rows {
            let (Some(e), Some(g)) = (e, g) else { continue };
            let engine: Running = serde_json::from_str(&e)?;
            out.push(DriveLine { drive: serde_json::from_str(&d)?, engine, gears: serde_json::from_str(&g)?, gearbox_key, gearbox, diff_key, diff });
        }
        Ok(out)
    }

    // ---- rims, landing page, search
    pub fn rims(&self) -> Result<Rims> {
        let rows = self.all("SELECT id, style, number, name, spokes, sizes, years, models, bolt, maker, finish, m, round, image, caption, author, source FROM rim ORDER BY number, style", [], |r| (col::<i64>(r, 0), Rim {
            style: col(r, 1), number: col(r, 2), name: col(r, 3), spokes: col(r, 4), sizes: col::<Option<String>>(r, 5).into_iter().collect(), years: col(r, 6), models: col(r, 7), bolt: col(r, 8), maker: col(r, 9), finish: col(r, 10), m: col(r, 11), round: col(r, 12),
            image: col(r, 13), caption: col(r, 14), author: col(r, 15), source: col(r, 16), ..Default::default()
        }))?;
        let rims = rows.into_iter().map(|(id, mut x)| {
            x.inches = self.all("SELECT inch FROM rim_inch WHERE rim_id = ? ORDER BY inch", [id], |r| col(r, 0))?;
            x.cars = self.all("SELECT code FROM rim_car WHERE rim_id = ? ORDER BY pos", [id], |r| col(r, 0))?;
            Ok(x)
        }).collect::<Result<_>>()?;
        Ok(Rims { rims, inches: self.all("SELECT DISTINCT inch FROM rim_inch ORDER BY inch", [], |r| col(r, 0))? })
    }
    pub fn hall(&self) -> Result<Vec<Hall>> {
        self.all("SELECT c.slug, h.name, full, h.year_from, h.year_to, line, hp, engine, e.key, engine_text, room, rise, lights, h.image, edge, h.caption, h.author, h.source FROM hall h JOIN car c ON c.id = car_id LEFT JOIN engine e ON e.id = engine_id ORDER BY pos", [], |r| Hall {
            car: col(r, 0), name: col(r, 1), full: col(r, 2), from: col(r, 3), to: col(r, 4), line: col(r, 5), hp: col(r, 6), engine: col(r, 7), family: col(r, 8), engine_text: col(r, 9), room: col(r, 10), rise: col(r, 11),
            lights: serde_json::from_str(&col::<String>(r, 12)).unwrap_or_default(), image: col(r, 13), edge: col(r, 14), caption: col(r, 15), author: col(r, 16), source: col(r, 17),
        })
    }
    pub fn search_models(&self) -> Result<Vec<SearchModel>> {
        self.all("SELECT car_id, name, slug, engine, e.key, year_from, year_to, m.fuel FROM model m LEFT JOIN engine e ON e.id = engine_id ORDER BY car_id, pos", [], |r| SearchModel {
            car: col(r, 0), name: col(r, 1), slug: col(r, 2), engine: col::<Option<String>>(r, 3).unwrap_or_default(), family: col(r, 4), from: col::<Option<i64>>(r, 5).unwrap_or(0), to: col::<Option<i64>>(r, 6).unwrap_or(0), fuel: col(r, 7),
        })
    }
}
