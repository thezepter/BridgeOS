use crate::journal::Mission;
use sc_field_catalog::{Surface, field, format};
use sc_telemetry_client::{self as sdk, ConnectionStatus, Passphrase, stream};
use sc_telemetry_proto::v1::{GameState, TelemetryStreamResponse as Frame};
use serde::Serialize;
use std::{
    collections::BTreeMap,
    time::{Duration, Instant},
};

const STALE: Duration = Duration::from_secs(5);
const FIELDS: &[&str] = &[
    "veh_name",
    "location",
    "location_system",
    "crew_role",
    "locomotion",
    "operator_mode",
    "alt",
    "heading",
    "vsi",
    "shield_front",
    "shield_back",
    "shield_left",
    "shield_right",
    "hunger",
    "g_current",
    "master_mode",
    "qt_state",
    "qt_dest",
    "qt_eta",
    "qt_dist",
    "h2_fuel",
    "qt_fuel",
    "shields",
    "hull",
    "gear",
    "vtol",
    "lights",
    "doors_open",
    "doors_lock",
    "ifcs_coupled",
    "ifcs_esp",
    "ifcs_g_safe",
    "ifcs_speed_limiter",
    "ifcs_stability",
    "light_amp",
    "pwr_all",
    "pwr_engines",
    "pwr_weapons",
    "pwr_shields",
    "wpn_gimbal",
    "wpn_stagger",
    "wpn_lag_pip",
    "wpn_prec_lines",
    "wpn_decoys",
    "wpn_noise",
    "wpn_ready_count",
    "oxygen",
    "heart_rate",
    "body_temp",
    "gravity",
    "crime_stat",
    "fps",
];

#[derive(Default, Serialize)]
pub struct Screen {
    pub status: &'static str,
    pub epoch: u64,
    pub ready: bool,
    #[serde(skip)]
    pub pilot: Option<String>,
    pub balance: Option<String>,
    pub mission: Option<Mission>,
    pub mission_pending: bool,
    pub session: Option<u64>,
    pub journal_len: usize,
    pub journal_warning: bool,
    pub data: BTreeMap<&'static str, String>,
}

#[derive(serde::Deserialize)]
pub struct Selection {
    pub epoch: u64,
    pub fields: Vec<String>,
}

// Optional individual gauges are sampled only on request, never persisted.
// The ordinary dashboard already carries normalized vitals, speed and aUEC.
fn optional(id: &str) -> bool {
    !FIELDS.contains(&id) && !matches!(id, "speed" | "uec" | "health" | "thirst")
}

pub fn optional_fields() -> Vec<&'static str> {
    sc_field_catalog::FIELDS
        .iter()
        .map(|f| f.id)
        .filter(|id| optional(id))
        .collect()
}

fn reading(frame: &Frame, id: &str) -> Option<(&'static str, String)> {
    let def = field(id)?;
    let value = def.read(frame)?;
    let text = format(def, value, Surface::Title);
    (!matches!(text.trim(), "" | "---" | "—" | "UNSPECIFIED")).then_some((def.id, text))
}

fn read(frame: &Frame) -> BTreeMap<&'static str, String> {
    let mut data: BTreeMap<_, _> = FIELDS.iter().filter_map(|id| reading(frame, id)).collect();
    // CIG's pwr_all is true only when all nine groups are on. For the
    // dashboard, reserve OFF for the all-false state of VehiclePowerState.
    if data.get("pwr_all").is_some_and(|s| s == "OFF")
        && let Some(power) = frame
            .vehicle
            .as_ref()
            .and_then(|v| v.state.as_ref())
            .and_then(|s| s.power.as_ref())
        && *power != sc_telemetry_proto::v1::VehiclePowerState::default()
    {
        data.insert("pwr_all", "MIXED".into());
    }
    // Vitals gauges may report non-100 maxima. Normalize only with a real denominator.
    if let Some(vitals) = frame.actor.as_ref().and_then(|a| a.vitals.as_ref()) {
        for (id, gauge) in [("health", vitals.health), ("thirst", vitals.thirst)] {
            if let Some(g) =
                gauge.filter(|g| g.current.is_finite() && g.max.is_finite() && g.max > 0.)
            {
                data.insert(
                    id,
                    format!("{:.0}%", (g.current / g.max).clamp(0., 1.) * 100.),
                );
            }
        }
    }
    // Only the four documented vehicle indicators used by the SIM header.
    if let Some(lamps) = frame
        .vehicle
        .as_ref()
        .and_then(|v| v.state.as_ref())
        .and_then(|v| v.annunciators.as_ref())
    {
        use sc_telemetry_proto::v1::vehicle_annunciator::AnnunciatorState as Lamp;
        for (field, lamp) in [
            ("warn_power", lamps.pwr()),
            ("warn_cooling", lamps.cool()),
            ("warn_proximity", lamps.prox()),
            ("warn_missile", lamps.misl()),
        ] {
            let code = match lamp {
                Lamp::MinorOn => "amber",
                Lamp::MinorFlashing => "amber-pulse",
                Lamp::MajorOn => "red",
                Lamp::MajorFlashing => "red-pulse",
                _ => continue,
            };
            data.insert(field, code.to_string());
        }
    }
    // Flight panel uses native m/s, while the catalog speed title uses km/h.
    if let Some(ins) = frame
        .vehicle
        .as_ref()
        .and_then(|v| v.state.as_ref())
        .and_then(|s| s.flight.as_ref())
        .and_then(|f| f.instruments.as_ref())
    {
        if ins.speed.is_finite() {
            data.insert("speed", format!("{:.0}", ins.speed));
        }
        if let Some(b) = ins.boost.as_ref().filter(|b| b.reserves.is_finite()) {
            data.insert("boost", format!("{:.0}%", b.reserves.clamp(0., 1.) * 100.));
        }
    }
    data
}

