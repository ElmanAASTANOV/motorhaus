//! What a car, an engine, a gearbox and a rim are made of. The same shapes are read from data/*.json and from the database.
use serde::{Deserialize, Serialize};
use serde_json::Value;

macro_rules! shape {
    ($($(#[$m:meta])* $name:ident { $($(#[$f:meta])* $field:ident : $ty:ty),* $(,)? })*) => {$(
        $(#[$m])* #[derive(Debug, Clone, Default, Deserialize, Serialize)] #[serde(default, deny_unknown_fields)]
        pub struct $name { $($(#[$f])* pub $field: $ty),* }
    )*};
}

type Text = Option<String>;

shape! {
    Kv { k: String, v: String }
    First { year: Option<i64>, model: Text, what: String }
    Pic { image: String, caption: Text, author: Text, source: Text, cutout: bool }

    Engine {
        key: String, code: String, layout: String, kind: String, turbo: bool, fuel: String, years: String, year: Option<i64>, size: Text, story: Text, m: bool,
        photo: Option<Pic>, specs: Vec<Kv>, known_for: Vec<String>, firsts: Vec<First>, before: Text, after: Text, doubts: Vec<String>, sources: Vec<String>,
        model: Option<Running>, parts: Vec<Part>, versions: Vec<Version>, liquids: Vec<Liquid>, service: Vec<Service>, torques: Vec<Torque>, faults: Vec<Fault>,
    }
    /// What the 3D engine needs: `spec` goes to the browser as it is.
    Running { spec: Value, order: Vec<i64>, order_known: bool, top_rpm: i64, red_line: Option<i64>, built: String, focus: Vec<Focus> }
    Focus { id: String, name: String }
    Part { id: String, name: String, material: Text, text: Text, shows: Text, facts: Vec<Kv>, image: Text, caption: Text, author: Text, source: Text }
    Version { code: Text, cc: Option<i64>, bore: Option<f64>, stroke: Option<f64>, kw: Option<f64>, rpm: Option<i64>, nm: Option<f64>, compression: Text, redline: Option<i64>, cars: Text, years: Text, differs: Text }
    Liquid { id: Text, name: String, spec: Text, amount: Text, every: Text, note: Text }
    Service { what: String, every: Text, note: Text }
    Torque { what: String, nm: String }
    Fault { what: String, sign: Text, fix: Text, years: Text }
    /// data/vanos.json: how each kind of VANOS works, and which engine has which. data/intakes.json has the same form.
    VanosFile { kinds: Vec<VanosKind>, engines: Vec<Vanos> }
    VanosKind { kind: String, name: String, steps: Vec<LitPart> }
    /// The VANOS of one engine. Without a unit there is only a note: we do not draw what no paper shows.
    Vanos { engine: String, /** which of the units stands in the running engine; the first if not named */ run: Option<usize>, units: Vec<VanosUnit>, note: Text, built: Text, feel: Text, wear: Vec<Fault>, first: Text, doubts: Vec<String>, sources: Vec<String> }
    /// data/pumps.json: how each kind of oil pump and water pump works, and which engine has which.
    PumpFile { oil: Vec<VanosKind>, water: Vec<VanosKind>, engines: Vec<Pumps> }
    Pumps { engine: String, oil: Pump, water: Pump, doubts: Vec<String>, sources: Vec<String> }
    /// Without a `kind` we have not found the pump. `model` is the pump alone and `run` the pump on the running engine; both go to the browser as they are. `steps` replaces words of the kind.
    Pump { kind: Text, text: String, drive: Text, facts: Vec<Kv>, model: Option<Value>, run: Option<Value>, steps: Vec<LitPart>, wear: Vec<Fault>, way: Text, path: Vec<LitPart> }
    /// `how` names the kind; `model` goes to the browser as it is, in degrees of the crankshaft and mm.
    VanosUnit { name: String, how: String, years: Text, model: Value, facts: Vec<Kv> }

    Gearbox {
        key: String, code: String, aka: Vec<String>, #[serde(rename = "match")] matches: Vec<String>, maker: Text, kind: Text, gears: Option<i64>, years: Text, story: Text,
        max_nm: Option<f64>, weight_kg: Option<f64>, ratios: Vec<Ratio>, specs: Vec<Kv>, known_for: Vec<String>, before: Text, after: Text, photo: Option<Pic>,
        cars: Vec<GearboxCar>, doubts: Vec<String>, sources: Vec<String>,
        /// What the 3D gearbox needs; it goes to the browser as it is. `built` says in plain words how true the picture is.
        model: Option<Value>, built: Text, ratios_for: Text, other_ratios: Vec<OtherRatios>, how: Vec<String>, elements: Vec<Kv>, liquids: Vec<Liquid>, shift_ms: Option<i64>,
    }
    OtherRatios { #[serde(rename = "for")] of: String, ratios: Vec<Ratio> }
    /// What all gearboxes of one kind share: the parts you can light up and the steps of a gear change.
    GearKind { kind: String, change: String, focus: Vec<Focus>, parts: Vec<LitPart>, steps: Vec<Kv> }
    LitPart { focus: String, name: String, material: Text, text: Text }
    /// A rear differential.
    Diff {
        key: String, name: String, short: Text, story: Text, years: Text, how: Vec<String>, specs: Vec<(String, String)>, parts: Vec<LitPart>, known_for: Vec<String>,
        model: Option<Value>, built: Text, cars: Vec<DiffCar>, doubts: Vec<String>, sources: Vec<String>,
    }
    DiffCar { car: String, models: Text, years: Text, ratio: Option<f64> }
    /// Engine, gearbox and rear axle of one model. `code` narrows it to one version of the engine.
    Drive {
        car: String, model: String, variant: Text, engine: String, code: Text, gearbox: String, ratios: Option<Value>, #[serde(rename = "final")] last: f64, teeth: Option<[i64; 2]>, diff: String, lock: Option<f64>,
        tyre: Text, front_tyre: Text, side: Option<SideShot>, wheelbase: Option<i64>, track: Option<i64>, red_line: Option<i64>, doubts: Vec<String>, sources: Vec<String>,
        /// All-wheel drive: the transfer box and the usual share of force; it goes to the browser as it is. `how` and `parts` explain it.
        xdrive: Option<Value>, how: Vec<String>, parts: Vec<LitPart>,
        /// Rear wheels that steer: largest angle, the speed they start at, how much larger the picture shows it, and the size of the car.
        rear_steer: Option<Value>,
    }
    /// The car from the side, with the middle of its wheels in a picture of 1600 by 800, to lay behind the drive line.
    SideShot { image: String, front: [f64; 2], rear: [f64; 2], paint: String }
    Ratio { gear: String, ratio: f64 }
    GearboxCar { car: String, models: Text, years: Text }

    Car {
        slug: String, position: i64, name: String, codes: Vec<String>, series: String, from: Option<i64>, to: Option<i64>, bodies: Vec<String>, story: String, tone: String,
        photo: Option<Pic>, hero: Option<Hero>, hero_tone: Text, facts: Vec<Kv>, size: Size, body_list: Vec<Body>, special: Vec<Special>, models: Vec<Model>,
        gearboxes: Vec<CarGearbox>, chassis: Vec<Kv>, chassis_parts: Vec<ChassisPart>, firsts: Vec<First>, timeline: Vec<Event>, facelift: Facelift,
        photos: Vec<Photo>, views: Vec<View>, paints: Vec<Paint>, options: Option<Options>, interior: Vec<Inside>, doubts: Vec<String>, sources: Vec<String>,
    }
    Hero { image: String, edge: Text, caption: Text }
    Size { length_mm: Text, width_mm: Text, height_mm: Text, wheelbase_mm: Text, weight_kg: Text, cd: Text, boot_l: Text, tank_l: Text }
    Body { name: String, code: Text, from: Option<i64>, to: Option<i64>, made: Option<i64> }
    Special { name: String, years: Text, made: Option<i64>, what: Text }
    Model {
        name: String, #[serde(skip)] slug: String, engine: Text, family: Text, kw: Option<i64>, from: Option<i64>, to: Option<i64>, fuel: String,
        nm: Option<f64>, t100: Option<f64>, vmax: Option<f64>, kg: Option<f64>, gearboxes: Vec<String>, bodies: Vec<String>,
    }
    CarGearbox { name: String, code: Text, gears: Option<i64>, models: Text, years: Text, gearbox: Text, image: Text, cutout: bool }
    ChassisPart { id: String, name: String, intro: Text, facts: Vec<Kv>, versions: Vec<ChassisVersion>, image: Text, caption: Text, author: Text, source: Text, cutout: bool }
    ChassisVersion { name: String, years: Text, what: String }
    Event { when: String, what: String }
    Facelift { when: Text, changes: Vec<String>, note: Text, pairs: Vec<Pair>, known: bool }
    Pair { title: String, before: String, after: String, image_before: String, image_after: String }
    Photo { image: String, kind: Text, caption: Text, author: Text, source: Text }
    View { body: String, version: String, side: String, image: String, caption: Text, author: Text, source: Text }
    Paint { code: Text, name: String, hex: String }
    Options { cars: Vec<OptionCar>, items: Vec<OptionItem>, note: Text }
    OptionCar { body: String, body_name: String, model: String }
    OptionItem {
        code: Text, name: String, what: Text, needs: Text, years: Text, group: Text, fits: Vec<usize>, standard: Vec<usize>, price: Option<[i64; 2]>,
        prices: Vec<OfferPrice>, price_note: Text, image: Text, shape: Text, contains: Vec<String>,
    }
    OfferPrice { car: usize, price: [i64; 2] }
    /// data/prices/<car>.json: prices that stay out of the repository.
    PriceList { note: Text, items: Vec<ItemPrice> }
    ItemPrice { code: Text, name: String, price: Option<[i64; 2]>, prices: Vec<OfferPrice>, price_note: Text }
    Inside { kind: String, name: String, code: Text, what: Text, hex: Text, models: Text, years: Text, image: Text, caption: Text, author: Text, source: Text }

    Rim {
        style: String, number: i64, name: Text, spokes: Text, sizes: Vec<String>, inches: Vec<i64>, years: Text, cars: Vec<String>, models: Text, bolt: Text, maker: Text,
        finish: Text, m: bool, round: bool, image: String, caption: Text, author: Text, source: Text,
    }
    Hall {
        car: String, name: String, full: String, from: Option<i64>, to: Option<i64>, line: Text, hp: Option<i64>, engine: Text, family: Text, engine_text: Text,
        room: String, rise: f64, lights: Vec<Light>, image: String, edge: Text, caption: Text, author: Text, source: Text,
    }
    Light { x: f64, y: f64, r: Option<f64> }
}

impl Size {
    pub fn rows(&self) -> Vec<(&'static str, String)> {
        // the unit goes behind the first figure: "70 l (M5 80)"
        let unit = |v: &str, u: &str| match v.split_once(" (") { Some((a, b)) => format!("{a} {u} ({b}"), None => format!("{v} {u}") };
        let mm = |v: &Text| v.as_ref().map(|v| unit(v, "mm"));
        [
            ("Length", mm(&self.length_mm)), ("Width", mm(&self.width_mm)), ("Height", mm(&self.height_mm)), ("Wheelbase", mm(&self.wheelbase_mm)),
            ("Weight", self.weight_kg.as_ref().map(|v| unit(v, "kg"))), ("Drag (Cd)", self.cd.clone()),
            ("Boot", self.boot_l.as_ref().map(|v| unit(v, "l"))), ("Fuel tank", self.tank_l.as_ref().map(|v| unit(v, "l"))),
        ].into_iter().filter_map(|(k, v)| v.map(|v| (k, v))).collect()
    }
}

pub fn thousands(n: i64) -> String {
    let s = n.abs().to_string();
    let mut o = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i).is_multiple_of(3) { o.push(',') }
        o.push(c)
    }
    if n < 0 { format!("-{o}") } else { o }
}

/// How cars are shown in lists.
#[derive(Debug, Clone, Serialize)]
pub struct Card {
    pub id: i64, pub slug: String, pub name: String, pub codes: Vec<String>, pub series: String, pub from: Option<i64>, pub to: Option<i64>,
    pub bodies: Vec<String>, pub tone: String, pub image: Option<String>, pub caption: String, pub models: usize,
}

impl Card {
    /// The word behind the car: its code, or its name.
    pub fn big(&self) -> &str { self.codes.first().map(String::as_str).unwrap_or_else(|| self.name.split(" (").next().unwrap_or(&self.name)) }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn numbers_get_commas() {
        assert_eq!(thousands(7), "7");
        assert_eq!(thousands(1510), "1,510");
        assert_eq!(thousands(3266885), "3,266,885");
    }
    #[test]
    fn the_unit_stands_behind_the_first_figure() {
        let s = Size { tank_l: Some("70 (M5 80)".into()), width_mm: Some("1860".into()), ..Default::default() };
        assert_eq!(s.rows(), [("Width", "1860 mm".to_string()), ("Fuel tank", "70 l (M5 80)".to_string())]);
    }
}
