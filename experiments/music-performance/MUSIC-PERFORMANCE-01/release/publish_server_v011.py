#!/usr/bin/env python3
"""Package and publish the exact rev7 Review delta; reuse only pinned v010 bytes."""
import argparse
from datetime import datetime, timezone
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import tarfile
import tempfile
from urllib.parse import quote

if os.name == "nt":
    import prepare_public_payload_v002 as H
else:
    import fcntl
    import publish_server_v002 as H

PRODUCT = "b6cea1a2f7220f5dbc893c4c7c5cce9b663c14df"
PRODUCT_TREE = "5594f3c5263010692ba4e786ed5c57966f456c25"
RUNTIME = "d83ddeb7eebaace6bb0c24e8527a54224cccd680"
QA = "66473802d95efd4d8aea0f8f90b0a72055912081"
GO = "Sentinel_e687898ebe548191bee2fd742016ca37"
STAGED = "519509e5a949d98944be1f94b8b0aead46d3c736bde9feff6a381513f1951385"
STAGED_TREE = "8895d259cd5e11fcefe51c3e88706792c0713b93e2d1415f4a507a06511fc8f1"
V10 = "187b29e007de77860cf2f9db1f61ea41125cc4463e983920f512401cbeaa1a3e"
V10_TREE = "175b0e345b04bce693a762d7c1406edf56f05957a17a226ea78999652ff021be"
V10_LOCATION_HASH = "d5b7b0b564743bc0882691912535ec67ceddea11eba5000dbb7e256df293ec1d"
V9_ID = "79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a"
V10_ROOT = Path("/srv/superflight-review/releases/music-performance-01-v010")
ROOT = V10_ROOT.with_name("music-performance-01-v011")
BACKUP = Path("/opt/superflight-studio/backups/review-music-performance-01-v011")
LOCK = Path("/run/lock/superflight-domain-split.lock")
SNIPPET = Path("/etc/nginx/snippets/review.locations.conf")
PARENT = "review/r4d/music-performance-01"
LEAF = f"{PARENT}/v011"
V10_LEAF = f"{PARENT}/v010"
V9_LEAF = f"{PARENT}/v009"
SITE = "https://superflight.space/"
URL = SITE + LEAF + "/"
CATALOG = {"review/index.html": 2, "review/r4d/index.html": 1}
DELTA = {"index.html", "src/app.js", "src/audio/web-audio-engine.js",
         "src/core/bounded-preparation.js", "src/core/rev6-difficulty-package.js"}
SIDECARS = {"rev6-qa-export.json", "rev6-payload-manifest.json", "build-identity.json"}
MIME = {".html": "text/html", ".css": "text/css", ".js": "application/javascript",
        ".json": "application/json", ".png": "image/png", ".mp3": "audio/mpeg", ".wav": "audio/wav"}
CARD = re.compile(r'<article class="[^"]*catalog-entry[^"]*" data-result="music-performance-01"[^>]*>.*?</article>', re.S)
V10_BLOCK = re.compile(rb"(?m)^# MUSIC-PERFORMANCE-01 v010 only:[^\n]*\nlocation \^~ /review/r4d/music-performance-01/v010/ \{\n[\s\S]*?^\}\n\n")
ORIGINAL_MARKER = b"location ^~ /review/ {\n"
LEAKS = re.compile(rb"localhost|127\.0\.0\.1|file://|(?<!\w)[KE]:[\\/]|(?<!\w)/srv/|__private-astra__|privateAstraOverlay|private local (?:candidate|overlay)|BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|AKIA[0-9A-Z]{16}", re.I)
d = H.sha256_file
sha = H.sha256_bytes


def need(test, message):
    if not test:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_bytes())


def compact(rows):
    return [{k: r[k] for k in ("path", "bytes", "sha256")} for r in rows]


def file_ok(path, row):
    return (path.is_file() and not path.is_symlink() and path.stat().st_size == row["bytes"]
            and d(path) == row["sha256"])


