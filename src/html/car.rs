//! The pages of one car. Every car has the same eleven, from the same template.
use super::*;
use super::run::*;
use crate::store::{Axle, DriveLine, Offer};
use serde_json::json;
use std::collections::BTreeMap;

pub const TABS: [(&str, &str); 11] = [
    ("overview", "Overview"), ("models", "Models"), ("engines", "Engines"), ("gearboxes", "Gearboxes"), ("differentials", "Differentials"), ("chassis", "Chassis"),
    ("facelift", "Facelift"), ("configure", "Configure"), ("options", "Options"), ("interior", "Interior"), ("timeline", "Timeline"),
];

/// The word on the stage: a short code, or the name for cars better known by it.
fn word(c: &Card) -> &str {
    match c.codes.first() { Some(k) if k.chars().count() < 8 && c.series != "i" => k, _ => c.name.split(" (").next().unwrap_or(&c.name) }
}
fn full(c: &Card) -> String { if c.codes.is_empty() { c.name.clone() } else { format!("{} ({})", c.name, c.codes.join(", ")) } }

/// `live` is true when something on the page runs.
struct Ctx<'a> { s: &'a Store, c: &'a Card, d: Car, live: bool }

pub fn page(s: &Store, c: &Card, tab: &str) -> Result<Html> {
    let mut x = Ctx { s, c, d: s.car(c)?, live: false };
    let mut credits: Vec<String> = Vec::new();
    let axles = if matches!(tab, "overview" | "gearboxes" | "differentials") { s.car_drives(c.id)? } else { Vec::new() };
    let kinds = if tab == "differentials" { x.diff_kinds()? } else { Vec::new() };
    x.live = !kinds.is_empty() || tab == "overview" && !axles.is_empty();
    let inner = match tab {
        "differentials" => x.differentials(&kinds, &axles, &mut credits)?,
        "models" => x.models(), "engines" => x.engines()?, "gearboxes" => x.gearboxes(&axles)?, "chassis" => x.chassis(&mut credits)?, "facelift" => x.facelift(&mut credits)?, "configure" => x.configure(&mut credits)?,
        "options" => x.options()?, "interior" => x.interior(&mut credits)?, "timeline" => x.timeline()?, _ => x.overview(&axles, &mut credits)?,
    };
    let name = TABS.iter().find(|t| t.0 == tab).map_or("", |t| t.1);
    let title = if tab == "overview" { full(c) } else { format!("{name}, {} {}", c.name, c.codes.first().map(String::as_str).unwrap_or("")).trim().to_string() };
    Ok(x.frame(tab, &title, inner, &credits))
}

pub fn model(s: &Store, c: &Card, slug: &str) -> Result<Option<Html>> {
    let mut x = Ctx { s, c, d: s.car(c)?, live: false };
    let drives = match x.d.models.iter().find(|m| m.slug.eq_ignore_ascii_case(slug)) { Some(m) => s.drives(c.id, &m.slug)?, None => Vec::new() };
    x.live = !drives.is_empty();
    let mut order: Vec<&Model> = x.d.models.iter().collect();
    order.sort_by_key(|m| -m.kw.unwrap_or(0));
    let Some(at) = order.iter().position(|m| m.slug.eq_ignore_ascii_case(slug)) else { return Ok(None) };
    let inner = x.one_model(&order, at, &drives)?;
    let from: Vec<String> = drives.iter().flat_map(|d| d.drive.sources.clone()).collect();
    Ok(Some(x.frame("models", &format!("{}, {}", order[at].name, c.name), inner, &from)))
}

fn soon(title: &str, what: &str) -> Html { title_block(title, Some(&format!("We are still collecting {what} of this car."))) }

