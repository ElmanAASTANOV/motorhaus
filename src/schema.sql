-- Motorhaus. `motorhaus import` builds this file from data/*.json; change the json, not the tables.
CREATE TABLE series (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);

-- one row per picture in the images folder; stamp changes when the file does
CREATE TABLE image (name TEXT PRIMARY KEY, width INTEGER NOT NULL, height INTEGER NOT NULL, stamp TEXT NOT NULL) WITHOUT ROWID;

CREATE TABLE engine (
  id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE COLLATE NOCASE, code TEXT NOT NULL, layout TEXT NOT NULL, kind TEXT NOT NULL,
  turbo INTEGER NOT NULL, fuel TEXT NOT NULL, years TEXT NOT NULL, year INTEGER, size TEXT, story TEXT, m INTEGER NOT NULL,
  before TEXT, after TEXT, image TEXT REFERENCES image, cutout INTEGER NOT NULL, caption TEXT, author TEXT, source TEXT,
  model TEXT                                   -- json for the running engine: measures, firing order, speeds
);
CREATE TABLE engine_version (
  engine_id INTEGER NOT NULL REFERENCES engine, pos INTEGER NOT NULL, code TEXT, cc INTEGER, bore REAL, stroke REAL, kw REAL, rpm INTEGER,
  nm REAL, compression TEXT, redline INTEGER, cars TEXT, years TEXT, differs TEXT, PRIMARY KEY (engine_id, pos)) WITHOUT ROWID;
CREATE TABLE engine_part (
  id INTEGER PRIMARY KEY, engine_id INTEGER NOT NULL REFERENCES engine, pos INTEGER NOT NULL, key TEXT NOT NULL, name TEXT NOT NULL,
  material TEXT, text TEXT, shows TEXT, image TEXT REFERENCES image, caption TEXT, author TEXT, source TEXT);
CREATE INDEX engine_part_engine ON engine_part (engine_id, pos);
CREATE TABLE engine_liquid (engine_id INTEGER NOT NULL REFERENCES engine, pos INTEGER NOT NULL, name TEXT NOT NULL, spec TEXT, amount TEXT, every TEXT, note TEXT, PRIMARY KEY (engine_id, pos)) WITHOUT ROWID;
CREATE TABLE engine_service (engine_id INTEGER NOT NULL REFERENCES engine, pos INTEGER NOT NULL, what TEXT NOT NULL, every TEXT, note TEXT, PRIMARY KEY (engine_id, pos)) WITHOUT ROWID;
CREATE TABLE engine_torque (engine_id INTEGER NOT NULL REFERENCES engine, pos INTEGER NOT NULL, what TEXT NOT NULL, nm TEXT NOT NULL, PRIMARY KEY (engine_id, pos)) WITHOUT ROWID;
CREATE TABLE vanos (engine_id INTEGER PRIMARY KEY REFERENCES engine, data TEXT NOT NULL);
CREATE TABLE vanos_kind (kind TEXT PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE pumps (engine_id INTEGER PRIMARY KEY REFERENCES engine, data TEXT NOT NULL);
CREATE TABLE pump_kind (kind TEXT PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID;   -- kind: oil:rotor, water:belt
CREATE TABLE intake (engine_id INTEGER PRIMARY KEY REFERENCES engine, data TEXT NOT NULL);
CREATE TABLE intake_kind (kind TEXT PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE engine_fault (engine_id INTEGER NOT NULL REFERENCES engine, pos INTEGER NOT NULL, what TEXT NOT NULL, sign TEXT, fix TEXT, years TEXT, PRIMARY KEY (engine_id, pos)) WITHOUT ROWID;

CREATE TABLE gearbox (
  id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE COLLATE NOCASE, code TEXT NOT NULL, aka TEXT, maker TEXT, kind TEXT, gears INTEGER, years TEXT,
  story TEXT, max_nm REAL, weight_kg REAL, before TEXT, after TEXT, image TEXT REFERENCES image, caption TEXT, author TEXT, source TEXT,
  model TEXT,                                  -- json for the running gearbox: ratios, gate, gear sets
  built TEXT, ratios_for TEXT, shift_ms INTEGER);
CREATE TABLE gearbox_ratio (gearbox_id INTEGER NOT NULL REFERENCES gearbox, pos INTEGER NOT NULL, gear TEXT NOT NULL, ratio REAL NOT NULL, PRIMARY KEY (gearbox_id, pos)) WITHOUT ROWID;

CREATE TABLE gearbox_other (gearbox_id INTEGER NOT NULL REFERENCES gearbox, pos INTEGER NOT NULL, version TEXT NOT NULL, gear TEXT NOT NULL, ratio REAL NOT NULL, PRIMARY KEY (gearbox_id, version, pos)) WITHOUT ROWID;
CREATE TABLE gearbox_liquid (gearbox_id INTEGER NOT NULL REFERENCES gearbox, pos INTEGER NOT NULL, name TEXT NOT NULL, spec TEXT, amount TEXT, every TEXT, note TEXT, PRIMARY KEY (gearbox_id, pos)) WITHOUT ROWID;
-- words that all gearboxes of a kind share, as json: manual, smg, dct, auto
CREATE TABLE gear_kind (kind TEXT PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID;

CREATE TABLE car (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, series_id INTEGER NOT NULL REFERENCES series,
  year_from INTEGER, year_to INTEGER, story TEXT, tone TEXT NOT NULL,
  image TEXT REFERENCES image, caption TEXT, author TEXT, source TEXT,
  hero TEXT REFERENCES image, hero_edge TEXT REFERENCES image, hero_caption TEXT, hero_tone TEXT,
  facelift_when TEXT, facelift_known INTEGER NOT NULL, option_note TEXT);
CREATE TABLE car_code (car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, code TEXT NOT NULL, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;
CREATE TABLE car_body (car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, name TEXT NOT NULL, code TEXT, year_from INTEGER, year_to INTEGER, made INTEGER, short INTEGER NOT NULL, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;
CREATE TABLE model (
  id INTEGER PRIMARY KEY, car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, slug TEXT NOT NULL COLLATE NOCASE, name TEXT NOT NULL,
  engine TEXT, engine_id INTEGER REFERENCES engine, kw INTEGER, year_from INTEGER, year_to INTEGER, fuel TEXT NOT NULL,
  nm REAL, t100 REAL, vmax REAL, kg REAL, gearboxes TEXT, bodies TEXT, UNIQUE (car_id, slug));
CREATE INDEX model_engine ON model (engine_id);
CREATE TABLE car_gearbox (
  car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, gearbox_id INTEGER REFERENCES gearbox, name TEXT NOT NULL, code TEXT, gears INTEGER,
  models TEXT, years TEXT, image TEXT REFERENCES image, cutout INTEGER NOT NULL, listed INTEGER NOT NULL, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;
CREATE INDEX car_gearbox_gearbox ON car_gearbox (gearbox_id);
-- rear differentials, and the whole drive line of the models we know it for; data holds the rest as json
CREATE TABLE diff (id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, short TEXT, years TEXT, data TEXT NOT NULL);
CREATE TABLE diff_car (diff_id INTEGER NOT NULL REFERENCES diff, pos INTEGER NOT NULL, car_id INTEGER NOT NULL REFERENCES car, models TEXT, years TEXT, ratio REAL, PRIMARY KEY (diff_id, pos)) WITHOUT ROWID;
CREATE INDEX diff_car_car ON diff_car (car_id);
CREATE TABLE drive (
  id INTEGER PRIMARY KEY, model_id INTEGER NOT NULL REFERENCES model, engine_id INTEGER NOT NULL REFERENCES engine, gearbox_id INTEGER NOT NULL REFERENCES gearbox, diff_id INTEGER NOT NULL REFERENCES diff, data TEXT NOT NULL);
CREATE INDEX drive_model ON drive (model_id);
CREATE TABLE car_special (car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, name TEXT NOT NULL, years TEXT, made INTEGER, what TEXT, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;
CREATE TABLE car_event (car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, happened TEXT NOT NULL, what TEXT NOT NULL, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;
CREATE TABLE car_photo (car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, image TEXT NOT NULL REFERENCES image, kind TEXT, caption TEXT, author TEXT, source TEXT, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;
CREATE TABLE car_view (car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, body TEXT NOT NULL, version TEXT NOT NULL, side TEXT NOT NULL, image TEXT NOT NULL REFERENCES image, caption TEXT, author TEXT, source TEXT, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;
CREATE TABLE paint (car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, code TEXT, name TEXT NOT NULL, hex TEXT NOT NULL, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;
CREATE TABLE facelift_pair (car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, title TEXT NOT NULL, before TEXT NOT NULL, after TEXT NOT NULL, image_before TEXT NOT NULL REFERENCES image, image_after TEXT NOT NULL REFERENCES image, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;
CREATE TABLE chassis_part (id INTEGER PRIMARY KEY, car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, key TEXT NOT NULL, name TEXT NOT NULL, intro TEXT, image TEXT REFERENCES image, cutout INTEGER NOT NULL, caption TEXT, author TEXT, source TEXT);
CREATE INDEX chassis_part_car ON chassis_part (car_id, pos);
CREATE TABLE chassis_version (part_id INTEGER NOT NULL REFERENCES chassis_part, pos INTEGER NOT NULL, name TEXT NOT NULL, years TEXT, what TEXT NOT NULL, PRIMARY KEY (part_id, pos)) WITHOUT ROWID;
CREATE TABLE interior (car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, code TEXT, what TEXT, hex TEXT, models TEXT, years TEXT, image TEXT REFERENCES image, caption TEXT, author TEXT, source TEXT, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;

-- what could be ordered: an option, the exact cars it was sold for, and at what price
CREATE TABLE option_car (car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, body TEXT NOT NULL, body_name TEXT NOT NULL, model TEXT NOT NULL, PRIMARY KEY (car_id, pos)) WITHOUT ROWID;
CREATE TABLE option_item (
  id INTEGER PRIMARY KEY, car_id INTEGER NOT NULL REFERENCES car, pos INTEGER NOT NULL, code TEXT, name TEXT NOT NULL, what TEXT, needs TEXT, years TEXT,
  grp TEXT,                                    -- empty for a package
  price_low INTEGER, price_high INTEGER, price_note TEXT, image TEXT REFERENCES image, shape TEXT);
CREATE INDEX option_item_car ON option_item (car_id, pos);
CREATE TABLE offer (option_id INTEGER NOT NULL REFERENCES option_item, option_car INTEGER NOT NULL, standard INTEGER NOT NULL, price_low INTEGER, price_high INTEGER, PRIMARY KEY (option_id, option_car)) WITHOUT ROWID;

CREATE TABLE rim (
  id INTEGER PRIMARY KEY, style TEXT NOT NULL UNIQUE, number INTEGER NOT NULL, name TEXT, spokes TEXT, sizes TEXT, years TEXT, models TEXT, bolt TEXT,
  maker TEXT, finish TEXT, m INTEGER NOT NULL, round INTEGER NOT NULL, image TEXT NOT NULL REFERENCES image, caption TEXT, author TEXT, source TEXT);
CREATE TABLE rim_inch (rim_id INTEGER NOT NULL REFERENCES rim, inch INTEGER NOT NULL, PRIMARY KEY (rim_id, inch)) WITHOUT ROWID;
CREATE TABLE rim_car (rim_id INTEGER NOT NULL REFERENCES rim, pos INTEGER NOT NULL, code TEXT NOT NULL, PRIMARY KEY (rim_id, pos)) WITHOUT ROWID;

-- the cars of the landing page
CREATE TABLE hall (
  pos INTEGER PRIMARY KEY, car_id INTEGER NOT NULL REFERENCES car, name TEXT NOT NULL, full TEXT NOT NULL, year_from INTEGER, year_to INTEGER, line TEXT,
  hp INTEGER, engine TEXT, engine_id INTEGER REFERENCES engine, engine_text TEXT, room TEXT NOT NULL, rise REAL NOT NULL, lights TEXT NOT NULL,
  image TEXT NOT NULL REFERENCES image, edge TEXT REFERENCES image, caption TEXT, author TEXT, source TEXT);

-- short lists that hang on a car, an engine, a gearbox or one of their parts: facts, measures, doubts, sources, what was new
CREATE TABLE fact (owner TEXT NOT NULL, owner_id INTEGER NOT NULL, section TEXT NOT NULL, pos INTEGER NOT NULL, k TEXT, v TEXT NOT NULL, year INTEGER, PRIMARY KEY (owner, owner_id, section, pos)) WITHOUT ROWID;
