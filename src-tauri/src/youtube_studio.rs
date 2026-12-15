//! Explicit browser handoff for creators. Never accept a URL or an executable from IPC.
const STUDIO: &str = "https://studio.youtube.com/";

fn studio_url(video_id: Option<&str>) -> Result<String, &'static str> {
    match video_id {
        None => Ok(STUDIO.to_owned()),
        Some(id)
            if id.len() == 11
                && id
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_')) =>
        {
            Ok(format!("{STUDIO}video/{id}/edit"))
        }
        _ => Err("Invalid YouTube video ID"),
    }
}

#[cfg(target_os = "windows")]
fn launch(url: &str) -> bool {
    use windows::core::{w, HSTRING};
    use windows::Win32::System::Com::{
        CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE,
    };
    use windows::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};

    // Shell handlers may use COM. Balance successful initialization on this
    // thread. Only the validated HTTPS URL is passed, with no arguments.
    unsafe {
        let initialized =
            CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE).is_ok();
        let result = ShellExecuteW(
            None,
            w!("open"),
            &HSTRING::from(url),
            None,
            None,
            SW_SHOWNORMAL,
        );
        if initialized {
            CoUninitialize();
        }
        (result.0 as isize) > 32
    }
}

#[cfg(not(target_os = "windows"))]
fn launch(url: &str) -> bool {
    use std::process::{Command, Stdio};

    let program = if cfg!(target_os = "macos") {
        "/usr/bin/open"
    } else {
        "/usr/bin/xdg-open"
    };
    Command::new(program)
        .arg(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|status| status.success())
}

#[tauri::command]
pub async fn open_youtube_studio(video_id: Option<String>) -> Result<(), &'static str> {
    let url = studio_url(video_id.as_deref())?;
    if tauri::async_runtime::spawn_blocking(move || launch(&url))
        .await
        .unwrap_or(false)
    {
        Ok(())
    } else {
        Err("Could not open YouTube Studio in your browser")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_studio_home_or_an_uploads_details_can_open() {
        assert_eq!(studio_url(None).unwrap(), "https://studio.youtube.com/");
        assert_eq!(
            studio_url(Some("aZ1_2-3XYZ4")).unwrap(),
            "https://studio.youtube.com/video/aZ1_2-3XYZ4/edit"
        );
        for id in [
            "",
            "0123456789",
            "0123456789AB",
            "12345/67890",
            "12345?67890",
            "12345#67890",
            "12345\n67890",
            "12345\0'6789",
            "12345é6789",
            "https://example.org/",
        ] {
            assert!(studio_url(Some(id)).is_err());
        }
    }
}