impl Ctx<'_> {
    fn frame(&self, tab: &str, title: &str, inner: Html, credits: &[String]) -> Html {
        let (c, d) = (self.c, &self.d);
        let base = format!("/cars/{}", c.slug);
        let photo = d.photo.as_ref().and_then(|p| p.source.as_deref());
        let from = hosts(d.sources.iter().map(String::as_str).chain(photo).chain(credits.iter().map(String::as_str)));
        let body = html! {
            (top("Cars"))
            nav.cnav aria-label=(c.name) {
                a.cn0 href=(base) { (word(c)) }
                @for (k, t) in TABS { a.cn href=(if k == "overview" { base.clone() } else { format!("{base}/{k}") }) aria-current=[(k == tab).then_some("page")] { (t) } }
            }
            main { (inner) }
            (foot("Where sources differ", if matches!(tab, "overview" | "models") { &d.doubts } else { &[] }, html! { "Facts and photos from " (from) "." }))
        };
        layout(self.s, Head { title, about: &d.story, scripts: if self.live { &["car.js", "gearbox.js"] } else { &["car.js"] }, ..Default::default() }, body)
    }

    fn stage(&self, word: &str, small: bool) -> Html {
        let d = &self.d;
        let (image, edge, alt) = match &d.hero { Some(h) => (Some(h.image.as_str()), h.edge.as_deref(), h.caption.as_deref()), None => (d.photo.as_ref().map(|p| p.image.as_str()), None, d.photo.as_ref().and_then(|p| p.caption.as_deref())) };
        stage(self.s, Stage { word, image, edge, alt: alt.unwrap_or(&d.name), tone: d.hero_tone.as_deref().unwrap_or(&d.tone), small })
    }

    fn overview(&self, axles: &[Axle], credits: &mut Vec<String>) -> Result<Html> {
        let (s, c, d) = (self.s, self.c, &self.d);
        let kw: Vec<i64> = d.models.iter().filter_map(|m| m.kw).collect();
        let vmax = d.models.iter().filter_map(|m| m.vmax).fold(0.0, f64::max);
        let built = d.facts.iter().find(|f| matches!(f.k.to_lowercase().as_str(), "built" | "made" | "number built" | "units built" | "cars made")).map(|f| f.v.chars().take_while(|c| c.is_ascii_digit() || matches!(c, ',' | '.' | ' ')).collect::<String>().trim_end_matches([' ', ',', '.']).to_string()).filter(|v| !v.is_empty());
        let photos = s.photos(c.id)?;
        credits.extend(photos.iter().filter_map(|p| p.source.clone()));
        let bodies: Vec<(String, String)> = s.body_list(c.id)?.iter().map(|b| (
            match &b.code { Some(k) => format!("{} ({k})", b.name), None => b.name.clone() },
            [Some(years(b.from, b.to)).filter(|y| !y.is_empty()), b.made.map(|m| format!("{} built", thousands(m)))].into_iter().flatten().collect::<Vec<_>>().join(", "),
        )).collect();
        let special = s.special(c.id)?;
        let firsts_ = s.car_firsts(c.id)?;
        let mut line: Vec<&Card> = s.cards.iter().filter(|x| x.series == c.series).collect();
        line.sort_by(|a, b| (a.from, &a.slug).cmp(&(b.from, &b.slug)));
        let at = line.iter().position(|x| x.id == c.id).unwrap_or(0);
        let near: Vec<(&str, &Card)> = [(at.checked_sub(1), "Before it"), (Some(at + 1), "After it")].into_iter().filter_map(|(i, t)| Some((t, *line.get(i?)?))).collect();
        Ok(html! {
            (self.stage(word(c), false))
            section.short aria-label="In short" { div.in {
                div.say1 {
                    p.name { (full(c)) }
                    p.mut { (years(c.from, c.to)) @if !c.bodies.is_empty() { ". " (c.bodies.join(", ")) } }
                    @if !d.story.is_empty() { p.soft.story { (d.story) } }
                }
                (figures(&[("Power", range(kw.iter().min().copied().zip(kw.iter().max().copied())), "kW"), ("Top speed", (vmax > 0.0).then(|| tidy(vmax)), "km/h"), ("Models", (!d.models.is_empty()).then(|| d.models.len().to_string()), ""), ("Built", built, "cars")]))
            } }
            @if !firsts_.is_empty() { (section("What was new here", firsts(&firsts_))) }
            (self.car_line(axles)?)
            @if !photos.is_empty() { (section("Photos", html! { div.pics { @for p in &photos { figure { span.ph { (picture(s, &p.image, p.caption.as_deref().unwrap_or(&c.name), Fit::later("(max-width: 820px) 92vw, 46vw"))) } figcaption { (p.caption.as_deref().unwrap_or("")) } } } } })) }
            @if !bodies.is_empty() || !special.is_empty() { (section("Bodies and special cars", html! { div.duo {
                @if !bodies.is_empty() { div { h3.h3.sub { "Bodies" } (pairs(bodies)) } }
                @if !special.is_empty() { div { h3.h3.sub { "Special cars" } dl.dl { @for x in &special { div { dt { (x.name) } dd { (x.years.as_deref().unwrap_or("")) @if let Some(m) = x.made { ", " (thousands(m)) " built" } @if let Some(w) = &x.what { span.mut.below { (w) } } } } } } } }
            } })) }
            @if !d.facts.is_empty() { (aside("Good to know", kv(&d.facts))) }
            @if !near.is_empty() { (section("In the same series", html! { div.near2 { @for (t, x) in near { (card(s, x, 2.0, "(max-width: 820px) 80vw, 38vw", t)) } } })) }
        })
    }

    fn models(&self) -> Html {
        let (c, d) = (self.c, &self.d);
        if d.models.is_empty() { return soon("Models", "the models") }
        let mut l: Vec<&Model> = d.models.iter().collect();
        l.sort_by_key(|m| -m.kw.unwrap_or(0));
        let kw = l.iter().filter_map(|m| m.kw).min().zip(l.first().and_then(|m| m.kw));
        let top = kw.map_or(1, |k| k.1).max(1) as f64;
        let fuels: Vec<&str> = ["Petrol", "Diesel", "Hybrid", "Electric"].into_iter().filter(|f| l.iter().any(|m| m.fuel == *f)).collect();
        let timed = l.iter().any(|m| m.t100.is_some() || m.vmax.is_some());
        let lead = format!("{}{}. Pick one to open its page.", plural(l.len(), "model"), match kw { Some((a, b)) if a != b => format!(", from {a} to {b} kW"), _ => String::new() });
        html! {
            (title_block("Models", Some(&lead)))
            (bare("Every model", html! {
                @if fuels.len() > 1 { div.row1.fuels role="group" aria-label="Fuel" { button.tip data-fuel="" aria-pressed="true" { "All" } @for f in &fuels { button.tip data-fuel=(f) aria-pressed="false" { (f) } } } }
                div.wide { table.mt {
                    thead { tr { th scope="col" { "Model" } th scope="col" { "Engine" } th.pow scope="col" { "Power" } @if timed { th scope="col" { "0 to 100 km/h" } th scope="col" { "Top speed" } } th scope="col" { "Years" } } }
                    tbody { @for (i, m) in l.iter().enumerate() { tr data-fuel=(m.fuel) {
                        th scope="row" { a.lk href={ "/cars/" (c.slug) "/models/" (m.slug) } { (m.name) } }
                        td { (engine_link(m)) }
                        td.n { span.pw { span { (m.kw.map_or("Not known".into(), |k| power(k as f64))) } i aria-hidden="true" { b.top[i == 0] style=(format!("width:{:.0}%", m.kw.unwrap_or(0) as f64 / top * 100.0)) {} } } }
                        @if timed { td.n { @if let Some(t) = m.t100 { (tidy(t)) " s" } } td.n { @if let Some(v) = m.vmax { (tidy(v)) " km/h" } } }
                        td.n { (years(m.from, m.to)) }
                    } } }
                } }
            }))
        }
    }

    fn one_model(&self, order: &[&Model], at: usize, drives: &[DriveLine]) -> Result<Html> {
        let (s, c, m) = (self.s, self.c, order[at]);
        let engine = match &m.family { Some(k) => s.engine_cards()?.into_iter().find(|e| e.key == *k), None => None };
        let what = m.engine.clone().unwrap_or_else(|| if m.fuel == "Electric" { "Electric motor".into() } else { "engine not known".into() });
        let new: Vec<String> = s.car_firsts(c.id)?.into_iter().filter(|f| f.model.as_deref().is_some_and(|n| names(n, &m.name))).map(|f| f.what).take(4).collect();
        let sub = [years(m.from, m.to), m.fuel.clone(), m.bodies.iter().map(|b| capital(b)).collect::<Vec<_>>().join(", ")].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(". ");
        let top = order[0].kw.unwrap_or(1).max(1) as f64;
        let from = at.saturating_sub(3).min(order.len().saturating_sub(7));
        let photo = self.d.hero.as_ref().and_then(|h| h.caption.as_deref()).or(self.d.photo.as_ref().and_then(|p| p.caption.as_deref()));
        let kwt = |k: Option<i64>, u: &'static str| (k.map(|v| v.to_string()), u);
        let (kw, kwu) = kwt(m.kw, "kW");
        Ok(html! {
            (self.stage(&m.name, true))
            section.short aria-label="Figures" { div.in {
                div.say1 { p.name { (m.name) ", " (what) } p.mut { (sub) } @if let Some(p) = photo { p.mut.fine { "The photo shows: " (p) } } }
                (figures(&[("Power", kw, kwu), ("Torque", m.nm.map(tidy), "Nm"), ("0 to 100 km/h", m.t100.map(tidy), "s"), ("Top speed", m.vmax.map(tidy), "km/h"), ("Weight", m.kg.map(tidy), "kg")]))
            } }
            @if !drives.is_empty() { (self.drive(&drives.iter().map(|x| (m, x.drive.variant.clone().unwrap_or_else(|| x.gearbox.clone()), x)).collect::<Vec<_>>())?) (self.drive_facts(m, drives)) }
            @if !new.is_empty() { (aside("What was new", lines(&new))) }
            (aside("Engine", html! { div.engline {
                span { (what) @if let Some(e) = &engine { span.mut.below { (e.layout) @if e.turbo { ", turbo" } @if let Some(z) = &e.size { ", " (z) } } } }
                @if let Some(e) = &engine { a.solid href={ "/engines/" (e.key) } { "See the " (e.key) " run" } }
            } }))
            @if !m.gearboxes.is_empty() { (aside("Gearboxes", html! { p.said { (m.gearboxes.join(", ")) } a.lk href={ "/cars/" (c.slug) "/gearboxes" } { "Every gearbox of this car" } " " a.lk href={ "/cars/" (c.slug) "/differentials" } { "The differentials of this car" } })) }
            (aside("Against the others", html! { @for (i, x) in order.iter().enumerate().skip(from).take(7) { a.nr href={ "/cars/" (c.slug) "/models/" (x.slug) } aria-current=[(i == at).then_some("true")] {
                span { (x.name) } span.tr aria-hidden="true" { span style=(format!("width:{:.0}%", x.kw.unwrap_or(0) as f64 / top * 100.0)) {} } span.n { (x.kw.map_or("Not known".into(), |k| power(k as f64))) }
            } } }))
        })
    }

    /// Engine, gearbox and rear axle of this model, running as one.
    fn drive(&self, l: &[(&Model, String, &DriveLine)]) -> Result<Html> {
        let base = self.c.big();
        let full = |m: &Model| if m.name.contains(base) { m.name.clone() } else { format!("{base} {}", m.name) };
        let top = l.iter().map(|(_, _, x)| x.drive.red_line.unwrap_or(x.engine.top_rpm)).max().unwrap_or(6500);
        let scenes = l.iter().map(|(m, _, x)| {
            let d = &x.drive;
            let mut gears = x.gears.clone();
            if let Some(r) = &d.ratios { gears["ratios"] = r.clone() }
            let mut diff = json!({ "kind": "diff", "type": x.diff_key, "final": d.last });
            if let Some(t) = d.teeth { diff["teeth"] = json!(t) }
            if let Some(p) = d.lock { diff["lock"] = json!(p) }
            let mut spec = json!({ "kind": "drive", "name": full(m), "engine": x.engine.spec, "gearbox": gears, "final": d.last, "diff": diff, "wheelbase": d.wheelbase, "track": d.track, "top": d.red_line.unwrap_or(x.engine.top_rpm) });
            if let Some(t) = &d.tyre && let (Some([wide, _, rim]), Some(mm)) = (tyre(t), tyre_mm(t)) { spec["tyre"] = json!((mm / 2.0).round()); spec["rim"] = json!(rim); spec["rear"] = json!(wide) }
            if let Some([wide, ..]) = d.front_tyre.as_deref().and_then(tyre) { spec["front"] = json!(wide) }
            if let Some(p) = &d.side { spec["photo"] = json!({ "src": src(self.s, &p.image, 0), "w": 1600, "h": 800, "fx": p.front[0], "fy": p.front[1], "rx": p.rear[0], "ry": p.rear[1], "paint": p.paint }) }
            if let Some(x) = &d.xdrive { spec["xdrive"] = x.clone() }
            if let Some(x) = &d.rear_steer { spec["rear_steer"] = x.clone() }
            let steps: Vec<_> = self.s.gear_kind(gears["kind"].as_str().unwrap_or(""))?.map(|k| k.steps).unwrap_or_default().into_iter().map(|x| [x.k, x.v]).collect();
            Ok(json!({ "start": start(&gears), "tyre": d.tyre.is_some(), "steps": steps, "spec": spec }))
        }).collect::<Result<Vec<_>>>()?;
        let (some_x, first_x) = (l.iter().any(|x| x.2.drive.xdrive.is_some()), l[0].2.drive.xdrive.is_some());
        let (some_r, first_r) = (l.iter().any(|x| x.2.drive.rear_steer.is_some()), l[0].2.drive.rear_steer.is_some());
        let drawn = l.iter().find_map(|x| x.2.drive.rear_steer.as_ref()?["drawn"].as_i64());
        let chain = [("engine", "rpm, engine"), ("shaft", "rpm, propshaft"), ("wheel", "rpm, wheels"), ("road", "km/h on the road"), ("share", "force, front to rear"), ("clutch", "percent, plate clutch closed"), ("turnf", "degrees, front wheels"), ("turnr", "degrees, rear wheels")].into_iter()
            .filter(|x| some_x || !matches!(x.0, "share" | "clutch")).filter(|x| some_r || !x.0.starts_with("turn")).filter(|x| x.0 != "road" || l.iter().any(|x| x.2.drive.tyre.is_some())).map(|(k, t)| (k.to_string(), "0".to_string(), t.to_string())).collect::<Vec<_>>();
        let some_side = l.iter().any(|x| x.2.drive.side.is_some());
        let views = [("all", "Whole line"), ("side", "In the car"), ("under", "From below"), ("engine", "Engine"), ("gearbox", "Gearbox"), ("transfer", "Transfer box"), ("front", "Front differential"), ("diff", if first_x { "Rear differential" } else { "Differential" }), ("rear", "Rear steering"), ("above", "From above")];
        let views = views.into_iter().filter(|v| match v.0 { "side" => some_side, "transfer" | "front" => some_x, "rear" | "above" => some_r, _ => true });
        let hide = |k: &str| match k { "side" => l[0].2.drive.side.is_none(), "transfer" | "front" => !first_x, "rear" | "above" => !first_r, _ => false };
        let mut files = vec!["three.min.js", "engine3d.js", "drive3d.js", "diff3d.js"];
        if some_x { files.push("xdrive3d.js") }
        if some_r { files.extend(["swerve.js", "steer3d.js"]) }
        Ok(html! {
            section.es.gs.dline #drive aria-label="The whole drive line, running" {
                div.dt {
                    h2.h2 { "From the engine to the wheels" }
                    @if l.len() > 1 { div.modes role="group" aria-label="Which one runs" { @for (i, x) in l.iter().enumerate() { button.tip data-line=(i) aria-pressed=(i == 0) { (x.1) } } } }
                }
                canvas.ecv data-e="main" role="img" aria-label={ "Engine, gearbox, propshaft and rear axle of the " (full(l[0].0)) ", running. Drag to turn it" } {}
                div.foci role="group" aria-label="View" { @for (i, (k, t)) in views.enumerate() { button data-view=(k) aria-pressed=(i == 0) hidden[hide(k)] { (t) } } }
                div.deck {
                    div.lines {
                        (deck(Deck { top, at: 2000, views: &[], speed: "Engine speed" }))
                        (diff::modes_and(if some_r { &diff::STEER_MODES } else { &[] }, !first_r))
                        @if let Some(n) = drawn { span.mut data-drawn hidden[!first_r] { "Steering drawn " (n) " times larger" } }
                    }
                    div.dgear { @for (i, x) in scenes.iter().enumerate() { div.pick data-of=(i) hidden[i > 0] { (picker(&x["spec"]["gearbox"])) } } (now(&format!("Gear {}", start(&l[0].2.gears)))) (strip("press chain", &chain)) }
                }
            }
            (payload("drive", json!({ "lines": scenes }), &files))
        })
    }

    /// The drive line on the first page of a car: its models with one, the strongest first.
    fn car_line(&self, axles: &[Axle]) -> Result<Html> {
        let mut slugs: Vec<&str> = axles.iter().map(|a| a.slug.as_str()).collect();
        slugs.dedup();
        let mut all: Vec<(&Model, DriveLine)> = Vec::new();
        for k in slugs { if let Some(m) = self.d.models.iter().find(|m| m.slug == k) { all.extend(self.s.drives(self.c.id, k)?.into_iter().map(|x| (m, x))) } }
        if all.is_empty() { return Ok(html! {}) }
        // two with one name: say which gearbox, or which engine
        let l: Vec<(&Model, String, &DriveLine)> = all.iter().map(|(m, x)| {
            let more = if all.iter().filter(|a| a.0.name == m.name).count() < 2 { None } else if all.iter().filter(|a| a.0.slug == m.slug).count() > 1 { x.drive.variant.clone() } else { m.engine.clone() };
            (*m, more.map_or_else(|| m.name.clone(), |t| format!("{}, {t}", m.name)), x)
        }).collect();
        Ok(html! {
            (self.drive(&l)?)
            @for (i, (m, _, x)) in l.iter().enumerate() { div data-of=(i) hidden[i > 0] { (aside(&m.name, html! {
                p.said { (m.engine.as_deref().unwrap_or(&x.drive.engine)) ", " (x.gearbox) ", " (x.diff) ", " (tidy(x.drive.last)) " to 1" }
                a.solid href={ "/cars/" (self.c.slug) "/models/" (m.slug) } { "Open the " (m.name) }
            })) } }
        })
    }

    /// What the running drive line of one model is made of, and how true the picture is.
    fn drive_facts(&self, m: &Model, l: &[DriveLine]) -> Html {
        html! {
            @for (i, x) in l.iter().enumerate() { @let d = &x.drive; div data-of=(i) hidden[i > 0] { (aside("Drive line", html! {
                dl.dl {
                    div { dt { "Engine" } dd { a.lk href={ "/engines/" (d.engine) } { (m.engine.as_deref().unwrap_or(&d.engine)) } } }
                    div { dt { "Gearbox" } dd { a.lk href={ "/gearboxes/" (x.gearbox_key) } { (x.gearbox) } } }
                    div { dt { "Final drive" } dd { (tidy(d.last)) " to 1" @if let Some([a, b]) = d.teeth { ", " (a) " and " (b) " teeth" } } }
                    div { dt { "Differential" } dd { a.lk href={ "/diffs/" (x.diff_key) } { (x.diff) } @if let Some(p) = d.lock { ", locks up to " (tidy(p)) " percent" } } }
                    @if let Some(x) = &d.xdrive { div { dt { "Transfer box" } dd { (x["box"].as_str().unwrap_or("Not known")) @if let (Some(f), Some(r)) = (x["share"][0].as_i64(), x["share"][1].as_i64()) { ", normally " (f) " percent front and " (r) " percent rear" } } } }
                    @if let Some(x) = &d.rear_steer { div { dt { "Rear steering" } dd { (x["name"].as_str().unwrap_or("Yes")) @if let (Some(a), Some(v)) = (x["max"].as_f64(), x["from"].as_i64()) { ", up to " (tidy(a)) " degrees, from " (v) " km/h" } } } }
                    @if let Some(t) = &d.tyre { div { dt { "Tyres" } dd { @if let Some(f) = d.front_tyre.as_ref().filter(|f| *f != t) { (f) " front, " (t) " rear" } @else { (t) } } } }
                }
                p.mut.fine.under1 {
                    "Every part turns at its true speed against the others. " @if d.track.is_some() { "The wheelbase and the track are the real ones." } @else { "The wheelbase is the real one; we have no track for this car, so the wheels stand 1,500 mm apart." }
                    " Where the engine sits, the propshaft and the wheel pattern are drawn simply." @if d.tyre.is_none() { " We have no tyre size for this car, so the wheels are 650 mm tall, a usual size." } " " (d.doubts.join(" "))
                }
            })) @if d.xdrive.is_some() { (all_wheels(d, None)) } @if d.rear_steer.is_some() { (rear_wheels(d)) (swerve(d)) } } }
        }
    }

    fn engines(&self) -> Result<Html> {
        let (s, d) = (self.s, &self.d);
        let mut keys: Vec<&str> = Vec::new();
        for m in &d.models { if let Some(f) = &m.family && !keys.contains(&f.as_str()) { keys.push(f) } }
        let all = s.engine_cards()?;
        let n = keys.len();
        let lead = if n > 0 { format!("{} drove this car. Open one to see it run, with every part and every BMW that had it.", if n == 1 { "1 engine family".into() } else { format!("{n} engine families") }) } else {
            let mut l: Vec<&str> = Vec::new();
            for m in &d.models { let e = m.engine.as_deref().unwrap_or("electric motors"); if !l.contains(&e) { l.push(e) } }
            if l.is_empty() { "We are still collecting the engines of this car.".into() } else { format!("This car runs on {}.", l.join(", ")) }
        };
        Ok(html! {
            (title_block("Engines", Some(&lead)))
            @if n > 0 { (bare("Engine families", html! { div.egrid { @for k in keys { @if let Some(e) = all.iter().find(|e| e.key == k) {
                @let used: Vec<String> = d.models.iter().filter(|m| m.family.as_deref() == Some(k)).map(|m| m.name.clone()).collect();
                (lists::engine_card(s, e, &some_of(&used, 8)))
            } } } })) }
        })
    }

    fn gearboxes(&self, axles: &[Axle]) -> Result<Html> {
        let l = self.s.car_gearboxes(self.c.id)?;
        if l.is_empty() { return Ok(soon("Gearboxes", "the gearboxes")) }
        Ok(html! {
            (title_block("Gearboxes", Some("Every gearbox you could have in this car.")))
            (bare("Gearboxes", html! { div.egrid { @for g in &l {
                @let inner = html! {
                    span.shot.unit.cut[g.cutout] style="--c:#4a443c" { @match &g.image { Some(i) => (picture(self.s, i, &g.name, Fit::later(cars::CARD))), None => span.bc.faint { (g.gears.map(|n| n.to_string()).unwrap_or_default()) } } }
                    span.cap { span.nm { (g.name) } span.yr { (g.years.as_deref().unwrap_or("")) } @if let Some(k) = &g.code { span.cd { (k) } } @if let Some(m) = &g.models { span.nt { (m) } } }
                };
                @match &g.gearbox { Some(k) => a.ecard.card href={ "/gearboxes/" (k) } { (inner) }, None => div.ecard { (inner) } }
            } } }))
            (self.to_lines(axles))
            (self.to_diffs())
        })
    }

    /// The models of this car whose whole drive line runs.
    fn to_lines(&self, axles: &[Axle]) -> Html {
        let mut l: Vec<(String, String, Option<String>)> = axles.iter().map(|a| (format!("/cars/{}/models/{}", self.c.slug, a.slug), a.model.clone(), a.engine.clone())).collect();
        l.dedup();
        to_lines(&l)
    }

    fn to_diffs(&self) -> Html { html! { section.sec aria-label="Rear differential" { div.in.row1 { a.solid href={ "/cars/" (self.c.slug) "/differentials" } { "See the rear differential of this car" } } } } }

    /// The rear differentials of this car as far as we know them, the one that locks first, each with the models that had it.
    fn diff_kinds(&self) -> Result<Vec<(Diff, String)>> {
        let own = self.s.car_diffs(self.c.id)?;
        Ok(self.s.diffs()?.into_iter().rev().filter_map(|d| {
            let said = own.iter().filter(|x| x.0 == d.key).map(|(_, _, x)| [x.models.as_deref().map(capital), x.years.clone()].into_iter().flatten().collect::<Vec<_>>().join(", ")).collect::<Vec<_>>().join("; ");
            (!said.is_empty()).then_some((d, said))
        }).collect())
    }

    /// Which rear differential each model had, running on top.
    fn differentials(&self, kinds: &[(Diff, String)], axles: &[Axle], credits: &mut Vec<String>) -> Result<Html> {
        let (s, c, d) = (self.s, self.c, &self.d);
        let about = |t: &str| { let t = t.to_lowercase(); ["differential", "limited slip", "limited-slip", "final drive"].iter().any(|w| t.contains(w)) };
        let parts: Vec<ChassisPart> = s.chassis_parts(c.id)?.into_iter().filter(|p| p.id.contains("differential")).collect();
        // what the other pages of this car say about it
        let mut facts: Vec<Kv> = s.car_pairs(c.id, "chassis")?.into_iter().filter(|x| about(&x.k) || about(&x.v)).collect();
        facts.extend(s.special(c.id)?.into_iter().filter_map(|x| Some(Kv { k: x.name, v: x.what.filter(|w| about(w))? })));
        credits.extend(axles.iter().flat_map(|a| a.drive.sources.clone()).chain(kinds.iter().flat_map(|k| k.0.sources.clone())).chain(parts.iter().filter_map(|p| p.source.clone())));
        let mut thin: Vec<String> = Vec::new();
        for a in axles { for t in &a.drive.doubts { let t = format!("{}: {t}", a.model); if !thin.contains(&t) { thin.push(t) } } }
        let locks = kinds.iter().any(|k| k.0.key != "open");
        Ok(html! {
            @if kinds.is_empty() {
                (title_block("Differentials", Some("We have not yet found which rear differential this car had.")))
                section.sec.first0 aria-label="Every kind" { div.in.row1 { a.solid href="/diffs" { "See every kind of differential" } } }
            } @else {
                section.es.gs.dline #running aria-label="The rear differential, running" {
                    div.dt {
                        h1.h2 { "The rear differential" }
                        @if kinds.len() > 1 { div.modes role="group" aria-label="Kind of differential" { @for (i, (k, _)) in kinds.iter().enumerate() { button.tip data-line=(i) aria-pressed=(i == 0) { (diff::word(k)) } } } }
                    }
                    canvas.ecv data-e="main" role="img" aria-label={ "The rear differential of the " (c.big()) ", running, seen from behind. Drag to turn it" } {}
                    div.foci role="group" aria-label="View" { @for (i, (k, t)) in diff::VIEWS.into_iter().enumerate() { button data-view=(k) aria-pressed=(i == 0) { (t) } } }
                    div.deck {
                        div.lines {
                            (deck(Deck { top: 5000, at: 1200, views: &[], speed: "Propshaft speed" }))
                        }
                        div.dgear.dm { (diff::modes()) (now(diff::MODES[0].1)) (strip("press pull", &diff::bars(locks, false))) }
                    }
                }
                (section("Which model had which", html! { div.egrid { @for (k, note) in kinds { (lists::diff_card(s, k, note)) } } }))
            }
            @if !axles.is_empty() { (section("Final drive", html! { div.wide { table.mt {
                thead { tr { th scope="col" { "Model" } th scope="col" { "Gearbox" } th scope="col" { "Differential" } th scope="col" { "Final drive" } th scope="col" { "Teeth" } th scope="col" { "Locks up to" } } }
                tbody { @for a in axles { tr {
                    th scope="row" { a.lk href={ "/cars/" (c.slug) "/models/" (a.slug) } { (a.model) } @if let Some(e) = &a.engine { span.mut.below { (e) } } }
                    td { a.lk href={ "/gearboxes/" (a.gearbox_key) } { (a.gearbox) } }
                    td { (kinds.iter().find(|k| k.0.key == a.diff).map_or("", |k| k.0.name.as_str())) }
                    td.n { (tidy(a.drive.last)) " to 1" }
                    td.n { @if let Some([p, w]) = a.drive.teeth { (p) " and " (w) } @else { span.mut { "Not known" } } }
                    td.n { @if let Some(p) = a.drive.lock { (tidy(p)) " percent" } @else if a.diff == "open" { "Does not lock" } @else { span.mut { "Not known" } } }
                } } }
            } } p.mut.under1 { "The final drive says how often the propshaft turns for one turn of the wheels." } })) }
            @if let Some(a) = axles.iter().find(|a| a.drive.xdrive.is_some()) { (all_wheels(&a.drive, Some((&format!("/cars/{}/models/{}", c.slug, a.slug), &a.model)))) }
            (self.to_lines(axles))
            @for (i, p) in parts.iter().enumerate() { (self.chassis_part(p, i % 2 == 1, None)) }
            @if !facts.is_empty() { (aside(if kinds.is_empty() { "What we know so far" } else { "Good to know" }, kv(&facts))) }
            @if !thin.is_empty() { (aside("Where sources are thin", lines(&thin))) }
            @if d.models.is_empty() {} @else if !kinds.is_empty() { section.sec aria-label="Every kind" { div.in.row1 { a.solid href="/diffs" { "See every kind of differential" } a.ghost href={ "/cars/" (c.slug) "/gearboxes" } { "Gearboxes of this car" } } } }
            @if !kinds.is_empty() { (payload("diff", json!({ "lines": kinds.iter().map(|k| json!({ "spec": self.axle_spec(&k.0, axles) })).collect::<Vec<_>>() }), &["three.min.js", "drive3d.js", "diff3d.js"])) }
        })
    }

    /// The model of a differential, with the final drive, teeth and lock of this car where we know them.
    fn axle_spec(&self, d: &Diff, axles: &[Axle]) -> serde_json::Value {
        let mut spec = diff::spec(d);
        if let Some(a) = axles.iter().find(|a| a.diff == d.key) {
            spec["final"] = json!(a.drive.last);
            if let Some(m) = spec.as_object_mut() { m.remove("teeth"); }
            if let Some(t) = a.drive.teeth { spec["teeth"] = json!(t) }
            if let Some(p) = a.drive.lock { spec["lock"] = json!(p) }
        }
        spec
    }

    fn chassis(&self, credits: &mut Vec<String>) -> Result<Html> {
        let (s, id) = (self.s, self.c.id);
        let (facts, size, parts) = (s.car_pairs(id, "chassis")?, s.car_pairs(id, "size")?, s.chassis_parts(id)?.into_iter().filter(|p| !p.id.contains("differential")).collect::<Vec<_>>());
        if facts.is_empty() && size.is_empty() && parts.is_empty() { return Ok(soon("Chassis", "the chassis")) }
        credits.extend(parts.iter().filter_map(|p| p.source.clone()));
        let steers = s.car_drives(id)?.into_iter().find(|a| a.drive.rear_steer.is_some());
        let mut cols = Vec::new();
        if !facts.is_empty() { cols.push(("Chassis", kv(&facts))) }
        if !size.is_empty() { cols.push(("Size and weight", kv(&size))) }
        Ok(html! {
            (title_block("Chassis", Some("Suspension, steering, brakes and size.")))
            @if !cols.is_empty() { (bare("In short", duo(&cols))) }
            @for (i, p) in parts.iter().enumerate() { (self.chassis_part(p, i % 2 == 1, steers.as_ref().filter(|_| p.id == "four-wheel-steering"))) }
            (self.to_diffs())
        })
    }

    /// A part of the chassis: its picture, its figures, and what changed on it.
    fn chassis_part(&self, p: &ChassisPart, flip: bool, runs: Option<&Axle>) -> Html {
        let s = self.s;
        html! { section.sec aria-label=(p.name) { div.in {
                div.pairx.flip[flip] {
                    @if let Some(im) = &p.image { figure { span.ph2.cut[p.cutout] { (picture(s, im, p.caption.as_deref().unwrap_or(&p.name), Fit::later("(max-width: 820px) 92vw, 54vw"))) } @if let Some(t) = &p.caption { figcaption.mut { (t) } } } }
                    div.mid { h2.h2 { (p.name) } p.soft.story { (p.intro.as_deref().unwrap_or("")) } @if let Some(a) = runs { p.under1 { a.solid href={ "/cars/" (self.c.slug) "/models/" (a.slug) "#drive" } { "See it work on the " (a.model) } } } }
                }
                div.duo.under2 {
                    @if !p.facts.is_empty() { div { h3.h3.sub { "Figures" } (kv(&p.facts)) } }
                    @if !p.versions.is_empty() { div { h3.h3.sub { "What changed, and where" } ul.tl.stack { @for v in &p.versions { li { b { (v.name) } @if let Some(y) = &v.years { " " span.mut { (y) } } span.soft.below { (v.what) } } } } } }
                }
        } } }
    }

    fn paint_dots(&self, paints: &[Paint]) -> Html {
        html! { div.sw role="group" aria-label="Colour" { @for (i, p) in paints.iter().enumerate() {
            @let name = match &p.code { Some(k) => format!("{}, {k}", p.name), None => p.name.clone() };
            button.dot data-paint=(p.hex) data-name=(p.name) data-code=(p.code.as_deref().unwrap_or("")) aria-pressed=(i == 0) aria-label=(name) title=(name) style={ "background:" (p.hex) } {}
        } } }
    }
    fn paints(&self) -> Result<Vec<Paint>> {
        let l = self.s.paints(self.c.id)?;
        let p = |name: &str, hex: &str, code: &str| Paint { code: Some(code.into()), name: name.into(), hex: hex.into() };
        Ok(if l.is_empty() { vec![p("Alpine white", "#eceeec", "300"), p("Titanium silver", "#b9bdbd", "354"), p("Imola red", "#a30f16", "405"), p("Jet black", "#0d0e10", "668")] } else { l })
    }

    fn facelift(&self, credits: &mut Vec<String>) -> Result<Html> {
        let (s, id, f) = (self.s, self.c.id, &self.d.facelift);
        let (changes, pairs_, views) = (s.changes(id)?, s.pairs_before_after(id)?, s.views(id)?);
        // bodies and sides we have both from before and after
        let both: Vec<(&View, &View)> = views.iter().filter(|v| v.version == "pre").filter_map(|a| Some((a, views.iter().find(|b| b.version == "lci" && b.body == a.body && b.side == a.side)?))).collect();
        const ORDER: [&str; 5] = ["fq", "f", "s", "rq", "r"];
        let mut both = both;
        let mut shapes: Vec<&str> = Vec::new();
        for (a, _) in &both { if !shapes.contains(&a.body.as_str()) { shapes.push(&a.body) } }
        both.sort_by_key(|(a, _)| (shapes.iter().position(|b| *b == a.body), ORDER.iter().position(|k| *k == a.side)));
        credits.extend(both.iter().flat_map(|(a, b)| [a.source.clone(), b.source.clone()]).flatten());
        let shown = !both.is_empty() || !pairs_.is_empty();
        let lead = if !f.known && !shown { "We are still collecting the facelift of this car.".to_string() } else if changes.is_empty() && !shown { "We know of no facelift for this car.".into() } else {
            format!("{}{}", f.when.as_ref().map(|w| format!("{}. ", month(w))).unwrap_or("This car had no facelift, only small changes. ".into()), match (shown, &f.when) { (false, _) => "", (_, Some(_)) => "Drag across a photo to compare before and after.", _ => "Drag across a photo to compare the two cars." })
        };
        let paints = self.paints()?;
        let slider = |a: &str, b: &str, alt: [&str; 2], paint: bool| html! {
            div.cmp.paintable[paint] style=(if paint { format!("--pos:50%;aspect-ratio:2;--paint:{}", paints[0].hex) } else { format!("--pos:50%;aspect-ratio:{}", shape(s, a)) }) {
                (picture(s, b, alt[1], Fit { sizes: "(max-width: 1440px) 92vw, 1328px", now: false, class: "aft" }))
                (picture(s, a, alt[0], Fit { sizes: "(max-width: 1440px) 92vw, 1328px", now: false, class: "bef" }))
                input type="range" min="0" max="100" value="50" aria-label="Compare before and after"; span.cbar aria-hidden="true" {}
            }
        };
        Ok(html! {
            (title_block("Facelift", Some(lead.trim())))
            @if let Some((a, b)) = both.first() { (bare("Every side, before and after", html! {
                @if both.len() > 1 { div.sides.ctl #sides { @for body in &shapes { div.row1 role="group" aria-label=(body_name(body)) { span.mut { (body_name(body)) } @for (i, (a, b)) in both.iter().enumerate().filter(|(_, x)| x.0.body == *body) { button.chip aria-pressed=(i == 0) data-a=(src_for(s, &a.image, 1800)) data-b=(src_for(s, &b.image, 1800)) { (side_name(&a.side)) } } } } } }
                (slider(&a.image, &b.image, [&format!("{}, before the facelift", body_name(&a.body)), &format!("{}, after the facelift", body_name(&a.body))], true)) div.ccap { span { "Before the facelift" } span { "After the facelift" } }
                (self.paint_dots(&paints))
            })) }
            @for (i, p) in pairs_.iter().enumerate() { (block(Sec { title: &p.title, id: "", side: false, first: i == 0 && both.is_empty() }, html! { (slider(&p.image_before, &p.image_after, [&format!("{}: {}", p.title, p.before), &format!("{}: {}", p.title, p.after)], false)) div.ccap { span { (p.before) } span { (p.after) } } })) }
            @if !changes.is_empty() { (block(Sec { title: "What changed", id: "", side: true, first: !shown }, lines(&changes))) }
        })
    }

    fn configure(&self, credits: &mut Vec<String>) -> Result<Html> {
        let s = self.s;
        let views = s.views(self.c.id)?;
        if views.is_empty() {
            return Ok(html! { (self.stage(word(self.c), true)) (bare("Soon", html! { p.soft.said { "We are collecting photos of this car from every side, before and after the facelift. Then you can pick body, side and colour here." } })) })
        }
        credits.extend(views.iter().filter_map(|v| v.source.clone()));
        let paints = self.paints()?;
        let mut bodies: Vec<&str> = Vec::new();
        for v in &views { if !bodies.contains(&v.body.as_str()) { bodies.push(&v.body) } }
        let list: Vec<_> = views.iter().map(|v| json!({ "body": v.body, "version": v.version, "side": v.side, "src": src(s, &v.image, 0), "set": srcset(s, &v.image), "is": v.caption, "name": body_name(&v.body), "look": side_name(&v.side) })).collect();
        let v = views.iter().find(|v| v.side == "fq").unwrap_or(&views[0]);
        let p = &paints[0];
        Ok(html! {
            section.cfg aria-label="Your car" {
                h1.sr { "Configure the " (self.c.name) }
                div.stage2 #shot style={ "background:" (p.hex) } { (picture(s, &v.image, &body_name(&v.body), Fit { sizes: "(max-width: 820px) 134vw, min(100vw, 112vh)", now: true, class: "vimg" })) }
                p.cname #said aria-live="polite" { (body_name(&v.body)) ", " (p.name) }
            }
            (bare("Choices", html! { div.cgrid #choices {
                div.wide { h2.h3 { "Colour " span.mut #pname { (p.name) } } (self.paint_dots(&paints)) }
                div { h2.h3 { "Side" } div.row1 { @for k in ["fq", "f", "s", "rq", "r"] { button.chip data-side=(k) aria-pressed=(k == v.side) { (side_name(k)) } } } }
                div { h2.h3 { "Body" } div.row1 { @for b in &bodies { button.chip data-body=(b) aria-pressed=(*b == v.body) { (body_name(b)) } } } }
                @if views.iter().any(|v| v.version != views[0].version) { div { h2.h3 { "Version" } div.row1 { @for (k, t) in [("pre", "Before facelift"), ("lci", "After facelift")] { button.chip data-version=(k) aria-pressed=(k == v.version) { (t) } } } } }
            } }))
            (bare("Photo", html! { p.mut.fine { "Real photo: " span #is { (v.caption.as_deref().unwrap_or("")) } ". Only the paint is changed." } }))
            (data("views", &list))
        })
    }

    fn options(&self) -> Result<Html> {
        let s = self.s;
        let Some((cars, items, note)) = s.options(self.c.id)? else { return Ok(soon("Options", "the options and packages")) };
        // start with the car that has the longest list
        let count = |i: usize| items.iter().filter(|o| o.offers.iter().any(|x| x.0 == i)).count();
        let at = (0..cars.len()).rev().max_by_key(|&i| count(i)).unwrap_or(0);
        let mut groups: Vec<(&str, Vec<(usize, &Offer)>)> = Vec::new();
        for (i, o) in items.iter().enumerate() { if let Some(g) = &o.item.group { match groups.iter_mut().find(|x| x.0 == g) { Some(x) => x.1.push((i, o)), None => groups.push((g, vec![(i, o)])) } } }
        let packs: Vec<(usize, &Offer)> = items.iter().enumerate().filter(|(_, o)| o.item.group.is_none()).collect();
        let bodies: BTreeMap<usize, (&str, &str)> = { let mut m = BTreeMap::new(); for (i, c) in cars.iter().enumerate() { if !m.values().any(|v: &(&str, &str)| v.0 == c.body) { m.insert(i, (c.body.as_str(), c.body_name.as_str())); } } m };
        // the browser gets for every option: which cars, which of them as standard, and the prices
        let offers: Vec<_> = items.iter().map(|o| {
            let base = o.item.price;
            json!({ "fits": o.offers.iter().map(|x| x.0).collect::<Vec<_>>(), "std": o.offers.iter().filter(|x| x.1).map(|x| x.0).collect::<Vec<_>>(), "price": base, "note": o.item.price_note,
                "alt": o.offers.iter().filter(|x| x.2.is_some() && x.2 != base).map(|x| (x.0.to_string(), json!(x.2))).collect::<serde_json::Map<_, _>>() })
        }).collect();
        let has = |o: &Offer| o.offers.iter().find(|x| x.0 == at).copied();
        let words = |o: &OptionItem| format!("{} {} {} {}", o.code.as_deref().unwrap_or(""), o.name, o.what.as_deref().unwrap_or(""), o.contains.join(" ")).to_lowercase();
        let small = |o: &OptionItem| [o.years.clone(), o.needs.clone()].into_iter().flatten().collect::<Vec<_>>().join(". ");
        let buy = |o: &Offer| html! { @let h = has(o); span.std hidden[!h.is_some_and(|x| x.1)] { "Standard" } button.add aria-pressed="false" aria-label={ "Add " (o.item.name) } hidden[h.is_some_and(|x| x.1)] { "Add" } };
        let cost = |o: &Offer| html! { span.pr { @if let Some(x) = has(o) { @if !x.1 { (o.item.price_note.clone().unwrap_or_else(|| price(x.2))) } } } };
        Ok(html! {
            section.vt aria-label="Options" { div.in {
                h1.oh { "Options" }
                p.soft.lead { (items.len() - packs.len()) " options" @if !packs.is_empty() { " and " (plural(packs.len(), "package")) } ", with BMW’s own codes. Pick a car and the list shows only what fits it." }
                div.row1.pickbody role="group" aria-label="Body" { @for (b, n) in bodies.values() { button.chip data-obody=(b) aria-pressed=(*b == cars[at].body) { (n) } } }
                div.row1.pickmodel role="group" aria-label="Model" { @for (i, c) in cars.iter().enumerate() { button.chip data-ocar=(i) data-b=(c.body) data-m=(c.model) aria-pressed=(i == at) hidden[c.body != cars[at].body] { (c.model) } } }
            } }
            section.olist #olist aria-label="List of options" { div.in {
                div.ojump { @for (i, g) in groups.iter().enumerate() { a.tip href={ "#g-" (i) } data-late="" { (g.0) } } @if !packs.is_empty() { a.tip href="#g-packages" data-late="" { "Packages" } } input.ofind type="search" placeholder="Find an option or code" aria-label="Find an option or code" autocomplete="off"; }
                p.none hidden { "Nothing fits." }
                @for (i, (g, l)) in groups.iter().enumerate() { section.og id={ "g-" (i) } aria-label=(g) {
                    div.side { h2.h2 { (g) } p.mut.count {} }
                    div {
                        div.oc { @for (n, o) in l.iter().filter(|x| x.1.item.image.is_some()) { @let it = &o.item; div.opt data-i=(n) data-w=(words(it)) hidden[has(o).is_none()] {
                            span class={ "pic " (it.shape.as_deref().unwrap_or("")) } { (picture(s, it.image.as_deref().unwrap_or(""), &it.name, Fit::later(cars::CARD))) }
                            div.line { span.nm2 { (it.name) } span.mut { (it.code.as_deref().unwrap_or("")) } }
                            p { (it.what.as_deref().unwrap_or("")) } @if !small(it).is_empty() { span.mut.tiny { (small(it)) } }
                            div.line.end { (cost(o)) (buy(o)) }
                        } } }
                        @for (n, o) in l.iter().filter(|x| x.1.item.image.is_none()) { @let it = &o.item; div.or.opt data-i=(n) data-w=(words(it)) hidden[has(o).is_none()] {
                            span.cd { (it.code.as_deref().unwrap_or("")) }
                            div { span.nm2 { (it.name) } p { (it.what.as_deref().unwrap_or("")) } @if !small(it).is_empty() { span.mut.tiny { (small(it)) } } }
                            (cost(o)) span.act { (buy(o)) }
                        } }
                    }
                } }
                @if !packs.is_empty() { section.packs #g-packages aria-label="Packages" { h2.h2 { "Packages" } ul.pk { @for (n, o) in &packs { @let it = &o.item; li.opt data-i=(n) data-w=(words(it)) hidden[has(o).is_none()] {
                    div.line { span.h3 { (it.name) } span.mut { (it.code.as_deref().unwrap_or("")) } }
                    ul { @for x in &it.contains { li { (x) } } } @if !small(it).is_empty() { span.mut.tiny { (small(it)) } }
                    div.line.end { (cost(o)) (buy(o)) }
                } } } } }
                p.mut.fine.last { (note) }
            } }
            div.bar #mybar role="status" hidden { div.in { b #carname {} span.soft #sum {} span.right { button.add #mine aria-pressed="false" { "My list" } button.add #clear { "Clear" } } } }
            (data("offers", &offers))
        })
    }

    fn interior(&self, credits: &mut Vec<String>) -> Result<Html> {
        let s = self.s;
        let l = s.interior(self.c.id)?;
        if l.is_empty() { return Ok(soon("Interior", "the seats, steering wheels, upholstery and trim")) }
        credits.extend(l.iter().filter_map(|x| x.source.clone()));
        let whole: Vec<(&Inside, &str)> = l.iter().filter(|x| x.kind == "dash").filter_map(|x| Some((x, x.image.as_deref()?))).collect();
        let one = |x: &Inside| html! { div {
            @match &x.image {
                Some(i) => { @let thin = shape(s, i) > 6.0; span.pic3.thin[thin] style=[x.hex.as_ref().filter(|_| thin).map(|h| format!("background:{h}"))] { (picture(s, i, &x.name, Fit::later(cars::CARD))) } },
                None => span.pic3.flat style={ "background:" (x.hex.as_deref().unwrap_or("#12171a")) } { span { "No photo yet" } },
            }
            div.line { span.nm2 { (x.name) } span.mut { (x.code.as_deref().unwrap_or("")) } }
            @if let Some(w) = &x.what { p { (w) } }
            @let sub = [&x.models, &x.years].into_iter().flatten().filter(|t| *t != "all").cloned().collect::<Vec<_>>().join(", ");
            @if !sub.is_empty() { span.mut.tiny { (capital(&sub)) } }
        } };
        Ok(html! {
            (title_block("Interior", Some("Seats, steering wheels, upholstery and trim you could order.")))
            @if let Some((x, i)) = whole.first() { (bare("Whole interiors", html! {
                div.ihero #ihero { (picture(s, i, &x.name, Fit { sizes: "(max-width: 1440px) 92vw, 1328px", now: true, class: "vimg" })) }
                div.ith role="group" aria-label="Interior" { @for (n, (x, i)) in whole.iter().enumerate() { button aria-pressed=(n == 0) data-src=(src(s, i, 0)) data-set=(srcset(s, i)) { (picture(s, i, "", Fit::later("168px"))) span { (x.name) } } } }
            })) }
            @for (k, t) in [("seats", "Seats"), ("wheels", "Steering wheels"), ("upholstery", "Upholstery"), ("trims", "Trim")] {
                @let (with, without): (Vec<&Inside>, Vec<&Inside>) = l.iter().filter(|x| x.kind == k).partition(|x| x.image.is_some());
                @if !with.is_empty() || !without.is_empty() { (section(t, html! { div.oc.ic { @for x in with.into_iter().chain(without) { (one(x)) } } })) }
            }
        })
    }

    fn timeline(&self) -> Result<Html> {
        let l = self.s.events(self.c.id)?;
        if l.is_empty() { return Ok(soon("Timeline", "the timeline")) }
        Ok(html! {
            (title_block("Timeline", Some(&format!("{}.", years(self.c.from, self.c.to)))))
            (bare("Timeline", html! { @for t in &l { div.first { b { (t.when.chars().take(4).collect::<String>()) } p { (t.what) @if t.when.len() > 4 { span { (month(&t.when)) } } } } } }))
        })
    }
}

