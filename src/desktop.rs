//! Windows panel. The Win32 parent handles contacts in play mode. WebView2
//! remains visible but cannot take pointer focus from the foreground game.
use raw_window_handle::{
    HandleError, HasWindowHandle, RawWindowHandle, Win32WindowHandle, WindowHandle,
};
use std::{
    cell::{Cell, RefCell},
    io,
    num::NonZeroIsize,
    path::{Path, PathBuf},
    ptr::null_mut,
    rc::Rc,
};
use windows_sys::{
    Win32::{
        Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM},
        Graphics::Gdi::{
            GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromWindow,
            ScreenToClient,
        },
        System::LibraryLoader::GetModuleHandleW,
        UI::{
            Controls::{
                FEEDBACK_TOUCH_CONTACTVISUALIZATION, FEEDBACK_TOUCH_DOUBLETAP,
                FEEDBACK_TOUCH_PRESSANDHOLD, FEEDBACK_TOUCH_RIGHTTAP, FEEDBACK_TOUCH_TAP,
                SetWindowFeedbackSetting,
            },
            HiDpi::{DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, SetThreadDpiAwarenessContext},
            Input::KeyboardAndMouse::{EnableWindow, IsWindowEnabled},
            Input::{
                GetCurrentInputMessageSource, IMDT_MOUSE, IMDT_PEN, IMDT_TOUCH, IMDT_TOUCHPAD,
                INPUT_MESSAGE_SOURCE,
            },
            TabletPC::{
                TABLET_DISABLE_FLICKS, TABLET_DISABLE_PENBARRELFEEDBACK,
                TABLET_DISABLE_PENTAPFEEDBACK, TABLET_DISABLE_PRESSANDHOLD,
                TABLET_DISABLE_TOUCHSWITCH, TABLET_DISABLE_TOUCHUIFORCEOFF,
                WM_TABLET_QUERYSYSTEMGESTURESTATUS,
            },
            WindowsAndMessaging::*,
        },
    },
    core::w,
};
use wry::{
    WebContext, WebView, WebViewBuilder, WebViewBuilderExtWindows, WebViewExtWindows,
    dpi::{PhysicalPosition, PhysicalSize},
};

const ENTER: u32 = WM_APP + 10;
const LEAVE: u32 = WM_APP + 11;
const RESIZE: u32 = WM_APP + 12;
const READY: u32 = WM_APP + 13;
const CHECK_CURSOR: u32 = WM_APP + 14;
const CURSOR_TIMER: usize = 0x5643;

#[cfg(test)]
#[path = "desktop_test.rs"]
mod tests;

#[derive(Clone, Copy)]
struct Placement {
    style: isize,
    ex_style: isize,
    rect: RECT,
}

thread_local! {
    static VIEW: RefCell<Option<Rc<WebView>>> = const {RefCell::new(None)};
    static SAVED: Cell<Option<Placement>> = const {Cell::new(None)};
    static DIAGNOSE: Cell<bool> = const {Cell::new(false)};
    static BEFORE: Cell<Option<CursorSample>> = const {Cell::new(None)};
}

struct Window(HWND);
impl HasWindowHandle for Window {
    fn window_handle(&self) -> Result<WindowHandle<'_>, HandleError> {
        let handle = NonZeroIsize::new(self.0 as isize).ok_or(HandleError::Unavailable)?;
        // The parent is owned by this UI thread and outlives the child view.
        Ok(unsafe {
            WindowHandle::borrow_raw(RawWindowHandle::Win32(Win32WindowHandle::new(handle)))
        })
    }
}

fn view() -> Option<Rc<WebView>> {
    // Drop the borrow before calling WebView2, which can pump Windows messages.
    VIEW.with(|v| v.borrow().clone())
}

