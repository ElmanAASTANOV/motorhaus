//! Motorhaus: a private BMW encyclopedia and configurator for the home network.
mod assets;
mod html;
mod import;
mod model;
mod pics;
mod server;
mod store;

use anyhow::{Result, bail};
use std::path::PathBuf;

fn main() -> Result<()> {
    let root = std::env::var_os("MOTORHAUS_DIR").map(PathBuf::from).unwrap_or_else(|| ".".into());
    match std::env::args().nth(1).as_deref() {
        Some("import") => import::run(&root),
        Some("serve") => server::run(root, &std::env::args().nth(2).unwrap_or_else(|| "127.0.0.1:4646".into())),
        _ => bail!("use: motorhaus import, or motorhaus serve [address, like 0.0.0.0:4646]"),
    }
}
