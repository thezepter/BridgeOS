//! Exercises the real windows, WebView2, DOM, HTTP API and CIG test server
//! without showing a window, changing focus or generating system input.
use super::*;
use sc_telemetry_mock::MockServer;
use sc_telemetry_proto::v1::*;
use serde_json::Value;
use std::time::{Duration, Instant};
use windows_sys::Win32::Graphics::Gdi::ClientToScreen;

#[test]
fn profile_upgrade_preserves_existing_data() {
    let tmp = tempfile::tempdir().unwrap();
    let base = tmp.path();
    let current = base.join("BridgeOS/WebView2");
    let legacy = base.join("VectorPanel/WebView2");
    assert_eq!(profile_dir(base).unwrap(), current);
    std::fs::create_dir_all(&legacy).unwrap();
    std::fs::write(legacy.join("fixture"), "old").unwrap();
    assert_eq!(profile_dir(base).unwrap(), current);
    assert_eq!(
        std::fs::read_to_string(current.join("fixture")).unwrap(),
        "old"
    );
    assert!(!legacy.exists());
    std::fs::create_dir_all(&legacy).unwrap();
    std::fs::write(current.join("fixture"), "new").unwrap();
    assert_eq!(profile_dir(base).unwrap(), current);
    assert_eq!(
        std::fs::read_to_string(current.join("fixture")).unwrap(),
        "new"
    );
    assert!(legacy.exists());
}

#[test]
fn promoted_mouse_source() {
    assert!(promoted(IMDT_TOUCH, 0));
    assert!(promoted(IMDT_PEN, 0));
    assert!(promoted(IMDT_MOUSE, 0xff51_5788u32 as i32 as isize));
    assert!(promoted(0, 0xff51_5701));
    assert!(!promoted(IMDT_MOUSE, 0));
    assert!(!promoted(IMDT_TOUCHPAD, 0));
    assert!(!promoted(IMDT_MOUSE, 0xff51_5600));
}

