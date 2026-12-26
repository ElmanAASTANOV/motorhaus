//! The stage on which a gearbox, a differential or a whole drive line runs, and its controls.
use super::*;
use serde_json::{Value, json};

/// The gears of a running gearbox: reverse, neutral, then 1 and up.
pub fn gears(spec: &Value) -> Vec<String> {
    let mut l: Vec<String> = spec["ratios"].as_object().map(|r| r.keys().filter(|k| *k != "R").cloned().collect()).unwrap_or_default();
    l.sort_by_key(|g| g.parse::<i64>().unwrap_or(0));
    ["R", "N"].into_iter().map(str::to_string).chain(l).collect()
}
/// The gear a scene starts in: third, where the picture is at its clearest.
pub fn start(spec: &Value) -> &'static str { if spec["ratios"].get("3").is_some() { "3" } else { "1" } }

/// The lever's pattern for a manual gearbox, a row of buttons for the others.
pub fn picker(spec: &Value) -> Html {
    let name = |g: &str| match g { "R" => "Reverse".to_string(), "N" => "Neutral".into(), g => format!("Gear {g}") };
    let on = start(spec);
    let button = |g: &str| html! { button data-gear=(g) aria-pressed=(g == on) aria-label=(name(g)) { (g) } };
    let Some(gate) = spec["gate"].as_array().filter(|g| !g.is_empty()) else { return html! { div.gears role="group" aria-label="Gear" { @for g in gears(spec) { (button(&g)) } } } };
    let cols: Vec<[&str; 2]> = gate.iter().map(|c| [0, 1].map(|i| c[i].as_str().unwrap_or(""))).collect();
    let n = cols.len();
    let x = |i: usize| (i as f64 + 0.5) / n as f64 * 100.0;
    html! { div.gate role="group" aria-label="Gear, in the pattern of the lever" style=(format!("--n:{n}")) {
        svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" { path d=(format!("M{} 50H{}{}", x(0), x(n - 1), cols.iter().enumerate().map(|(i, c)| format!("M{0} {1}V{2}", x(i), if c[0].is_empty() { 50 } else { 20 }, if c[1].is_empty() { 50 } else { 80 })).collect::<String>())) {} }
        i.knob aria-hidden="true" {}
        @for r in 0..2 { @for (i, c) in cols.iter().enumerate() { @if !c[r].is_empty() { button data-gear=(c[r]) data-x=(format!("{:.2}", x(i))) data-y=(if r == 0 { 20 } else { 80 }) aria-pressed=(c[r] == on) aria-label=(name(c[r])) style=(format!("grid-area:{}/{}", r * 2 + 1, i + 1)) { (c[r]) } } } }
        button.n data-gear="N" data-x="50" data-y="50" aria-pressed="false" aria-label="Neutral" { "N" }
    } }
}

pub struct Deck<'a> { pub top: i64, pub at: i64, pub views: &'a [(&'a str, &'a str)], pub speed: &'a str }
/// Run and stop, the speed, how much the picture is slowed down, and where to look from.
pub fn deck(d: Deck) -> Html {
    html! { div.drow {
        button.solid #run { "Stop" }
        label.rev { b #rpm { (thousands(d.at)) } span { "rpm" } input type="range" min="500" max=(d.top) step="100" value=(d.at) aria-label=(d.speed); }
        span.mut { "Slowed down " span #slow { "60" } " times" }
        @if !d.views.is_empty() { div.vs role="group" aria-label="View" { @for (i, (k, t)) in d.views.iter().enumerate() { button.tip data-view=(k) aria-pressed=(i == 0) { (t) } } } }
    } }
}

/// One bar for each thing the scene reports: its key, a short mark, what it is.
pub fn strip(class: &str, rows: &[(String, String, String)]) -> Html {
    html! { div class={ "strip " (class) } aria-hidden="true" { @for (k, mark, name) in rows { div data-c=(k) { i { u {} } @if !mark.is_empty() { b { (mark) } } span { (name) } } } } }
}

/// The words next to the running picture; the script fills them in while it runs.
pub fn now(title: &str) -> Html { html! { div.nowx { p.now #now { (title) } p.soft #nowx {} } } }

/// The parts of a gearbox or a differential, with the picture that lights up the one you read about.
pub fn inside(parts: &[(LitPart, Vec<Kv>)], alt: &str) -> Html {
    html! { section.sec #inside aria-label="Inside" { div.in {
        h2.h2.gap { "Inside" }
        div.xp {
            div.xst { canvas.ecv data-e="part" role="img" aria-label=(alt) {} }
            div #parts { @for (p, facts) in parts { article.pt data-shows=(p.focus) {
                h3 { button { (p.name) } }
                @if let Some(m) = &p.material { p.mat { (m) } } @if let Some(t) = &p.text { p.tx { (t) } }
                @if !facts.is_empty() { (kv(facts)) }
            } } }
        }
    } } }
}

