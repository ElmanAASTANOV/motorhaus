//! Styles, scripts and the font, built into the program. The address holds a hash of the content, so browsers may keep them for good.
use axum::body::Bytes;
use flate2::{Compression, write::GzEncoder};
use std::{collections::HashMap, io::Write, sync::LazyLock};

pub struct Asset { pub kind: &'static str, pub body: Bytes, pub zipped: bool, url: String }

pub fn gzip(b: &[u8]) -> Bytes {
    let mut e = GzEncoder::new(Vec::with_capacity(b.len() / 3), Compression::best());
    e.write_all(b).expect("writing to memory works");
    e.finish().expect("writing to memory works").into()
}

/// FNV-1a: small, and good enough to tell two versions of a file apart.
pub fn hash(b: &[u8]) -> u64 { b.iter().fold(0xcbf29ce484222325, |h, x| (h ^ *x as u64).wrapping_mul(0x100000001b3)) }

macro_rules! files { ($($name:literal $kind:literal),* $(,)?) => { [$(($name, $kind, include_bytes!(concat!("../web/", $name)) as &'static [u8])),*] } }

static ASSETS: LazyLock<HashMap<&'static str, Asset>> = LazyLock::new(|| {
    let raw = files![
        "archivo.woff2" "font/woff2", "app.css" "text/css; charset=utf-8", "base.js" "text/javascript; charset=utf-8", "find.js" "text/javascript; charset=utf-8", "home.js" "text/javascript; charset=utf-8",
        "car.js" "text/javascript; charset=utf-8", "lists.js" "text/javascript; charset=utf-8", "engine.js" "text/javascript; charset=utf-8", "engine3d.js" "text/javascript; charset=utf-8", "gearbox.js" "text/javascript; charset=utf-8", "drive3d.js" "text/javascript; charset=utf-8", "diff3d.js" "text/javascript; charset=utf-8",
        "three.min.js" "text/javascript; charset=utf-8", "vanos3d.js" "text/javascript; charset=utf-8", "pumps3d.js" "text/javascript; charset=utf-8", "xdrive3d.js" "text/javascript; charset=utf-8", "steer3d.js" "text/javascript; charset=utf-8", "swerve.js" "text/javascript; charset=utf-8",
    ];
    let font = format!("/s/{:x}/archivo.woff2", hash(raw[0].2));
    raw.into_iter().map(|(name, kind, body)| {
        let body = match name {
            "app.css" => String::from_utf8_lossy(body).replace("/font", &font).into_bytes(),
            // pistons, timing drive, intake and turbos travel with the engine, so every page that shows a running engine has them
            "engine3d.js" => [&include_bytes!("../web/piston3d.js")[..], &include_bytes!("../web/timing3d.js")[..], &include_bytes!("../web/belt3d.js")[..], &include_bytes!("../web/vanosline3d.js")[..], &include_bytes!("../web/intake3d.js")[..], &include_bytes!("../web/turbo3d.js")[..], &include_bytes!("../web/block3d.js")[..], &include_bytes!("../web/coolant3d.js")[..], &include_bytes!("../web/oilway3d.js")[..], &include_bytes!("../web/pumpline3d.js")[..], &include_bytes!("../web/exhaust3d.js")[..], body].concat(),
            _ => body.to_vec(),
        };
        let url = format!("/s/{:x}/{name}", hash(&body));
        let zipped = !name.ends_with(".woff2");
        (name, Asset { kind, body: if zipped { gzip(&body) } else { body.into() }, zipped, url })
    }).collect()
});

pub fn url(name: &str) -> &'static str { &ASSETS.get(name).unwrap_or_else(|| panic!("no file web/{name}")).url }
pub fn get(name: &str) -> Option<&'static Asset> { ASSETS.get(name) }
pub fn warm() { LazyLock::force(&ASSETS); }
