//! The turbocharger on the engine page: the controls on the big picture and the steps in words.
use super::*;
use serde_json::{json, Value};

/// One way in which the engine was charged. An engine can have more than one, for example one turbo or two in stages.
pub struct Setup(Value);

impl Setup {
    fn is(&self, k: &str) -> bool { self.0[k].as_bool() == Some(true) }
    fn text(&self, k: &str) -> &str { self.0[k].as_str().unwrap_or("") }
    fn n(&self, k: &str) -> i64 { self.0[k].as_i64().unwrap_or(1) }
}

pub struct Step { pub part: &'static str, pub name: &'static str, pub text: String, rev: f64 }

/// What the page says about the turbo of one engine. All of it may be missing.
#[derive(serde::Deserialize, Default)]
#[serde(default)]
struct About { lead: String, answer: String, built: String, facts: Vec<Kv>, wear: Vec<Kv>, doubts: Vec<String>, sources: Vec<String> }

/// `first`: the version that the page opens with, the one with the most turbos.
pub struct Turbo { pub sets: Vec<Setup>, pub first: usize, about: About, diesel: bool, cylinders: usize }

/// Turns 1, 2 and 4 into "one, two or four turbos".
pub fn many(counts: &[i64]) -> String {
    let mut n = counts.to_vec();
    n.sort_unstable();
    n.dedup();
    let words: Vec<String> = n.iter().map(|n| match n { 1 => "one".into(), 2 => "two".into(), 3 => "three".into(), 4 => "four".into(), n => n.to_string() }).collect();
    let Some((last, rest)) = words.split_last() else { return String::new() };
    let all = if rest.is_empty() { last.clone() } else { format!("{} or {last}", rest.join(", ")) };
    format!("{all} turbo{}", if n == [1] { "" } else { "s" })
}

