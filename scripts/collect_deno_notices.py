"""Generate a conservative notice inventory from the pinned Deno Cargo.lock.
Run with Python 3.11+ against an extracted source tree. No code from crates is run.
"""
import concurrent.futures, hashlib, io, json, pathlib, re, sys, tarfile, tomllib, urllib.request, time, gzip

lock = pathlib.Path(sys.argv[1])
cache = pathlib.Path(sys.argv[2])
cache.mkdir(parents=True, exist_ok=True)
registry = pathlib.Path.home() / ".cargo/registry/cache"
packages = [p for p in tomllib.loads(lock.read_text())["package"] if "checksum" in p]
folder = pathlib.Path(__file__).resolve().parents[1] / "third_party/youtube"
extra = json.loads((folder / "deno-notices.json").read_text())


def verified(url, checksum, archive=None):
    choices = [cache / (archive or checksum)]
    if archive:
        choices.extend(registry.glob("*/" + archive))
    local = next((f for f in choices if f.is_file()), None)
    if local:
        data = local.read_bytes()
    else:
        for retry in range(4):
            try:
                with urllib.request.urlopen(url, timeout=75) as response:
                    data = response.read()
                break
            except OSError:
                if retry == 3:
                    raise
                time.sleep(2**retry)
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError("Checksum mismatch for " + url)
    if not local:
        choices[0].write_bytes(data)
    return data


def inspect(p):
    name = p["name"]
    identity = f"{name}-{p['version']}"
    archive = identity + ".crate"
    data = verified(f"https://static.crates.io/crates/{name}/{archive}", p["checksum"], archive)
    texts = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as crate:
        meta = tomllib.loads(
            crate.extractfile(identity + "/Cargo.toml").read().decode()
        )["package"]
        for item in crate:
            if not item.isfile():
                continue
            path = item.name[len(identity) + 1 :]
            if re.match(
                r"^(licen[cs]e|notice|authors|copying|copyright)([._-]|$)",
                path.split("/")[-1],
                re.I,
            ) or path == meta.get("license-file"):
                raw = crate.extractfile(item).read()
                if b"\x00" not in raw:
                    texts[path] = raw.decode("utf-8-sig", errors="replace").strip()
    return identity, meta, texts


with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
    results = list(pool.map(inspect, packages))
lines = [
    "Deno Rust dependency notices",
    "",
    "Registry packages in the Deno 2.9.9 lockfile, including optional and build dependencies. Identical texts appear once. Where a crate lacks a notice, links identify repository notices or standard SPDX terms for its declared license. SPDX templates are not original notices. Authors are crate metadata, not inferred copyright holders.",
    "",
]
unique = {}
if {name for name, _, texts in results if not texts} != set(extra["packages"]):
    raise ValueError("Reconcile missing notices with the pinned Deno dependency list")
for name, meta, texts in sorted(results):
    lines.append(name + " | " + meta.get("license", "see license file"))
    if not texts:
        for url, checksum in extra["packages"][name]:
            if "/spdx/" in url and not texts:
                authors = [a.split("<")[0].strip() for a in meta.get("authors", [])]
                if authors:
                    lines.append("  Authors: " + ", ".join(authors))
                lines.extend("  " + s for s in extra["copyright"].get(name, []))
            texts[url] = verified(url, checksum).decode("utf-8-sig").strip()
        if not texts:
            raise ValueError("No terms for " + name)
    for path, text in sorted(texts.items()):
        number = unique.setdefault(text, len(unique) + 1)
        lines.append(f"  {path} [{number}]")
for text, number in unique.items():
    lines.extend(["", f"[{number}]", text])
output = ("\n".join(lines) + "\n").encode()
print("Packages", len(packages), "distinct texts", len(unique), "bytes", len(output))
pathlib.Path(sys.argv[3]).write_bytes(gzip.compress(output, mtime=0))