pub struct Game {
    pub read_only: bool,
    task: sdk::GameTask,
    rx: sdk::Receivers,
    last: Option<(u64, Instant)>,
    connected_since: Option<Instant>,
}

impl Drop for Game {
    fn drop(&mut self) {
        self.task.abort();
    }
}

impl Game {
    pub fn start(addr: String, passphrase: Passphrase, after_rejection: bool) -> Self {
        let (tx, rx) = stream::channels();
        let task = stream::spawn(
            stream::Dial {
                addr,
                passphrase: Some(passphrase),
                after_rejection,
                fast_until: None,
            },
            tx,
        );
        Self {
            read_only: false,
            task,
            rx,
            last: None,
            connected_since: None,
        }
    }

    pub fn rejected(&self) -> bool {
        matches!(*self.rx.status.borrow(), ConnectionStatus::Unauthenticated)
    }

    fn sample(&mut self, epoch: &mut u64, now: Instant) -> Screen {
        // A newly published action list identifies a new session even when a short
        // disconnect and reconnect both fall between display updates.
        if self.rx.actions.has_changed().unwrap_or(false) {
            self.rx.actions.borrow_and_update();
            *epoch += 1;
            self.last = None;
            self.connected_since = None;
        }
        let mut screen = Screen {
            epoch: *epoch,
            ..Default::default()
        };
        screen.status = match &*self.rx.status.borrow() {
            ConnectionStatus::Connecting => "connecting",
            ConnectionStatus::Disconnected { .. } => "offline",
            ConnectionStatus::Unauthenticated => "rejected",
            ConnectionStatus::Stale => "stale",
            ConnectionStatus::Connected => "waiting",
        };
        if screen.status != "waiting" {
            return screen;
        }
        let start = *self.connected_since.get_or_insert(now);
        let frame = self.rx.frames.borrow();
        if let Some(f) = frame.as_ref()
            && let Some(h) = &f.header
        {
            if self.last.is_none_or(|(seq, _)| seq != h.sequence) {
                self.last = Some((h.sequence, now));
            }
            screen.status = "live";
            screen.data = read(f);
            if f.game
                .as_ref()
                .is_some_and(|g| g.state() == GameState::InGame)
                && let Some(actor) = f.actor.as_ref().and_then(|a| a.state.as_ref())
            {
                screen.pilot = Some(actor.player_name.clone());
                if actor.uec_balance != 0 {
                    screen.balance = Some(actor.uec_balance.to_string());
                }
                if let Some(raw) = actor.tracked_contract.as_ref() {
                    screen.mission_pending = true;
                    let tracked = self.rx.contract.borrow();
                    if let Some(contract) = tracked
                        .current()
                        .filter(|c| !c.pending() && c.revision == raw.revision)
                        && let Some(info) = &contract.details
                    {
                        screen.data.insert(
                            "mission",
                            format!(
                                "{} · {}/{}",
                                info.title, info.objectives_completed, info.objectives_total
                            ),
                        );
                        screen.mission = Some(Mission {
                            id: info.contract_id.clone(),
                            title: info.title.clone(),
                            giver: info.giver_name.clone(),
                            objective: info
                                .current_objective
                                .as_ref()
                                .map(|o| o.text.clone())
                                .unwrap_or_default(),
                            done: info.objectives_completed,
                            total: info.objectives_total,
                            end: info.ends_at_unix_ms,
                        });
                        screen.mission_pending = false;
                    }
                }
            }
            screen.ready = f
                .game
                .as_ref()
                .is_some_and(|g| g.state() == GameState::InGame && !g.menu_open);
            if !screen.ready {
                screen.data.insert(
                    "context",
                    match f.game.as_ref().map(|g| g.state()) {
                        Some(GameState::Loading) => "Ladevorgang",
                        Some(GameState::FrontEnd | GameState::InGame) => "Menü",
                        _ => "Warte auf Spiel",
                    }
                    .into(),
                );
            }
            if self.read_only {
                screen.ready = false;
                screen
                    .data
                    .insert("context", "Nur Anzeige · Spielaktionen gesperrt".into());
            }
        }
        if now.duration_since(self.last.map_or(start, |(_, t)| t)) >= STALE {
            screen.status = "stale";
            screen.ready = false;
        }
        screen
    }
}