fn pump(duration: Duration) {
    let end = Instant::now() + duration;
    unsafe {
        let mut msg = MSG::default();
        loop {
            while PeekMessageW(&mut msg, null_mut(), 0, 0, PM_REMOVE) != 0 {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            if Instant::now() >= end {
                break;
            }
            std::thread::sleep(Duration::from_millis(2));
        }
    }
}

fn js(web: &WebView, script: &str) -> Value {
    let (tx, rx) = std::sync::mpsc::channel();
    web.evaluate_script_with_callback(script, move |s| {
        let _ = tx.send(s);
    })
    .unwrap();
    let deadline = Instant::now() + Duration::from_secs(8);
    loop {
        pump(Duration::from_millis(5));
        if let Ok(value) = rx.try_recv() {
            return serde_json::from_str(&value).unwrap_or_default();
        }
        assert!(
            Instant::now() < deadline,
            "no WebView2 callback for {script}"
        );
    }
}

fn until(web: &WebView, script: &str) {
    let deadline = Instant::now() + Duration::from_secs(12);
    while js(web, script) != true {
        assert!(Instant::now() < deadline, "condition timed out: {script}");
        pump(Duration::from_millis(30));
    }
}

fn point(web: &WebView, hwnd: HWND, selector: &str, screen: bool) -> LPARAM {
    let pos = js(
        web,
        &format!(
            "(()=>{{let r=document.querySelector('{selector}').getBoundingClientRect();return [(r.x+r.width/2)/innerWidth,(r.y+r.height/2)/innerHeight]}})()"
        ),
    );
    for index in 0..2 {
        let v = pos[index].as_f64().unwrap();
        assert!(
            (0.0..1.0).contains(&v),
            "{selector} outside viewport: {pos}"
        );
    }
    let mut r = RECT::default();
    unsafe { GetClientRect(hwnd, &mut r) };
    let mut p = POINT {
        x: (pos[0].as_f64().unwrap() * r.right as f64) as i32,
        y: (pos[1].as_f64().unwrap() * r.bottom as f64) as i32,
    };
    if screen {
        unsafe {
            ClientToScreen(hwnd, &mut p);
        }
    }
    ((p.y as u16 as isize) << 16) | (p.x as u16 as isize)
}

fn check_window(url: String) {
    let dir = std::env::current_dir()
        .unwrap()
        .join(".work")
        .join("WebViewTest");
    let mut context = WebContext::new(Some(dir));
    let win = create_window().unwrap();
    let hwnd = win.0;
    let web = Rc::new(attach(&win, &url, &mut context).unwrap());
    VIEW.with(|v| v.replace(Some(web.clone())));
    until(
        &web,
        "document.querySelector('#full')?.textContent==='Spielmodus' && document.querySelector('#status')?.textContent==='Demo'",
    );
    assert_eq!(js(&web, "document.title"), "BridgeOS · Star Citizen");
    assert_eq!(
        js(&web, "document.querySelector('.brand').textContent"),
        "BridgeOS"
    );
    let mut title = [0u16; 128];
    let length = unsafe { GetWindowTextW(hwnd, title.as_mut_ptr(), title.len() as i32) };
    assert!(String::from_utf16_lossy(&title[..length as usize]).starts_with("BridgeOS "));
    js(
        &web,
        "document.querySelector('#passphrase').value='fixture-only';document.querySelector('#connect').requestSubmit()",
    );
    until(
        &web,
        "document.querySelector('#status').textContent==='Live' && !document.querySelector('#keys button:nth-child(3)').disabled",
    );
    // Exercise the real UI command and the monitor selection while still hidden.
    let monitor = full_monitor(hwnd).unwrap();
    // A user entering play from the layout editor must not get stuck in it.
    js(&web, "document.querySelector('#edit').click()");
    until(&web, "!document.querySelector('#tools').hidden");
    js(&web, "document.querySelector('#full').click()");
    until(&web, "document.body.classList.contains('playing')");
    until(
        &web,
        "document.querySelector('#tools').hidden && document.querySelector('#options').hidden && !document.querySelector('#keys').classList.contains('editing')",
    );
    let mut actual = RECT::default();
    unsafe {
        GetWindowRect(hwnd, &mut actual);
    }
    assert_eq!(
        (actual.left, actual.top, actual.right, actual.bottom),
        (monitor.left, monitor.top, monitor.right, monitor.bottom)
    );
    js(&web, "document.querySelector('#full').click()");
    until(&web, "!document.body.classList.contains('playing')");
    assert!(!DIAGNOSE.get());
    js(&web, "document.querySelector('#probe').click()");
    pump(Duration::from_millis(40));
    assert!(DIAGNOSE.get());
    // Simulate the layout of a monitor to the left of the primary.
    let target = RECT {
        left: -1600,
        top: 120,
        right: -320,
        bottom: 840,
    };
    assert!(enter(hwnd, &web, target));
    until(&web, "document.body.classList.contains('playing')");
    for (selector, condition) in [
        ("#book", "document.querySelector('#journal').open"),
        ("#closeBook", "!document.querySelector('#journal').open"),
        ("#wallet", "document.querySelector('#journal').open"),
        ("#closeBook", "!document.querySelector('#journal').open"),
    ] {
        let button = point(&web, hwnd, selector, true);
        unsafe {
            SendMessageW(hwnd, WM_POINTERDOWN, 6, button);
            SendMessageW(hwnd, WM_POINTERUP, 6, button);
            assert_ne!(GetForegroundWindow(), hwnd);
        }
        until(&web, condition);
    }
    let key = point(&web, hwnd, "#keys button:nth-child(3)", true);
    let nav = point(&web, hwnd, "#profiles button:nth-child(2)", false);
    unsafe {
        assert_eq!(IsWindowVisible(hwnd), 0);
        assert_ne!(GetForegroundWindow(), hwnd);
        assert_eq!(IsWindowEnabled(web.hwnd().0), 0);
        assert_eq!(
            ChildWindowFromPointEx(hwnd, POINT { x: 100, y: 100 }, CWP_SKIPDISABLED),
            hwnd
        );
        assert_eq!(
            SendMessageW(hwnd, WM_POINTERACTIVATE, 7, 0),
            PA_NOACTIVATE as isize
        );
        assert_eq!(
            SendMessageW(hwnd, WM_MOUSEACTIVATE, 0, 0),
            MA_NOACTIVATE as isize
        );
        assert_eq!(GetClassLongPtrW(hwnd, GCLP_HCURSOR), 0);
        assert_ne!(GetClassLongPtrW(hwnd, GCLP_HICON), 0);
        assert_eq!(
            SendMessageW(
                hwnd,
                WM_SETCURSOR,
                hwnd as usize,
                HTCLIENT as isize | ((WM_MOUSEMOVE as isize) << 16)
            ),
            1
        );
        assert_ne!(
            SendMessageW(hwnd, WM_TABLET_QUERYSYSTEMGESTURESTATUS, 0, 0) as u32
                & TABLET_DISABLE_PRESSANDHOLD,
            0
        );
        SendMessageW(hwnd, WM_POINTERDOWN, 7, key);
        assert!(GetCursor().is_null());
        assert!(BEFORE.get().is_some());
        SendMessageW(hwnd, WM_POINTERUP, 7, key);
    }
    until(
        &web,
        "document.querySelector('#toast').textContent==='Beleuchtung bestätigt'",
    );
    until(
        &web,
        "document.querySelector('#message').textContent.includes('Mausbegrenzung')",
    );
    assert!(BEFORE.get().is_none());
    unsafe {
        // Cancellation and an unmatched release cannot produce extra actions.
        SendMessageW(hwnd, WM_POINTERDOWN, 8, key);
        SendMessageW(hwnd, WM_POINTERCAPTURECHANGED, 8, key);
        SendMessageW(hwnd, WM_POINTERUP, 8, key);
        SendMessageW(hwnd, WM_POINTERUP, 7, key);
        SendMessageW(hwnd, WM_LBUTTONDOWN, 0, nav);
        SendMessageW(hwnd, WM_LBUTTONUP, 0, nav);
    }
    until(
        &web,
        "document.querySelector('#profiles button:nth-child(2)').getAttribute('aria-pressed')==='true'",
    );
    let leave = point(&web, hwnd, "#full", true);
    unsafe {
        SendMessageW(hwnd, WM_POINTERDOWN, 9, leave);
        SendMessageW(hwnd, WM_POINTERUP, 9, leave);
    }
    until(&web, "!document.body.classList.contains('playing')");
    assert!(!game_mode());
    assert!(BEFORE.get().is_none());
    assert_eq!(
        js(
            &web,
            "document.querySelector('#message').textContent.includes('Mausbegrenzung')"
        ),
        false
    );
    unsafe {
        assert_ne!(IsWindowEnabled(web.hwnd().0), 0);
        assert_eq!(
            GetWindowLongPtrW(hwnd, GWL_EXSTYLE) & WS_EX_NOACTIVATE as isize,
            0
        );
        assert_ne!(GetForegroundWindow(), hwnd);
    }
}

#[tokio::test]
#[ignore = "runs the installed WebView2 runtime on Windows"]
async fn protected_touch() {
    let frames = (1..=600).map(|sequence| TelemetryStreamResponse {
        header: Some(FrameHeader {
            sequence,
            ..Default::default()
        }),
        game: Some(GameFrame {
            state: GameState::InGame as i32,
            ..Default::default()
        }),
        ..Default::default()
    });
    let server = MockServer::builder()
        .passphrase("fixture-only")
        .actions([("v_lights", "lights")])
        .frames(frames)
        .interval(Duration::from_millis(50))
        .start()
        .await;
    let mut core = crate::Core::start();
    core.game_addr = server.addr().to_string();
    let secret = crate::token().unwrap();
    let tcp = tokio::net::TcpListener::bind(("127.0.0.1", 0))
        .await
        .unwrap();
    let url = format!("http://{}/#{secret}", tcp.local_addr().unwrap());
    let app = crate::router(crate::Panel {
        core,
        bearer: format!("Bearer {secret}"),
        local: true,
        pairing: None,
    });
    let server_task = tokio::spawn(async move { axum::serve(tcp, app).await.unwrap() });
    tokio::task::spawn_blocking(move || check_window(url))
        .await
        .unwrap();
    assert_eq!(server.counters().trigger_calls, vec!["v_lights"]);
    server_task.abort();
}