fn bounds(hwnd: HWND) -> wry::Rect {
    let mut r = RECT::default();
    unsafe { GetClientRect(hwnd, &mut r) };
    wry::Rect {
        position: PhysicalPosition::new(0, 0).into(),
        size: PhysicalSize::new(r.right.max(1) as u32, r.bottom.max(1) as u32).into(),
    }
}

fn game_mode() -> bool {
    SAVED.get().is_some()
}

// Windows can send legacy mouse messages for the primary touch / pen. The
// documented MI_WP_SIGNATURE is useful when the input source is unavailable.
fn promoted(device: i32, extra: LPARAM) -> bool {
    matches!(device, IMDT_TOUCH | IMDT_PEN) || (extra as u32 & 0xffff_ff00) == 0xff51_5700
}

fn input_source() -> (i32, bool) {
    let mut source = INPUT_MESSAGE_SOURCE::default();
    unsafe {
        GetCurrentInputMessageSource(&mut source);
        (
            source.deviceType,
            promoted(source.deviceType, GetMessageExtraInfo()),
        )
    }
}

// Never change the system cursor, mouse position, capture, or display count.
// WM_SETCURSOR belongs to our window. WM_POINTER messages do not need a cursor.
fn panel_cursor(hwnd: HWND, wp: WPARAM, lp: LPARAM) {
    if wp != hwnd as usize {
        return;
    }
    let (device, from_touch) = input_source();
    let mouse_move = ((lp as u32) >> 16) == WM_MOUSEMOVE;
    let mut cursor = CURSORINFO {
        cbSize: size_of::<CURSORINFO>() as u32,
        ..Default::default()
    };
    unsafe {
        // A synthesized WM_SETCURSOR may have no source. Never fall back to
        // the class arrow on a touch-to-mouse transition over another monitor.
        if GetCursorInfo(&mut cursor) == 0 || WindowFromPoint(cursor.ptScreenPos) != hwnd {
            return;
        }
        let show_arrow = mouse_move
            && !from_touch
            && cursor.flags & CURSOR_SUPPRESSED == 0
            && matches!(device, IMDT_MOUSE | IMDT_TOUCHPAD);
        if show_arrow {
            SetCursor(LoadCursorW(null_mut(), IDC_ARROW));
        } else if from_touch || cursor.flags & CURSOR_SUPPRESSED != 0 {
            SetCursor(null_mut());
        }
    }
}

fn mouse_move(hwnd: HWND) {
    let (device, from_touch) = input_source();
    if !from_touch && matches!(device, IMDT_MOUSE | IMDT_TOUCHPAD) {
        // WM_SETCURSOR can be a synchronous message with no device metadata.
        // Use the physical move itself as a fallback, only over this panel.
        unsafe {
            let mut point = POINT::default();
            if GetCursor().is_null()
                && GetCursorPos(&mut point) != 0
                && WindowFromPoint(point) == hwnd
            {
                SetCursor(LoadCursorW(null_mut(), IDC_ARROW));
            }
        }
    }
}

#[derive(Clone, Copy)]
struct CursorSample {
    shape: &'static str,
    panel: bool,
    foreground: HWND,
    clip: Option<[i32; 4]>,
}

impl CursorSample {
    fn read(hwnd: HWND) -> Self {
        let mut cursor = CURSORINFO {
            cbSize: size_of::<CURSORINFO>() as u32,
            ..Default::default()
        };
        let mut clip = RECT::default();
        unsafe {
            let known = GetCursorInfo(&mut cursor) != 0;
            let shape = if !known {
                "unbekannt"
            } else if cursor.flags & CURSOR_SUPPRESSED != 0 {
                "Touch"
            } else if cursor.flags & CURSOR_SHOWING == 0 || cursor.hCursor.is_null() {
                "verborgen"
            } else if cursor.hCursor == LoadCursorW(null_mut(), IDC_ARROW) {
                "Windows-Pfeil"
            } else {
                "sichtbar"
            };
            Self {
                shape,
                panel: known && WindowFromPoint(cursor.ptScreenPos) == hwnd,
                foreground: GetForegroundWindow(),
                clip: (GetClipCursor(&mut clip) != 0).then_some([
                    clip.left,
                    clip.top,
                    clip.right,
                    clip.bottom,
                ]),
            }
        }
    }
}

