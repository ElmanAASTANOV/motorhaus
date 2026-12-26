//! One kind of rear differential, running, with the two wheels it drives.
use super::{run::*, *};
use serde_json::json;

pub const MODES: [(&str, &str); 3] = [("straight", "Straight on"), ("corner", "In a bend"), ("ice", "One wheel on ice")];

/// The word on the stage.
pub fn word(d: &Diff) -> &str { match d.key.as_str() { "open" => "Open", "plates" => "Plates", "viscous" => "Viscous", "variable-m" => "Variable M", "active-m" => "Active M", "dpc" => "DPC", _ => &d.name } }

pub const VIEWS: [(&str, &str); 4] = [("all", "Whole unit"), ("front", "From behind"), ("side", "Side"), ("one", "Close up")];

/// The groups of the list: how a differential comes to lock.
pub const KINDS: [&str; 3] = ["Open", "Locks by itself", "Worked by a motor"];
pub fn kind(d: &Diff) -> &'static str { match d.key.as_str() { "open" => KINDS[0], "active-m" | "dpc" => KINDS[2], _ => KINDS[1] } }

/// What the 3D side needs to build it.
pub fn spec(d: &Diff) -> serde_json::Value { d.model.clone().unwrap_or_else(|| json!({ "kind": "diff", "type": d.key, "final": 3.15 })) }

/// The bars under the running differential: how much each wheel gets, and the lock.
pub fn bars(lock: bool, sides: bool) -> Vec<(String, String, String)> {
    let mut l = vec![("tL".to_string(), "0".to_string(), "rpm, left wheel".to_string()), ("tR".into(), "0".into(), "rpm, right wheel".into())];
    if lock { l.push(("lock".into(), String::new(), if sides { "How hard the side units work" } else { "How hard it locks" }.into())) }
    l
}

/// What a car with rear steering can show as well.
pub const STEER_MODES: [(&str, &str); 2] = [("swerve", "Sudden swerve"), ("fault", "Power fails")];

pub fn modes() -> Html { modes_and(&[], false) }
/// `more` stands behind the usual ones; `hide` keeps it out of sight until a line that has it runs.
pub fn modes_and(more: &[(&str, &str)], hide: bool) -> Html { html! { div.modes role="group" aria-label="What the car does" { @for (i, (k, t)) in MODES.iter().enumerate() { button.tip data-mode=(k) aria-pressed=(i == 0) { (t) } } @for (k, t) in more { button.tip data-mode=(k) aria-pressed="false" hidden[hide] { (t) } } } } }

pub fn page(s: &Store, d: &Diff) -> Result<Html> {
    let spec = spec(d);
    let parts: Vec<(LitPart, Vec<Kv>)> = d.parts.iter().map(|p| (p.clone(), Vec::new())).collect();
    let mut foci: Vec<(&str, &str)> = Vec::new();
    for p in &d.parts { if !foci.iter().any(|f| f.0 == p.focus) { foci.push((&p.focus, &p.name)) } }
    let cars: Vec<(&Card, String)> = d.cars.iter().filter_map(|x| Some((s.card(&x.car)?, [x.models.clone(), x.ratio.map(|r| format!("final drive {}", tidy(r)))].into_iter().flatten().collect::<Vec<_>>().join(", ")))).collect();
    let known: Vec<(&str, &str)> = [("cars", "Cars", !cars.is_empty()), ("inside", "Inside", !parts.is_empty()), ("how", "How it works", !d.how.is_empty()), ("figures", "Figures", !d.specs.is_empty())].into_iter().filter(|x| x.2).map(|x| (x.0, x.1)).collect();
    let bars = bars(d.key != "open", d.key == "dpc");
    let body = html! {
        main {
            section.es.gs aria-label={ (d.name) " running" } {
                h1.code style=(format!("--fit:{:.2}cqw;font-size:min(var(--fit),42cqh)", word_size(word(d)) * 0.9)) { (word(d)) }
                canvas.ecv data-e="main" role="img" aria-label={ (d.name) " running, seen from behind through its housing. Drag to turn it" } {}
                (top("Differentials"))
                div.foci role="group" aria-label="Show one part" { @for (k, t) in &foci { button data-focus=(k) aria-pressed="false" { (t) } } }
                div.deck {
                    (deck(Deck { top: 5000, at: 1200, views: &VIEWS, speed: "Propshaft speed" }))
                    div.dgear.dm { (modes()) (now(MODES[0].1)) (strip("press pull", &bars)) }
                }
            }
            nav.cnav aria-label="On this page" { a.cn0 href="#short" data-late="" { (word(d)) } @for (k, t) in &known { a.cn href={ "#" (k) } data-late="" { (t) } } }
            section.short #short aria-label="In short" { div.in {
                div.say1 { p.name { (d.name) } @if let Some(y) = &d.years { p.mut { (capital(y)) } } p.soft.story { (d.story.as_deref().unwrap_or("")) } @if let Some(b) = &d.built { p.mut.fine { (b) } } }
                (figures(&[("Final drive", spec["final"].as_f64().map(tidy), "to 1"), ("Cars", (!cars.is_empty()).then(|| cars.len().to_string()), "")]))
            } }
            @if !cars.is_empty() { (block(Sec { title: "Cars that had it", id: "cars", side: false, first: false }, html! { div.egrid { @for (c, models) in &cars { (card(s, c, 1.5, cars::CARD, models)) } } })) }
            @if !parts.is_empty() { (inside(&parts, "The part you read about, lit up in the running differential")) }
            @if !d.how.is_empty() { (block(Sec { title: "How it works", id: "how", side: true, first: false }, lines(&d.how))) }
            @if !d.specs.is_empty() { (block(Sec { title: "Figures", id: "figures", side: true, first: false }, pairs(d.specs.iter().map(|x| (&x.0, &x.1))))) }
            @if !d.known_for.is_empty() { (aside("Good to know", lines(&d.known_for))) }
        }
        (foot("Where sources differ or are thin", &d.doubts, html! { "Sources: " (hosts(d.sources.iter().map(String::as_str))) ". " a.lk href="/diffs" { "See every differential" } }))
        (payload("diff", json!({ "spec": spec }), &["three.min.js", "drive3d.js", "diff3d.js"]))
    };
    Ok(layout(s, Head { title: &d.name, about: d.story.as_deref().unwrap_or(""), scripts: &["gearbox.js"], ..Default::default() }, body))
}
