//! Turns what the database holds into pages.
mod car;
mod cars;
mod diff;
pub mod engine;
mod gearbox;
mod home;
pub mod intake;
mod lists;
pub mod pumps;
mod run;
mod turbo;

use crate::{assets, model::*, pics::WIDTHS, server::Answer, store::Store};
use anyhow::Result;
use maud::{DOCTYPE, Html, html};

/// Finds the page for an address.
pub fn answer(s: &Store, path: &str) -> Result<Answer> {
    let parts: Vec<&str> = path.trim_matches('/').split('/').collect();
    if path.len() > 1 && path.ends_with('/') { return Ok(Answer::Move(format!("/{}", parts.join("/")))) }
    let page = match parts[..] {
        [""] => home::page(s)?,
        ["cars"] => cars::page(s)?,
        ["cars", slug, ..] => {
            let Some(c) = s.card(slug) else { return missing(s, "No such car") };
            // one address per page: /cars/e46 goes to /cars/E46
            if c.slug != slug { return Ok(Answer::Move(format!("/cars/{}{}", c.slug, parts[2..].iter().map(|p| format!("/{p}")).collect::<String>()))) }
            match parts[2..] {
                [] => car::page(s, c, "overview")?,
                ["models", m] => match car::model(s, c, m)? { Some(p) => p, None => return missing(s, "No such model") },
                [tab] if tab != "overview" && car::TABS.iter().any(|t| t.0 == tab) => car::page(s, c, tab)?,
                _ => return missing(s, "No such page"),
            }
        }
        ["engines"] => lists::engines(s)?,
        ["engines", key] => match s.engine(key)? {
            Some((_, e)) if e.key != key => return Ok(Answer::Move(format!("/engines/{}", e.key))),
            Some((id, e)) => engine::page(s, id, &e)?,
            None => return missing(s, "No such engine"),
        },
        ["diffs"] => lists::diffs(s)?,
        ["diffs", key] => match s.diffs()?.into_iter().find(|d| d.key.eq_ignore_ascii_case(key)) {
            Some(d) if d.key != key => return Ok(Answer::Move(format!("/diffs/{}", d.key))),
            Some(d) => diff::page(s, &d)?,
            None => return missing(s, "No such differential"),
        },
        ["gearboxes"] => lists::gearboxes(s)?,
        ["gearboxes", key] => match s.gearbox(key)? {
            Some((_, g)) if g.key != key => return Ok(Answer::Move(format!("/gearboxes/{}", g.key))),
            Some((id, g)) => gearbox::page(s, id, &g)?,
            None => return missing(s, "No such gearbox"),
        },
        ["rims"] => lists::rims(s)?,
        ["search.json"] => return Ok(Answer::Json(cars::search(s)?)),
        _ => return missing(s, "No such page"),
    };
    Ok(Answer::Page(page.into_string()))
}

fn missing(s: &Store, title: &str) -> Result<Answer> {
    let body = html! { (top("")) main { (title_block(title, Some("Search for a car or an engine, or go back to every BMW."))) section.sec.first0 { div.in.row1 { a.solid href="/cars" { "Every BMW" } button.ghost data-find="" { "Search" } } } } };
    Ok(Answer::Missing(layout(s, Head { title, ..Default::default() }, body).into_string()))
}

/// What differs from page to page in the frame around it.
#[derive(Default)]
pub struct Head<'a> { pub title: &'a str, pub about: &'a str, pub scripts: &'a [&'a str], pub first: Html, pub class: &'a str }

/// The frame of every page.
pub fn layout(s: &Store, h: Head, body: Html) -> Html {
    let title = if h.title == "Motorhaus" { h.title.to_string() } else { format!("{} - Motorhaus", h.title) };
    // Chromium builds the next page while the pointer rests on a link; base.js fetches it early in other browsers
    let ahead = r#"{"prerender":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/*.webp"}},{"not":{"selector_matches":"[data-late]"}}]},"eagerness":"moderate"}]}"#;
    html! {
        (DOCTYPE)
        html lang="en" class=(h.class) {
            head {
                meta charset="utf-8";
                meta name="viewport" content="width=device-width, initial-scale=1";
                meta name="color-scheme" content="dark";
                meta name="theme-color" content="#07090b";
                title { (title) }
                @if !h.about.is_empty() { meta name="description" content=(h.about); }
                link rel="preload" href=(assets::url("archivo.woff2")) as="font" type="font/woff2" crossorigin;
                (h.first)
                link rel="stylesheet" href=(assets::url("app.css"));
                link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%23f3f5f5'/%3E%3Cpath d='M9 23V9h3l4 7 4-7h3v14h-3v-8l-4 7-4-7v8z' fill='%2307090b'/%3E%3C/svg%3E";
                script src=(assets::url("base.js")) defer data-find=(assets::url("find.js")) data-index={ "/search.json?" (s.images.len()) "-" (s.cards.len()) } {}
                @for n in h.scripts { script src=(assets::url(n)) defer {} }
                script type="speculationrules" { (raw(ahead)) }
            }
            body { (body) }
        }
    }
}