impl Turbo {
    pub fn read(run: &Running) -> Option<Turbo> {
        let base = run.spec["turbo"].as_object()?;
        let mut sets: Vec<Setup> = base.get("sets").and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_object)
            .map(|s| { let mut all = base.clone(); all.extend(s.clone()); Setup(Value::Object(all)) }).collect();
        if sets.is_empty() { sets.push(Setup(Value::Object(base.clone()))) }
        let about = base.get("about").and_then(|v| serde_json::from_value(v.clone()).ok()).unwrap_or_default();
        let first = (0..sets.len()).rev().max_by_key(|&i| sets[i].n("count")).unwrap_or(0);
        Some(Turbo { sets, first, about, diesel: run.spec["fuel"] == "Diesel", cylinders: run.order.len() })
    }
    /// How many turbos, in words. Versions of one engine can differ.
    pub fn many(&self) -> String { many(&self.sets.iter().map(|s| s.n("count")).collect::<Vec<_>>()) }

    /// The switch between the versions: the number of turbos with a car that had them and its power, or the name of the version when the number stays the same.
    pub fn switch(&self) -> Html {
        let differ = self.sets.iter().any(|s| s.n("count") != self.sets[0].n("count"));
        html! { @if self.sets.len() > 1 { div.modes.tbsw role="group" aria-label=(if differ { "Number of turbos" } else { "Version" }) { @for (i, s) in self.sets.iter().enumerate() {
            button.tip data-tbset=(i) aria-pressed=(i == self.first) { @if differ { (s.n("count")) (if s.n("count") == 1 { " turbo" } else { " turbos" }) @if !s.text("car").is_empty() { small { (s.text("car")) @if let Some(k) = s.0["kw"].as_i64() { ", " (k) " kW" } } } } @else { (s.text("name")) } }
        } } } }
    }

    /// The way of the gas and the air, from one cylinder round to the next.
    pub fn steps(&self, s: &Setup) -> Vec<Step> {
        let step = |part, name, text: &str, rev| Step { part, name, text: text.into(), rev };
        let (stages, twin, wet) = (s.text("kind") == "stages", s.n("scrolls") == 2, s.text("cooler") == "water");
        let pipes = if twin && self.cylinders == 6 { "Each puff runs through its own pipe. Cylinders 1 to 3 and 4 to 6 keep apart right up to the wheel, so no puff presses back into another cylinder." }
            else if twin && self.cylinders == 4 { "Each puff runs through its own pipe. Cylinders 1 and 4 share one channel, 2 and 3 the other, so no puff presses back into another cylinder." }
            else if twin { "Each puff runs through its own pipe. The pipes cross over, so that two cylinders that fire one full turn apart share a channel. That keeps the pushes even." }
            else if s.text("place") == "hotv" { "Each puff runs through its own short pipe into the middle of the V, where the turbos sit." }
            else if s.n("count") == 2 && !stages && s.text("place") == "outside" { "Each puff runs through its own pipe. The pipes of one bank join just before the turbo of that bank." }
            else if s.n("count") == 2 && !stages { "Each puff runs through its own pipe. The pipes of cylinders 1 to 3 join at the front turbo, those of 4 to 6 at the rear one." }
            else { "Each puff runs through its own pipe. The pipes join just before the turbo." };
        let mut out = vec![
            step("cyl", "The cylinder lets the gas go", "The exhaust valves open. The burnt gas is still hot and under pressure, so a puff shoots out. The piston pushes the rest after it.", 0.0),
            step("pipe", "Through the exhaust pipe", pipes, 0.0),
            step("hot", if stages { "The gas turns the small turbine first" } else { "The gas turns the turbine" }, if stages { "The puff hits the blades and gives the wheel a push. Then the gas runs on to the large turbine and pushes that one too." } else { "The puff hits the blades and gives the wheel a push. Watch the wheel glow and run a little faster each time." }, 0.0),
            step("shaft", "One shaft, two wheels", if s.is("water") { "The turbine and the compressor wheel sit on the same shaft. It floats on a thin film of oil. Oil and water carry the heat away." } else { "The turbine and the compressor wheel sit on the same shaft. It floats on a thin film of oil, and the oil carries the heat away." }, 0.05),
            step("cold", "The other wheel presses the air", "The compressor wheel draws cool air through the filter and presses it together. That makes the air hot, so blue turns to orange.", 0.3),
        ];
        match s.text("cooler") {
            "none" => {}
            _ if wet => {
                out.push(step("cooler", "Water cools the air", "The hot air spreads into flat tubes and turns from orange to blue on its way. Water runs the other way between the tubes and takes the heat along.", 0.3));
                out.push(step("wind", "The water has a cooler of its own", "An electric pump sends the warm water to a cooler in front. There the wind takes the heat, and the water runs back.", 0.3));
            }
            _ => out.push(step("cooler", "The intercooler cools the air", "The hot air spreads into flat tubes and turns from orange to blue on its way. Air from outside blows across the fins between the tubes and takes the heat along.", 0.3)),
        }
        out.push(step("intake", "Into the intake pipe", if self.diesel { "The air fills the intake pipe. Cool air takes less room, so more of it goes in." } else { "The air passes the throttle and fills the intake pipe. Cool air takes less room, so more of it goes in." }, 0.3));
        out.push(step("back", "Into the cylinder", "The intake valves open, the piston goes down and draws the air in. More air lets more fuel burn, and that gives more power. Then the next puff leaves, and the round starts again.", 0.25));
        out.push(if stages && s.n("high") > 1 { step("gate", "One turbo after the other", if s.is("lowAll") { "At low revs little gas flows, so one small turbo works with the two large ones. At about 2,600 rpm a flap opens the way to the second small turbo." } else { "Just above idle the first small turbo works alone. At about 1,500 rpm the large one joins. At about 2,700 rpm a flap opens the way to the second small turbo." }, 0.85) }
            else if stages { step("gate", "From the small turbo to the large one", "At low revs all the gas goes to the small turbo, which speeds up fast. Then a flap opens, and more and more gas goes straight to the large one.", 0.85) }
            else if s.is("vanes") { step("gate", "The vanes set the push", "At low revs the vanes stand narrow, so the gas hits the wheel fast. At high revs they open wide and let the full stream through.", 0.85) }
            else { step("gate", "The flap lets gas pass", "When the pressure is high enough, a flap opens. Part of the gas then goes past the wheel, so the turbo does not press too hard.", 0.92) });
        out
    }

    pub fn data(&self) -> Value { json!(self.sets.iter().map(|s| self.steps(s).iter().map(|p| json!({ "part": p.part, "name": p.name, "text": p.text, "rev": p.rev })).collect::<Vec<_>>()).collect::<Vec<_>>()) }

    /// What the sources leave open, and the sources themselves.
    pub fn doubts(&self) -> Vec<String> { self.about.doubts.clone() }
    pub fn sources(&self) -> &[String] { &self.about.sources }

    /// The section about the turbo: its parts alone and larger, a control for the revs, the steps in words, the facts of this engine.
    pub fn section(&self, code: &str, idle: i64, top: i64) -> Html {
        let a = &self.about;
        let full = self.sets.iter().find_map(|s| s.0["bar"].as_f64()).map(|b| format!("{} bar", tidy(b))).unwrap_or_default();
        let rpm = self.sets.iter().find_map(|s| s.0["rpm"].as_f64());
        let lag = |s: &Setup| match () {
            _ if s.text("kind") == "stages" => "When you press the pedal, the wheels first have to speed up. For a moment the boost stays behind: that is turbo lag. A small wheel weighs little and starts fast. So the small turbo helps out until the large one is up to speed.",
            _ if s.is("vanes") => "When you press the pedal, the wheels first have to speed up. For a moment the boost stays behind: that is turbo lag. Narrow vanes make even a little gas hit the wheel fast, so the wait gets shorter.",
            _ if s.text("place") == "hotv" => "When you press the pedal, the wheels first have to speed up. For a moment the boost stays behind: that is turbo lag. Here the turbos sit in the V, close to the exhaust valves. Short pipes keep the puffs strong, so the wait gets shorter.",
            _ if s.n("scrolls") == 2 => "When you press the pedal, the wheels first have to speed up. For a moment the boost stays behind: that is turbo lag. Two channels keep the puffs apart, so each one hits the wheel with full force and the wait gets shorter.",
            _ if s.n("count") == 2 => "When you press the pedal, the wheels first have to speed up. For a moment the boost stays behind: that is turbo lag. Two small wheels weigh less than one large wheel, so the wait gets shorter.",
            _ => "When you press the pedal, the wheels first have to speed up. For a moment the boost stays behind: that is turbo lag. The larger the wheels, the longer the wait.",
        };
        block(Sec { title: "Turbo", id: "turbo", side: false, first: false }, html! {
            @if !a.lead.is_empty() { p.wkl { (a.lead) } }
            div.xp.wk {
                div.xst { canvas.ecv #tbcanvas role="img" aria-label={ "The turbo of the " (code) " at work, cut open. Drag to turn it" } {} }
                div {
                    div.wkp #tbpanel {
                        (self.switch())
                        div { p.now #tbpnow { "The gas of the cylinders turns the turbine." } p.soft #tbpflap { "" } }
                        div {
                            label.wkr { span { "Engine speed" } i { "idle" } input #tbrev type="range" min=(idle) max=(top) step="100" value=(idle) aria-label="Engine speed"; i { "top" } b #tbprpm { (idle) } }
                            div.wkr.tbm { span { "Boost" } i { "none" } div.tbbar aria-hidden="true" { u #tbboost {} } i { "full" } b { (full) } }
                        }
                        div.tbu #tbpu {}
                        (self.key())
                        div.drow { button.solid #tbprun { "Stop" } button.tip #tbkick { "Press the pedal" } span.mut { "Slowed down " span #tbpslow { "60" } " times" } }
                    }
                    h3.h3.sub { "How it works" }
                    @for (i, s) in self.sets.iter().enumerate() { div data-tbof=(i) hidden[i != self.first] {
                        @for (n, p) in self.steps(s).iter().filter(|p| !["cyl", "intake", "back"].contains(&p.part)).map(|p| (p.part, p.name, p.text.as_str(), p.rev)).chain([("lag", "Why the boost comes a moment late", lag(s), 0.0)]).enumerate() {
                            article.pt.wks data-lit=(p.0) data-rev=(p.3) { h3 { button { span.wkn { (n + 1) } (p.1) } } p.tx { (p.2) } }
                        }
                    } }
                }
            }
            div.duo.under2 {
                div {
                    @if !a.answer.is_empty() { h3.h3.sub { "What makes it quick here" } p.wkt { (a.answer) } }
                    h3.h3.sub { "How true the picture is" }
                    p.wkt { (a.built) " The puffs leave each cylinder at the right turn of the crankshaft, but they run slower along the pipes than real gas. The flat tubes of the cooler are fewer and thicker than the real ones."
                        @if let Some(r) = rpm { " The real wheels do up to " (thousands(r as i64)) " turns a minute. On the screen they turn about " (thousands((r / 60.0 / 2.6 / 100.0).round() as i64 * 100)) " times slower than that." }
                        @else { " We slow the wheels down far more than the crankshaft; otherwise you would see only a blur." }
                    }
                }
                div {
                    @if !a.facts.is_empty() { h3.h3.sub { "On this engine" } (kv(&a.facts)) }
                    @if !a.wear.is_empty() { h3.h3.sub { "What wears" } (kv(&a.wear)) }
                }
            }
        })
    }

    /// One colour of the legend. If only some versions have it, it comes and goes with the switch.
    fn mark(&self, colour: &str, name: &str, has: fn(&Setup) -> bool) -> Html {
        let style = format!("--k:{colour}");
        if self.sets.iter().all(has) { return html! { span style=(style) { (name) } } }
        html! { @for (i, _) in self.sets.iter().enumerate().filter(|(_, s)| has(s)) { span style=(style) data-tbof=(i) hidden[i != self.first] { (name) } } }
    }

    fn key(&self) -> Html {
        html! { p.key.flush { span style="--k:#ff5c1c" { "Exhaust gas" } span style="--k:#ffa257" { "Hot air" } span style="--k:#3f92ff" { "Cool air" } (self.mark("#19c9dc", "Air from outside", |s| s.text("cooler") != "none")) (self.mark("#1fd0b4", "Cooling water", |s| s.text("cooler") == "water")) } }
    }

    /// Under the big picture: which cylinder pushes now, what the colours mean.
    pub fn line(&self) -> Html {
        html! { div.tbx #tbx hidden {
            div { p.tbnow #tbnow { "The gas of the cylinders turns the turbine." } p.mut #tbflap { "" } }
            (self.key())
        } }
    }

    /// The card with the steps, beside the engine.
    pub fn tour(&self) -> Html {
        html! { div.tbrun #tbrun hidden role="region" aria-label="Follow the gas" {
            div.tbdots #tbdots {}
            div aria-live="polite" { p.now #tbt {} p.soft #tbs {} }
            div.modes { button.tip #tbprev { "Back" } button.tip #tbnext { "Next" } button.tip #tbstop { "Stop" } }
        }
        div.tbu #tbu hidden role="group" aria-label="The turbos" {} }
    }
}
