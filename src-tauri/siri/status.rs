use super::Shared;
use std::sync::{OnceLock, Weak};
pub(crate) static OWNER: OnceLock<Weak<Shared>> = OnceLock::new();

#[cfg(test)]
mod tests {
    use super::*;
    use crate::video_io::VideoIoState;

    #[test]
    fn reads_configuration_without_triggering_output_or_waiting_for_a_frame() {
        let state = VideoIoState::default();
        assert!(OWNER.set(std::sync::Arc::downgrade(&state.0)).is_ok());
        for (ndi, syphon, expected) in [
            (false, false, 0),
            (true, false, 1),
            (false, true, 2),
            (true, true, 3),
        ] {
            {
                let mut control = state.0.control.lock().unwrap();
                control.config.ndi = ndi;
                control.config.syphon = syphon;
                assert_eq!(dw_siri_video_outputs(), -1);
            }
            assert_eq!(dw_siri_video_outputs(), expected);
        }
        assert!(!state.0.started.load(std::sync::atomic::Ordering::Acquire));
        drop(state);
        assert_eq!(dw_siri_video_outputs(), -1);
    }
}

// Configuration only. An enabled destination does not prove frames arrived.
#[no_mangle]
pub extern "C" fn dw_siri_video_outputs() -> i32 {
    let Some(owner) = OWNER.get().and_then(Weak::upgrade) else {
        return -1;
    };
    let Ok(control) = owner.control.try_lock() else {
        return -1;
    };
    i32::from(control.config.ndi) | (i32::from(control.config.syphon) << 1)
}

pub(crate) static APP: OnceLock<tauri::AppHandle> = OnceLock::new();

// Called only from a concurrent Swift executor. Zero means save. BPM is
// numeric so no dictated text becomes code in the webview.
#[no_mangle]
pub extern "C" fn dw_siri_look(tempo: i32) -> i32 {
    use std::{
        sync::mpsc,
        time::{Duration, SystemTime, UNIX_EPOCH},
    };
    use tauri::Manager;
    if !matches!(tempo, 0 | 40..=240) {
        return 0;
    }
    let Some(window) = APP.get().and_then(|app| app.get_webview_window("main")) else {
        return 0;
    };
    if !window.is_focused().unwrap_or(false)
        || !window.url().is_ok_and(|url| {
            url.scheme() == "tauri"
                && url.host_str() == Some("localhost")
                && matches!(url.path(), "/" | "/index.html")
        })
    {
        return 0;
    }
    let Ok(now) = SystemTime::now().duration_since(UNIX_EPOCH) else {
        return 0;
    };
    let script = include_str!("Look.js")
        .replace("__UNTIL__", &(now.as_millis() + 1000).to_string())
        .replace("__BPM__", &tempo.to_string());
    let (send, receive) = mpsc::sync_channel(1);
    if window
        .eval_with_callback(script, move |result| {
            let _ = send.try_send(result == "true");
        })
        .is_err()
    {
        return 0;
    }
    i32::from(receive.recv_timeout(Duration::from_millis(1500)) == Ok(true))
}