/// Main menu, top left on every page.
pub fn top(current: &str) -> Html {
    html! {
        header.top {
            a.brand href="/" { "Motorhaus" }
            nav.menu aria-label="Main" {
                @for (href, name) in [("/cars", "Cars"), ("/engines", "Engines"), ("/gearboxes", "Gearboxes"), ("/diffs", "Differentials"), ("/rims", "Rims")] { a href=(href) aria-current=[(name == current).then_some("page")] { (name) } }
            }
            button.seek data-find="" aria-label="Search every BMW by model or engine" { "Search" }
        }
    }
}

// ---- pictures

/// How a picture sits on its page.
#[derive(Clone, Copy)]
pub struct Fit<'a> { pub sizes: &'a str, pub now: bool, pub class: &'a str }
impl<'a> Fit<'a> {
    pub fn later(sizes: &'a str) -> Self { Fit { sizes, now: false, class: "" } }
}

pub fn src(s: &Store, name: &str, width: u32) -> String {
    let stamp = s.images.get(name).map(|i| i.stamp.as_str()).unwrap_or("0");
    format!("/i/{width}/{name}.webp?{stamp}")
}
/// The smallest copy that is at least this wide.
pub fn src_for(s: &Store, name: &str, width: u32) -> String {
    let full = s.images.get(name).map_or(0, |i| i.width);
    src(s, name, WIDTHS.into_iter().find(|w| *w >= width && *w < full).unwrap_or(0))
}
pub fn srcset(s: &Store, name: &str) -> String {
    let full = s.images.get(name).map_or(0, |i| i.width);
    WIDTHS.into_iter().filter(|w| *w < full).map(|w| format!("{} {w}w", src(s, name, w))).chain([format!("{} {full}w", src(s, name, 0))]).collect::<Vec<_>>().join(", ")
}
pub fn picture(s: &Store, name: &str, alt: &str, f: Fit) -> Html {
    let Some(i) = s.images.get(name) else { return html! {} };
    html! {
        img class=[(!f.class.is_empty()).then_some(f.class)] src=(src_for(s, name, 800)) srcset=(srcset(s, name)) sizes=(f.sizes) width=(i.width) height=(i.height) alt=(alt) draggable="false"
            loading=[(!f.now).then_some("lazy")] fetchpriority=[f.now.then_some("high")] decoding="async";
    }
}
pub fn shape(s: &Store, name: &str) -> f64 { s.images.get(name).map_or(1.5, |i| i.width as f64 / i.height as f64) }

// ---- words

/// `1998 to 2006`, `2019 to now`
pub fn years(a: Option<i64>, b: Option<i64>) -> String {
    match (a, b) { (None, _) => String::new(), (Some(a), Some(b)) if a == b => a.to_string(), (Some(a), Some(b)) => format!("{a} to {b}"), (Some(a), None) => format!("{a} to now") }
}
/// `2001-09` becomes `September 2001`
pub fn month(s: &str) -> String {
    const M: [&str; 12] = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    match s.split_once('-') { Some((y, m)) if y.len() == 4 && y.bytes().all(|b| b.is_ascii_digit()) => match m.get(..2).and_then(|m| m.parse::<usize>().ok()) { Some(m @ 1..=12) => format!("{} {y}", M[m - 1]), _ => s.to_string() }, _ => s.to_string() }
}
pub fn capital(s: &str) -> String { let mut c = s.chars(); c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default() }
/// Metric horsepower. BMW rounds the kW, so 280 kW can be 380 or 381 hp; a round number is the one BMW printed.
pub fn hp(kw: f64) -> i64 {
    let (low, high) = ((kw - 0.52) * 1.35962, (kw + 0.5) * 1.35962);
    let ten = (low / 10.0).ceil() * 10.0;
    if kw.fract() == 0.0 && ten < high { ten as i64 } else { (kw * 1.35962).round() as i64 }
}
pub fn power(kw: f64) -> String { format!("{} kW, {} hp", tidy(kw), hp(kw)) }
/// Whole numbers without a tail, others with one or two digits.
pub fn tidy(v: f64) -> String { let r = (v * 100.0).round() / 100.0; format!("{r}") }
pub fn plural(n: usize, one: &str) -> String { if n == 1 { format!("1 {one}") } else { format!("{} {one}s", thousands(n as i64)) } }
pub fn range(r: Option<(i64, i64)>) -> Option<String> { r.map(|(a, b)| if a == b { a.to_string() } else { format!("{a} to {b}") }) }
/// Every word once, in order: `A, B, C and 4 more`
pub fn some_of(l: &[String], most: usize) -> String {
    let mut seen: Vec<&str> = Vec::new();
    for x in l { if !seen.contains(&x.as_str()) { seen.push(x) } }
    if seen.len() > most { format!("{} and {} more", seen[..most].join(", "), seen.len() - most) } else { seen.join(", ") }
}
/// Size of a word that fills its stage, in hundredths of the stage width.
pub fn word_size(w: &str) -> f64 {
    let wide: f64 = w.chars().map(|c| match c { 'i' | '1' | 'l' => 0.42, ' ' | '.' | '-' | '/' => 0.5, 'M' | 'm' | 'W' => 0.98, _ => 0.8 }).sum();
    (88.0 / wide.max(0.1)).min(41.0)
}

/// The names of the sites facts and photos came from.
pub fn hosts<'a>(urls: impl IntoIterator<Item = &'a str>) -> String {
    let mut seen: Vec<&str> = Vec::new();
    for u in urls {
        let Some(h) = u.split("://").nth(1).and_then(|r| r.split('/').next()) else { continue };
        let h = h.strip_prefix("www.").unwrap_or(h);
        if !seen.contains(&h) { seen.push(h) }
    }
    seen.join(", ")
}

