//! One gearbox family. The running gearbox comes first, the cars that had it second, then every part and how it changes gear.
use super::{run::*, *};
use serde_json::{Value, json};

pub fn page(s: &Store, id: i64, g: &Gearbox) -> Result<Html> {
    let cars = s.gearbox_cars(id)?;
    let spec = g.model.clone().unwrap_or_default();
    let runs = !spec.is_null();
    let kind = spec["kind"].as_str().unwrap_or("");
    let words = s.gear_kind(kind)?.unwrap_or_default();
    let top_ratio = g.ratios.iter().map(|r| r.ratio).fold(1.0, f64::max);
    let parts: Vec<(LitPart, Vec<Kv>)> = words.parts.iter().map(|p| (p.clone(), facts(g, &spec, p))).collect();
    let mut steps = words.steps.clone();
    if spec["lockup"] == "none" && let Some(l) = steps.last_mut() { *l = Kv { k: "The change is done".into(), v: "The new clutch carries the whole pull. This converter has no lock, so a little is always lost in the oil.".into() } }
    let sub = [g.maker.clone(), g.years.clone(), g.aka.first().map(|a| format!("Also called {a}"))].into_iter().flatten().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(". ");
    let changes = runs && !steps.is_empty();
    let known: Vec<(&str, &str)> = [("cars", "Cars", !cars.is_empty()), ("inside", "Inside", runs), ("change", "Gear change", changes), ("ratios", "Ratios", !g.ratios.is_empty()), ("liquids", "Oil", !g.liquids.is_empty()), ("built", "How it is built", !g.how.is_empty() || !g.specs.is_empty())]
        .into_iter().filter(|x| x.2).map(|x| (x.0, x.1)).collect();
    let bars: Vec<(String, String, String)> = match kind {
        "auto" => spec["tree"]["elements"].as_array().into_iter().flatten().map(|e| { let id = e["id"].as_str().unwrap_or(""); (id.to_string(), id.to_string(), if e["kind"] == "clutch" { "Clutch" } else if e["kind"] == "brake" { "Brake" } else { "One-way" }.to_string()) })
            .chain((spec["lockup"] != "none").then(|| ("lock".into(), "Lock".into(), "Converter".into()))).collect(),
        "dct" => vec![("c1".into(), "Odd".into(), "Clutch for gears 1, 3, 5, 7".into()), ("c2".into(), "Even".into(), "Clutch for gears 2, 4, 6".into())],
        _ => steps.iter().enumerate().map(|(i, x)| (i.to_string(), String::new(), x.k.clone())).collect(),
    };
    let body = html! {
        main {
            @if runs {
                section.es.gs aria-label={ (g.code) " running" } {
                    h1.code style=(format!("--fit:{:.2}cqw;font-size:min(var(--fit),46cqh)", word_size(&g.code) * 0.9)) { (g.code) }
                    canvas.ecv data-e="main" role="img" aria-label={ (g.code) " running, seen through its housing. Drag to turn it" } {}
                    (top("Gearboxes"))
                    div.foci role="group" aria-label="Show one part" { @for f in &words.focus { button data-focus=(f.id) aria-pressed="false" { (f.name) } } }
                    div.deck {
                        (deck(Deck { top: 6500, at: 1500, views: &[("all", "Whole gearbox"), ("front", "Front"), ("side", "Side"), ("one", "Close up")], speed: "Engine speed" }))
                        div.dgear { (picker(&spec)) (now(&format!("Gear {}", start(&spec)))) (strip(if matches!(kind, "auto" | "dct") { "press" } else { "press words" }, &bars)) }
                    }
                }
                nav.cnav aria-label="On this page" { a.cn0 href="#short" data-late="" { (g.code) } @for (k, t) in &known { a.cn href={ "#" (k) } data-late="" { (t) } } }
            } @else {
                (top("Gearboxes"))
                section.hall.ehero.plain aria-label=(g.code) style="--c:#4a443c" { div.room {} div.grain aria-hidden="true" {} div.slide { (big_word(&g.code, 46)) } }
            }
            section.short #short aria-label="In short" { div.in {
                div.say1 { p.name { (g.code) ", " (g.kind.as_deref().unwrap_or("gearbox").to_lowercase()) } p.mut { (sub) } p.soft.story { (g.story.as_deref().unwrap_or("")) } @if let Some(b) = &g.built { p.mut.fine { (b) } } }
                (figures(&[("Gears", g.gears.map(|n| n.to_string()), ""), ("Takes up to", g.max_nm.map(tidy), "Nm"), ("Weight", g.weight_kg.map(tidy), "kg"), ("Fastest change", g.shift_ms.map(|n| n.to_string()), "ms"), ("Cars", (!cars.is_empty()).then(|| cars.len().to_string()), "")]))
            } }
            @if !cars.is_empty() { (block(Sec { title: "Cars that had it", id: "cars", side: false, first: false }, html! { div.egrid { @for (c, models) in &cars { (card(s, c, 1.5, cars::CARD, models)) } } })) }
            @if runs { (inside(&parts, "The part you read about, lit up in the running gearbox")) }
            @if changes { (block(Sec { title: "How it changes gear", id: "change", side: false, first: false }, html! {
                div.fire.gx {
                    div { canvas.ecv data-e="one" role="img" aria-label="A close view of the parts that change the gear" {} }
                    div {
                        p.fstep #step { (steps[0].k) } p.soft.stepx #stepx { (steps[0].v) }
                        div.gch role="img" aria-label=(legend(kind).map(|x| x.1).join(", ")) { svg viewBox="0 0 100 100" preserveAspectRatio="none" { g #marks {} @for (c, _) in legend(kind) { polyline stroke=(c) {} } } div.fline {} }
                        div.fax aria-hidden="true" { span { "Start" } span #pair {} span { "Done" } }
                        p.key.flush aria-hidden="true" { @for (c, t) in legend(kind) { span style={ "--k:" (c) } { (t) } } }
                        p.mut.under1 { (words.change) }
                    }
                }
                @if kind == "auto" { (chart(g, &spec)) }
            })) }
            @if !g.ratios.is_empty() { (block(Sec { title: "Ratios", id: "ratios", side: true, first: false }, html! {
                @if let Some(f) = &g.ratios_for { p.mut.above { (capital(f)) } }
                @for r in &g.ratios { div.nr { span { @if r.gear.eq_ignore_ascii_case("r") { "Reverse" } @else { "Gear " (r.gear) } } span.tr aria-hidden="true" { span.hot[r.gear == "1"] style=(format!("width:{:.0}%", r.ratio / top_ratio * 100.0)) {} } span.n { (format!("{:.2}", r.ratio)) } } }
                p.mut.under1 { "The figure says how often the engine turns for one turn of the propshaft." }
                @for o in &g.other_ratios { div.oth { h3.h3 { (capital(&o.of)) } p.soft { (o.ratios.iter().map(|r| if r.gear == "R" { format!("reverse {:.2}", r.ratio) } else { format!("{:.2}", r.ratio) }).collect::<Vec<_>>().join(", ")) } } }
            })) }
            @if !g.liquids.is_empty() { (block(Sec { title: "Oil", id: "liquids", side: false, first: false }, engine::liquids(&g.liquids))) }
            @if !g.how.is_empty() || !g.specs.is_empty() { (block(Sec { title: "How it is built", id: "built", side: true, first: false }, html! { @if !g.how.is_empty() { (lines(&g.how)) } @if !g.specs.is_empty() { div.under2[!g.how.is_empty()] { (kv(&g.specs)) } } })) }
            @if let Some(p) = &g.photo { section.sec #photo aria-label="The real gearbox" { div.in { div.real.cut { (picture(s, &p.image, p.caption.as_deref().unwrap_or(&g.code), Fit::later("(max-width: 1440px) 92vw, 1328px"))) } p.mut { (p.caption.as_deref().unwrap_or("The real gearbox")) } } } }
            @if !g.known_for.is_empty() { (aside("Known for", lines(&g.known_for))) }
            @if g.before.is_some() || g.after.is_some() { (aside("In the family line", html! { ul.tl.kin { @for (t, x) in [("Before it", &g.before), ("After it", &g.after)] { @if let Some(x) = x { li { span.mut { (t) } span { @match s.gearbox_name(x)? { Some(k) => a.lk href={ "/gearboxes/" (k) } { (x) }, None => (x) } } } } } } })) }
        }
        (foot("Where sources differ or are thin", &g.doubts, html! {
            @if let Some(p) = &g.photo { "Photo: " (p.caption.as_deref().unwrap_or(&g.code)) ", by " (p.author.as_deref().unwrap_or("not named")) ". " }
            "Sources: " (hosts(g.sources.iter().map(String::as_str).chain(g.photo.as_ref().and_then(|p| p.source.as_deref())))) ". " a.lk href="/gearboxes" { "See every gearbox" }
        }))
        @if runs { (payload("gearbox", json!({ "spec": spec, "start": start(&spec), "steps": steps.iter().map(|x| [&x.k, &x.v]).collect::<Vec<_>>() }), &["three.min.js", "drive3d.js"])) }
    };
    Ok(layout(s, Head { title: &g.code, about: g.story.as_deref().unwrap_or(""), scripts: if runs { &["gearbox.js"] } else { &[] }, ..Default::default() }, body))
}

/// The lines of the chart, in the order the script draws them.
fn legend(kind: &str) -> [(&'static str, &'static str); 3] {
    match kind {
        "auto" => [("#ff6a35", "Engine speed"), ("#8b8580", "The clutch that lets go"), ("#7ba9ea", "The clutch that takes hold")],
        "dct" => [("#ff6a35", "Engine speed"), ("#8b8580", "Clutch for the odd gears"), ("#7ba9ea", "Clutch for the even gears")],
        _ => [("#ff6a35", "Engine speed"), ("#7ba9ea", "Speed of the input shaft"), ("#8b8580", "Grip of the clutch")],
    }
}

/// What we know of this very gearbox about one of its parts.
fn facts(g: &Gearbox, spec: &Value, p: &LitPart) -> Vec<Kv> {
    let kv = |k: &str, v: String| Kv { k: k.into(), v };
    let begins = |w: &[&str]| g.elements.iter().filter(|e| w.iter().any(|w| e.k.starts_with(w))).cloned().collect::<Vec<_>>();
    match p.focus.as_str() {
        "gears" => spec["tree"]["sets"].as_array().into_iter().flatten().map(|x| {
            let double = if x["pinions"] == 2 { ", two rows of small gears" } else { "" };
            kv(&format!("Set {}", x["id"].as_str().unwrap_or("")), format!("Sun {} teeth, ring {} teeth{double}", x["sun"], x["ring"]))
        }).collect(),
        "clutches" => begins(&["Clutch", "One-way"]),
        "brakes" => begins(&["Brake"]),
        "converter" => g.specs.iter().filter(|x| x.k == "Converter lock").map(|x| kv("Locks", x.v.clone())).collect(),
        "sync" => g.specs.iter().filter(|x| x.k == "Synchronisers").map(|x| kv("Here", x.v.clone())).collect(),
        _ => Vec::new(),
    }
}

/// Which clutches and brakes hold in which gear.
fn chart(g: &Gearbox, spec: &Value) -> Html {
    let el: Vec<&str> = spec["tree"]["elements"].as_array().into_iter().flatten().filter_map(|e| e["id"].as_str()).collect();
    let ratio = |k: &str| spec["ratios"][k].as_f64().map(|r| format!("{r:.2}")).unwrap_or_default();
    let what = |id: &str| g.elements.iter().find(|e| e.k.ends_with(&format!(" {id}"))).map(|e| e.v.as_str()).unwrap_or("");
    html! { div.wide.under2 { table.mt.grip {
        thead { tr { th scope="col" { "Gear" } @for e in &el { th scope="col" title=(what(e)) { (e) } } th scope="col" { "Ratio" } } }
        tbody { @for k in gears(spec).iter().filter(|k| *k != "N") {
            @let on: Vec<&str> = spec["tree"]["gears"][k].as_array().into_iter().flatten().filter_map(|e| e.as_str()).collect();
            tr data-row=(k) { th scope="row" { button data-show=(k) { @if k == "R" { "Reverse" } @else { "Gear " (k) } } } @for e in &el { td { @if on.contains(e) { span.held { span.sr { "holds" } } } } } td.n { (ratio(k)) } }
        } }
    } } p.mut.under1 { "A dot marks a clutch or brake that holds in that gear. Press a gear to see it run." } }
}
