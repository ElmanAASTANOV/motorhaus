//! The intake on the engine page: the way of the air at work, a sketch of what the pipe length does, and the steps in words.
use super::*;
use serde_json::{json, Value};

pub type Intake = (Vanos, Vec<VanosKind>);

/// What the script needs: the build of the intake in each version. Without one there is nothing to draw.
pub fn payload(v: &Intake) -> Option<Html> {
    (!v.0.units.is_empty()).then(|| data("intakedata", &json!({ "units": v.0.units.iter().map(|u| &u.model).collect::<Vec<_>>() })))
}

pub fn section(e: &Engine, order: &[i64], (v, kinds): &Intake) -> Html {
    let sketch = v.units.iter().any(|u| ["plain", "disa", "ring", "sleeve", "itb"].contains(&u.model["form"].as_str().unwrap_or("")));
    let form = v.units.first().and_then(|u| u.model["form"].as_str()).unwrap_or("");
    let short = v.units.first().is_some_and(|u| ["switch", "flaps", "ring"].iter().any(|k| !u.model[*k].is_null()));
    let way = match form { "" => "", "carb" => ": from the filter through the carburettor to each cylinder", "diesel" => ": from the filter past the turbo into a box, and from there through a pipe to each cylinder", _ => ": from the filter past the throttle into a box, and from there through a pipe to each cylinder" };
    let top = v.units.iter().filter_map(|u| u.model["top"].as_i64()).max().unwrap_or(6500);
    block(Sec { title: "Intake", id: "intake", side: false, first: false }, html! {
        p.wkl { "The intake brings the engine its air" (way) "." @if sketch { " How long that pipe is decides at which engine speed the engine pulls best." } }
        @if let Some(n) = &v.note { p.wkl { (n) } }
        @if !v.units.is_empty() {
            div.xp.wk {
                div.xst { canvas.ecv #incanvas role="img" aria-label={ "The intake of the " (e.code) " at work, cut open. Drag to turn it" } {} }
                div {
                    div.wkp #inpanel {
                        @if v.units.len() > 1 { div.modes role="group" aria-label="Version" { @for (i, u) in v.units.iter().enumerate() { button.tip data-iunit=(i) aria-pressed=(i == 0) { (u.name) } } } }
                        div { p.now #innow { "Idle" } p.soft #insay { "The engine turns slowly, so only a little air comes in." } }
                        @if sketch { div {
                            div.wkc.inc #inchart role="img" aria-label="Sketch: how much the wave in the pipe helps at each engine speed" {}
                            div.wkx aria-hidden="true" { span { "Low revs" } span { "High revs" } }
                            p.key.flush { span style="--k:#5b9fff" { @if short { "Long pipe" } @else { "What the wave adds to the pull" } } span style="--k:#ffb81f" hidden[!short] { "Short pipe" } span.mut { "Sketch, not measured" } }
                        } }
                        div { p.mut { "Engine speed" } div.modes role="group" aria-label="Engine speed" { @for (k, t) in [("idle", "Idle"), ("low", "Low"), ("mid", "Middle"), ("high", "High")] { button.tip data-imode=(k) aria-pressed=(k == "idle") { (t) } } } }
                        div { p.mut { "Right foot" } label.inl { i { "Off" } input #inload type="range" min="0" max="100" value="0" aria-label="How far the driver opens the throttle"; i { "Full" } b #inopen {} } }
                        @if order.len() > 1 { div { p.mut { "Follow one cylinder" } div.modes.incy role="group" aria-label="Follow one cylinder" { @for c in 1..=order.len() { button.tip data-icyl=(c) aria-pressed="false" { (c) } } } } }
                        div.drow { button.solid #inrun { "Stop" } label.rev { b #inrpm { "800" } span { "rpm" } input type="range" min="500" max=(top) step="100" value="800" aria-label="Engine speed"; } span.mut { "Slowed down " span #inslow { "60" } " times" } }
                    }
                    h3.h3.sub { "How it works" }
                    @for (i, k) in kinds.iter().enumerate() { div data-iof=(i) hidden[i > 0] { @for (n, p) in k.steps.iter().enumerate() { article.pt.wks data-lit=(p.focus) { h3 { button { span.wkn { (n + 1) } (p.name) } } @if let Some(t) = &p.text { p.tx { (t) } } } } } }
                }
            }
            div.duo.under2 {
                div {
                    @if let Some(t) = &v.feel { h3.h3.sub { "What you feel" } p.wkt { (t) } }
                    @if let Some(t) = &v.first { h3.h3.sub { "When it came" } p.wkt { (t) } }
                    @if let Some(t) = &v.built { h3.h3.sub { "How true the picture is" } p.wkt { (t) @if sketch { " The wave runs at the speed of sound; we draw it slower. The curve is a sketch." } } }
                }
                div {
                    h3.h3.sub { "Figures" }
                    @for (i, u) in v.units.iter().enumerate() { div data-iof=(i) hidden[i > 0] { (pairs(u.years.iter().map(|y| ("Years", y.as_str())).chain(u.facts.iter().map(|f| (f.k.as_str(), f.v.as_str()))))) } }
                    @if !v.wear.is_empty() { h3.h3.sub { "What wears" } (pairs(v.wear.iter().map(|w| (w.what.as_str(), format!("{}{}", w.sign.as_deref().unwrap_or(""), w.fix.as_ref().map(|f| format!(" Cure: {f}.")).unwrap_or_default()))))) }
                }
            }
        }
    })
}

/// The part of the parts list that leads to the section.
pub fn leads(e: &Engine, v: &Intake) -> &'static str {
    if v.0.units.is_empty() { return "" }
    ["intake", "throttles"].into_iter().find(|k| e.parts.iter().any(|p| p.id == *k)).unwrap_or("")
}

/// Adds the first build of the intake to what the 3D engine gets, and the button that shows it.
pub fn fit(run: &mut Running, unit: &VanosUnit) {
    let mut m = unit.model.clone();
    m["top"] = run.top_rpm.into();
    if let Value::Object(spec) = &mut run.spec { spec.insert("intake".into(), m); }
    if !run.focus.iter().any(|f| f.id == "intake") { run.focus.push(Focus { id: "intake".into(), name: "Intake".into() }) }
}
