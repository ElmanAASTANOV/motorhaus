//! Answers requests. A page is built once, zipped and kept in memory until the database file changes.
use crate::{assets, html, store::Store};
use anyhow::{Context, Result};
use axum::{Router, body::{Body, Bytes}, extract::State, http::{HeaderMap, HeaderValue, Method, Request, StatusCode, header}, response::Response, serve::ListenerExt};
use std::{collections::HashMap, fs, io::Read, path::PathBuf, sync::{Arc, Mutex}, time::SystemTime};

const FOREVER: &str = "public, max-age=31536000, immutable";
/// Long enough for a page fetched while the pointer rests on its link, short enough to show new data at once.
const FRESH: &str = "private, max-age=10";

/// What a page builder may answer.
pub enum Answer { Page(String), Json(String), Missing(String), Move(String) }

struct Kept { status: StatusCode, kind: &'static str, zipped: Bytes, etag: HeaderValue, moved: Option<HeaderValue> }
struct Site { changed: SystemTime, store: Store, pages: HashMap<String, Arc<Kept>> }
struct App { root: PathBuf, site: Mutex<Site> }

impl App {
    fn db(&self) -> PathBuf { self.root.join("motorhaus.db") }
    /// The page for this address, from memory when it is there.
    fn page(&self, path: &str) -> Result<Arc<Kept>> {
        let changed = fs::metadata(self.db())?.modified()?;
        let mut site = self.site.lock().unwrap_or_else(|e| e.into_inner());
        if site.changed != changed { *site = Site { changed, store: Store::open(&self.db())?, pages: HashMap::new() }; }
        if let Some(p) = site.pages.get(path) { return Ok(p.clone()) }
        let (status, kind, body, moved) = match html::answer(&site.store, path)? {
            Answer::Page(b) => (StatusCode::OK, "text/html; charset=utf-8", b, None),
            Answer::Json(b) => (StatusCode::OK, "application/json", b, None),
            Answer::Missing(b) => (StatusCode::NOT_FOUND, "text/html; charset=utf-8", b, None),
            Answer::Move(to) => (StatusCode::PERMANENT_REDIRECT, "text/plain", String::new(), Some(HeaderValue::from_str(&to)?)),
        };
        let kept = Arc::new(Kept { status, kind, zipped: assets::gzip(body.as_bytes()), etag: HeaderValue::from_str(&format!("\"{:x}\"", assets::hash(body.as_bytes())))?, moved });
        // an address that does not exist is not worth keeping: anybody can make up any number of them
        if status == StatusCode::OK { site.pages.insert(path.to_string(), kept.clone()); }
        Ok(kept)
    }
    fn picture(&self, width: &str, name: &str) -> Option<PathBuf> {
        let site = self.site.lock().unwrap_or_else(|e| e.into_inner());
        // only names from the database, so no address can reach outside the folder
        let known = site.store.images.contains_key(name);
        drop(site);
        let images = self.root.join("images");
        let width: u32 = width.parse().ok()?;
        known.then(|| if width == 0 { images.join(format!("{name}.webp")) } else { crate::pics::sized(&images, width, name) })
    }
}

fn plain(status: StatusCode, text: &'static str) -> Response { Response::builder().status(status).header(header::CONTENT_TYPE, "text/plain; charset=utf-8").body(Body::from(text)).expect("fixed headers are valid") }

fn takes_gzip(h: &HeaderMap) -> bool { h.get(header::ACCEPT_ENCODING).and_then(|v| v.to_str().ok()).is_some_and(|v| v.contains("gzip")) }

async fn handle(State(app): State<Arc<App>>, req: Request<Body>) -> Response {
    if req.method() != Method::GET && req.method() != Method::HEAD { return plain(StatusCode::METHOD_NOT_ALLOWED, "Only GET here") }
    let path = req.uri().path();
    if let Some(rest) = path.strip_prefix("/s/") {
        let Some(a) = rest.split_once('/').and_then(|(_, name)| assets::get(name)) else { return plain(StatusCode::NOT_FOUND, "No such file") };
        return if a.zipped { zipped(req.headers(), StatusCode::OK, a.kind, &a.body, FOREVER, None) } else {
            Response::builder().header(header::CONTENT_TYPE, a.kind).header(header::CACHE_CONTROL, FOREVER).body(Body::from(a.body.clone())).expect("fixed headers are valid")
        };
    }
    if let Some(rest) = path.strip_prefix("/i/") {
        let file = rest.strip_suffix(".webp").and_then(|r| r.split_once('/')).and_then(|(w, n)| app.picture(w, n));
        let Some(file) = file else { return plain(StatusCode::NOT_FOUND, "No such picture") };
        return match tokio::fs::read(&file).await {
            Ok(b) => Response::builder().header(header::CONTENT_TYPE, "image/webp").header(header::CACHE_CONTROL, FOREVER).body(Body::from(b)).expect("fixed headers are valid"),
            Err(_) => plain(StatusCode::NOT_FOUND, "No such picture"),
        };
    }
    match app.page(path) {
        Ok(p) => {
            if let Some(to) = &p.moved { return Response::builder().status(p.status).header(header::LOCATION, to).body(Body::empty()).expect("the address was checked") }
            if req.headers().get(header::IF_NONE_MATCH) == Some(&p.etag) { return Response::builder().status(StatusCode::NOT_MODIFIED).header(header::ETAG, &p.etag).header(header::CACHE_CONTROL, FRESH).body(Body::empty()).expect("fixed headers are valid") }
            zipped(req.headers(), p.status, p.kind, &p.zipped, if p.status == StatusCode::OK { FRESH } else { "no-store" }, Some(&p.etag))
        }
        Err(e) => { eprintln!("{path}: {e:#}"); plain(StatusCode::INTERNAL_SERVER_ERROR, "Something broke while building this page. The server log says what.") }
    }
}

/// Sends zipped bytes, or opens them for the rare client that cannot.
fn zipped(h: &HeaderMap, status: StatusCode, kind: &'static str, body: &Bytes, cache: &'static str, etag: Option<&HeaderValue>) -> Response {
    let mut r = Response::builder().status(status).header(header::CONTENT_TYPE, kind).header(header::CACHE_CONTROL, cache).header(header::VARY, "Accept-Encoding").header("x-content-type-options", "nosniff");
    if let Some(e) = etag { r = r.header(header::ETAG, e) }
    let body = if takes_gzip(h) { r = r.header(header::CONTENT_ENCODING, "gzip"); body.clone() } else {
        let mut open = Vec::new();
        flate2::read::GzDecoder::new(&body[..]).read_to_end(&mut open).expect("we zipped it ourselves");
        open.into()
    };
    r.body(Body::from(body)).expect("fixed headers are valid")
}

pub fn run(root: PathBuf, addr: &str) -> Result<()> {
    assets::warm();
    let db = root.join("motorhaus.db");
    let site = Site { store: Store::open(&db)?, changed: fs::metadata(&db)?.modified()?, pages: HashMap::new() };
    let app = Arc::new(App { root, site: Mutex::new(site) });
    tokio::runtime::Builder::new_multi_thread().enable_all().build()?.block_on(async {
        let listener = tokio::net::TcpListener::bind(addr).await.with_context(|| format!("cannot listen on {addr}"))?;
        println!("Motorhaus runs at http://{}", listener.local_addr()?);
        // small answers go out at once
        let listener = listener.tap_io(|s| { let _ = s.set_nodelay(true); });
        axum::serve(listener, Router::new().fallback(handle).with_state(app)).with_graceful_shutdown(async { let _ = tokio::signal::ctrl_c().await; }).await?;
        Ok(())
    })
}
