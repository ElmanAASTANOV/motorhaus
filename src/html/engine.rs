//! One engine family. The running engine comes first, the cars that had it second, then every part.
use super::*;
use serde_json::{Value, json};

pub fn page(s: &Store, id: i64, e: &Engine) -> Result<Html> {
    let cars = s.engine_cars(id)?;
    let run = e.model.clone().unwrap_or_default();
    let motor = run.spec["layout"] == "motor";
    let diesel = run.spec["fuel"] == "Diesel";
    let vanos = s.vanos(id)?;
    let turbo = turbo::Turbo::read(&run);
    let air = s.intake(id)?;
    let pumps = s.pumps(id)?;
    let direct = run.spec["injection"] == "direct";
    let kw = cars.iter().filter_map(|c| c.2).chain(e.versions.iter().filter_map(|v| v.kw).map(|k| (k.round() as i64, k.round() as i64))).reduce(|a, b| (a.0.min(b.0), a.1.max(b.1)));
    let known: Vec<(&str, &str)> = [("cars", "Cars", !cars.is_empty()), ("inside", "Inside", !e.parts.is_empty()), ("firing", "Firing", !motor), ("intake", "Intake", air.is_some()), ("vanos", "VANOS", vanos.is_some()), ("turbo", "Turbo", turbo.is_some()), ("oilpump", "Oil pump", pumps.is_some()), ("coolant", pumps.as_ref().map_or("", |p| pumps::title(&p.0)), pumps.is_some()), ("liquids", "Liquids", !e.liquids.is_empty()), ("versions", "Versions", !e.versions.is_empty()), ("service", "Service", !e.service.is_empty() || !e.torques.is_empty()), ("faults", "Faults", !e.faults.is_empty())]
        .into_iter().filter(|x| x.2).map(|x| (x.0, x.1)).collect();
    let steps = json!([
        ["Power", if diesel { "The fuel burns and the gas pushes the piston down." } else { "The spark lights the mixture and the gas pushes the piston down." }],
        ["Exhaust", "The exhaust valves open and the rising piston pushes the burnt gas out."],
        ["Intake", if diesel || direct { "The intake valves open and the falling piston draws in air." } else { "The intake valves open and the falling piston draws in air and fuel." }],
        ["Compression", "All valves are shut and the rising piston presses the charge together."],
    ]);
    let idle = 900.min(run.top_rpm.max(500));
    let mut views = vec![("all", "Whole engine"), ("front", "Front"), ("side", "Side")];
    if !motor { views.insert(1, ("outside", "Outside")); views.push(("one", "One cylinder")) }
    // intake, exhaust, VANOS, turbo and intercooler stand in the list of parts, which has the same cameras
    if turbo.is_some() { views.push(("gas", "Gas and air")) }
    if run.spec["pumps"]["oil"]["drive"].is_string() { views.push(("oilpump", "Oil pump")) }
    if !run.spec["pumps"]["oil"].is_null() { views.push(("oilway", "Oil way")) }
    if run.spec["pumps"]["water"]["kind"].is_string() { views.push(("waterpump", "Water pump")) }
    // the part that leads to the VANOS section, and what is not certain about it
    let cam_part = ["vanos", "camshafts"].into_iter().find(|k| e.parts.iter().any(|p| p.id == *k)).unwrap_or("");
    let doubts: Vec<String> = e.doubts.iter().chain(vanos.iter().flat_map(|v| &v.0.doubts)).cloned().chain(turbo.iter().flat_map(|t| t.doubts())).chain(air.iter().flat_map(|v| v.0.doubts.clone())).chain(pumps.iter().flat_map(|v| v.0.doubts.clone())).collect();
    let air_part = air.as_ref().map_or("", |v| intake::leads(e, v));
    let order = run.order.iter().map(|c| c.to_string()).collect::<Vec<_>>().join(", ");
    let body = html! {
        main {
            section.es aria-label={ (e.code) " running" } {
                h1.code style=(format!("--fit:{:.2}cqw;font-size:min(var(--fit),52cqh)", word_size(&e.code) * 0.9)) { (e.code) }
                canvas.ecv data-e="main" role="img" aria-label={ (e.code) " engine running, seen through its walls. Drag to turn it" } {}
                (top("Engines"))
                div.foci style=(format!("--n:{}", run.focus.len())) role="group" aria-label="Show one part" { @for f in &run.focus { button data-focus=(f.id) aria-pressed="false" { (f.name) } } }
                @if let Some(t) = &turbo { (t.tour()) }
                div.deck {
                    div.drow {
                        button.solid #run { "Stop" }
                        label.rev { b #rpm { (thousands(idle)) } span { "rpm" } input type="range" min="500" max=(run.top_rpm.max(1000)) step="100" value=(idle) aria-label="Engine speed"; }
                        span.mut { "Slowed down " span #slow { "60" } " times" }
                        @if turbo.is_some() { button.tip.tbgo #tbgo aria-pressed="false" { "Follow the gas" } }
                        @if let Some(t) = &turbo { (t.switch()) }
                        @if run.spec["vanos"].is_object() { a.lk href="#vanos" data-with="vanos" hidden { "How VANOS works" } }
                        div.vs role="group" aria-label="View" { @for (i, (k, t)) in views.iter().enumerate() { button.tip data-view=(k) aria-pressed=(i == 0) { (t) } } }
                    }
                    @if let Some(t) = &turbo { (t.line()) }
                    @if !motor { div.strip.many[run.order.len() > 9] aria-hidden=[turbo.is_none().then_some("true")] { @for c in &run.order { div data-c=(c) role=[turbo.is_some().then_some("button")] tabindex=[turbo.is_some().then_some("0")] aria-label=[turbo.is_some().then(|| format!("Cylinder {c}, show only its gas"))] { i { u {} } b { (c) } span { "Power" } } } } }
                }
            }
            nav.cnav aria-label="On this page" { a.cn0 href="#short" data-late="" { (e.code) } @for (k, t) in &known { a.cn href={ "#" (k) } data-late="" { (t) } } }
            section.short #short aria-label="In short" { div.in {
                div.say1 {
                    p.name { (e.code) ", " (if e.layout.starts_with('V') { e.layout.clone() } else { e.layout.to_lowercase() }) }
                    p.mut { (e.years) ". " (e.fuel) @if let Some(t) = &turbo { ", " (t.many()) } @else if e.turbo { ", turbo" } }
                    p.soft.story { (e.story.as_deref().unwrap_or("")) }
                    p.mut.fine { (run.built) }
                }
                (figures(&[("Power", range(kw), "kW"), ("Size", e.size.clone(), ""), ("Red line", run.red_line.map(thousands), "rpm"), ("Cars", (!cars.is_empty()).then(|| cars.len().to_string()), "")]))
            } }
            @if !cars.is_empty() { (block(Sec { title: "Cars that had it", id: "cars", side: false, first: false }, html! { div.egrid { @for (c, models, _) in &cars { (card(s, c, 1.5, cars::CARD, &some_of(models, 12))) } } })) }
            @if !e.parts.is_empty() { section.sec #inside aria-label="Inside" { div.in {
                h2.h2.gap { "Inside" }
                div.xp {
                    div.xst { canvas.ecv data-e="part" role="img" aria-label="The part you read about, lit up in the running engine" {} }
                    div #parts { @for p in &e.parts { article.pt data-part=(p.id) data-shows=(p.shows.as_deref().unwrap_or("")) {
                        h3 { button { (p.name) } }
                        @if let Some(m) = &p.material { p.mat { (m) } } @if let Some(t) = &p.text { p.tx { (t) } }
                        @if let Some(i) = &p.image { div.pic { (picture(s, i, p.caption.as_deref().unwrap_or(&p.name), Fit::later("(max-width: 820px) 92vw, 42vw"))) } p.pc { (p.caption.as_deref().unwrap_or("")) } }
                        @if !p.facts.is_empty() { (kv(&p.facts)) }
                        @if vanos.as_ref().is_some_and(|v| !v.0.units.is_empty()) && p.id == cam_part { p.tx { a.lk href="#vanos" { "See VANOS at work" } } }
                        @if pumps.is_some() && p.id == "oilpump" { p.tx { a.lk href="#oilpump" { "See the oil pump at work" } } }
                        @if pumps.is_some() && p.id == "waterpump" { p.tx { a.lk href="#coolant" { "See the coolant on its way" } } }
                        @if !air_part.is_empty() && p.id == air_part { p.tx { a.lk href="#intake" { "See the intake at work" } } }
                    } } }
                }
            } } }
            @if !motor { (block(Sec { title: "How it fires", id: "firing", side: false, first: false }, html! { div.fire {
                div { canvas.ecv data-e="one" role="img" aria-label="One cylinder, working" {} }
                div {
                    p.fstep.q0 #step { "Power" } p.soft.stepx #stepx { (steps[0][1].as_str().unwrap_or("")) }
                    div.fwrap {
                        div.fnum aria-hidden="true" { @for c in &run.order { span { (c) } } }
                        div.fch role="img" aria-label={ "Which cylinder does what over two turns. Firing order " (order) } {
                            @for a in fires_at(&run) { div.frow { @for q in 0..4 { (bar(a, q)) } } }
                            div.fline {} div.fax aria-hidden="true" { span { "0" } span { "One turn" } span { "Two turns" } }
                        }
                    }
                    p.key aria-hidden="true" { span style="--k:#ff6a35" { "Power" } span style="--k:#4a4643" { "Exhaust" } span style="--k:#2b6fd6" { "Intake" } span style="--k:#7ba9ea" { "Compression" } }
                    p.mut.under1 {
                        @if run.order.len() > 1 { "Firing order " (order) ". " @if run.order.len() != 10 { "A cylinder fires every " (tidy(720.0 / run.order.len() as f64)) " degrees. " } }
                        @if !run.order_known && run.order.len() > 1 { "The order is the usual one for this layout; we have not found it for this engine. " }
                        "Drag across the chart to turn the engine by hand."
                    }
                }
            } })) }
            @if let Some(v) = &air { (intake::section(e, &run.order, v)) }
            @if let Some((v, kinds)) = &vanos { (vanos_block(e, v, kinds)) }
            @if let Some(t) = &turbo { (t.section(&e.code, idle, run.top_rpm.max(1000))) }
            @if let Some(p) = &pumps { (pumps::oil(e, p)) (pumps::water(e, p)) }
            @if !e.liquids.is_empty() { (block(Sec { title: "Liquids", id: "liquids", side: false, first: false }, liquids(&e.liquids))) }
            @if !e.versions.is_empty() { (block(Sec { title: "Versions", id: "versions", side: false, first: false }, versions(&e.versions))) }
            @if !e.service.is_empty() || !e.torques.is_empty() { (block(Sec { title: "Service", id: "service", side: false, first: false }, html! { div.duo {
                @if !e.service.is_empty() { div { (pairs(e.service.iter().map(|x| (x.what.clone(), [x.every.as_ref().map(|v| format!("every {}", v.trim_start_matches("every "))), x.note.clone()].into_iter().flatten().collect::<Vec<_>>().join("; "))))) } }
                @if !e.torques.is_empty() { div { h3.h3.sub { "Bolt torques" } (pairs(e.torques.iter().map(|t| (t.what.clone(), if t.nm.contains("Nm") { t.nm.clone() } else { format!("{} Nm", t.nm) })))) } }
            } })) }
            @if !e.faults.is_empty() { (block(Sec { title: "What goes wrong", id: "faults", side: false, first: false }, html! { @for f in &e.faults { div.first.fault {
                p { (f.what) } div.soft { @if let Some(x) = &f.sign { (capital(x)) "." } @if let Some(x) = &f.fix { span.cure { "Cure: " (x) } } @if let Some(y) = &f.years { span { (capital(y)) } } }
            } } })) }
            @if let Some(p) = &e.photo { section.sec #photo aria-label="The real engine" { div.in { div.real.cut[p.cutout] { (picture(s, &p.image, p.caption.as_deref().unwrap_or(&e.code), Fit::later("(max-width: 1440px) 92vw, 1328px"))) } p.mut { (p.caption.as_deref().unwrap_or("")) } } } }
            @if !e.known_for.is_empty() { (aside("Good to know", lines(&e.known_for))) }
            @if !e.firsts.is_empty() { (section("What was new here", firsts(&e.firsts))) }
            @if e.before.is_some() || e.after.is_some() { (aside("In the family line", html! { ul.tl.kin { @for (t, x) in [("Before it", &e.before), ("After it", &e.after)] { @if let Some(x) = x { li { span.mut { (t) } span { (family(s, x)?) } } } } } })) }
        }
        (foot("Where sources differ or are thin", &doubts, html! {
            @if let Some(p) = &e.photo { "Photo: " (p.caption.as_deref().unwrap_or("")) ", by " (p.author.as_deref().unwrap_or("not named")) ". " }
            "Sources: " (hosts(e.sources.iter().chain(vanos.iter().flat_map(|v| &v.0.sources)).chain(turbo.iter().flat_map(|t| t.sources())).chain(air.iter().flat_map(|v| &v.0.sources)).chain(pumps.iter().flat_map(|v| &v.0.sources)).map(String::as_str).chain(e.photo.as_ref().and_then(|p| p.source.as_deref())).chain(e.parts.iter().filter_map(|p| p.source.as_deref())))) "."
        }))
        @if let Some((v, _)) = &vanos && !v.units.is_empty() { (data("vanosdata", &json!({ "units": v.units.iter().map(|u| &u.model).collect::<Vec<_>>(), "files": [assets::url("drive3d.js"), assets::url("vanos3d.js")] }))) }
        @if let Some(d) = air.as_ref().and_then(intake::payload) { (d) }
        @if let Some(d) = pumps.as_ref().and_then(pumps::payload) { (d) }
        (data("engine", &json!({ "spec": run.spec, "tour": turbo.as_ref().map(|t| t.data()), "turbos": turbo.as_ref().map(|t| t.first), "order": run.order, "steps": steps, "three": assets::url("three.min.js"), "engine": assets::url("engine3d.js") })))
    };
    Ok(layout(s, Head { title: &e.code, about: e.story.as_deref().unwrap_or(""), scripts: &["engine.js"], ..Default::default() }, body))
}

