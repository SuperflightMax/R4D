#!/usr/bin/env python3
"""One guarded v011 resume from the already verified, immutable server root."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import time

BACKUP = Path("/opt/superflight-studio/backups/review-music-performance-01-v011")
PINNED = {
    "STATE.json": "f78bdff191da4e5ae03afcadec87fa3b96964e9324fc94e5ff94f5db63382ec0",
    "ROLLED_BACK.json": "c04490804884b824995421df819532b40714e310ddcaaf0432afa1933b5ad8c0",
    "publish_server_v011.py": "03f232dde7fb43193892633f543de6e91b1973d5d5bed468fdcb43a3816dbd60",
    "publish_server_v002.py": "0fef18138be2820165d04c7888d663913e6814ce46e7c864a0a938a5e7319259",
}
RETAINED_MANIFEST = "73ac755c0a83aeb64966bace3773d5e93f19fbba475ab3632325f11133498f78"
RETAINED_TREE = "ac99727ee0e507d5bc88fbcf86bd4872aa3cc5d46bfaac1a9e0b27d58a8fbebf"
STARTED = "RESUME_STARTED.json"
ATTEMPT_ROLLBACK = "RESUME_ROLLED_BACK.json"
FAILED = "RESUME_FAILED.json"
WINDOW = 12.0


def sha(data):
    return hashlib.sha256(data).hexdigest()


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def origin_get(url, seconds):
    # Separate curl process and TCP connection for every bounded attempt.
    result = subprocess.run(
        ["curl", "--noproxy", "*", "--http1.1", "-H", "Connection: close",
         "-sS", "--resolve", "superflight.space:443:127.0.0.1",
         "--max-time", f"{seconds:.3f}", "-w", "\n%{http_code}", url],
        capture_output=True, timeout=seconds + 1, check=False,
    )
    body, sep, code = result.stdout.rpartition(b"\n")
    require(result.returncode == 0 and sep and code.isdigit(),
            f"Readiness transport error: curl={result.returncode}, {result.stderr.decode(errors='replace').strip()}")
    return int(code), body


def readiness(url, expected, observations, *, get=origin_get, now=time.monotonic, wait=time.sleep):
    started = now()
    while now() - started < WINDOW:
        begin = now()
        remaining = WINDOW - (begin - started)
        if remaining < 0.05:
            break
        try:
            status, body = get(url + f"?v011-resume={len(observations)+1}-{time.time_ns()}",
                               min(3.0, remaining))
        except Exception as exc:
            observations.append(dict(status="transport_error", elapsed_ms=round((now()-started)*1000),
                                     request_ms=round((now()-begin)*1000), reason=str(exc)))
            raise
        observations.append(dict(status=status, elapsed_ms=round((now()-started)*1000),
                                 request_ms=round((now()-begin)*1000)))
        if status == 200:
            observations[-1]["sha256"] = sha(body)
            require(observations[-1]["sha256"] == expected, "HTTP 200 with mismatched v011 index SHA-256")
            require(now() - started <= WINDOW, "Exact HTTP 200 acquired after readiness window")
            return
        require(status == 404, f"Unexpected HTTP {status} during readiness")
        wait(max(0.0, min(0.33, WINDOW - (now()-started))))
    raise RuntimeError(f"v011 origin readiness exhausted {WINDOW:g}s without exact HTTP 200")


def validate(P):
    H = P.H
    for file, value in PINNED.items():
        require(H.sha256_file(BACKUP / file) == value, f"Saved backup changed: {file}")
    state = P.read(BACKUP / "STATE.json")
    require(state["status"] == "STAGED" and state["root"] == str(P.ROOT)
            and state["previous_root"] == str(P.V10_ROOT), "Wrong saved release state")
    for p in ("PUBLISHED.json", STARTED, ATTEMPT_ROLLBACK, FAILED):
        require(not (BACKUP / p).exists(), f"Later publication/resume record present: {p}")
    require(not list(P.ROOT.parent.glob("*staging*music-performance-01*v011*")),
            "Another v011 staging owner exists")
    before = (BACKUP / "review.locations.conf.before").read_bytes()
    after = (BACKUP / "candidate.locations.conf").read_bytes()
    require(H.sha256_bytes(before) == state["previous_snippet_sha256"]
            and H.sha256_bytes(after) == state["published_snippet_sha256"]
            and P.SNIPPET.read_bytes() == before and P.active(before) == P.V10_ROOT, "Live route moved since rollback")
    require(P.project_snippet(before, P.V10_ROOT) == (after, state["v011_location_sha256"])
            and P.active(after) == P.ROOT, "Saved route is not the exact permitted projection")
    require(not (P.V10_ROOT / P.LEAF).exists(), "v011 exists under current root")
    for root, expected_manifest, tree in (
        (P.V10_ROOT, state["previous_manifest_sha256"], state["previous_tree_sha256"]),
        (P.ROOT, RETAINED_MANIFEST, RETAINED_TREE),
    ):
        require(not root.is_symlink() and (root.stat().st_mode & 0o7777) == 0o755, f"Unexpected root mode: {root}")
        require(H.sha256_file(root / "RELEASE_MANIFEST.json") == expected_manifest, f"Server manifest changed: {root}")
        rows, dirs = H.file_rows(root), H.directory_rows(root)
        require(H.tree_sha256(rows) == tree, f"Server tree changed: {root}")
        H.assert_current_manifest(root, rows, dirs)
        if root == P.ROOT:
            require(all(r["mode"] == 0o644 for r in rows if r["path"].startswith(P.LEAF + "/"))
                    and all(r["mode"] == 0o755 for path, r in dirs.items()
                            if path == P.LEAF or path.startswith(P.LEAF + "/")), "Retained leaf permissions changed")
    for p in P.CATALOG:
        for root, key, suffix in ((P.V10_ROOT, "catalog_before", "before"), (P.ROOT, "catalogs", "after")):
            saved = BACKUP / (p.replace("/", "__") + "." + suffix)
            require(H.sha256_file(saved) == state[key][p] == H.sha256_file(root / p), f"Catalog drift: {root}/{p}")
    require(H.protected_hashes() == state["protected"] and
            H.sha256_file(P.V10_ROOT / P.V9_LEAF / "build-identity.json") == P.V9_ID,
            "Protected state or v009 identity changed")
    mp, v10p = BACKUP / "public-payload-manifest.json", BACKUP / "v010-manifest.json"
    require(H.sha256_file(mp) == state["payload_manifest_sha256"] and H.sha256_file(v10p) == P.V10,
            "Payload manifest drift")
    manifest, v10 = P.read(mp), P.read(v10p)
    old_rows, rows = P.validate_manifest(manifest, v10)
    P.verify_leaf(P.ROOT / P.LEAF, manifest["files"])
    P.response(P.LEAF + "/index.html", head=True, status=404)
    H.command("nginx", "-t")
    H.command("systemctl", "is-active", "--quiet", "nginx")
    return state, before, after, old_rows, rows


def resume(P):
    H = P.H
    state, before, after, old_rows, rows = validate(P)
    metadata = P.SNIPPET.stat()
    run = dict(started_at=H.utc_now(), first_rollback_sha256=PINNED["ROLLED_BACK.json"],
               saved_state_sha256=PINNED["STATE.json"], readiness_window_s=WINDOW)
    H.write_json(BACKUP / STARTED, run, exclusive=True)
    events = []
    wrote_live = False
    try:
        require(P.SNIPPET.read_bytes() == before and H.protected_hashes() == state["protected"],
                "Live state changed immediately before resume")
        P.write_snippet(after, metadata)
        wrote_live = True
        P.activate()
        run["reload_returned_at"] = H.utc_now()
        readiness(P.URL + "index.html", rows["index.html"]["sha256"], events)
        run["readiness"] = events
        samples = P.smoke(old_rows, rows, state["catalogs"], H.sha256_bytes(H.utc_now().encode())[:16])
        require(P.SNIPPET.read_bytes() == after and P.active(after) == P.ROOT
                and H.sha256_file(P.ROOT / "RELEASE_MANIFEST.json") == RETAINED_MANIFEST
                and H.sha256_file(P.V10_ROOT / "RELEASE_MANIFEST.json") == state["previous_manifest_sha256"]
                and H.protected_hashes() == state["protected"]
                and H.sha256_file(BACKUP / "ROLLED_BACK.json") == PINNED["ROLLED_BACK.json"],
                "Post-switch identity or preservation mismatch")
        result = dict(state, status="PUBLISHED_REVIEW_ORIGIN_POSTCHECK_PASS_EXTERNAL_PENDING",
                      published_at_utc=H.utc_now(), origin_samples=samples, resume=run)
        receipt = BACKUP / "PUBLISHED.json"
        require(not receipt.exists(), "Later publication receipt exists; refusing overwrite")
        H.write_atomic(receipt, (json.dumps(result, indent=2, sort_keys=True) + "\n").encode(), 0o600, 0, 0)
    except BaseException as error:
        failure = dict(run, readiness=events, reason=str(error), at=H.utc_now(), status="RESUME_FAILED")
        if wrote_live:
            try:
                require(P.SNIPPET.read_bytes() == after
                        and H.sha256_file(P.V10_ROOT / "RELEASE_MANIFEST.json") == state["previous_manifest_sha256"],
                        "Live or previous state moved; refusing blind rollback")
                P.write_snippet(before, metadata)
                P.activate()
                require(P.SNIPPET.read_bytes() == before and P.active(before) == P.V10_ROOT,
                        "Restored root/snippet identity mismatch")
                failure.update(status="RESUME_ROLLED_BACK", restored_root=str(P.V10_ROOT), restored_at=H.utc_now())
                H.write_json(BACKUP / ATTEMPT_ROLLBACK, failure, exclusive=True)
            except BaseException as rollback_error:
                failure.update(status="RESUME_ROLLBACK_FAILED", rollback_error=str(rollback_error))
                H.write_json(BACKUP / FAILED, failure, exclusive=True)
        else:
            H.write_json(BACKUP / FAILED, failure, exclusive=True)
        print(json.dumps(failure, sort_keys=True), flush=True)
        raise
    print(json.dumps(result, sort_keys=True), flush=True)


def main():
    import fcntl
    for file, value in PINNED.items():
        require(sha((BACKUP / file).read_bytes()) == value, f"Backup input changed: {file}")
    sys.path.insert(0, str(BACKUP))
    import publish_server_v011 as publisher
    with publisher.LOCK.open("rb") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        resume(publisher)


if __name__ == "__main__":
    main()