fn engine_link(m: &Model) -> Html {
    let name = m.engine.as_deref().unwrap_or(if m.fuel == "Electric" { "Electric motor" } else { "Not known" });
    html! { @match &m.family { Some(f) => a.lk href={ "/engines/" (f) } { (name) }, None => (name) } }
}

/// Is this model named in the text, as a whole word?
fn names(text: &str, model: &str) -> bool {
    text.match_indices(model).any(|(i, m)| !text[..i].chars().next_back().is_some_and(char::is_alphanumeric) && !text[i + m.len()..].chars().next().is_some_and(char::is_alphanumeric))
}

fn price(p: Option<[i64; 2]>) -> String {
    match p { None => String::new(), Some([_, 0]) => "No charge".into(), Some([a, b]) if a == b => format!("€{}", thousands(a)), Some([0, b]) => format!("€0 to {}", thousands(b)), Some([a, b]) => format!("€{} to {}", thousands(a), thousands(b)) }
}

pub fn side_name(k: &str) -> &'static str { match k { "f" => "Front", "s" => "Side", "rq" => "Rear three-quarter", "r" => "Rear", _ => "Front three-quarter" } }
pub fn body_name(k: &str) -> String {
    match k {
        "coupe" => "Coupé", "m" => "M3", "mconvertible" => "M3 Convertible", "csl" => "M3 CSL", "csi" => "850CSi", "gt" => "Gran Turismo", "hatch3" => "Three-door", "hatch5" => "Five-door", "suv" => "SUV", "long" => "Long wheelbase", "gc" => "Gran Coupé",
        _ => return capital(k),
    }.into()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_model_is_a_whole_word() {
        assert!(names("330i and 330Ci", "330i"));
        assert!(!names("330iA", "330i"));
        assert!(!names("M3 CSL", "M"));
    }
    #[test]
    fn prices() {
        assert_eq!(price(Some([0, 0])), "No charge");
        assert_eq!(price(Some([1200, 1200])), "€1,200");
        assert_eq!(price(Some([0, 300])), "€0 to 300");
        assert_eq!(price(Some([500, 800])), "€500 to 800");
        assert_eq!(price(None), "");
    }
}