def index(rows):
    result = {r["path"]: r for r in rows}
    need(len(result) == len(rows), "Duplicate manifest path")
    for name, row in result.items():
        p = PurePosixPath(name)
        need(p.as_posix() == name and not p.is_absolute() and ".." not in p.parts
             and "\\" not in name and ":" not in name and p.suffix in MIME
             and row["mime"] == MIME[p.suffix], f"Invalid public path/MIME: {name}")
    return result


def validate_manifest(manifest, old):
    expected = dict(product_commit=PRODUCT, product_tree=PRODUCT_TREE, runtime_subtree=RUNTIME,
                    qa_commit=QA, qa_verdict="PASS", source_manifest_sha256=STAGED,
                    source_tree_sha256=STAGED_TREE, v010_manifest_sha256=V10, url=URL, go=GO)
    need(all(manifest.get(k) == v for k, v in expected.items()), "Wrong release provenance")
    before = index(old["files"])
    after = index(manifest["files"])
    need(H.tree_sha256(compact(old["files"])) == V10_TREE, "Wrong v010 payload")
    need(set(after) == set(before) | {"src/core/bounded-preparation.js"} and not set(after) & SIDECARS, "Public inventory is not v010 plus one runtime module")
    need({p for p in after if before.get(p) != after[p]} == DELTA, "Public delta is not the five expected runtime paths")
    need(sum(after[p]["bytes"] for p in DELTA) == 220904, "Delta byte count drift")
    need(H.tree_sha256(compact(manifest["files"])) == manifest["payload_tree_sha256"], "Wrong public tree")
    need(len(after) == manifest["file_count"] == 2221 and sum(r["bytes"] for r in after.values()) == manifest["bytes"], "Wrong public inventory count/size")
    return before, after


