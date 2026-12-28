#!/usr/bin/env python3
"""Bounded read-only HTTPS identity check. Audio and excluded paths use HEAD only."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
from urllib.error import HTTPError
from urllib.parse import quote, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import uuid4

ORIGIN = "https://superflight.space"
PREFIX = "/review/r4d/music-performance-01/"
HASHES = {
    "v011": "6f17db00c54aa5a98dcd531c6de0ab07eb68cb38c770403f4485cd79fd16fbd9",
    "v010": "187b29e007de77860cf2f9db1f61ea41125cc4463e983920f512401cbeaa1a3e",
    "v009": "738720e573d03712c8acf08be3d0800660eb67a1cc371baba56b45ca99dd2684",
}
DELTA = {"index.html", "src/app.js", "src/audio/web-audio-engine.js",
         "src/core/bounded-preparation.js", "src/core/rev6-difficulty-package.js"}
SAFE_GET = {".css", ".html", ".js", ".json", ".png", ""}
FORBIDDEN = re.compile(r"(?:__private-astra__|privateAstraOverlay|file://|localhost|127\.0\.0\.1|[EK]:[\\/]|/srv/)", re.I)
CATALOGS = {
    "/review/": "26cab41cb731edc6168f58911752a1ae3057d6afdd1b7670b9c113ca816c5056",
    "/review/r4d/": "4169912a8195d9ece8e61dc1e073858101b7953e52f6fb43a5a616415d684aba",
}
SIDECARS = ("rev6-qa-export.json", "rev6-payload-manifest.json", "build-identity.json",
            "private.zip", "source.flac", "__private-astra__/catalog.json")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    args = argparse.ArgumentParser()
    for name in HASHES:
        args.add_argument(f"--{name}-manifest", required=True, type=Path)
    args.add_argument("--output", required=True, type=Path)
    args = args.parse_args()
    token = uuid4().hex
    opener = build_opener(NoRedirect())
    evidence, failures = [], []

    def require(condition, message):
        if not condition:
            failures.append(message)

    def request(path, method="GET"):
        if not path.startswith("/review/") or (method == "GET" and PurePosixPath(path).suffix not in SAFE_GET):
            raise ValueError("not an allowed metadata/code/graphics GET")
        url = ORIGIN + quote(path, safe="/") + "?qav011=" + token
        req = Request(url, method=method, headers={"Cache-Control": "no-cache", "Accept-Encoding": "identity"})
        body = b""
        observed = {"path": path, "method": method}
        evidence.append(observed)
        try:
            with opener.open(req, timeout=20) as response:
                observed.update(status=response.status, mime=response.headers.get_content_type(),
                                content_length=response.headers.get("Content-Length"), cache=response.headers.get("Cache-Control"))
                if method == "GET":
                    if response.headers.get_content_type().startswith(("audio/", "video/")):
                        raise ValueError("unexpected media response; body not read")
                    body = response.read(4 * 1024 * 1024 + 1)
                    if len(body) > 4 * 1024 * 1024:
                        raise ValueError("representative response exceeded byte budget")
                    observed.update(sha256=sha(body), bytes=len(body))
        except HTTPError as error:
            observed.update(status=error.code)
            error.close()
        except (OSError, ValueError) as error:
            observed.update(error=str(error), status=None)
        return observed, body

    def representative(version, relative, method="GET", *, base=False):
        expected = indexed[version][relative]
        observed, body = request(PREFIX + version + "/" + ("" if base else relative), method)
        observed["expected"] = {key: expected[key] for key in ("sha256", "bytes", "mime")}
        exact = observed.get("status") == 200 and observed.get("mime") == expected["mime"]
        if method == "GET":
            exact &= observed.get("sha256") == expected["sha256"] and observed.get("bytes") == expected["bytes"]
            if PurePosixPath(relative).suffix in (".html", ".js", ".json", ".css"):
                require(not FORBIDDEN.search(body.decode("utf-8", errors="replace")), f"private ref: {version}/{relative}")
        else:
            observed["body_sha_verified"] = False
            exact &= observed.get("content_length") == str(expected["bytes"])
        require(exact, f"{version}/{relative} {method} differs from manifest")

    indexed, manifests = {}, {}
    for version, expected in HASHES.items():
        data = getattr(args, f"{version}_manifest").read_bytes()
        if sha(data) != expected:
            raise ValueError(f"{version} manifest file did not match pinned SHA")
        manifests[version] = json.loads(data)
        indexed[version] = {row["path"]: row for row in manifests[version]["files"]}

    v011, v010 = indexed["v011"], indexed["v010"]
    material = "".join(f"{v011[path]['sha256']}  {v011[path]['bytes']}  {path}\n" for path in sorted(v011)).encode()
    tree = sha(material)
    require(tree == "13a24fc7b512366087cd89681132b64584abfce90cf0dc44d0bf4c18211f2dc1", "v011 payload tree")
    provenance = {"product_commit": "b6cea1a2f7220f5dbc893c4c7c5cce9b663c14df",
                  "runtime_subtree": "d83ddeb7eebaace6bb0c24e8527a54224cccd680",
                  "qa_commit": "66473802d95efd4d8aea0f8f90b0a72055912081"}
    require(all(manifests["v011"].get(key) == value for key, value in provenance.items()), "v011 manifest provenance")
    require(len(v011) == len(manifests["v011"]["files"]) == 2221 and sum(row["bytes"] for row in v011.values()) == 337942240, "v011 count/size")
    require(set(v011) - set(v010) == {"src/core/bounded-preparation.js"} and not set(v010) - set(v011), "unexpected inventory delta")
    require({path for path in v011 if v011[path] != v010.get(path)} == DELTA, "unexpected manifest changes")
    require(not any(PurePosixPath(path).suffix in {".zip", ".flac"} or "__private-astra__" in path or path in SIDECARS for path in v011), "forbidden payload path")

    for path in sorted(DELTA | {"styles.css", "package-catalog.json", "assets/audio/astra-rev5/catalog.json",
                               "assets/ui/rev2/observatory-screen-master.png", "assets/ui/rev2/sprites/short-down.png"}):
        representative("v011", path)
    representative("v011", "index.html", base=True)
    for version in ("v011", "v010", "v009"):
        for ext in ((".mp3", ".wav") if version != "v009" else (".mp3",)):
            path = next(path for path in sorted(indexed[version]) if path.startswith("assets/audio/") and path.endswith(ext))
            representative(version, path, "HEAD")
    for version in ("v010", "v009"):
        for path in ("index.html", "src/app.js", "package-catalog.json", "assets/ui/rev2/observatory-screen-master.png"):
            representative(version, path, base=path == "index.html")
    for path in SIDECARS:
        observed, _ = request(PREFIX + "v011/" + path, "HEAD")
        require(observed.get("status") == 404, f"expected exclusion HEAD 404: {path}")
    observed, _ = request(PREFIX + "v010/build-identity.json", "HEAD")
    require(observed.get("status") == 404, "v010 build-identity exclusion changed")
    observed, _ = request(PREFIX + "v009/build-identity.json")
    require(observed.get("status") == 200 and observed.get("sha256") == "79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a", "v009 build identity mismatch")
    for path, expected in CATALOGS.items():
        observed, content = request(path)
        links = {urlsplit(urljoin(ORIGIN + path, link)).path for link in re.findall(r'href\s*=\s*["\']([^"\']+)', content.decode("utf-8", errors="replace"), re.I)}
        observed["v011_link"] = PREFIX + "v011/" in links
        require(observed.get("status") == 200 and observed["v011_link"] and observed.get("sha256") == expected, f"catalog differs from receipt: {path}")

    result = {"verdict": "BOUNDED_STATIC_PASS" if not failures else "STATIC_CHECK_FAILED",
              "audio_http_body_downloaded": False, "pinned_manifest_hashes": HASHES,
              "computed_payload_tree": tree, "payload_count": len(v011),
              "public_receipt": "d209adbe48c875ce5af56533aacd5e84f8ec09de",
              "public_manifest_provenance": provenance,
              "failures": failures, "observations": evidence}
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"verdict": result["verdict"], "total": len(evidence), "failures": failures}, indent=2))
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
