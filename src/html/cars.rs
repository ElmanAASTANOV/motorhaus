//! The page with every BMW, and the list the search works on.
use super::*;
use serde_json::json;

pub fn page(s: &Store) -> Result<Html> {
    let models: usize = s.cards.iter().map(|c| c.models).sum();
    let first = s.cards.iter().filter_map(|c| c.from).min().unwrap_or(1928);
    let series = s.series()?;
    let body = html! {
        (top("Cars"))
        main {
            section.every aria-label="Every BMW" { div.in {
                h1.huge { "Every BMW" }
                div.askrow {
                    p { (s.cards.len()) " cars since " (first) ", with " (thousands(models as i64)) " models and their engines. Click a car to open its page." }
                    (ask())
                }
                div.row1.chips role="group" aria-label="Series" {
                    button.tip data-pick="" aria-pressed="true" { "All" }
                    @for n in &series { button.tip data-pick=(crate::import::slugify(n)) aria-pressed="false" { (n) } }
                }
            } }
            @for n in &series {
                @let l: Vec<&Card> = s.cards.iter().filter(|c| c.series == *n).collect();
                section.group data-series=(crate::import::slugify(n)) aria-label=(n) { div.in {
                    div.grouphead { h2 { (n) } span.mut { (plural(l.len(), "car")) ", " (plural(l.iter().map(|c| c.models).sum(), "model")) } }
                    ul.cards { @for c in l { li { (card(s, c, 1.5, CARD, &note(c))) } } }
                } }
            }
        }
        (foot("", &[], html! { "Models and engines from Wikipedia. Each car’s own page names the source of its photo." }))
    };
    Ok(layout(s, Head { title: "Every BMW", about: "Every BMW with its models, engines, gearboxes, options and colours.", scripts: &["lists.js"], ..Default::default() }, body))
}

/// Width of a card's photo on the page.
pub const CARD: &str = "(max-width: 620px) 80vw, (max-width: 1100px) 30vw, 290px";

fn note(c: &Card) -> String {
    let codes: Vec<&str> = c.codes.iter().filter(|x| !x.contains('/')).map(String::as_str).collect();
    let models = plural(c.models, "model");
    if codes.len() > 1 { format!("{}. {models}", codes.join(", ")) } else { models }
}

pub fn ask() -> Html {
    html! { button.ask data-find="" aria-label="Search every BMW by model or engine" { span.typed { "Model, engine, code or year" } span.solid aria-hidden="true" { "Search" } } }
}

/// Everything the search needs, as short as it can be: names go to the browser once and every key press is answered there.
pub fn search(s: &Store) -> Result<String> {
    const FUELS: [&str; 4] = ["Petrol", "Diesel", "Hybrid", "Electric"];
    let engines: serde_json::Map<String, serde_json::Value> = s.engine_cards()?.into_iter().map(|e| (e.key, json!([e.layout, e.turbo as u8, e.years, e.size.unwrap_or_default(), e.fuel]))).collect();
    let mut models: std::collections::HashMap<i64, Vec<serde_json::Value>> = Default::default();
    for m in s.search_models()? { models.entry(m.car).or_default().push(json!([m.name, m.engine, m.from, m.to, FUELS.iter().position(|f| *f == m.fuel).unwrap_or(0), m.family.unwrap_or_default(), m.slug])) }
    let cars: Vec<_> = s.cards.iter().map(|c| json!({
        "slug": c.slug, "name": c.name, "codes": c.codes, "series": c.series, "from": c.from.unwrap_or(0), "to": c.to.unwrap_or(0), "bodies": c.bodies, "tone": c.tone, "big": c.big(), "fs": (word_size(c.big()) * 10.0).round() / 10.0,
        "img": c.image.as_ref().map(|i| src_for(s, i, 480)).unwrap_or_default(), "ar": c.image.as_ref().map_or(2.0, |i| (shape(s, i) * 1000.0).round() / 1000.0), "alt": c.caption, "models": models.remove(&c.id).unwrap_or_default(),
    })).collect();
    // gearboxes and differentials: address, name, what it is, years, number of cars, their codes
    let mut parts: Vec<_> = s.diffs()?.iter().map(|d| {
        let codes: Vec<&str> = d.cars.iter().filter_map(|c| s.card(&c.car)).map(|c| c.big()).collect();
        json!([format!("/diffs/{}", d.key), d.name, format!("Differential, {}", diff::kind(d).to_lowercase()), d.years.as_deref().map(capital).unwrap_or_default(), codes.len(), codes])
    }).collect();
    parts.extend(s.gearbox_cards()?.iter().map(|g| json!([format!("/gearboxes/{}", g.key), g.code, format!("Gearbox, {}", g.kind.to_lowercase()), g.years, g.cars, []])));
    Ok(json!({ "engines": engines, "cars": cars, "parts": parts }).to_string())
}