pub enum Source {
    Demo(Instant),
    Off,
    Live(Box<Game>),
}

pub struct Hub {
    pub source: Source,
    epoch: u64,
    last_press: Option<Instant>,
}

#[derive(Serialize)]
pub struct Action {
    pub id: String,
    pub category: String,
    pub holdable: bool,
}

impl Hub {
    pub fn new() -> Self {
        Self {
            source: Source::Demo(Instant::now()),
            epoch: 1,
            last_press: None,
        }
    }

    pub fn switch(&mut self, source: Source) {
        self.source = source;
        self.epoch += 1;
    }

    pub fn sample(&mut self, now: Instant) -> Screen {
        match &mut self.source {
            Source::Demo(start) => demo(self.epoch, now.duration_since(*start).as_secs_f32()),
            Source::Off => Screen {
                status: "off",
                epoch: self.epoch,
                ..Default::default()
            },
            Source::Live(game) => game.sample(&mut self.epoch, now),
        }
    }

    pub fn readings(&self, selection: &Selection) -> BTreeMap<&'static str, String> {
        let mut data = BTreeMap::new();
        if self.epoch == selection.epoch
            && let Source::Live(game) = &self.source
            && matches!(*game.rx.status.borrow(), ConnectionStatus::Connected)
            && game.last.is_some_and(|(_, time)| time.elapsed() < STALE)
            && let Some(frame) = game.rx.frames.borrow().as_ref()
        {
            data.extend(
                selection
                    .fields
                    .iter()
                    .filter(|id| optional(id))
                    .filter_map(|id| reading(frame, id)),
            );
        }
        data
    }

    pub fn actions(&self) -> Vec<Action> {
        if let Source::Live(game) = &self.source
            && !game.read_only
            && let Some(list) = &*game.rx.actions.borrow()
        {
            return list
                .iter()
                .filter(|a| safe_action(&a.action_name))
                .map(|a| Action {
                    id: a.action_name.clone(),
                    category: a.category.clone(),
                    holdable: a.holdable,
                })
                .collect();
        }
        Vec::new()
    }

    pub fn authorize(
        &mut self,
        epoch: u64,
        id: &str,
        hold: u32,
    ) -> Result<sdk::Link, &'static str> {
        let now = Instant::now();
        let screen = self.sample(now);
        if !screen.ready || screen.status != "live" || screen.epoch != epoch {
            return Err("Keine aktive Spielsitzung");
        }
        let Source::Live(game) = &self.source else {
            return Err("Keine Verbindung");
        };
        let actions = game.rx.actions.borrow();
        let action = actions
            .as_ref()
            .and_then(|list| list.iter().find(|a| a.action_name == id))
            .filter(|_| safe_action(id))
            .ok_or("Aktion nicht freigegeben")?;
        if hold > 10_000 || (hold > 0 && !action.holdable) {
            return Err("Haltedauer nicht zulässig");
        }
        if self
            .last_press
            .is_some_and(|t| now.duration_since(t) < Duration::from_millis(100))
        {
            return Err("Bitte kurz warten");
        }
        self.last_press = Some(now);
        game.rx
            .channel
            .borrow()
            .clone()
            .ok_or("Verbindung unterbrochen")
    }
}

// Exclude irreversible controls from the editor and from the HTTP endpoint.
fn safe_action(id: &str) -> bool {
    !matches!(
        id,
        "v_eject" | "v_self_destruct" | "v_emergency_exit" | "v_jettison_volatile_cargo"
    )
}

