//! Every engine, every gearbox and every rim.
use super::*;
use crate::store::EngineCard;
use serde_json::json;

const KINDS: [(&str, &str); 8] = [("Six", "Six cylinders"), ("Four", "Four cylinders"), ("V8", "V8"), ("V12", "V12"), ("V10", "V10"), ("Three", "Three cylinders"), ("Electric", "Electric"), ("One and two", "One and two")];

pub fn engine_card(s: &Store, e: &EngineCard, note: &str) -> Html {
    let turbos = turbo::many(&e.turbos);
    let words = format!("{} {} {} {turbos} {}", e.key, e.layout, e.fuel, e.cars.join(" ")).to_lowercase();
    let size = 128.0 / e.key.split(' ').next().unwrap_or("").chars().count().max(3) as f64;
    html! {
        a.ecard.card href={ "/engines/" (e.key) } data-kind={ (e.kind) "|" (e.fuel) @if e.m { "|M" } } data-w=(words) {
            span.shot.unit.cut[e.cutout] style="--c:#3a4a56" {
                @match &e.image { Some(i) => (picture(s, i, &e.caption, Fit::later(cars::CARD))), None => span.bc.faint style=(format!("font-size:min(34cqh,{size:.1}cqw)")) { (e.key.split(' ').next().unwrap_or("")) } }
            }
            span.cap { span.nm { (e.key) } span.yr { (e.years) } span.cd { (e.layout) @if !e.turbos.is_empty() { ", " (turbos) } @else if e.turbo { ", turbo" } @if e.fuel != "Petrol" && e.fuel != "Electric" { ", " (e.fuel.to_lowercase()) } } @if let Some(k) = range(e.kw) { span.nt { (k) " kW" } } span.nt.mut { (note) } }
        }
    }
}

/// The bar that stays on top of a long list: kinds to press and a field to type in.
fn bar(inner: Html, hint: &str, label: &str) -> Html { html! { div.fbar { div.in { (inner) input.ofind type="search" placeholder=(hint) aria-label=(label) autocomplete="off"; } } } }

fn opening(title: &str, lead: &str) -> Html { html! { section.vt.wide1 aria-label=(title) { div.in { h1.huge { (title) } p.soft.lead { (lead) } } } } }

pub fn engines(s: &Store) -> Result<Html> {
    let l = s.engine_cards()?;
    let body = html! {
        (top("Engines"))
        main #list data-one="engine family" data-many="engine families" {
            (opening("Engines", &format!("{} engine families, from the first small fours to today’s electric motors. Open one to see it run.", l.len())))
            (bar(html! {
                button.tip data-kind="" aria-pressed="true" { "All" }
                @for (k, t) in KINDS { @if l.iter().any(|e| e.kind == k) { button.tip data-kind=(k) aria-pressed="false" { (t) } } }
                button.tip data-kind="M" aria-pressed="false" { "M engines" } button.tip data-kind="Diesel" aria-pressed="false" { "Diesel" }
            }, "Code or car, like S54", "Find an engine"))
            section.listed aria-label="Engine families" { div.in { p.mut.count aria-live="polite" { (l.len()) " engine families" } div.egrid { @for e in &l { (engine_card(s, e, &some_of(&e.cars, 7))) } } } }
        }
        (foot("", &[], html! { "Engine families from Wikipedia. Each engine’s own page names its sources. " }))
    };
    Ok(layout(s, Head { title: "BMW engines", about: "Every BMW engine family, running.", scripts: &["lists.js"], ..Default::default() }, body))
}

