#[cfg(windows)]
mod desktop;
mod journal;
mod telemetry;

use axum::{
    Json, Router,
    body::{Body, Bytes},
    extract::{DefaultBodyLimit, Request, State},
    http::{StatusCode, header},
    middleware::{self, Next},
    response::{Html, IntoResponse, Response},
    routing::{get, post},
};
use axum_server::tls_rustls::RustlsConfig;
use ring::{
    digest,
    rand::{SecureRandom, SystemRandom},
};
use sc_telemetry_client::{self as sdk, Passphrase};
use sc_telemetry_proto::v1::TriggerGameActionStatus as ResultCode;
use serde::{Deserialize, Serialize};
use std::{
    convert::Infallible,
    net::{Ipv4Addr, SocketAddr},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use telemetry::{Game, Hub, Source};
use tokio::sync::watch;
use tokio_stream::{StreamExt, wrappers::WatchStream};

type Error = Box<dyn std::error::Error>;
type ApiError = (StatusCode, &'static str);

#[derive(Clone)]
struct Core {
    hub: Arc<Mutex<Hub>>,
    journal: Arc<Mutex<journal::Journal>>,
    game_addr: String,
    frames: watch::Sender<Bytes>,
    shutdown: watch::Sender<bool>,
}

impl Core {
    fn start() -> Self {
        let hub = Arc::new(Mutex::new(Hub::new()));
        let frames = watch::channel(Bytes::new()).0;
        let core = Self {
            hub,
            journal: Arc::new(Mutex::new(journal::Journal::local())),
            game_addr: "127.0.0.1:2942".into(),
            frames,
            shutdown: watch::channel(false).0,
        };
        let publisher = core.clone();
        tokio::spawn(async move {
            let mut heartbeat = Instant::now();
            let mut tick = tokio::time::interval(Duration::from_millis(50));
            tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            loop {
                tick.tick().await;
                let now = Instant::now();
                let mut screen = {
                    let mut hub = publisher.hub.lock().unwrap();
                    if publisher.frames.receiver_count() == 0
                        && !matches!(hub.source, Source::Live(_))
                    {
                        continue;
                    }
                    hub.sample(now)
                };
                publisher
                    .journal
                    .lock()
                    .unwrap()
                    .observe(&mut screen, journal::now_ms());
                let mut bytes = serde_json::to_vec(&screen).expect("serializable screen");
                bytes.push(b'\n');
                if heartbeat.elapsed() >= Duration::from_secs(2)
                    || publisher.frames.borrow().as_ref() != bytes
                {
                    heartbeat = now;
                    publisher.frames.send_replace(bytes.into());
                }
            }
        });
        core
    }
}

#[derive(Serialize)]
struct Pairing {
    qr: String,
    fingerprint: String,
}

struct Panel {
    core: Core,
    bearer: String,
    local: bool,
    pairing: Option<Pairing>,
}

fn hex(bytes: &[u8]) -> String {
    use std::fmt::Write;
    let mut out = String::new();
    for b in bytes {
        write!(out, "{b:02x}").unwrap();
    }
    out
}

fn token() -> Result<String, Error> {
    let mut bytes = [0u8; 24];
    SystemRandom::new()
        .fill(&mut bytes)
        .map_err(|_| "Kein sicherer Zufallswert")?;
    Ok(hex(&bytes))
}

async fn check(State(p): State<Arc<Panel>>, req: Request, next: Next) -> Response {
    if req
        .headers()
        .get(header::AUTHORIZATION)
        .is_none_or(|auth| auth.as_bytes() != p.bearer.as_bytes())
    {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    next.run(req).await
}

async fn headers(req: Request, next: Next) -> Response {
    let mut res = next.run(req).await;
    let h = res.headers_mut();
    h.insert(header::CACHE_CONTROL, "no-store".parse().unwrap());
    h.insert(header::REFERRER_POLICY, "no-referrer".parse().unwrap());
    h.insert(header::X_CONTENT_TYPE_OPTIONS, "nosniff".parse().unwrap());
    h.insert(header::CONTENT_SECURITY_POLICY,
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'".parse().unwrap());
    res
}

async fn stream(State(p): State<Arc<Panel>>) -> impl IntoResponse {
    let stream = WatchStream::new(p.core.frames.subscribe())
        .filter(|v| !v.is_empty())
        .map(Ok::<_, Infallible>);
    (
        [(header::CONTENT_TYPE, "application/x-ndjson")],
        Body::from_stream(stream),
    )
}

#[derive(Deserialize)]
struct Connect {
    mode: String,
    #[serde(default)]
    passphrase: String,
    #[serde(default)]
    read_only: bool,
}

async fn connect(
    State(p): State<Arc<Panel>>,
    Json(req): Json<Connect>,
) -> Result<StatusCode, ApiError> {
    let mut hub = p.core.hub.lock().unwrap();
    let source = match req.mode.as_str() {
        "demo" => Source::Demo(Instant::now()),
        "off" => Source::Off,
        "live" => {
            let passphrase = Passphrase::parse(&req.passphrase).ok().flatten().ok_or((
                StatusCode::BAD_REQUEST,
                "Bitte die Telemetrie-Passphrase aus dem Spiel eingeben.",
            ))?;
            let retry = matches!(&hub.source, Source::Live(game) if game.rejected());
            let mut game = Game::start(p.core.game_addr.clone(), passphrase, retry);
            game.read_only = req.read_only;
            Source::Live(Box::new(game))
        }
        _ => return Err((StatusCode::BAD_REQUEST, "Modus unbekannt")),
    };
    hub.switch(source);
    // Invalidate any previous view immediately, including when a browser is reloaded.
    p.core.frames.send_replace(Bytes::new());
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
struct Press {
    epoch: u64,
    id: String,
    #[serde(default)]
    hold: u32,
}

async fn press(
    State(p): State<Arc<Panel>>,
    Json(req): Json<Press>,
) -> Result<StatusCode, ApiError> {
    let link = p
        .core
        .hub
        .lock()
        .unwrap()
        .authorize(req.epoch, &req.id, req.hold)
        .map_err(|e| (StatusCode::CONFLICT, e))?;
    let result = sdk::trigger_game_action(&link, &req.id, Some(req.hold)).await;
    let msg = match result {
        Ok(ResultCode::Ok) => return Ok(StatusCode::NO_CONTENT),
        Ok(ResultCode::MapInactive) => "In dieser Situation nicht verfügbar",
        Ok(ResultCode::Filtered) => "Momentan vom Spiel gesperrt",
        Ok(ResultCode::RateLimited) => "Spiel meldet zu viele Eingaben",
        Ok(ResultCode::HoldNotAllowed) => "Halten nicht möglich",
        Ok(ResultCode::UnknownAction) => "Unbekannte Aktion",
        Err(_) => "Keine Bestätigung vom Spiel",
        _ => "Aktion fehlgeschlagen",
    };
    Err((StatusCode::CONFLICT, msg))
}

fn router(panel: Panel) -> Router {
    let p = Arc::new(panel);
    let mut api =
        Router::new()
            .route("/stream", get(stream))
            .route("/press", post(press))
            .route(
                "/readings",
                post(|State(p): State<Arc<Panel>>, Json(selection): Json<telemetry::Selection>| async move {
                    Json(p.core.hub.lock().unwrap().readings(&selection))
                }),
            )
            .route(
                "/actions",
                get(|State(p): State<Arc<Panel>>| async move {
                    Json(p.core.hub.lock().unwrap().actions())
                }),
            )
            .route(
                "/info",
                get(|State(p): State<Arc<Panel>>| async move {
                    Json(serde_json::json!({
                        "local": p.local,
                        "pairing": p.pairing,
                        "optional": telemetry::optional_fields(),
                    }))
                }),
            );
    if p.local {
        api = api
            .route(
                "/journal/{offset}",
                get(
                    |State(p): State<Arc<Panel>>,
                     axum::extract::Path(offset): axum::extract::Path<usize>| async move {
                        Json(p.core.journal.lock().unwrap().page(offset))
                    },
                ),
            )
            .route("/connect", post(connect))
            .route(
                "/quit",
                post(|State(p): State<Arc<Panel>>| async move {
                    p.core.shutdown.send_replace(true);
                    StatusCode::NO_CONTENT
                }),
            );
    }
    Router::new()
        .nest(
            "/api",
            api.route_layer(middleware::from_fn_with_state(p.clone(), check)),
        )
        .route(
            "/",
            get(|| async { Html(include_str!("../web/index.html")) }),
        )
        .route(
            "/app.js",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
                    include_str!("../web/app.js"),
                )
            }),
        )
        .route(
            "/panel.css",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/css; charset=utf-8")],
                    include_str!("../web/panel.css"),
                )
            }),
        )
        .route(
            "/bridgeos.svg",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "image/svg+xml")],
                    include_str!("../web/bridgeos.svg"),
                )
            }),
        )
        .route(
            "/helmet.svg",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "image/svg+xml")],
                    include_str!("../web/helmet.svg"),
                )
            }),
        )
        .route(
            "/sources.js",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
                    include_str!("../web/sources.js"),
                )
            }),
        )
        .route(
            "/dashboard.js",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
                    include_str!("../web/dashboard.js"),
                )
            }),
        )
        .route(
            "/dashboard.css",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/css; charset=utf-8")],
                    include_str!("../web/dashboard.css"),
                )
            }),
        )
        .route(
            "/journal.js",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
                    include_str!("../web/journal.js"),
                )
            }),
        )
        .route(
            "/journal.css",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/css; charset=utf-8")],
                    include_str!("../web/journal.css"),
                )
            }),
        )
        .route(
            "/ship.svg",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "image/svg+xml")],
                    include_str!("../web/ship.svg"),
                )
            }),
        )
        .layer(DefaultBodyLimit::max(1024))
        .layer(middleware::from_fn(headers))
        .with_state(p)
}

