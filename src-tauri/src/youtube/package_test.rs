//! Exercise the actual installed tools, without an external service or user media.
use super::*;

#[test]
#[ignore = "requires an extracted YouTube candidate"]
fn packaged_youtube_offline() {
    let root = PathBuf::from(std::env::var_os("REMIX_TEST_RESOURCES").unwrap());
    let tools = Tools::from_resources(&root).expect("incomplete YouTube resources");
    let temp = tempfile::Builder::new()
        .prefix("Remix queue ")
        .tempdir()
        .unwrap();
    let work = temp.path();
    let checked = |cmd: &mut Command| {
        let out = cmd.current_dir(work).output().unwrap();
        assert!(
            out.status.success(),
            "{cmd:?}\n{}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8(out.stdout).unwrap()
    };
    let pins: Value =
        serde_json::from_str(include_str!("../../../third_party/youtube/inputs.json")).unwrap();
    assert_eq!(
        checked(tools.command().arg("--version")).trim(),
        pins["yt"]["version"]
    );
    let mut deno = sidecar_command(&tools.deno);
    deno.env("PATH", "")
        .env("DENO_NO_UPDATE_CHECK", "1")
        .env("DENO_DIR", work);
    let result = checked(deno.args(["eval", "--no-config", "console.log(Deno.version.deno, 6*7)"]));
    assert_eq!(
        result.trim(),
        format!("{} 42", pins["deno"]["version"].as_str().unwrap())
    );

    // Only this test accepts local URLs. Runtime commands construct HTTPS links.
    let url = |name: &str| {
        tauri::Url::from_file_path(work.join(name))
            .unwrap()
            .to_string()
    };
    let items: Vec<_> = (0..104)
        .map(|i| {
            json!({
                "_type":"url", "id":format!("{i:011}"), "title":format!("Vídeo {i}"),
                "url":url("demo"), "ie_key":"Youtube", "extractor_key":"Youtube"
            })
        })
        .collect();
    let list = json!({"_type":"playlist", "id":"PL1234567890", "title":"Playlist",
        "entries":items, "extractor":"youtube:tab", "extractor_key":"YoutubeTab", "webpage_url":url("list")});
    fs::write(work.join("list.json"), list.to_string()).unwrap();
    let inventory = checked(inventory_command(&tools).args([
        "--no-clean-info-json",
        "--load-info-json",
        "list.json",
    ]));
    let rows = entries(inventory.as_bytes()).unwrap();
    assert_eq!(rows.as_array().unwrap().len(), 100);
    for i in 0..100 {
        assert_eq!(rows[i]["id"], items[i]["id"]);
        assert_eq!(rows[i]["title"], items[i]["title"]);
    }
    let demo = Path::new(env!("CARGO_MANIFEST_DIR")).join("../media/demo-video-2.mp4");
    checked(
        sidecar_command(&tools.media.ffmpeg)
            .args(["-v", "error", "-i"])
            .arg(demo)
            .args(["-t", "3", "-an", "-c", "copy", "picture.mp4"]),
    );
    checked(sidecar_command(&tools.media.ffmpeg).args([
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=3",
        "-c:a",
        "aac",
        "sound.m4a",
    ]));
    let clip = json!({"id":"AAAAAAAAAAA","title":"Demo","extractor":"generic","extractor_key":"Generic",
        "webpage_url":url("clip"),"live_status":"not_live","is_live":false,"formats":[
        {"format_id":"137","url":url("picture.mp4"),"ext":"mp4","vcodec":"avc1","height":360,"acodec":"none"},
        {"format_id":"140","url":url("sound.m4a"),"ext":"m4a","vcodec":"none","acodec":"mp4a.40.2"}]});
    fs::write(work.join("clip.json"), clip.to_string()).unwrap();
    checked(download_command(&tools, work).args([
        "--enable-file-urls",
        "--load-info-json",
        "clip.json",
    ]));
    assert!(valid_clip(&tools, &work.join("clip.mp4")));
    let streams = checked(sidecar_command(&tools.media.ffprobe).args([
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type",
        "-of",
        "csv=p=0",
        "clip.mp4",
    ]));
    for track in ["video", "audio"] {
        assert!(
            streams.lines().any(|line| line.trim() == track),
            "missing {track}"
        );
    }
}