fn end_probe(hwnd: HWND) {
    unsafe {
        KillTimer(hwnd, CURSOR_TIMER);
    }
    let Some(before) = BEFORE.take() else { return };
    if !DIAGNOSE.get() || !game_mode() {
        return;
    }
    let after = CursorSample::read(hwnd);
    let place = if after.panel { "Panel" } else { "außerhalb" };
    let focus = if after.foreground == before.foreground {
        "gleich"
    } else {
        "gewechselt"
    };
    let clip = if after.clip == before.clip {
        "gleich"
    } else {
        "geändert"
    };
    // Only categories reach the UI. No cursor coordinates or window handles.
    let summary = format!(
        "{} → {} ({place}) · Fokus {focus} · Mausbegrenzung {clip}",
        before.shape, after.shape
    );
    if let Some(web) = view() {
        let _ = web.evaluate_script(&format!(
            "window.bridgeOSProbe?.({})",
            serde_json::json!(summary)
        ));
    }
}

fn start_probe(hwnd: HWND) {
    if DIAGNOSE.get() && unsafe { SetTimer(hwnd, CURSOR_TIMER, 1300, None) } != 0 {
        BEFORE.set(Some(CursorSample::read(hwnd)));
    }
}

fn touch_feedback(hwnd: HWND, play: bool) {
    let off = 0i32;
    let (size, value) = if play {
        (size_of::<i32>() as u32, std::ptr::from_ref(&off).cast())
    } else {
        (0, std::ptr::null())
    };
    for kind in [
        FEEDBACK_TOUCH_CONTACTVISUALIZATION,
        FEEDBACK_TOUCH_TAP,
        FEEDBACK_TOUCH_DOUBLETAP,
        FEEDBACK_TOUCH_PRESSANDHOLD,
        FEEDBACK_TOUCH_RIGHTTAP,
    ] {
        // Best effort, scoped to this HWND. Size zero restores the default.
        unsafe {
            SetWindowFeedbackSetting(hwnd, kind, 0, size, value);
        }
    }
}

fn sync_mode(web: &WebView) {
    let _ = web.evaluate_script(if game_mode() {
        "window.bridgeOSMode?.(true)"
    } else {
        "window.bridgeOSMode?.(false)"
    });
}

fn restore(hwnd: HWND, web: &WebView) {
    let Some(saved) = SAVED.get() else { return };
    unsafe {
        // Keep activation vetoes active until all outstanding window moves are done.
        SetWindowLongPtrW(hwnd, GWL_STYLE, saved.style);
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, saved.ex_style);
        let r = saved.rect;
        SetWindowPos(
            hwnd,
            null_mut(),
            r.left,
            r.top,
            r.right - r.left,
            r.bottom - r.top,
            SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
        EnableWindow(web.hwnd().0, 1);
    }
    SAVED.set(None);
    BEFORE.set(None);
    unsafe {
        KillTimer(hwnd, CURSOR_TIMER);
    }
    touch_feedback(hwnd, false);
    sync_mode(web);
}