async fn tablet(ip: Ipv4Addr, core: Core) -> Result<Pairing, Error> {
    if !ip.is_private() {
        return Err("Nur private IPv4-Adressen im Heimnetz sind erlaubt".into());
    }
    serve_tablet(SocketAddr::from((ip, 47293)), core).await
}

async fn serve_tablet(addr: SocketAddr, core: Core) -> Result<Pairing, Error> {
    let tcp = std::net::TcpListener::bind(addr)?;
    tcp.set_nonblocking(true)?;
    let addr = tcp.local_addr()?;
    let keys = rcgen::generate_simple_self_signed(vec![addr.ip().to_string()])?;
    let der = keys.cert.der().to_vec();
    let fingerprint = hex(digest::digest(&digest::SHA256, &der).as_ref());
    // The direct rustls dependency selects the ring provider for axum-server.
    use rustls as _;
    let config = RustlsConfig::from_der(vec![der], keys.signing_key.serialize_der()).await?;
    let secret = token()?;
    let url = format!("https://{addr}/#{secret}");
    let qr = qrcode::QrCode::new(url)?
        .render::<qrcode::render::svg::Color>()
        .build();
    let remote = router(Panel {
        core,
        bearer: format!("Bearer {secret}"),
        local: false,
        pairing: None,
    });
    let server = axum_server::from_tcp_rustls(tcp, config)?;
    tokio::spawn(async move {
        if let Err(e) = server.serve(remote.into_make_service()).await {
            eprintln!("Tablet-Verbindung beendet: {e}");
        }
    });
    println!("Tablet auf {addr} mit HTTPS aktiviert. QR-Code im Panel.");
    Ok(Pairing { qr, fingerprint })
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Error> {
    let mut args = std::env::args().skip(1);
    let mut launch = true;
    let mut browser = !cfg!(windows);
    let mut lan = None;
    let mut port = None;
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--no-open" => launch = false,
            "--browser" => browser = true,
            "--lan" => lan = Some(args.next().ok_or("Private IPv4-Adresse fehlt")?.parse()?),
            "--port" => port = Some(args.next().ok_or("Port fehlt")?.parse()?),
            "--help" | "-h" => {
                println!("BridgeOS.exe [--browser | --no-open] [--port PORT] [--lan 192.168.1.20]");
                return Ok(());
            }
            _ => return Err(format!("Unbekannter Parameter: {arg}").into()),
        }
    }
    let native = launch && !browser;
    let port = port.unwrap_or(if native { 47294 } else { 47292 });
    let tcp = tokio::net::TcpListener::bind((Ipv4Addr::LOCALHOST, port)).await?;
    let core = Core::start();
    let mut stop = core.shutdown.subscribe();
    #[cfg(windows)]
    let shutdown = core.shutdown.clone();
    let pairing = if let Some(ip) = lan {
        Some(tablet(ip, core.clone()).await?)
    } else {
        None
    };
    let secret = token()?;
    let url = format!("http://{}/#{secret}", tcp.local_addr()?);
    let app = router(Panel {
        core,
        bearer: format!("Bearer {secret}"),
        local: true,
        pairing,
    });
    if native {
        println!(
            "BridgeOS  /  Windows-Touchpanel\nAuf den Touchmonitor ziehen und Spielmodus antippen.\nBeenden mit Strg+C oder durch Schließen des Fensters."
        );
        #[cfg(windows)]
        std::thread::Builder::new()
            .name("BridgeOS UI".into())
            .spawn(move || {
                if let Err(e) = desktop::run(&url) {
                    eprintln!("Windows-Fenster konnte nicht geöffnet werden: {e}");
                    desktop::show_error();
                }
                shutdown.send_replace(true);
            })?;
    } else {
        println!(
            "BridgeOS  /  Touchpanel für Star Citizen\nStart im Demomodus. Beenden mit Strg+C oder im Panel.\nPrivater Sitzungslink, bitte nicht weitergeben:\n{url}"
        );
        if launch && open::that_detached(&url).is_err() {
            eprintln!("Bitte den Link im Browser öffnen.");
        }
    }
    tokio::select! {
        r=axum::serve(tcp,app) => r?,
        _=tokio::signal::ctrl_c()=>{},
        _=stop.changed()=>tokio::time::sleep(Duration::from_millis(150)).await,
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::Request;
    use tower::ServiceExt;

    #[tokio::test]
    async fn tablet_initializes_tls_and_qr_on_loopback() {
        let core = Core::start();
        assert!(tablet(Ipv4Addr::UNSPECIFIED, core.clone()).await.is_err());
        let pairing = serve_tablet(SocketAddr::from((Ipv4Addr::LOCALHOST, 0)), core)
            .await
            .unwrap();
        assert_eq!(pairing.fingerprint.len(), 64);
        assert!(pairing.qr.contains("<svg"));
    }

    #[tokio::test]
    #[ignore = "requires Node, playwright-core and Chromium"]
    async fn touch_to_grpc() {
        use sc_telemetry_mock::{ListActions, MockServer};
        use sc_telemetry_proto::v1::*;
        let frame = TelemetryStreamResponse {
            header: Some(FrameHeader {
                sequence: 1,
                ..Default::default()
            }),
            game: Some(GameFrame {
                state: GameState::InGame as i32,
                ..Default::default()
            }),
            actor: Some(ActorFrame {
                state: Some(ActorState {
                    locomotion: ActorLocomotionState::OnFoot as i32,
                    uec_balance: 1234567,
                    player_name: "Testpilot".into(),
                    tracked_contract: Some(ActorContract {
                        revision: 1,
                        details: Some(ContractDetails {
                            title: "Transporttest".into(),
                            giver_name: "Covalex".into(),
                            contract_id: "a".into(),
                            current_objective: Some(ContractObjective {
                                text: "Ziel <A> mit 3 Kisten".into(),
                            }),
                            objectives_completed: 1,
                            objectives_total: 3,
                            ends_at_unix_ms: Some(journal::now_ms() as i64 + 180000),
                        }),
                    }),
                    ..Default::default()
                }),
                vitals: Some(ActorVitals {
                    health: Some(Gauge {
                        current: 45.,
                        max: 50.,
                    }),
                    heart_rate: 72.,
                    ..Default::default()
                }),
                ..Default::default()
            }),
            ..Default::default()
        };
        let game = MockServer::builder()
            .passphrase("test-only")
            .frames([frame])
            .list_actions(ListActions::Ok(vec![
                TriggerableAction {
                    action_name: "mobiglas".into(),
                    category: "player".into(),
                    holdable: false,
                },
                TriggerableAction {
                    action_name: "v_invoke_ping".into(),
                    category: "scan".into(),
                    holdable: true,
                },
            ]))
            .freeze()
            .start()
            .await;
        let mut core = Core::start();
        core.game_addr = game.addr().to_string();
        let tcp = tokio::net::TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
            .await
            .unwrap();
        let secret = token().unwrap();
        let url = format!("http://{}/#{secret}", tcp.local_addr().unwrap());
        let app = router(Panel {
            core,
            bearer: format!("Bearer {secret}"),
            local: true,
            pairing: None,
        });
        let task = tokio::spawn(async move { axum::serve(tcp, app).await.unwrap() });
        let result = tokio::task::spawn_blocking(move || {
            std::process::Command::new("node")
                .arg("tests/grpc.cjs")
                .env("MOCK_PANEL_URL", url)
                .env(
                    "MOCK_FIELDS",
                    sc_field_catalog::FIELDS
                        .iter()
                        .map(|f| f.id)
                        .collect::<Vec<_>>()
                        .join(","),
                )
                .status()
                .unwrap()
        })
        .await
        .unwrap();
        task.abort();
        assert!(result.success());
        let counters = game.counters();
        assert_eq!(counters.rejected_calls, 1);
        assert_eq!(counters.trigger_calls, ["mobiglas", "v_invoke_ping"]);
        assert_eq!(counters.trigger_holds, [None, Some(300)]);
    }

    #[tokio::test]
    async fn private_api_and_separate_tablet_rights() {
        let core = Core::start();
        for local in [true, false] {
            let app = router(Panel {
                core: core.clone(),
                bearer: "Bearer temporary".into(),
                local,
                pairing: None,
            });
            for path in ["/api/stream", "/api/info", "/api/actions"] {
                let res = app
                    .clone()
                    .oneshot(Request::builder().uri(path).body(Body::empty()).unwrap())
                    .await
                    .unwrap();
                assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
            }
            let readings = app
                .clone()
                .oneshot(Request::post("/api/readings").body(Body::empty()).unwrap())
                .await
                .unwrap();
            assert_eq!(readings.status(), StatusCode::UNAUTHORIZED);
            for auth in [false, true] {
                let mut req = Request::builder().uri("/api/journal/0");
                if auth {
                    req = req.header("Authorization", "Bearer temporary");
                }
                let res = app
                    .clone()
                    .oneshot(req.body(Body::empty()).unwrap())
                    .await
                    .unwrap();
                assert_eq!(
                    res.status().as_u16(),
                    if !local {
                        404
                    } else if auth {
                        200
                    } else {
                        401
                    }
                );
            }
            for (path, expected) in [
                ("/api/connect", if local { 204 } else { 404 }),
                ("/api/press", 409),
            ] {
                let body = if path.ends_with("press") {
                    r#"{"id":"v_lights","epoch":1}"#
                } else {
                    r#"{"mode":"demo"}"#
                };
                let res = app
                    .clone()
                    .oneshot(
                        Request::post(path)
                            .header("Authorization", "Bearer temporary")
                            .header("Content-Type", "application/json")
                            .body(Body::from(body))
                            .unwrap(),
                    )
                    .await
                    .unwrap();
                assert_eq!(res.status().as_u16(), expected);
            }
        }
    }
}