/// What the script needs: the kind of page, the scene and the files to load for it.
pub fn payload(kind: &str, scene: Value, files: &[&str]) -> Html {
    data("scene", &json!({ "kind": kind, "scene": scene, "files": files.iter().map(|f| assets::url(f)).collect::<Vec<_>>() }))
}

/// How a car drives all four wheels, with a link to one that runs, or with buttons that show its parts in the picture above.
pub fn all_wheels(d: &Drive, href: Option<(&str, &str)>) -> Html {
    block(Sec { title: "xDrive: all four wheels", id: "xdrive", side: true, first: false }, html! {
        (lines(&d.how))
        div.duo.under2 { @for p in &d.parts { div { h3.h3.sub { (p.name) } p.soft { (p.text.as_deref().unwrap_or("")) } @if href.is_none() { button.ghost data-look=(p.focus) { "Show it" } } } } }
        @if let Some((to, name)) = href { div.row1.under2 { a.solid href={ (to) "#drive" } { "See the " (name) " run" } } }
    })
}

/// How the rear wheels steer, with buttons that show the parts in the picture above.
pub fn rear_wheels(d: &Drive) -> Html {
    block(Sec { title: "Rear wheel steering", id: "rear-steering", side: true, first: false }, html! {
        (lines(&d.how))
        div.duo.under2 { @for p in &d.parts { div { h3.h3.sub { (p.name) } p.soft { (p.text.as_deref().unwrap_or("")) } button.ghost data-look=(p.focus) { "Show it" } } } }
    })
}
/// The same swerve twice, with and without rear steering, worked out in the browser.
pub fn swerve(d: &Drive) -> Html {
    let Some(x) = &d.rear_steer else { return html! {} };
    let car = json!({ "steer": x, "kg": x["kg"].as_f64().unwrap_or(1700.0) + 75.0, "wheelbase": d.wheelbase, "length": x["length"], "width": x["width"], "nose": x["nose"] });
    let swing = |k: &str, t: &str, c: &str| html! { div { h3.h3.sub { i.dot style=(format!("--c:{c}")) {} (t) } p.said { "The tail swings out by up to " b data-s=(k) { "0" } " degrees." } } };
    html! {
        section.sec.swv #swerve aria-label="The same swerve, with and without rear steering" { div.in {
            h2.h2.gap { "The same swerve, with and without" }
            p.soft.story { "A car stands in the road. Both drivers pull the steering wheel to the left and back in exactly the same way." }
            div.sw2.under1 { (swing("with", "With rear steering", "#6fb7ff")) (swing("without", "Without", "#ff7a4a")) }
            canvas.swc role="img" aria-label="Two cars from above in the same swerve. The one with rear steering changes lane and runs straight, the other one swings its tail out" data-swerve=(car.to_string()) {}
            label.rev { b data-s="v" { "120" } span { "km/h" } input type="range" min="40" max="200" step="10" value="120" aria-label="Speed of both cars"; }
            p.mut.fine.under1 { "We worked this out ourselves, after a comparison in the E31 wiki that uses BMW’s data: a simple car with usual values for its tyres. A real car will differ. The small wheels turn 3 times farther here than they would." }
        } }
        script src=(assets::url("swerve.js")) defer {}
    }
}

/// Links to the models whose whole drive line runs: address of the model, name, engine. The engine is named only where two share a name.
pub fn to_lines(l: &[(String, String, Option<String>)]) -> Html {
    if l.is_empty() { return html! {} }
    section("See the whole drive line run", html! {
        p.said { "Engine, gearbox, propshaft and rear axle, turning as one." }
        div.row1 { @for (href, name, engine) in l { a.tip href={ (href) "#drive" } { (name) @if l.iter().filter(|x| x.1 == *name).count() > 1 { @if let Some(e) = engine { ", " (e) } } } } }
    })
}

/// `275/35 R18` is a wheel of 650 mm.
pub fn tyre_mm(t: &str) -> Option<f64> { tyre(t).map(|[wide, tall, rim]| rim * 25.4 + wide * tall / 50.0) }
/// Width in mm, height in percent of it, rim in inches.
pub fn tyre(t: &str) -> Option<[f64; 3]> {
    let (wide, rest) = t.split_once('/')?;
    let (tall, rim) = rest.split_once('R')?;
    let n = |s: &str| s.trim().parse::<f64>().ok();
    Some([n(wide)?, n(tall)?, n(rim)?])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_tyre_has_a_size() {
        assert_eq!(tyre_mm("275/35 R18").map(|d| d.round()), Some(650.0));
        assert_eq!(tyre_mm("unknown"), None);
    }
    #[test]
    fn gears_stand_in_order() {
        let s = json!({"ratios": {"1": 4.7, "10": 0.6, "2": 3.1, "R": 3.3}});
        assert_eq!(gears(&s), ["R", "N", "1", "2", "10"]);
        assert_eq!(start(&s), "1");
    }
}
