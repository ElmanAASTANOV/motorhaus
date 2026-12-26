//! The landing page: the badge draws itself, then four famous cars, one after the other.
use super::*;

/// Kinds of engine in the order people look for them.
const KINDS: [(&str, &str); 8] = [("Six", "Six cylinders"), ("Four", "Four cylinders"), ("V8", "V8"), ("V12", "V12"), ("V10", "V10"), ("Three", "Three cylinders"), ("One and two", "One and two cylinders"), ("Electric", "Electric")];

pub fn page(s: &Store) -> Result<Html> {
    let hall = s.hall()?;
    let engines = s.engine_cards()?;
    let models: usize = s.cards.iter().map(|c| c.models).sum();
    let first = s.cards.iter().filter_map(|c| c.from).min().unwrap_or(1928);
    let years_of = |h: &Hall| years(h.from, h.to);
    let rows: Vec<(String, Vec<&Card>)> = s.series()?.into_iter().map(|n| { let l = s.cards.iter().filter(|c| c.series == n).collect(); (n, l) }).collect();
    let face = |name: &str, l: &[&Card]| -> Option<Card> {
        let want = match name { "Classic" => "507", "3 Series" => "E30", "Z" => "E52", _ => "" };
        l.iter().find(|c| c.slug == want).or_else(|| l.iter().filter(|c| c.image.is_some()).max_by_key(|c| c.from)).map(|c| (*c).clone())
    };
    let faces: Vec<Option<Card>> = rows.iter().map(|(n, l)| face(n, l)).collect();
    let body = html! {
        h1.sr { "Motorhaus, every BMW" }
        section.hall.show.dark #hall aria-label="Four famous BMWs" style="--c:#1d2a36" {
            div.room {} div.grain aria-hidden="true" {}
            @for (i, h) in hall.iter().enumerate() {
                @let ar = shape(s, &h.image);
                @let sizes = format!("(max-width: 900px) 92vw, min(70vw, {:.0}vh)", 45.0 * ar);
                div.slide data-room=(h.room) aria-hidden="true" {
                    p.big style=(format!("font-size:min({:.2}cqw,47cqh)", word_size(&h.name) * 0.94)) { (h.name) }
                    div.auto-car style=(format!("--b:{}cqh;width:min(70cqw,{:.1}cqh);aspect-ratio:{ar:.4}", 28.0 + h.rise, 45.0 * ar)) { div.cam {
                        @let soon = Fit { sizes: &sizes, now: i == 0, class: "" };
                        (picture(s, &h.image, "", Fit { class: "sil", ..soon }))
                        div.lit { span.shade aria-hidden="true" {} img.mirror src=(src_for(s, &h.image, 480)) alt="" loading=[(i > 0).then_some("lazy")] decoding="async"; (picture(s, &h.image, h.caption.as_deref().unwrap_or(&h.full), soon)) }
                        (picture(s, &h.image, "", Fit { class: "hand", ..soon }))
                        @if let Some(e) = &h.edge { (picture(s, e, "", Fit { class: "edge", ..soon })) }
                        @for l in h.lights.iter().take(4) { span.lamp style=(format!("left:{:.2}%;top:{:.2}%", l.x * 100.0, l.y * 100.0)) {} }
                    } }
                }
            }
            div.hud { (top("")) }
            div.hud.under {
                div.foot3 {
                    div.says { @for (i, h) in hall.iter().enumerate() { div.say hidden[i > 0] {
                        h2 { (h.full) } p { (years_of(h)) } p.line { (h.line.as_deref().unwrap_or("")) } a.solid href={ "/cars/" (h.car) } { "See the " (h.car) }
                    } } }
                    div.askbox { (cars::ask()) p { (s.cards.len()) " cars, " (thousands(models as i64)) " models, " (engines.len()) " engine families" } }
                    div.facts { @for (i, h) in hall.iter().enumerate() { dl.say hidden[i > 0] {
                        div { dt { "Power" } dd { (h.hp.unwrap_or(0)) small { " hp" } } }
                        div { dt { "Engine" } dd { @match &h.family { Some(f) => a.fam href={ "/engines/" (f) } { (f) }, None => (h.engine.as_deref().unwrap_or("")) } } dd.mut { (h.engine_text.as_deref().unwrap_or("")) } }
                    } } }
                }
                div.rail {
                    @for h in &hall { button.seg { i {} b { (h.name) } " " span { (years_of(h)) } } }
                    button.ghost #pause { "Pause" }
                }
            }
        }
        section.series aria-label="By series" { div.in {
            div.serieshead { h2 { "Every BMW since " (first) } a.solid href="/cars" { "See all " (s.cards.len()) " cars" } }
            div.seriesbox {
                div.rows { @for (n, l) in &rows {
                    @let last = if l.iter().any(|c| c.to.is_none()) { None } else { l.iter().filter_map(|c| c.to).max() };
                    a.row href={ "/cars#" (crate::import::slugify(n)) } { span.sn { (n) } span.si { (plural(l.len(), "car")) ", " (years(l.iter().filter_map(|c| c.from).min(), last)) } }
                } }
                div.frame aria-hidden="true" {
                    div.peeks { @for (i, f) in faces.iter().enumerate() { @if let Some(f) = f { @let ar = f.image.as_deref().map_or(2.0, |x| shape(s, x));
                        div.peek.stage.see[i == 0] style={ "--c:" (f.tone) } data-name={ (f.name) " " (f.codes.first().map(String::as_str).unwrap_or("")) } {
                            span.bc style=(format!("font-size:min({:.1}cqw,46cqh)", word_size(f.big()) * 0.94)) { (f.big()) }
                            @if let Some(im) = &f.image { span.cc style=(format!("width:{:.1}%;aspect-ratio:{ar:.3}", f64::min(88.0, 65.0 * ar / 1.3333))) { (picture(s, im, "", Fit::later("50vw"))) } }
                        }
                    } } }
                    p #peekname {}
                }
            }
        } }
        section.byengine aria-label="By engine" { div.in {
            h2 { "Or start with the engine" }
            p { "Pick one to see it run, with every part and every BMW that had it." }
            @for (k, name) in KINDS {
                @let mut l: Vec<_> = engines.iter().filter(|e| e.kind == k).collect();
                @if !l.is_empty() { div.eg { h3 { (name) } div { @for e in { l.sort_by_key(|e| e.year); l } { a.fam href={ "/engines/" (e.key) } { (e.key) } } } } }
            }
        } }
        footer.homefoot {
            button.ghost #again { "Play the opening again" }
            p { "Photos: " @for (i, h) in hall.iter().enumerate() { @if i > 0 { "; " } (h.name) ": " (h.author.as_deref().map(|a| a.split(" (").next().unwrap_or(a)).filter(|a| !a.contains("not named")).unwrap_or("not named")) } ". Backgrounds removed. Engine families from Wikipedia. BMW and its badge belong to BMW AG." }
        }
        div.intro #intro { div.badge aria-hidden="true" { (raw(include_str!("badge.svg"))) div.sheen {} } p.werke { "Bayerische Motoren Werke" } button.ghost { "Skip" } }
    };
    // the opening plays once per visit; this runs before anything is drawn, so nothing flashes
    let first_line = html! { script { (raw("try{if(sessionStorage.seen||matchMedia('(prefers-reduced-motion:reduce)').matches)document.documentElement.classList.add('seen')}catch(e){}")) } };
    Ok(layout(s, Head { title: "Motorhaus", about: "Every BMW, its engines, gearboxes, options and colours.", scripts: &["home.js"], first: first_line, class: "home" }, body))
}
