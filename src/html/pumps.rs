//! Two sections of the engine page: the oil pump, and the coolant with its pump. Each shows the pump at work and says in steps how it works.
//! Where we have not found the pump of an engine, there are words and no picture.
use super::*;
use serde_json::{json, Value};

pub type PumpSet = (Pumps, Vec<VanosKind>, Vec<VanosKind>);

/// Air cools a few old engines, so they have no coolant and no pump.
fn by_air(p: &Pumps) -> bool { p.water.kind.as_deref() == Some("none") }
pub fn title(p: &Pumps) -> &'static str { if by_air(p) { "Cooling" } else { "Coolant and water pump" } }

/// What the script needs. Without a known pump there is nothing to draw.
pub fn payload((p, ..): &PumpSet) -> Option<Html> {
    (p.oil.model.is_some() || p.water.model.is_some()).then(|| data("pumpsdata", &json!({ "oil": p.oil.model, "water": p.water.model, "files": [assets::url("drive3d.js"), assets::url("pumps3d.js")] })))
}

fn steps(p: &Pump, kinds: &[VanosKind]) -> Html {
    let own = |f: &str| p.steps.iter().find(|s| s.focus == f);
    let warm = p.model.as_ref().and_then(|m| Some((m["opens"].as_f64()?, m["mapped"] == true)));
    html! {
        h3.h3.sub { "How it works" }
        @for (n, s) in kinds.iter().flat_map(|k| &k.steps).enumerate() {
            @let s = own(&s.focus).unwrap_or(s);
            article.pt.wks data-lit=(s.focus) {
                h3 { button { span.wkn { (n + 1) } (s.name) } }
                p.tx {
                    @if s.focus == "drive" && let Some(d) = &p.drive { (d) } @else { (s.text.as_deref().unwrap_or("")) }
                    @if s.focus == "thermostat" && let Some((t, mapped)) = warm { " In this engine that happens at " (tidy(t)) " °C" @if mapped { ", or sooner when the engine computer heats the wax" } "." }
                }
            }
        }
    }
}

fn wear(w: &[Fault]) -> Html {
    html! { @if !w.is_empty() { h3.h3.sub { "What wears or fails" } (pairs(w.iter().map(|w| (w.what.as_str(), [w.sign.clone(), w.fix.as_ref().map(|f| format!("Cure: {f}.")), w.years.clone()].into_iter().flatten().collect::<Vec<_>>().join(" "))))) } }
}

fn modes(list: &[(&str, &str)]) -> Html {
    html! { div { p.mut { "What the car is doing" } div.modes role="group" aria-label="What the car is doing" { @for (i, (k, t)) in list.iter().enumerate() { button.tip data-pmode=(k) aria-pressed=(i == 0) { (t) } } } } }
}

fn speed(from: i64, to: i64, at: i64) -> Html {
    html! { div.drow { button.solid.pprun { "Stop" } label.rev { b.pprpm { (thousands(at)) } span { "rpm" } input type="range" min=(from) max=(to) step="100" value=(at) aria-label="Engine speed"; } span.mut { "Slowed down " span.ppslow { "60" } " times" } } }
}