/// The units that turn the cams, for the running engine: their measures, and a line in the list of parts next to the timing drive.
pub fn turns(run: &mut Running, unit: &VanosUnit) {
    if let Value::Object(spec) = &mut run.spec { spec.insert("vanos".into(), unit.model.clone()); }
    let at = run.focus.iter().position(|f| f.id == "chain").map_or(run.focus.len(), |i| i + 1);
    run.focus.insert(at, Focus { id: "vanos".into(), name: "VANOS".into() });
}

/// How the cams are turned while the engine runs: the parts at work, a chart of the valve lift, and the steps in words.
fn vanos_block(e: &Engine, v: &Vanos, kinds: &[VanosKind]) -> Html {
    let slider = |k: &str, name: &str| html! { label.wkr data-cam=(k) { span { (name) } i { "late" } input type="range" min="0" max="100" value="0" aria-label={ (name) ", from late to early" }; i { "early" } b {} } };
    block(Sec { title: "VANOS", id: "vanos", side: false, first: false }, html! {
        p.wkl { "VANOS turns the camshafts a little against the crankshaft while the engine runs. So the valves open sooner or later, as the moment asks. The name is short for variable Nockenwellensteuerung, German for variable camshaft control." }
        @if let Some(n) = &v.note { p.wkl { (n) } }
        @if !v.units.is_empty() {
            div.xp.wk {
                div.xst { canvas.ecv #vncanvas role="img" aria-label={ "The VANOS of the " (e.code) " at work, cut open. Drag to turn it" } {} }
                div {
                    div.wkp #vnpanel {
                        @if v.units.len() > 1 { div.modes role="group" aria-label="Version" { @for (i, u) in v.units.iter().enumerate() { button.tip data-vunit=(i) aria-pressed=(i == 0) { (u.name) } } } }
                        div { p.now #vnnow { "Idle" } p.soft #vnsay { "The valves are hardly open together, so the engine runs smoothly." } }
                        div {
                            div.wkc #vnchart role="img" aria-label="How far the valves are open while the crankshaft turns" {}
                            div.wkx aria-hidden="true" { span { "Piston at the bottom" } span { "at the top" } span { "at the bottom" } }
                            p.key.flush { span style="--k:#c2a878" { "Exhaust valves" } span style="--k:#5b9fff" { "Intake valves" } span style="--k:#ff6a35" #vnboth { "Both open" } }
                        }
                        div { p.mut { "As the engine does it" } div.modes role="group" aria-label="What the engine is doing" { @for (k, t) in [("idle", "Idle"), ("part", "Part load"), ("full", "Full power"), ("high", "High revs")] { button.tip data-vmode=(k) aria-pressed=(k == "idle") { (t) } } } }
                        div { p.mut { "By hand" } (slider("i", "Intake cam")) (slider("e", "Exhaust cam")) }
                        div.drow { button.solid #vnrun { "Stop" } label.rev { b #vnrpm { "800" } span { "rpm" } input type="range" min="600" max="6500" step="100" value="800" aria-label="Engine speed"; } span.mut { "Slowed down " span #vnslow { "60" } " times" } }
                    }
                    h3.h3.sub { "How it works" }
                    @for (i, k) in kinds.iter().enumerate() { div data-vof=(i) hidden[i > 0] { @for (n, p) in k.steps.iter().enumerate() { article.pt.wks data-lit=(p.focus) { h3 { button { span.wkn { (n + 1) } (p.name) } } @if let Some(t) = &p.text { p.tx { (t) } } } } } }
                }
            }
            div.duo.under2 {
                div {
                    @if let Some(t) = &v.feel { h3.h3.sub { "What you feel" } p.wkt { (t) } }
                    @if let Some(t) = &v.first { h3.h3.sub { "When it came" } p.wkt { (t) } }
                    @if let Some(t) = &v.built { h3.h3.sub { "How true the picture is" } p.wkt { (t) " When the cams move follows our own simple rule, not BMW’s table." } }
                }
                div {
                    h3.h3.sub { "Figures, in degrees of the crankshaft" }
                    @for (i, u) in v.units.iter().enumerate() { div data-vof=(i) hidden[i > 0] { (pairs(u.years.iter().map(|y| ("Years", y.as_str())).chain(u.facts.iter().map(|f| (f.k.as_str(), f.v.as_str()))))) } }
                    @if !v.wear.is_empty() { h3.h3.sub { "What wears" } (pairs(v.wear.iter().map(|w| (w.what.as_str(), format!("{}{}", w.sign.as_deref().unwrap_or(""), w.fix.as_ref().map(|f| format!(" Cure: {f}.")).unwrap_or_default()))))) }
                }
            }
        }
    })
}

/// The turn of the crank, in degrees of two turns, at which each cylinder fires.
fn fires_at(run: &Running) -> Vec<f64> {
    let n = run.order.len();
    let even = |i: usize| i as f64 * 720.0 / n as f64;
    if n != 10 || run.spec["layout"] != "v" { return (0..n).map(even).collect() }
    // a V10 with two rods on one pin fires unevenly: the second bank follows the first by the angle between them
    let bank = run.spec["bank_angle"].as_f64().unwrap_or(90.0);
    let first: Vec<i64> = run.order.iter().copied().filter(|c| *c <= 5).collect();
    let at = |c: i64| first.iter().position(|x| *x == c).map_or(0.0, |i| i as f64 * 144.0);
    run.order.iter().map(|&c| if c <= 5 { at(c) } else { (at(c - 5) + bank) % 720.0 }).collect()
}

/// One of the four strokes in the chart; a stroke that runs past the end starts again on the left.
fn bar(a: f64, q: usize) -> Html {
    let from = (a + q as f64 * 180.0) % 720.0;
    let over = from + 180.0 - 720.0;
    let class = format!("s{q}");
    html! { span class=(class) style=(format!("left:{:.3}%;width:{:.3}%", from / 7.2, f64::min(180.0, 720.0 - from) / 7.2)) {} @if over > 0.0 { span class=(class) style=(format!("left:0;width:{:.3}%", over / 7.2)) {} } }
}

/// The oils and other liquids, with the amount in large figures.
pub fn liquids(l: &[Liquid]) -> Html {
    html! { div.liq { @for l in l { div {
        h3.h3 { (l.name) }
        @match l.amount.as_deref().and_then(litres) {
            Some((n, rest)) => { b { (n) small { " litres" } } @if !rest.is_empty() { p.mut { (rest) } } },
            None => b.wd { (l.amount.as_deref().or(l.spec.as_deref()).unwrap_or("")) },
        }
        @if l.amount.is_some() { @if let Some(x) = &l.spec { p.soft { (x) } } }
        @if let Some(x) = &l.every { p.soft { @if x.starts_with(|c: char| c.is_ascii_digit()) { "Every " } (x) } }
        @if let Some(x) = &l.note { p.mut { (x) } }
    } } } }
}

/// `5.5 litres with filter` becomes (`5.5`, `with filter`)
fn litres(a: &str) -> Option<(&str, &str)> {
    let end = a.find(|c: char| !c.is_ascii_digit() && c != '.' && c != ',')?;
    let rest = a[end..].trim_start();
    let rest = ["litres", "litre", "l"].into_iter().find_map(|u| rest.strip_prefix(u)).filter(|r| !r.starts_with(char::is_alphabetic))?;
    (end > 0).then(|| (&a[..end], rest.trim_matches([' ', ','])))
}

fn versions(l: &[Version]) -> Html {
    let has = |f: &dyn Fn(&Version) -> bool| l.iter().any(f);
    let (size, comp, red, differs, nm, yrs) = (has(&|v| v.cc.is_some() || v.bore.is_some()), has(&|v| v.compression.is_some()), has(&|v| v.redline.is_some()), has(&|v| v.differs.is_some()), has(&|v| v.nm.is_some()), has(&|v| v.years.is_some()));
    html! { div.wide { table.mt.vers {
        thead { tr { th scope="col" { "Version" } @if size { th scope="col" { "Size" } } th scope="col" { "Power" } @if nm { th scope="col" { "Torque" } } @if comp { th scope="col" { "Compression" } } @if red { th scope="col" { "Red line" } } th scope="col" { "Used in" } @if yrs { th scope="col" { "Years" } } @if differs { th scope="col" { "What is different" } } } }
        tbody { @for (i, v) in l.iter().enumerate() {
            @let same = i > 0 && l[i - 1].code == v.code;
            tr.again[same] {
                th scope="row" { @if !same { (v.code.as_deref().unwrap_or("")) } }
                @if size { td.n { @if !same { @if let Some(c) = v.cc { (thousands(c)) " cc" } @if let (Some(b), Some(t)) = (v.bore, v.stroke) { span.mut.below { (tidy(b)) " x " (tidy(t)) " mm" } } } } }
                td.n { @if let Some(k) = v.kw { (power(k)) } @if let Some(r) = v.rpm { span.mut.below { "at " (thousands(r)) " rpm" } } }
                @if nm { td.n { @if let Some(x) = v.nm { (tidy(x)) " Nm" } } }
                @if comp { td.n { (v.compression.as_deref().unwrap_or("")) } }
                @if red { td.n { @if let Some(r) = v.redline { (thousands(r)) " rpm" } } }
                td { (v.cars.as_deref().unwrap_or("")) }
                @if yrs { td.n { (v.years.as_deref().unwrap_or("")) } }
                @if differs { td.soft.diff { (v.differs.as_deref().unwrap_or("")) } }
            }
        } }
    } } }
}

/// The engines before and after, as links where we have a page.
fn family(s: &Store, text: &str) -> Result<Html> {
    let names: Vec<&str> = text.split([',', '/']).flat_map(|x| x.split(" and ")).map(str::trim).filter(|x| !x.is_empty()).collect();
    let mut out = html! {};
    for (i, n) in names.iter().enumerate() {
        let link = s.engine_name(n)?;
        out = html! { (out) @if i > 0 { ", " } @match link { Some(k) => a.lk href={ "/engines/" (k) } { (n) }, None => (n) } };
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn amounts() {
        assert_eq!(litres("5.5 litres with filter"), Some(("5.5", "with filter")));
        assert_eq!(litres("7,5 l, with filter"), Some(("7,5", "with filter")));
        assert_eq!(litres("6.5 litres"), Some(("6.5", "")));
        assert_eq!(litres("5 lbs"), None);
        assert_eq!(litres("lifetime"), None);
    }
    #[test]
    fn cylinders_fire_in_turn() {
        let run = |order: Vec<i64>, spec| Running { order, spec, ..Default::default() };
        assert_eq!(fires_at(&run(vec![1, 5, 3, 6, 2, 4], json!({"layout": "inline"}))), [0.0, 120.0, 240.0, 360.0, 480.0, 600.0]);
        assert_eq!(fires_at(&run(vec![1, 6, 5, 10, 2, 7, 3, 8, 4, 9], json!({"layout": "v", "bank_angle": 90})))[..4], [0.0, 90.0, 144.0, 234.0]);
    }
}