fn enter(hwnd: HWND, web: &WebView, target: RECT) -> bool {
    if game_mode() {
        return true;
    }
    // This code runs only on the owning STA, on BridgeOS's own two windows.
    unsafe {
        let mut rect = RECT::default();
        if GetWindowRect(hwnd, &mut rect) == 0 {
            return false;
        }
        let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
        let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        SAVED.set(Some(Placement {
            style,
            ex_style,
            rect,
        }));
        // Disabling only the child routes hits to our parent and also blocks
        // WebView2's own focus changes before any DOM click handler could run.
        EnableWindow(web.hwnd().0, 0);
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style | WS_EX_NOACTIVATE as isize);
        let popup = (style as u32 & !(WS_OVERLAPPEDWINDOW | WS_MAXIMIZE)) | WS_POPUP;
        SetWindowLongPtrW(hwnd, GWL_STYLE, popup as isize);
        let ok = SetWindowPos(
            hwnd,
            null_mut(),
            target.left,
            target.top,
            target.right - target.left,
            target.bottom - target.top,
            SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
        if ok == 0
            || IsWindowEnabled(web.hwnd().0) != 0
            || GetWindowLongPtrW(hwnd, GWL_EXSTYLE) & WS_EX_NOACTIVATE as isize == 0
        {
            restore(hwnd, web);
            return false;
        }
    }
    touch_feedback(hwnd, true);
    let _ = web.set_bounds(bounds(hwnd));
    sync_mode(web);
    true
}