pub fn gearboxes(s: &Store) -> Result<Html> {
    let l = s.gearbox_cards()?;
    let mut kinds: Vec<&str> = Vec::new();
    for g in &l { if !kinds.contains(&g.kind.as_str()) { kinds.push(&g.kind) } }
    let body = html! {
        (top("Gearboxes"))
        main #list data-one="gearbox family" data-many="gearbox families" {
            (opening("Gearboxes", &format!("{} gearbox families. Open one to see it run and change gear.", l.len())))
            (bar(html! { button.tip data-kind="" aria-pressed="true" { "All" } @for k in &kinds { button.tip data-kind=(k) aria-pressed="false" { (capital(k)) } } }, "Code, like 8HP", "Find a gearbox"))
            section.listed aria-label="Gearbox families" { div.in { p.mut.count aria-live="polite" { (l.len()) " gearbox families" } div.egrid { @for g in &l {
                a.ecard.card href={ "/gearboxes/" (g.key) } data-kind=(g.kind) data-w={ (g.code.to_lowercase()) " " (g.maker.to_lowercase()) " " (g.kind.to_lowercase()) } {
                    span.shot.unit.cut style="--c:#4a443c" { @match &g.image { Some(i) => (picture(s, i, &g.code, Fit::later(cars::CARD))), None => span.bc.faint { (g.gears.map(|n| n.to_string()).unwrap_or_default()) } } }
                    span.cap { span.nm { (g.code) } span.yr { (g.years) } span.cd { (g.maker) @if let Some(n) = g.gears { ", " (n) " gears" } } span.nt.mut { (plural(g.cars, "car")) } }
                }
            } } } }
        }
    };
    Ok(layout(s, Head { title: "BMW gearboxes", about: "Every BMW gearbox family, running.", scripts: &["lists.js"], ..Default::default() }, body))
}

/// Every kind of rear differential.
pub fn diffs(s: &Store) -> Result<Html> {
    let l = s.diffs()?;
    let runs = s.all_drives()?;
    let lines: Vec<_> = runs.iter().filter_map(|x| { let c = s.card(&x.car)?; Some((format!("/cars/{}/models/{}", x.car, x.slug), if x.model.contains(c.big()) { x.model.clone() } else { format!("{} {}", c.big(), x.model) }, x.engine.clone())) }).collect();
    let cars = |d: &Diff| d.cars.iter().filter_map(|c| s.card(&c.car)).map(|c| c.big().to_string()).collect::<Vec<_>>();
    let body = html! {
        (top("Differentials"))
        main #list data-one="kind of differential" data-many="kinds of differential" {
            (opening("Differentials", &format!("{} kinds of rear differential. Open one to see how it shares the drive in a bend and on ice.", l.len())))
            (bar(html! { button.tip data-kind="" aria-pressed="true" { "All" } @for k in diff::KINDS { button.tip data-kind=(k) aria-pressed="false" { (k) } } }, "Name or car, like E46", "Find a differential"))
            section.listed aria-label="Kinds of differential" { div.in { p.mut.count aria-live="polite" { (l.len()) " kinds of differential" } div.egrid { @for d in &l { (diff_card(s, d, &some_of(&cars(d), 7))) } } } }
            @if let Some((x, d)) = runs.iter().find_map(|x| Some((x, x.all_wheels.as_ref()?))) { (run::all_wheels(d, Some((&format!("/cars/{}/models/{}", x.car, x.slug), &format!("{} {}", x.car, x.model))))) }
            (run::to_lines(&lines))
        }
        (foot("", &[], html! { "Each differential’s own page names its sources." }))
    };
    Ok(layout(s, Head { title: "BMW rear differentials", about: "Every kind of BMW rear differential, running.", scripts: &["lists.js"], ..Default::default() }, body))
}
pub fn diff_card(s: &Store, d: &Diff, note: &str) -> Html {
    let (word, image) = (diff::word(d), format!("diff/{}", d.key));
    let known = s.images.contains_key(&image);
    let words = format!("{} {} {}", d.name, word, d.cars.iter().map(|c| format!("{} {}", c.car, c.models.as_deref().unwrap_or(""))).collect::<Vec<_>>().join(" ")).to_lowercase();
    html! { a.ecard.card href={ "/diffs/" (d.key) } data-kind=(diff::kind(d)) data-w=(words) {
        span.shot.unit.cut[known] style="--c:#3f4a44" { @if known { (picture(s, &image, &d.name, Fit::later(cars::CARD))) } @else { span.bc.faint style=(format!("font-size:min(34cqh,{:.1}cqw)", word_size(word) * 0.9)) { (word) } } }
        span.cap { span.nm { (d.name) } span.cd { (d.years.as_deref().map(capital).unwrap_or_default()) } span.nt.mut { (note) } }
    } }
}