def pack(source, old_manifest, out):
    need(not out.exists(), f"Refusing existing local package: {out}")
    candidate_manifest = source / "rev6-payload-manifest.json"
    need(d(candidate_manifest) == STAGED and d(old_manifest) == V10, "Manifest identity mismatch")
    staged = read(candidate_manifest)
    need(staged["productCommit"] == PRODUCT and staged["runtimeSubtree"] == RUNTIME and staged["treeHash"] == STAGED_TREE, "Candidate identity mismatch")
    rows = sorted((dict(r, mime=MIME[PurePosixPath(r["path"]).suffix])
                   for r in staged["files"] if r["path"] not in SIDECARS), key=lambda r: r["path"])
    manifest = dict(schema="r4d.music-performance.public-payload.v011", product_commit=PRODUCT,
                    product_tree=PRODUCT_TREE, runtime_subtree=RUNTIME, qa_commit=QA, qa_verdict="PASS",
                    source_manifest_sha256=STAGED, source_tree_sha256=STAGED_TREE, v010_manifest_sha256=V10,
                    url=URL, go=GO, files=rows, file_count=len(rows),
                    bytes=sum(r["bytes"] for r in rows), payload_tree_sha256=H.tree_sha256(compact(rows)))
    _, after = validate_manifest(manifest, read(old_manifest))
    for name, row in after.items():
        path = source / name
        need(file_ok(path, row), f"Staged byte drift: {name}")
        if path.suffix in {".html", ".css", ".js", ".json"}:
            need(not LEAKS.search(path.read_bytes()), f"Nonpublic reference in {name}")
    need(sum(p.startswith("assets/audio/rev6-difficulty/levels/") and p.endswith("/manifest.json") for p in after) == 9, "Nine level manifests required")
    out.mkdir()
    with tarfile.open(out / "runtime-delta.tar", "w", format=tarfile.USTAR_FORMAT) as tar:
        for name in sorted(DELTA):
            info = tarfile.TarInfo(name)
            info.size, info.mode = after[name]["bytes"], 0o644
            body = (source / name).read_bytes()
            need(sha(body) == after[name]["sha256"], f"Delta changed during packaging: {name}")
            tar.addfile(info, io.BytesIO(body))
    manifest["delta_tar_sha256"] = d(out / "runtime-delta.tar")
    with (out / "public-payload-manifest.json").open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(manifest, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")
    shutil.copyfile(old_manifest, out / "v010-manifest.json")
    print(json.dumps(dict(manifest_sha256=d(out / "public-payload-manifest.json"),
                          payload_tree_sha256=manifest["payload_tree_sha256"], files=len(after),
                          bytes=manifest["bytes"], delta_tar_sha256=manifest["delta_tar_sha256"])))


def active(snippet):
    parts = snippet.split(ORIGINAL_MARKER)
    need(len(parts) == 2, "Ambiguous general Review location")
    roots = list(H.ROOT_PATTERN.finditer(parts[1]))
    need(len(roots) == 1, "Ambiguous general Review root")
    root = Path(roots[0].group(2).decode().strip())
    need(root.parent == ROOT.parent and root.is_dir() and not root.is_symlink(), "Unexpected active Review root")
    return root


def project_snippet(before, root):
    match = V10_BLOCK.search(before)
    need(match and sha(match[0]) == V10_LOCATION_HASH, "Pinned v010 location absent or changed")
    location = match[0].replace(b"v010", b"v011")
    first, second = before.split(ORIGINAL_MARKER)
    second, n = H.ROOT_PATTERN.subn(lambda m: m[1] + str(ROOT).encode() + m[3], second)
    need(n == 1 and b"/music-performance-01/v011/" not in before, "v011 scope collision")
    after = first + location + ORIGINAL_MARKER + second
    need(after.replace(location, b"", 1).endswith(ORIGINAL_MARKER + second)
         and after.replace(location, b"", 1).replace(ORIGINAL_MARKER + second, before[len(first):], 1) == before
         and active(before) == root, "Unexpected existing route delta")
    return after, sha(location)


def catalog_projection(path, body, date):
    need(b"/music-performance-01/v011/" not in body, f"v011 already in {path}")
    text = body.decode()

    def one(block, old, new):
        need(block.count(old) == 1, f"Unexpected catalog marker in {path}: {old}")
        return block.replace(old, new, 1)

    def field(block, field_name, value):
        pattern = r'(<(?:span|p)[^>]* data-field="' + field_name + r'"[^>]*>).*?(</(?:span|p)>)'
        # The checked field embeds a time element, not a span/p.
        changed, count = re.subn(pattern, lambda m: m[1] + value + m[2], block, flags=re.S)
        need(count == 1, f"Unexpected {field_name} field in {path}")
        return changed

    def patch(match):
        block = one(match[0], 'data-version="v010"', 'data-version="v011"')
        block = one(block, f'href="/{V10_LEAF}/"', f'href="/{LEAF}/"')
        block = field(block, "version", f"v011 · опубликовано {date:%d.%m.%Y}")
        block = field(block, "description", "Dream Piano · девять уровней, три шкалы сложности и ускоренная подготовка выбранной попытки.")
        block = field(block, "work", "Работа: ограниченная параллельная загрузка, видимый прогресс и повтор без перезагрузки; музыка и сложность v010 сохранены.")
        block = field(block, "publication", "Публикация: отдельная immutable v011 после независимого локального PASS. Независимый HTTPS QA ожидается.")
        return field(block, "checked", f'Сверено: <time datetime="{date:%Y-%m-%d}">{date:%d.%m.%Y}</time>.')

    text, count = CARD.subn(patch, text)
    need(count == CATALOG[path], f"Unexpected Music card count in {path}: {count}")
    if path == "review/r4d/index.html":
        text = one(text, "<summary>История Music Performance · v009,", "<summary>История Music Performance · v010, v009,")
        marker = '<div class="artifact-grid" id="music-performance-history-items">'
        history = '''
      <article class="artifact-card" data-history="music-performance-01">
        <div class="artifact-top"><span class="stage-meta">v010 · 85df2418</span><span class="status">История · public cold-start QA FAIL</span></div>
        <h3>Dream Piano · v010</h3>
        <p>Девять уровней и три шкалы сложности. Сохранённый контроль холодного старта для v011.</p>
        <div class="artifact-actions"><a href="./music-performance-01/v010/">Открыть сохранённую v010 →</a></div>
      </article>'''
        text = one(text, marker, marker + history)
    return text.encode()


def verify_leaf(leaf, rows):
    need(leaf.is_dir() and not leaf.is_symlink() and compact(H.file_rows(leaf)) == compact(rows), f"Exact leaf mismatch at {leaf}")


def response(relative, *, head=False, status=200, nonce=""):
    path = quote(relative, safe="/") + (f"?v011check={nonce}" if nonce else "")
    args = ["curl", "-sS", "--connect-timeout", "4", "--max-time", "10",
            "--resolve", "superflight.space:443:127.0.0.1", "-D", "-", "-o", "-"]
    if head:
        args.append("--head")
        args[args.index("-o")+1] = "/dev/null"
    out = subprocess.check_output(args + [SITE + path])
    headers, _, body = out.partition(b"\r\n\r\n")
    need(headers.split()[1].decode() == str(status), f"Unexpected origin HTTP for {relative}")
    keys = dict(line.decode("latin1").split(":", 1) for line in headers.splitlines()[1:] if b":" in line)
    return {k.lower(): v.strip() for k, v in keys.items()}, body


def smoke(before, after, catalogs, nonce):
    checks = {}
    samples = ["index.html", "src/app.js", "catalog.json", "package-catalog.json", "credits.json"]
    samples += [next(p for p in after if p.endswith(s)) for s in (".png", ".mp3", ".wav")]
    for p in samples:
        row = after[p]
        audio = row["mime"].startswith("audio/")
        hdr, body = response(LEAF + "/" + p, head=audio, nonce=nonce)
        need(hdr.get("content-type", "").split(";")[0] == row["mime"], f"Origin MIME mismatch: {p}")
        need(hdr.get("cache-control") == "no-store", f"Origin cache policy drift: {p}")
        need((int(hdr.get("content-length", -1)) == row["bytes"]) if audio else (len(body) == row["bytes"] and sha(body) == row["sha256"]),
             f"Origin size/hash mismatch: {p}")
        if not audio and PurePosixPath(p).suffix != ".png":
            need(not LEAKS.search(body), f"Origin text leak: {p}")
        checks[p] = dict(mime=row["mime"], bytes=row["bytes"], sha256=row["sha256"], audio_head_only=audio)
    _, entry = response(LEAF + "/", nonce=nonce)
    need(sha(entry) == after["index.html"]["sha256"], "Unexpected normal game entry")
    for p, value in catalogs.items():
        _, got = response(p, nonce=nonce)
        need(sha(got) == value, f"Origin catalog mismatch: {p}")
    for p in SIDECARS | {"private.zip", "source.flac"}:
        response(LEAF + "/" + p, head=True, status=404, nonce=nonce)
    for leaf, p, expected in ((V10_LEAF, "index.html", before["index.html"]["sha256"]),
                              (V9_LEAF, "build-identity.json", V9_ID)):
        _, got = response(leaf + "/" + p, nonce=nonce)
        need(sha(got) == expected, f"Older public leaf changed: {leaf}/{p}")
    return checks


def write_snippet(data, stat):
    H.write_atomic(SNIPPET, data, stat.st_mode & 0o7777, stat.st_uid, stat.st_gid)


def activate():
    H.command("nginx", "-t")
    H.command("systemctl", "reload", "nginx")
    H.command("systemctl", "is-active", "--quiet", "nginx")


def rollback():
    state = read(BACKUP / "STATE.json")
    live = SNIPPET.read_bytes()
    prior = (BACKUP / "review.locations.conf.before").read_bytes()
    need(sha(live) == state["published_snippet_sha256"] and active(live) == ROOT
         and d(ROOT / "RELEASE_MANIFEST.json") == state["release_manifest_sha256"], "Later switch or different live v011; refusing rollback")
    need(sha(prior) == state["previous_snippet_sha256"]
         and d(Path(state["previous_root"]) / "RELEASE_MANIFEST.json") == state["previous_manifest_sha256"], "Previous Review identity drift")
    stat = SNIPPET.stat()
    write_snippet(prior, stat)
    try:
        activate()
    except BaseException:
        write_snippet(live, stat)
        activate()
        raise
    H.write_json(BACKUP / "ROLLED_BACK.json", {"restored_root": state["previous_root"], "at": H.utc_now()}, exclusive=True)


def publish(bundle, manifest_sha, preflight):
    mp = bundle / "public-payload-manifest.json"
    oldp = bundle / "v010-manifest.json"
    delta = bundle / "runtime-delta.tar"
    need(d(mp) == manifest_sha and d(oldp) == V10, "Transport manifest hash mismatch")
    manifest, old = read(mp), read(oldp)
    before_files, after_files = validate_manifest(manifest, old)
    need(d(delta) == manifest["delta_tar_sha256"], "Delta transport hash mismatch")
    with tarfile.open(delta, "r:") as tar:
        members = tar.getmembers()
        need(len(members) == len(DELTA) and {m.name for m in members} == DELTA, "Unexpected tar entries")
        overlay = {}
        for m in members:
            need(m.isreg() and m.size == after_files[m.name]["bytes"], f"Invalid delta tar member {m.name}")
            overlay[m.name] = tar.extractfile(m).read()
            need(sha(overlay[m.name]) == after_files[m.name]["sha256"], f"Delta tar hash mismatch: {m.name}")
    snippet, stat = SNIPPET.read_bytes(), SNIPPET.stat()
    old_root = active(snippet)
    need(not any(p.exists() or p.is_symlink() for p in (ROOT, BACKUP, old_root / LEAF))
         and not list(ROOT.parent.glob("*staging*music-performance-01*v011*")), "Existing v011 stage/root/backup; refusing duplicate")
    response(LEAF + "/", head=True, status=404)
    current_rows, current_dirs = H.file_rows(old_root), H.directory_rows(old_root)
    H.assert_current_manifest(old_root, current_rows, current_dirs)
    old_manifest_sha = d(old_root / "RELEASE_MANIFEST.json")
    need(d(old_root / V9_LEAF / "build-identity.json") == V9_ID, "v009 identity drift")
    verify_leaf(old_root / V10_LEAF, old["files"])
    if old_root != V10_ROOT:
        verify_leaf(V10_ROOT / V10_LEAF, old["files"])
    protected = H.protected_hashes()
    before_catalogs = {p: (old_root / p).read_bytes() for p in CATALOG}
    date = datetime.now(timezone.utc)
    catalogs = {p: catalog_projection(p, value, date) for p, value in before_catalogs.items()}
    projected, location_hash = project_snippet(snippet, old_root)
    free = shutil.disk_usage(ROOT.parent).free
    need(free >= sum(r["bytes"] for r in current_rows) + manifest["bytes"] + 512 * 1024**2, "Insufficient disk for independent Review copy")
    H.command("nginx", "-t")
    H.command("systemctl", "is-active", "--quiet", "nginx")
    before_index = {r["path"]: r for r in current_rows}
    state = dict(status="PREFLIGHT_PASS", url=URL, root=str(ROOT), previous_root=str(old_root),
                 previous_manifest_sha256=old_manifest_sha, previous_tree_sha256=H.tree_sha256(current_rows),
                 previous_snippet_sha256=sha(snippet), published_snippet_sha256=sha(projected),
                 v011_location_sha256=location_hash, free_bytes=free, payload_manifest_sha256=manifest_sha,
                 payload_tree_sha256=manifest["payload_tree_sha256"], delta_tar_sha256=manifest["delta_tar_sha256"],
                 catalog_before={p: sha(b) for p, b in before_catalogs.items()}, catalogs={p: sha(b) for p, b in catalogs.items()})
    if preflight:
        print(json.dumps(state), flush=True)
        return
    stage = Path(tempfile.mkdtemp(prefix=".staging-music-performance-01-v011-", dir=ROOT.parent)) / "root"
    container = stage.parent
    switched = False
    try:
        H.command("cp", "-a", "--reflink=never", str(old_root), str(stage))
        need(H.file_rows(stage) == current_rows and H.directory_rows(stage) == current_dirs, "Fresh active-root copy differs")
        leaf = stage / LEAF
        H.command("cp", "-a", "--reflink=never", str(stage / V10_LEAF), str(leaf))
        for name, body in overlay.items():
            H.write_atomic(leaf / name, body, 0o644, 0, 0)
        verify_leaf(leaf, manifest["files"])
        for path, body in catalogs.items():
            meta = (stage / path).stat()
            H.write_atomic(stage / path, body, meta.st_mode & 0o7777, meta.st_uid, meta.st_gid)
        rows, dirs = H.file_rows(stage), H.directory_rows(stage)
        after_index = {r["path"]: r for r in rows}
        need({p for p in before_index if before_index[p] != after_index.get(p)} == set(CATALOG), "Non-Music inherited files changed")
        need(set(after_index) - set(before_index) == {f"{LEAF}/{p}" for p in after_files}, "Unexpected additions")
        need(all(dirs.get(p) == r for p, r in current_dirs.items()), "Inherited directory metadata changed")
        H.write_json(stage / "RELEASE_MANIFEST.json", dict(release=ROOT.name, previous_root=str(old_root),
                     previous_manifest_sha256=old_manifest_sha, baseline_sha256=H.tree_sha256(current_rows),
                     package=manifest, published_files=rows, published_dirs=dirs, protected=protected))
        os.chmod(stage / "RELEASE_MANIFEST.json", 0o644)
        need(SNIPPET.read_bytes() == snippet and d(old_root / "RELEASE_MANIFEST.json") == old_manifest_sha
             and H.file_rows(old_root) == current_rows and H.directory_rows(old_root) == current_dirs
             and H.protected_hashes() == protected, "Live Review changed during staging")
        BACKUP.mkdir(mode=0o700)
        for item in (mp, oldp, delta, Path(__file__), Path(H.__file__)):
            shutil.copyfile(item, BACKUP / item.name)
        (BACKUP / "review.locations.conf.before").write_bytes(snippet)
        (BACKUP / "candidate.locations.conf").write_bytes(projected)
        for p in CATALOG:
            (BACKUP / (p.replace("/", "__") + ".before")).write_bytes(before_catalogs[p])
            (BACKUP / (p.replace("/", "__") + ".after")).write_bytes(catalogs[p])
        state.update(status="STAGED", release_manifest_sha256=d(stage / "RELEASE_MANIFEST.json"),
                     release_tree_sha256=H.tree_sha256(rows), preserved_files=len(current_rows)-len(CATALOG),
                     payload_files=len(after_files), payload_bytes=manifest["bytes"], protected=protected)
        H.write_json(BACKUP / "STATE.json", state, exclusive=True)
        need(not ROOT.exists() and not ROOT.is_symlink(), "v011 root appeared during publication")
        stage.rename(ROOT)
        need(H.file_rows(ROOT) == rows and H.directory_rows(ROOT) == dirs
             and d(ROOT / "RELEASE_MANIFEST.json") == state["release_manifest_sha256"], "Immutable root drift after rename")
        write_snippet(projected, stat)
        switched = True
        activate()
        need(SNIPPET.read_bytes() == projected and active(projected) == ROOT and H.protected_hashes() == protected, "Live Review config/protected drift")
        samples = smoke(before_files, after_files, state["catalogs"], sha(H.utc_now().encode())[:16])
        state.update(status="PUBLISHED_REVIEW_ORIGIN_POSTCHECK_PASS_EXTERNAL_PENDING",
                     published_at_utc=H.utc_now(), origin_samples=samples)
        H.write_json(BACKUP / "PUBLISHED.json", state, exclusive=True)
        print(json.dumps(state), flush=True)
    except BaseException:
        if switched:
            need(SNIPPET.read_bytes() == projected, "Live config changed; refusing blind rollback")
            write_snippet(snippet, stat)
            activate()
            H.write_json(BACKUP / "ROLLED_BACK.json", {"restored_root": str(old_root), "at": H.utc_now()}, exclusive=True)
        raise
    finally:
        shutil.rmtree(container)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="mode", required=True)
    a = sub.add_parser("pack")
    for name in ("source", "old", "out"):
        a.add_argument("--" + name, required=True, type=Path)
    a = sub.add_parser("publish")
    a.add_argument("--bundle", required=True, type=Path)
    a.add_argument("--manifest-sha", required=True)
    a.add_argument("--preflight-only", action="store_true")
    sub.add_parser("rollback")
    args = parser.parse_args()
    if args.mode == "pack":
        pack(args.source, args.old, args.out)
        return
    with LOCK.open("rb") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if args.mode == "publish":
            publish(args.bundle, args.manifest_sha, args.preflight_only)
        else:
            rollback()


if __name__ == "__main__":
    main()