fn demo(epoch: u64, t: f32) -> Screen {
    let mut data: BTreeMap<_, _> = [
        ("veh_name", "Aegis Vanguard"),
        ("location_system", "Stanton"),
        ("location", "Crusader"),
        ("operator_mode", "FLIGHT"),
        ("master_mode", "SCM"),
        ("crew_role", "PILOT"),
        ("locomotion", "SEATED"),
        ("alt", "8.420 m"),
        ("radar_alt", "1.260 m"),
        ("pressure", "1.013 hPa"),
        ("ext_temp", "18 °C"),
        ("ping", "28 ms"),
        ("fps", "82 FPS"),
        ("player_name", "Demo"),
        ("veh_manufacturer", "Aegis Dynamics"),
        ("boost_reserves", "64%"),
        ("boost_engaged", "OFF"),
        ("ifcs_cruise", "OFF"),
        ("is_landed", "OFF"),
        ("heading", "284°"),
        ("vsi", "+12 m/s"),
        ("h2_fuel", "76%"),
        ("qt_fuel", "91%"),
        ("boost", "64%"),
        ("shields", "94%"),
        ("hull", "100%"),
        ("shield_front", "96%"),
        ("shield_back", "89%"),
        ("shield_left", "94%"),
        ("shield_right", "97%"),
        ("warn_proximity", "amber-pulse"),
        ("gear", "RETRACTED"),
        ("vtol", "RETRACTED"),
        ("lights", "ON"),
        ("doors_open", "CLOSED"),
        ("doors_lock", "LOCKED"),
        ("ifcs_coupled", "ON"),
        ("ifcs_esp", "OFF"),
        ("ifcs_g_safe", "ON"),
        ("ifcs_speed_limiter", "ON"),
        ("ifcs_stability", "ON"),
        ("ifcs_prox_assist", "OFF"),
        ("pwr_all", "ON"),
        ("pwr_plants", "ON"),
        ("pwr_engines", "ON"),
        ("pwr_weapons", "ON"),
        ("pwr_coolers", "ON"),
        ("pwr_life_support", "ON"),
        ("pwr_gravity_gen", "ON"),
        ("pwr_sensors", "ON"),
        ("pwr_shields", "ON"),
        ("pwr_shield_emitters", "ON"),
        ("light_amp", "OFF"),
        ("wpn_gimbal", "OFF"),
        ("wpn_stagger", "OFF"),
        ("wpn_prec_lines", "ON"),
        ("wpn_lag_pip", "ON"),
        ("wpn_decoys", "38"),
        ("wpn_noise", "5"),
        ("wpn_ready_count", "4"),
        ("wpn_total_count", "6"),
        ("health", "100%"),
        ("oxygen", "99%"),
        ("hunger", "86"),
        ("thirst", "73%"),
        ("body_temp", "36.8 °C"),
        ("gravity", "1 G"),
        ("crime_stat", "0"),
        ("g_current", "1.2 G"),
        ("qt_state", "IDLE"),
        ("qt_dest", "ArcCorp"),
    ]
    .into_iter()
    .map(|(k, v)| (k, v.to_owned()))
    .collect();
    data.insert(
        "speed",
        format!(
            "{:.0}",
            214. + 11. * (t * 0.49).sin() + 4. * (t * 1.3).sin()
        ),
    );
    data.insert(
        "heart_rate",
        format!("{:.0} bpm", 72. + 3. * (t * 0.8).sin()),
    );
    Screen {
        status: "demo",
        epoch,
        ready: false,
        data,
        balance: Some("12458720".into()),
        mission: Some(Mission {
            id: "demo-freight".into(),
            title: "Fracht für Area18".into(),
            giver: "Covalex Shipping".into(),
            objective: "Liefere die Fracht nach Area18 · 3 von 5 Containern entladen".into(),
            done: 2,
            total: 4,
            end: None,
        }),
        ..Default::default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sc_telemetry_mock::MockServer;
    use sc_telemetry_proto::v1::*;
    use tokio::time::{sleep, timeout};

    #[test]
    fn catalog_and_absent_values() {
        for id in FIELDS {
            assert!(field(id).is_some(), "{id}");
        }
        let empty = read(&Frame::default());
        assert!(!empty.contains_key("hull"));
        assert!(!empty.contains_key("speed"));
        let mut hub = Hub::new();
        assert!(hub.authorize(1, "v_lights", 0).is_err());
    }

    #[test]
    fn power_summary_distinguishes_mixed_from_off() {
        let mut frame = flight();
        assert!(!read(&frame).contains_key("pwr_all"));
        let mut set_power = |power| {
            frame
                .vehicle
                .as_mut()
                .unwrap()
                .state
                .as_mut()
                .unwrap()
                .power = Some(power);
            read(&frame)
        };
        assert_eq!(set_power(VehiclePowerState::default())["pwr_all"], "OFF");
        let mut power = VehiclePowerState {
            powerplants: true,
            engines: true,
            weapons: true,
            coolers: true,
            life_support: true,
            gravity_generators: false,
            sensors: true,
            shield_generators: true,
            shield_emitters: true,
        };
        let mixed = set_power(power);
        assert_eq!(mixed["pwr_all"], "MIXED");
        assert_eq!(mixed["pwr_engines"], "ON");
        power.gravity_generators = true;
        assert_eq!(set_power(power)["pwr_all"], "ON");
        assert_eq!(
            set_power(VehiclePowerState {
                weapons: true,
                ..Default::default()
            })["pwr_all"],
            "MIXED"
        );
    }

    #[test]
    fn sim_warnings_follow_the_reported_severity() {
        use sc_telemetry_proto::v1::vehicle_annunciator::AnnunciatorState as Lamp;
        let mut frame = flight();
        assert!(!read(&frame).contains_key("warn_missile"));
        frame
            .vehicle
            .as_mut()
            .unwrap()
            .state
            .as_mut()
            .unwrap()
            .annunciators = Some(VehicleAnnunciator {
            pwr: Lamp::Nominal as i32,
            cool: Lamp::Off as i32,
            prox: Lamp::MinorOn as i32,
            misl: Lamp::MajorFlashing as i32,
            ..Default::default()
        });
        let d = read(&frame);
        assert_eq!(d["warn_proximity"], "amber");
        assert_eq!(d["warn_missile"], "red-pulse");
        assert!(!d.contains_key("warn_power") && !d.contains_key("warn_cooling"));
    }

    fn flight() -> Frame {
        Frame {
            header: Some(FrameHeader {
                sequence: 10,
                ..Default::default()
            }),
            game: Some(GameFrame {
                state: GameState::InGame as i32,
                ..Default::default()
            }),
            vehicle: Some(VehicleFrame {
                state: Some(VehicleState {
                    name: "Test".into(),
                    health: Some(0.82),
                    lights_enabled: true,
                    flight: Some(VehicleFlight {
                        instruments: Some(VehicleFlightInstruments {
                            speed: 123.,
                            hydrogen_fuel: 0.31,
                            ..Default::default()
                        }),
                        ..Default::default()
                    }),
                    ..Default::default()
                }),
            }),
            ..Default::default()
        }
    }

    async fn wait_status(hub: &mut Hub, status: &str) -> Screen {
        timeout(Duration::from_secs(4), async {
            loop {
                let s = hub.sample(Instant::now());
                if s.status == status {
                    return s;
                }
                sleep(Duration::from_millis(10)).await;
            }
        })
        .await
        .expect("telemetry state timeout")
    }

    #[tokio::test]
    async fn real_grpc_against_cig_mock() {
        let server = MockServer::builder()
            .passphrase("sample")
            .frames(vec![flight()])
            .actions([("v_lights", "lights_controller"), ("v_eject", "seat")])
            .start()
            .await;
        let mut hub = Hub::new();
        let connect = |p: &str| {
            Source::Live(Box::new(Game::start(
                server.addr().to_string(),
                Passphrase::parse(p).unwrap().unwrap(),
                false,
            )))
        };
        hub.switch(connect("incorrect"));
        wait_status(&mut hub, "rejected").await;
        assert_eq!(server.counters().rejected_calls, 1);
        hub.switch(connect("sample"));
        let s = wait_status(&mut hub, "live").await;
        assert_eq!(s.data["veh_name"], "Test");
        assert_eq!(s.data["speed"], "123");
        assert_eq!(s.data["lights"], "ON");
        assert!(s.data["hull"].contains("82"));
        assert_eq!(hub.actions().len(), 1);
        assert!(hub.authorize(s.epoch, "v_eject", 0).is_err());
        assert!(hub.authorize(s.epoch, "v_lights", 20).is_err());
        assert!(hub.authorize(s.epoch - 1, "v_lights", 0).is_err());
        assert!(hub.authorize(s.epoch, "v_unknown", 0).is_err());
        let link = hub.authorize(s.epoch, "v_lights", 0).unwrap();
        assert_eq!(
            sdk::trigger_game_action(&link, "v_lights", None)
                .await
                .unwrap(),
            TriggerGameActionStatus::Ok
        );
        assert_eq!(server.counters().trigger_calls, vec!["v_lights"]);
        let stale = hub.sample(Instant::now() + Duration::from_secs(6));
        assert_eq!(stale.status, "stale");
        assert!(!stale.ready);
        hub.switch(Source::Off);
        assert!(hub.authorize(s.epoch, "v_lights", 0).is_err());
    }
}