// ---- blocks

pub fn title_block(title: &str, lead: Option<&str>) -> Html {
    html! { section.vt aria-label=(title) { div.in { h1.oh { (title) } @if let Some(l) = lead { @if !l.is_empty() { p.soft.lead { (l) } } } } } }
}
pub struct Sec<'a> { pub title: &'a str, pub id: &'a str, pub side: bool, pub first: bool }
pub fn section(title: &str, inner: Html) -> Html { block(Sec { title, id: "", side: false, first: false }, inner) }
pub fn aside(title: &str, inner: Html) -> Html { block(Sec { title, id: "", side: true, first: false }, inner) }
pub fn block(s: Sec, inner: Html) -> Html {
    html! {
        section.sec.first0[s.first] id=[(!s.id.is_empty()).then_some(s.id)] aria-label=(s.title) {
            @if s.side { div.in.two { h2.h2 { (s.title) } div { (inner) } } } @else { div.in { h2.h2.gap { (s.title) } (inner) } }
        }
    }
}
/// A part of a page without a visible title.
pub fn bare(label: &str, inner: Html) -> Html { html! { section.sec.first0 aria-label=(label) { div.in { (inner) } } } }

pub fn pairs<K: AsRef<str>, V: AsRef<str>>(rows: impl IntoIterator<Item = (K, V)>) -> Html {
    html! { dl.dl { @for (k, v) in rows { @if !v.as_ref().is_empty() { div { dt { (k.as_ref()) } dd { (v.as_ref()) } } } } } }
}
pub fn kv(rows: &[Kv]) -> Html { pairs(rows.iter().map(|r| (&r.k, &r.v))) }
pub fn lines(rows: &[String]) -> Html { html! { ul.tl.plain { @for r in rows { li { (r) } } } } }
/// Two lists next to each other, each with a small title.
pub fn duo(cols: &[(&str, Html)]) -> Html { html! { div.duo { @for (t, m) in cols { div { @if !t.is_empty() { h3.h3.sub { (t) } } (m) } } } } }
pub fn figures(rows: &[(&str, Option<String>, &str)]) -> Html {
    html! { dl.big3 { @for (k, v, u) in rows { @if let Some(v) = v { div { dt { (k) } dd { (v) small { " " (u) } } } } } } }
}
pub fn firsts(rows: &[First]) -> Html {
    html! { @for f in rows { div.first { b { (f.year.map(|y| y.to_string()).unwrap_or_default()) } p { (f.what) @if let Some(m) = &f.model { @if !matches!(m.to_lowercase().as_str(), "all" | "all models" | "") { span { (m) } } } } } } }
}
/// The end of a page: open questions, then where facts and photos come from.
pub fn foot(title: &str, doubts: &[String], text: Html) -> Html {
    html! { footer.foot { div.in { @if !doubts.is_empty() { p { (title) } ul { @for d in doubts { li { (d) } } } } p { (text) } } } }
}

