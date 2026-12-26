//! The images folder: originals as `<group>/<name>.webp`, smaller copies in `_<width>/<group>/<name>.webp`.
use anyhow::{Context, Result};
use fast_image_resize::{IntoImageView, Resizer, images::Image};
use image::{DynamicImage, ImageReader};
use std::{fs, path::{Path, PathBuf}, sync::{Mutex, atomic::{AtomicUsize, Ordering}}, time::UNIX_EPOCH};

pub const WIDTHS: [u32; 5] = [240, 480, 800, 1200, 1800];

#[derive(Debug, Clone)]
pub struct Picture { pub name: String, pub width: u32, pub height: u32, pub stamp: String }

fn walk(dir: &Path, base: &Path, out: &mut Vec<(String, PathBuf)>) -> Result<()> {
    for e in fs::read_dir(dir).with_context(|| format!("no folder {}", dir.display()))? {
        let p = e?.path();
        let file = p.file_name().unwrap_or_default().to_string_lossy().to_string();
        if file.starts_with(['_', '.']) { continue }
        if p.is_dir() { walk(&p, base, out)? } else if let Some(n) = file.strip_suffix(".webp") { out.push((p.parent().unwrap_or(base).strip_prefix(base)?.join(n).to_string_lossy().replace('\\', "/"), p)) }
    }
    Ok(())
}

pub fn sized(root: &Path, width: u32, name: &str) -> PathBuf { root.join(format!("_{width}")).join(format!("{name}.webp")) }

fn stale(small: &Path, original: &Path) -> bool {
    let at = |p: &Path| fs::metadata(p).and_then(|m| m.modified()).ok();
    match (at(small), at(original)) { (Some(s), Some(o)) => s < o, _ => true }
}

/// Reads the size of every picture and makes the smaller copies that are missing or old.
pub fn prepare(root: &Path) -> Result<Vec<Picture>> {
    let mut files = Vec::new();
    walk(root, root, &mut files)?;
    files.sort();
    let (next, out, made) = (AtomicUsize::new(0), Mutex::new(Vec::with_capacity(files.len())), AtomicUsize::new(0));
    let workers = std::thread::available_parallelism().map_or(2, |n| n.get().saturating_sub(1).max(1));
    std::thread::scope(|s| -> Result<()> {
        let hands: Vec<_> = (0..workers).map(|_| s.spawn(|| -> Result<()> {
            while let Some((name, path)) = files.get(next.fetch_add(1, Ordering::Relaxed)) {
                let (width, height) = ImageReader::open(path)?.with_guessed_format()?.into_dimensions().with_context(|| format!("cannot read {}", path.display()))?;
                let todo: Vec<u32> = WIDTHS.into_iter().filter(|w| *w < width && stale(&sized(root, *w, name), path)).collect();
                if !todo.is_empty() { shrink(root, name, path, &todo).with_context(|| format!("cannot shrink {name}"))?; made.fetch_add(todo.len(), Ordering::Relaxed); }
                let meta = fs::metadata(path)?;
                let when = meta.modified()?.duration_since(UNIX_EPOCH)?.as_secs();
                out.lock().expect("no worker panics").push(Picture { name: name.clone(), width, height, stamp: format!("{:x}{:x}", when, meta.len() & 0xfff) });
            }
            Ok(())
        })).collect();
        for h in hands { h.join().expect("a picture worker stopped")? }
        Ok(())
    })?;
    let n = made.load(Ordering::Relaxed);
    if n > 0 { println!("made {n} smaller pictures"); }
    let mut out = out.into_inner().expect("no worker panics");
    out.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(out)
}

fn shrink(root: &Path, name: &str, path: &Path, widths: &[u32]) -> Result<()> {
    let im = ImageReader::open(path)?.with_guessed_format()?.decode()?;
    // see-through pictures keep their alpha; fast_image_resize weighs colour by alpha, so edges stay clean
    let im = if im.color().has_alpha() { DynamicImage::ImageRgba8(im.into_rgba8()) } else { DynamicImage::ImageRgb8(im.into_rgb8()) };
    let mut resizer = Resizer::new();
    for &w in widths {
        let h = ((im.height() as f64 * w as f64 / im.width() as f64).round() as u32).max(1);
        let mut small = Image::new(w, h, im.pixel_type().context("odd pixels")?);
        resizer.resize(&im, &mut small, None)?;
        let enc = if im.color().has_alpha() { webp::Encoder::from_rgba(small.buffer(), w, h) } else { webp::Encoder::from_rgb(small.buffer(), w, h) };
        let to = sized(root, w, name);
        fs::create_dir_all(to.parent().context("no folder")?)?;
        fs::write(&to, &*enc.encode(if w <= 480 { 80.0 } else { 82.0 }))?;
    }
    Ok(())
}
