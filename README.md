# Motorhaus

A BMW encyclopedia and configurator for the home network. Its engines, gearboxes and differentials run in the browser, drawn from their real measures.

![The N55 running, seen through its walls](docs/engine.webp)

## What is in it

- **103 cars** from 1929 to today with 1,093 models. The E31, E38, E39, E46 and F10 have every page filled: models, chassis, facelift, colours, options, interior, timeline.
- **83 engine families, all running.** You see pistons, valves, timing drive, belts, VANOS, turbos, intake, exhaust, oil and coolant at work; two of them are electric motors. Drag to turn the engine, click a part to see it alone, change the speed.
- **46 gearboxes**, manual and automatic. Shift through the gears and follow the power.
- **6 differentials and 31 drive lines.** Engine, gearbox and differential turn together, for example in the E39 M5. The F10 xDrive shows the front axle, the E31 its rear steering.
- **261 rims**, and a search over models, engines, codes and years.

It is built with a Rust server, SQLite, and plain HTML, CSS and JavaScript with three.js. No framework.

## What the repository leaves out

- **Pictures.** The photos belong to other people, so `images/` stays on the owner's computer. Without it everything runs, and the places of the photos stay empty.
- **Option prices of the E38, E46 and F10.** They come from lists for private use. The app reads them from `data/prices/<car>.json` if the files are there.

## Run it

You need a current Rust; it was last built with 1.100.

```sh
cargo build --release
./target/release/motorhaus import                  # data/ and images/ -> motorhaus.db and smaller pictures
./target/release/motorhaus serve                   # http://127.0.0.1:4646, this computer only
./target/release/motorhaus serve 0.0.0.0:4646      # every device on the home network
```

There is no login: anyone on the network can open it. Don't put it on the internet.

`MOTORHAUS_DIR` sets the folder that holds `data/`, `images/` and `motorhaus.db`. The default is the current folder.

## Change something

| What | Where | Then |
|---|---|---|
| Cars, engines, gearboxes, differentials, drive lines, rims, landing page | `data/` | `motorhaus import`; a running server picks it up by itself |
| Option prices | `data/prices/<car>.json` | `motorhaus import` |
| Pictures | `images/<group>/<name>.webp` | `motorhaus import` |
| Pages | `src/html/` | build and restart |
| Styles and scripts | `web/` | build and restart, they are part of the program |

`data/` is the source of truth. `motorhaus.db` and `images/_240` to `images/_1800` are made by `import` and can be deleted.

A data file names a picture without folder root and ending: `"image": "car/E46"` is `images/car/E46.webp`. `import` stops with a message when a field is misspelled or an engine is unknown.

`data/timing.json` (chains, guides, pistons) and `data/belts.json` (belt layouts) hold what many engines share. After a change run `python3 tools/timing.py` or `python3 tools/belts.py`; it writes the result into `data/engines/`. Then `motorhaus import`.

## The running engine

Every engine is drawn from its measures, in millimetres, by the files below. The server joins them into one script.

| File in `web/` | Draws | Reads from the engine's `model.spec` |
|---|---|---|
| `engine3d.js` | crankshaft, rods, valves, cams, gas, camera, views | bore, stroke, valves, firing order |
| `piston3d.js` | pistons and rings | `piston` |
| `timing3d.js` | chains, guides, tensioners, timing belts, gears | `timing` |
| `block3d.js` | block, head, sump, covers, the view "Outside" | `block` |
| `belt3d.js` | crank pulley, belts, alternator, compressor, steering pump | `belts` |
| `vanosline3d.js` | VANOS units | `vanos`, from `data/vanos.json` |
| `intake3d.js` | intake | `intake`, from `data/intakes.json` |
| `exhaust3d.js` | manifold, catalysts, pipes of engines without a turbo | `exhaust` |
| `turbo3d.js` | turbos, intercooler, pipes, the tour of the gas | `turbo` |
| `pumpline3d.js`, `oilway3d.js`, `coolant3d.js` | pumps, the way of oil and coolant | `pumps`, from `data/pumps.json` |

`vanos3d.js` and `pumps3d.js` show a unit alone in its own section. `drive3d.js`, `diff3d.js`, `xdrive3d.js`, `steer3d.js` and `swerve.js` draw gearboxes, differentials, front drive and rear steering.

What a source did not give is worked out from the measures or taken from a sister engine. The page says so at its foot, from `doubts` in the data.

## Why it is fast

- The server builds a page once, packs it, and keeps it in memory.
- A page is plain HTML with one style file and one small script. Only pages with a running engine, gearbox, differential or drive line load three.js, and only once they are open.
- The browser loads the next page while the pointer rests on its link.
- Pictures come in five widths; the browser takes the smallest that fits.

## Check it

```sh
cargo test
cargo clippy
```

## Put it on a Raspberry Pi (64 bit)

```sh
cargo zigbuild --release --target aarch64-unknown-linux-musl
```

Copy `target/aarch64-unknown-linux-musl/release/motorhaus`, `motorhaus.db` and `images/` to one folder there and start `./motorhaus serve 0.0.0.0:4646` in it.

## Where it comes from

Facts come from BMW training papers, press texts and price lists, and from the sites named at the foot of each page. three.js is under the MIT licence, the font Archivo under the SIL Open Font License. This is a private hobby project with no link to BMW; BMW and the roundel are trademarks of BMW AG.