/// A car in a list: its cut-out in front of its code.
pub fn card(s: &Store, c: &Card, box_: f64, sizes: &str, note: &str) -> Html {
    let ar = c.image.as_deref().map_or(2.0, |i| shape(s, i));
    let (tall, wide, fill) = if box_ > 1.8 { (48, 80.0, 60.0) } else { (44, 86.0, 64.0) };
    html! {
        a.card href={ "/cars/" (c.slug) } {
            span.shot.low[box_ > 1.8] style={ "--c:" (c.tone) } {
                span.bc style=(format!("font-size:min({:.1}cqw,{tall}cqh)", word_size(c.big()))) { (c.big()) }
                @match &c.image {
                    Some(i) => span.cc style=(format!("width:{:.1}%;aspect-ratio:{ar:.3}", f64::min(wide, fill * ar / box_))) { (picture(s, i, &c.caption, Fit::later(sizes))) },
                    None => span.noshot { "No photo yet" },
                }
            }
            span.cap { span.nm { (c.name) } span.yr { (years(c.from, c.to)) } span.nt { (note) } }
        }
    }
}

/// The word behind a car, an engine or a gearbox.
pub fn big_word(w: &str, tall: u32) -> Html { html! { h1.big style=(format!("font-size:min({:.2}cqw,{tall}cqh)", word_size(w) * 0.94)) { (w) } } }

/// The lit stage with one car on it.
pub struct Stage<'a> { pub word: &'a str, pub image: Option<&'a str>, pub edge: Option<&'a str>, pub alt: &'a str, pub tone: &'a str, pub small: bool }
pub fn stage(s: &Store, st: Stage) -> Html {
    let ar = st.image.map_or(2.0, |i| shape(s, i));
    let (wide, tall) = if st.small { (70, 56.0) } else { (74, 60.0) };
    let sizes = format!("(max-width: 900px) 92vw, min({wide}vw, {:.0}vh)", tall * ar * 0.82);
    html! {
        section.hall.carhero.small[st.small] aria-label=(st.word) style={ "--c:" (st.tone) } {
            div.room {} div.grain aria-hidden="true" {}
            div.slide {
                (big_word(st.word, 50))
                @if let Some(i) = st.image {
                    div.auto-car style=(format!("--b:9cqh;width:min({wide}cqw,{:.1}cqh);aspect-ratio:{ar:.4}", tall * ar)) { div.cam { div.lit {
                        span.shade aria-hidden="true" {}
                        img.mirror src=(src_for(s, i, 480)) alt="" aria-hidden="true" decoding="async";
                        (picture(s, i, st.alt, Fit { sizes: &sizes, now: true, class: "it" }))
                    } @if let Some(e) = st.edge { img.edge src=(src_for(s, e, 1200)) alt="" aria-hidden="true" decoding="async"; } } }
                }
            }
        }
    }
}

/// Text that is html already.
pub fn raw(s: impl Into<String>) -> Html { Html::from_already_escaped(s.into()) }
pub fn json(v: &impl serde::Serialize) -> Html {
    // "</script>" inside the data must not end the element
    raw(serde_json::to_string(v).expect("plain data").replace('<', "\\u003c"))
}
pub fn data(id: &str, v: &impl serde::Serialize) -> Html { html! { script type="application/json" id=(id) { (json(v)) } } }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn words_and_numbers() {
        assert_eq!(years(Some(1998), Some(2006)), "1998 to 2006");
        assert_eq!(years(Some(2019), None), "2019 to now");
        assert_eq!(years(Some(1978), Some(1978)), "1978");
        assert_eq!(month("2001-09"), "September 2001");
        assert_eq!(month("1998"), "1998");
        assert_eq!(month("2001-13"), "2001-13");
        assert_eq!(power(252.0), "252 kW, 343 hp");
        assert_eq!([85.0, 110.0, 135.0, 155.0, 170.0, 210.0, 280.0, 294.0, 412.0].map(hp), [116, 150, 184, 211, 231, 286, 380, 400, 560]);
        assert_eq!(tidy(3.0), "3");
        assert_eq!(tidy(86.4), "86.4");
        assert_eq!(plural(1, "car"), "1 car");
        assert_eq!(plural(1092, "model"), "1,092 models");
        assert_eq!(some_of(&["a".into(), "a".into(), "b".into(), "c".into()], 2), "a, b and 1 more");
        assert_eq!(hosts(["https://www.bmw.com/x", "https://bmw.com/y", "no"]), "bmw.com");
    }
    #[test]
    fn data_cannot_close_its_script() { assert!(!data("d", &"</script><b>").into_string().contains("</script><b>")); }
}