pub fn oil(e: &Engine, (p, kinds, _): &PumpSet) -> Html {
    let o = &p.oil;
    let model = o.model.as_ref();
    let kind = o.kind.as_deref().unwrap_or("");
    let holds_back = ["shift", "slide", "pendulum"].contains(&kind);
    let known = model.is_some_and(|m| m["bar"].is_array());
    let top = model.and_then(|m| m["top"].as_i64()).unwrap_or(6500);
    block(Sec { title: "Oil pump", id: "oilpump", side: false, first: false }, html! {
        p.wkl { "The oil pump draws oil from the sump and presses it to every bearing. Without that film of oil the metal parts would touch, and the engine would be ruined within minutes." }
        p.wkl { (o.text) }
        @if model.is_some() {
            div.xp.wk {
                div.xst { canvas.ecv #opcanvas role="img" aria-label={ "The oil pump of the " (e.code) " at work, cut open. Drag to turn it" } {} }
                div {
                    div.wkp {
                        div { p.now { "Idle" } p.soft { "The pump turns slowly. All of its oil goes to the engine." } }
                        div {
                            div.wkc.ppchart role="img" aria-label="Sketch: how much oil the pump moves and how high the pressure is at each engine speed" {}
                            div.wkx aria-hidden="true" { span { "Idle" } span { "Engine speed" } span { "Red line" } }
                            p.key.flush {
                                span style="--k:#e8983a" { "Oil the pump moves" }
                                @if holds_back { span.dash style="--k:#e8983a" { "A pump that cannot hold back" } } @else { span style="--k:#f3efe8" { "Oil the engine takes" } }
                                span style="--k:#5b9fff" { "Pressure" } span.mut { "Sketch, not measured" }
                            }
                        }
                        p.ppval { span.mut { "Oil pressure now" } b.ppbar { @if known { "rising" } @else { "low" } } }
                        (modes(&[("idle", "Idle"), ("easy", "Easy driving"), ("full", "Full power"), ("high", "High revs")]))
                        (speed(500, top, 800))
                    }
                    (steps(o, kinds))
                }
            }
        }
        @if !o.path.is_empty() {
            h3.h3.sub { "The way of the oil through the engine" }
            ol.opath { @for (i, s) in o.path.iter().enumerate() { li { b { (i + 1) ". " (s.name) } p.tx { (s.text.as_deref().unwrap_or("")) } } } }
            @if o.run.is_some() { p.wkl { a.lk href="#top" data-show="oil" data-look="oilway" { "See it move through crankshaft, rods and pistons" } } }
        }
        div.duo.under2 {
            div {
                h3.h3.sub { "Figures" } (kv(&o.facts))
            }
            div {
                (wear(&o.wear))
                @if model.is_some() { h3.h3.sub { "How true the picture is" } p.wkt { "The shapes that move the oil are true to how such a pump works: nothing overlaps and the chambers seal as they should. The size, the housing and the pipes are drawn by eye, because BMW gives no measures. The curves are a sketch" @if known { "; the figures in bar are BMW’s." } @else { ". We have not found the pressure in bar." } } }
            }
        }
    })
}

pub fn water(e: &Engine, (p, _, kinds): &PumpSet) -> Html {
    let w = &p.water;
    let own = w.model.as_ref().is_some_and(|m| m["type"] == "electric");
    let coolant: Vec<&Liquid> = e.liquids.iter().filter(|l| l.name.contains("oolant")).collect();
    let bar = |k: &str, name: &str, mine: bool| html! { div.ppb data-pbar=(k) { span { (name) @if mine { em { "this engine" } } } i { u {} } } };
    block(Sec { title: title(p), id: "coolant", side: false, first: false }, html! {
        @if by_air(p) { p.wkl { (w.text) } } @else {
            p.wkl { "The coolant carries the heat of the engine to the radiator. The water pump keeps it moving, and a thermostat decides which way it takes." }
            p.wkl { (w.text) }
            @if let Some(t) = &w.way { p.wkl { (t) } }
            @if w.run.is_some() { p.wkl { a.lk href="#top" data-show="water" { "See it move through the whole engine" } } }
            @if w.model.is_some() {
                div.xp.wk {
                    div.xst { canvas.ecv #wpcanvas role="img" aria-label={ "The coolant of the " (e.code) " on its way through pump, engine, thermostat and radiator. Drag to turn it" } {} }
                    div {
                        div.wkp {
                            div { p.now { "Cold start: the small round" } p.soft { "The thermostat is shut. The coolant runs in a short circle and warms up fast." } }
                            div.ppbs {
                                p.mut { "How much coolant moves" }
                                (bar("need", "The engine needs", false)) (bar("belt", "A pump on the belt gives", !own)) (bar("elec", "An electric pump gives", own))
                            }
                            div.ppvals { p.ppval { span.mut { "Coolant" } b.ppheat { "cold" } } p.ppval { span.mut { "Way to the radiator" } b.ppopen { "shut" } } }
                            (modes(&[("cold", "Cold start"), ("town", "In town"), ("motorway", "Motorway"), ("off", "Just switched off")]))
                            div.modes role="group" aria-label="View" { button.tip data-pview="all" aria-pressed="true" { "The whole round" } button.tip data-pview="pump" aria-pressed="false" { "Only the pump" } }
                            (speed(600, 5200, 1100))
                        }
                        (steps(w, kinds))
                    }
                }
            }
        }
        div.duo.under2 {
            @if !by_air(p) { div {
                h3.h3.sub { "Coolant in this engine" }
                @if coolant.is_empty() { p.wkt { "We have not found yet which coolant this engine takes, and how much." } }
                @for l in &coolant {
                    @if coolant.len() > 1 { p.mut { (l.name) } }
                    (pairs([("Type", &l.spec), ("Amount", &l.amount), ("Change it", &l.every), ("Good to know", &l.note)].into_iter().filter_map(|(k, v)| Some((k, v.as_deref()?)))))
                }
                @if !e.liquids.is_empty() { p.tx.ppl { a.lk href="#liquids" { "See all liquids of this engine" } } }
            } }
            div {
                @if !w.facts.is_empty() { h3.h3.sub { "Pump and thermostat" } (kv(&w.facts)) }
                (wear(&w.wear))
                @if w.model.is_some() { h3.h3.sub { "How true the picture is" } p.wkt { "The order of the parts is right. The pipes are drawn as a plan, not as they lie in the car, and one row of cylinders stands for the whole engine. The colours show more difference in heat than there is, and the bars are a sketch: BMW gives no figures for them." } }
            }
        }
    })
}

/// Adds the pumps to what the 3D engine gets, and to each pump what it needs to know about the engine.
pub fn fit(run: &mut Running, p: &mut Pumps) {
    if by_air(p) { run.focus.retain(|f| f.id != "water"); }
    if run.spec["layout"] == "flat" || run.spec["layout"] == "motor" { p.oil.run = None; p.water.run = None; }
    let n = run.spec["cylinders"].as_i64().unwrap_or(4);
    let row = if run.spec["layout"] == "inline" || n < 2 { n } else { n / 2 };
    for m in [&mut p.oil.model, &mut p.water.model].into_iter().flatten() { m["top"] = run.top_rpm.into(); m["row"] = row.into(); }
    if let Value::Object(spec) = &mut run.spec && (p.oil.run.is_some() || p.water.run.is_some()) { spec.insert("pumps".into(), json!({ "oil": p.oil.run, "water": p.water.run })); }
}
