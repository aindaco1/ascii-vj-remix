pub mod bundled_media;
pub mod ci_smoke;
pub mod crash_reporter;
pub mod desktop_bridge;
pub mod distribution_licenses;
pub mod software_licensing;
pub mod media_engine;
pub mod media_permissions;
pub mod midi;
pub mod native_output;
pub mod screenshot;
pub mod system_audio;
pub mod video_io;
mod youtube;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(software_licensing::LicensingState::default())
        .manage(desktop_bridge::MediaRegistry::default())
        .manage(youtube::Jobs::default())
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.state::<youtube::Jobs>().cancel();
            }
        })
        .manage(desktop_bridge::MediaSessions::default())
        .manage(desktop_bridge::RawVideoSessions::default())
        .manage(native_output::NativeOutputState::default())
        .manage(system_audio::SystemAudioCaptureState::default())
        .manage(system_audio::InputAudioCaptureState::default())
        .manage(midi::MidiState::default())
        .manage(video_io::VideoIoState::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            #[cfg(all(
                feature = "siri-preview",
                debug_assertions,
                target_os = "macos",
                target_arch = "aarch64"
            ))]
            {
                let _ = video_io::siri_status::OWNER.set(std::sync::Arc::downgrade(
                    &app.state::<video_io::VideoIoState>().0,
                ));
                let _ = video_io::siri_status::APP.set(app.handle().clone());
            }
            if let Some(main_window) = app.get_webview_window("main") {
                main_window.set_title(&app.package_info().name)?;
            }
            if let Ok(data_dir) = app.path().app_data_dir() {
                crash_reporter::install_panic_hook(data_dir);
            }
            ci_smoke::maybe_spawn(app);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            distribution_licenses::read_distribution_licenses,
            software_licensing::software_license_status,
            software_licensing::activate_software_license,
            software_licensing::check_private_update,
            software_licensing::install_private_update,
            crash_reporter::get_crash_report_state,
            crash_reporter::set_crash_report_preference,
            crash_reporter::capture_crash_report,
            crash_reporter::discard_crash_reports,
            crash_reporter::submit_crash_reports,
            youtube::youtube_media,
            desktop_bridge::select_media_file,
            desktop_bridge::list_media_files,
            desktop_bridge::forget_media_file,
            desktop_bridge::probe_registered_media,
            desktop_bridge::preview_registered_media,
            desktop_bridge::start_registered_media_session,
            desktop_bridge::read_media_session_frame,
            desktop_bridge::read_media_session_frames,
            desktop_bridge::stop_media_session,
            desktop_bridge::list_media_sessions,
            desktop_bridge::start_raw_video_session,
            desktop_bridge::read_raw_video_frames,
            desktop_bridge::stop_raw_video_session,
            media_permissions::request_media_permission,
            media_permissions::record_media_diagnostic,
            screenshot::save_screenshot_to_desktop,
            native_output::get_native_output_capabilities,
            native_output::open_native_output_window,
            native_output::update_native_output_window,
            native_output::update_native_output_frame,
            native_output::update_native_output_pixels,
            native_output::read_native_output_preview_frame,
            system_audio::start_system_audio_capture,
            system_audio::read_system_audio_features,
            system_audio::stop_system_audio_capture,
            system_audio::start_input_audio_capture,
            system_audio::read_input_audio_features,
            system_audio::stop_input_audio_capture,
            video_io::get_video_io_status,
            video_io::discover_video_sources,
            video_io::configure_video_io,
            video_io::update_video_io_params,
            video_io::write_video_io_frame,
            video_io::read_video_io_frame,
            video_io::open_video_io_popout,
            midi::list_midi_ports,
            midi::connect_midi,
            midi::disconnect_midi,
            midi::get_midi_state,
            midi::read_midi_events,
            midi::start_midi_sysex_capture,
            midi::finish_midi_sysex_capture,
            midi::send_midi_sysex,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ASCII VJ Remix");
}
