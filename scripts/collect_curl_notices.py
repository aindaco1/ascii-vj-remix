"""Collect notices from the pinned curl-impersonate sources after licenses:sources."""
import gzip
import hashlib
import json
import pathlib
import re
import tarfile
import zipfile

root = pathlib.Path(__file__).resolve().parents[1]
folder = root / "third_party/youtube"
pins = json.loads((folder / "inputs.json").read_text())["curl"]
lines = ["curl-impersonate build inputs for curl_cffi", ""]
for name, (url, digest) in sorted(pins.items()):
    path = root / ".compliance/sources/youtube" / name
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError("Source checksum mismatch for " + name)
    lines.extend([name, url])
    with (zipfile.ZipFile(path) if name.endswith(".zip") else tarfile.open(path)) as archive:
        files = archive.namelist() if name.endswith(".zip") else archive.getnames()
        notices = [f for f in files if re.fullmatch(
            r"[^/]+/(license|copying|notice|authors|copyright)([._-].*)?", f, re.I
        )]
        if not notices:
            raise ValueError("No notices for " + name)
        for file in sorted(notices):
            data = archive.read(file) if name.endswith(".zip") else archive.extractfile(file).read()
            lines.extend(["", file, "", data.decode("utf-8-sig").strip(), ""])

(folder / "curl-Notices.txt.gz").write_bytes(gzip.compress("\n".join(lines).encode(), mtime=0))