pub fn rims(s: &Store) -> Result<Html> {
    let all = s.rims()?;
    let l = &all.rims;
    let known = |code: &str| s.cards.iter().find(|c| c.codes.first().is_some_and(|k| k == code) || c.slug == code);
    let codes: Vec<&str> = s.cards.iter().filter_map(|c| c.codes.first().map(String::as_str)).filter(|k| l.iter().any(|r| r.cars.iter().any(|c| c == k))).collect();
    let list: Vec<_> = l.iter().map(|r| {
        let inch = r.inches.iter().map(|i| format!("{i} in")).collect::<Vec<_>>().join(", ");
        let facts: Vec<(&str, String)> = [("Look", r.spokes.clone()), ("Sizes", r.sizes.first().cloned().or(Some(inch))), ("Years", r.years.clone()), ("Models", r.models.clone()), ("Bolt circle", r.bolt.clone()), ("Made by", r.maker.clone()), ("Finish", r.finish.clone())]
            .into_iter().filter_map(|(k, v)| v.filter(|v| !v.is_empty()).map(|v| (k, v))).collect();
        json!({ "s": r.style, "n": r.name, "img": src(s, &r.image, 0), "round": r.round, "facts": facts, "cars": r.cars.iter().filter_map(|c| known(c).map(|k| (c, &k.slug))).collect::<Vec<_>>(), "by": hosts(r.source.as_deref()) })
    }).collect();
    let body = html! {
        (top("Rims"))
        main #list data-one="rim" data-many="rims" {
            (opening("Rims", &format!("{} factory wheels by BMW style number. Pick a size or a car, or open one to see it large.", l.len())))
            (bar(html! {
                button.tip data-kind="" aria-pressed="true" { "All" } button.tip data-kind="M" aria-pressed="false" { "M wheels" }
                @for i in &all.inches { button.tip data-kind=(i) aria-pressed="false" { (i) " in" } }
                select.ofind #bycar aria-label="Car" { option value="" { "Every car" } @for c in &codes { option { (c) } } }
            }, "Style number or name", "Find a rim"))
            section.listed aria-label="Rims" { div.in { p.mut.count aria-live="polite" { (l.len()) " rims" } div.rg { @for (i, r) in l.iter().enumerate() {
                @let name = r.name.as_deref().unwrap_or("");
                a.rim href={ "#" (r.style) } data-late="" data-i=(i) data-cars=(r.cars.join(" ")) data-kind={ @if r.m { "M|" } (r.inches.iter().map(|i| i.to_string()).collect::<Vec<_>>().join("|")) }
                    data-w=(format!("{} {name} {} {} {}", r.style, r.spokes.as_deref().unwrap_or(""), r.cars.join(" "), r.models.as_deref().unwrap_or("")).to_lowercase()) aria-label={ "Style " (r.style) ", " (name) } {
                    span.d { (picture(s, &r.image, "", Fit { sizes: "230px", now: false, class: if r.round { "round" } else { "tilt" } })) }
                    span.line { b { (r.style) } span.mut { (r.inches.iter().map(|i| i.to_string()).collect::<Vec<_>>().join(", ")) @if !r.inches.is_empty() { " in" } } }
                    span.soft { (name) } span.mut.tiny { (r.cars.join(", ")) }
                }
            } } } }
        }
        dialog.rs #one aria-label="Rim" { div.in {
            div.acts { button.ghost data-step="-1" { "Previous" } button.ghost data-step="1" { "Next" } button.ghost data-shut="" { "Close" } }
            div.one { div.disc {} div { p.mut { "Style" } h2 {} p.n {} dl.dl {} div.row1 {} p.mut.fine {} } }
        } }
        (data("rims", &list))
        (foot("", &[], html! { "Photos from " (hosts(l.iter().filter_map(|r| r.source.as_deref()))) ". Backgrounds removed. Some wheels show light wear. Style numbers come from the sellers and are not checked one by one." }))
    };
    Ok(layout(s, Head { title: "BMW rims", about: "Factory BMW wheels by style number.", scripts: &["lists.js"], ..Default::default() }, body))
}