fn full_monitor(hwnd: HWND) -> Option<RECT> {
    let mut info = MONITORINFO {
        cbSize: size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    unsafe {
        let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        (GetMonitorInfoW(monitor, &mut info) != 0).then_some(info.rcMonitor)
    }
}

fn contact(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) {
    let Some(web) = view() else { return };
    // WM_POINTER uses signed screen coordinates. Mouse coordinates are
    // already relative to the client. A monitor left of the primary has x<0.
    let mut p = POINT {
        x: lp as i16 as i32,
        y: (lp >> 16) as i16 as i32,
    };
    let mouse = matches!(msg, WM_LBUTTONDOWN | WM_LBUTTONUP);
    let id = if mouse { 65536 } else { wp & 0xffff };
    let mut r = RECT::default();
    unsafe {
        if !mouse && ScreenToClient(hwnd, &mut p) == 0 {
            return;
        }
        if GetClientRect(hwnd, &mut r) == 0 || r.right <= 0 || r.bottom <= 0 {
            return;
        }
    }
    let canceled = !mouse
        && ((wp >> 16) as u32 & POINTER_MESSAGE_FLAG_CANCELED != 0
            || matches!(msg, WM_POINTERCAPTURECHANGED | WM_POINTERLEAVE));
    let phase = if canceled {
        "cancel"
    } else if matches!(msg, WM_POINTERDOWN | WM_LBUTTONDOWN) {
        "down"
    } else {
        "up"
    };
    // Only numeric coordinates and a fixed phase cross the boundary.
    let script = format!(
        "window.bridgeOSContact?.('{phase}',{id},{}/{},{}/{})",
        p.x, r.right, p.y, r.bottom
    );
    let _ = web.evaluate_script(&script);
}

unsafe extern "system" fn procedure(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    // Never call a focus API or hand a handled contact back to DefWindowProc,
    // where it could be promoted to a second mouse click.
    if game_mode() {
        match msg {
            WM_MOUSEMOVE => {
                mouse_move(hwnd);
                return 0;
            }
            WM_SETCURSOR => {
                panel_cursor(hwnd, wp, lp);
                return 1;
            }
            WM_TABLET_QUERYSYSTEMGESTURESTATUS => {
                return (TABLET_DISABLE_PRESSANDHOLD
                    | TABLET_DISABLE_FLICKS
                    | TABLET_DISABLE_PENTAPFEEDBACK
                    | TABLET_DISABLE_PENBARRELFEEDBACK
                    | TABLET_DISABLE_TOUCHUIFORCEOFF
                    | TABLET_DISABLE_TOUCHSWITCH) as isize;
            }
            WM_MOUSEACTIVATE if input_source().1 => return MA_NOACTIVATEANDEAT as isize,
            WM_MOUSEACTIVATE => return MA_NOACTIVATE as isize,
            WM_POINTERACTIVATE => return PA_NOACTIVATE as isize,
            WM_LBUTTONDOWN | WM_LBUTTONUP if input_source().1 => return 0,
            WM_POINTERDOWN
            | WM_POINTERUP
            | WM_POINTERCAPTURECHANGED
            | WM_POINTERLEAVE
            | WM_LBUTTONDOWN
            | WM_LBUTTONUP => {
                if msg == WM_POINTERDOWN {
                    start_probe(hwnd);
                    // Clear any previous cursor left by this UI thread when
                    // a real contact starts on our client area.
                    let mut p = POINT {
                        x: lp as i16 as i32,
                        y: (lp >> 16) as i16 as i32,
                    };
                    unsafe {
                        if ScreenToClient(hwnd, &mut p) != 0
                            && ChildWindowFromPointEx(hwnd, p, CWP_SKIPDISABLED) == hwnd
                        {
                            SetCursor(null_mut());
                        }
                    }
                }
                contact(hwnd, msg, wp, lp);
                return 0;
            }
            // Handle the entire pointer family here. In particular, DefWindowProc
            // promotes unhandled pointer wheels / nonclient contacts to mouse input.
            WM_POINTERUPDATE
            | WM_POINTERENTER
            | WM_POINTERWHEEL
            | WM_POINTERHWHEEL
            | WM_NCPOINTERDOWN
            | WM_NCPOINTERUP
            | WM_NCPOINTERUPDATE
            | WM_MOUSEFIRST..=WM_MOUSELAST
            | WM_CONTEXTMENU => return 0,
            WM_KEYDOWN if wp == 27 => {
                unsafe { PostMessageW(hwnd, LEAVE, 0, 0) };
                return 0;
            }
            _ => {}
        }
    }
    match msg {
        CHECK_CURSOR => {
            DIAGNOSE.set(wp != 0);
            if wp == 0 {
                BEFORE.set(None);
                unsafe {
                    KillTimer(hwnd, CURSOR_TIMER);
                }
            }
        }
        WM_TIMER if wp == CURSOR_TIMER => end_probe(hwnd),
        WM_SETCURSOR if wp == hwnd as usize && lp as u16 == HTCLIENT as u16 => {
            unsafe {
                SetCursor(LoadCursorW(null_mut(), IDC_ARROW));
            }
            return 1;
        }
        ENTER => {
            if let Some(web) = view()
                && !full_monitor(hwnd).is_some_and(|r| enter(hwnd, &web, r))
            {
                let _ = web.evaluate_script("window.bridgeOSMode?.(false,true)");
            }
        }
        LEAVE => {
            if let Some(web) = view() {
                restore(hwnd, &web);
            }
        }
        READY => {
            if let Some(web) = view() {
                sync_mode(&web);
            }
        }
        WM_SIZE => {
            if wp != SIZE_MINIMIZED as usize {
                unsafe { PostMessageW(hwnd, RESIZE, 0, 0) };
            }
        }
        RESIZE => {
            if let Some(web) = view() {
                let _ = web.set_bounds(bounds(hwnd));
            }
        }
        WM_DPICHANGED if lp != 0 => {
            // Windows provides the suggested physical rectangle for this message.
            let r = if game_mode() {
                full_monitor(hwnd)
            } else {
                Some(unsafe { *(lp as *const RECT) })
            };
            if let Some(r) = r {
                unsafe {
                    SetWindowPos(
                        hwnd,
                        null_mut(),
                        r.left,
                        r.top,
                        r.right - r.left,
                        r.bottom - r.top,
                        SWP_NOZORDER | SWP_NOACTIVATE,
                    );
                }
            }
        }
        WM_CLOSE => unsafe { PostQuitMessage(0) },
        WM_DESTROY => unsafe { PostQuitMessage(0) },
        _ => return unsafe { DefWindowProcW(hwnd, msg, wp, lp) },
    }
    0
}

fn create_window() -> io::Result<Window> {
    unsafe {
        SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let instance = GetModuleHandleW(null_mut());
        let class = w!("BridgeOS.TouchPanel.v2");
        let wc = WNDCLASSW {
            lpfnWndProc: Some(procedure),
            hInstance: instance,
            // Win32's MAKEINTRESOURCEW(1) selects the icon embedded by build.rs.
            hIcon: LoadIconW(instance, std::ptr::without_provenance(1)),
            lpszClassName: class,
            // A class cursor can reassert the standard arrow on every move.
            hCursor: null_mut(),
            ..Default::default()
        };
        RegisterClassW(&wc);
        let hwnd = CreateWindowExW(
            0,
            class,
            w!("BridgeOS 0.5.1  ·  Star Citizen"),
            WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
            CW_USEDEFAULT,
            CW_USEDEFAULT,
            1152,
            740,
            null_mut(),
            null_mut(),
            instance,
            null_mut(),
        );
        if hwnd.is_null() {
            return Err(io::Error::last_os_error());
        }
        Ok(Window(hwnd))
    }
}

fn attach(win: &Window, url: &str, context: &mut WebContext) -> wry::Result<WebView> {
    let hwnd = win.0;
    let base = url.split('#').next().unwrap().to_owned();
    WebViewBuilder::new_with_web_context(context)
        .with_bounds(bounds(hwnd))
        .with_focused(false)
        .with_hotkeys_zoom(false)
        .with_devtools(false)
        .with_general_autofill_enabled(false)
        .with_browser_accelerator_keys(false)
        .with_default_context_menus(false)
        .with_navigation_handler(move |uri| uri.split('#').next() == Some(&base))
        .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
        .with_initialization_script("window.bridgeOSDesktop=true;")
        .with_ipc_handler(move |req| {
            let body = req.body().as_str();
            let command = match body {
                "enter" => ENTER,
                "leave" => LEAVE,
                "ready" => READY,
                "probe-on" | "probe-off" => CHECK_CURSOR,
                _ => return,
            };
            unsafe {
                PostMessageW(hwnd, command, usize::from(body == "probe-on"), 0);
            }
        })
        .with_url(url)
        .build_as_child(win)
}

impl Drop for Window {
    fn drop(&mut self) {
        VIEW.with(|v| v.take());
        SAVED.set(None);
        unsafe {
            DestroyWindow(self.0);
        }
    }
}

fn profile_dir(local: &Path) -> io::Result<PathBuf> {
    let app = local.join("BridgeOS");
    let profile = app.join("WebView2");
    let previous = local.join("VectorPanel");
    let old_profile = previous.join("WebView2");
    if !profile.try_exists()? && old_profile.try_exists()? {
        // Migrate on the same volume before WebView2 opens its profile.
        // Leave unrelated files and any existing BridgeOS data in place.
        if !app.try_exists()? && std::fs::read_dir(&previous)?.count() == 1 {
            std::fs::rename(previous, app)?;
        } else {
            std::fs::create_dir_all(&app)?;
            std::fs::rename(old_profile, &profile)?;
        }
    }
    Ok(profile)
}

pub fn run(url: &str) -> Result<(), crate::Error> {
    let local = PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("LOCALAPPDATA fehlt")?);
    let dir = profile_dir(&local)?;
    let mut context = WebContext::new(Some(dir));
    let window = create_window()?;
    let web = attach(&window, url, &mut context)?;
    VIEW.with(|v| v.replace(Some(Rc::new(web))));
    unsafe {
        ShowWindow(window.0, SW_SHOW);
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
    Ok(())
}

pub fn show_error() {
    unsafe {
        MessageBoxW(
            null_mut(),
            w!(
                "BridgeOS konnte das Touchfenster nicht öffnen. Bitte ältere Versionen schließen und die Microsoft Edge WebView2 Runtime prüfen. Der Start mit --browser ist nur ohne Fokusschutz möglich."
            ),
            w!("BridgeOS"),
            MB_ICONERROR,
        );
    }
}
