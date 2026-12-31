"""Build the small directory upload separately from the server and review notes."""
import argparse
import json
from pathlib import Path
import struct
from urllib.error import HTTPError
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
SITE = "https://khmerbible.com"
AGENT = "KhmerBible-deployment/1"
PAGES = {
    "websiteURL": ("/chatgpt", "Khmer Bible for ChatGPT"),
    "supportURL": ("/support", "mailto:contact@khmerbible.com"),
    "privacyPolicyURL": ("/privacy", "Privacy policy"),
    "termsOfServiceURL": ("/terms", "Terms of use"),
}


def check(ok, message):
    if not ok:
        raise SystemExit(message)


def get(path):
    with urlopen(Request(SITE + path, headers={"User-Agent": AGENT}), timeout=15) as reply:
        check(reply.url == SITE + path, "Unexpected redirect for " + path)
        return reply.read().decode()


def verify_live(auth):
    for path, title in PAGES.values():
        html = get(path)
        check(title in html and "Lectio" in html and "published by Nathan Wells" in html, "Check content for " + path)
    resource = json.loads(get("/.well-known/oauth-protected-resource/mcp"))
    check(resource["resource"] == SITE + "/mcp", "Wrong MCP resource")
    check(resource["authorization_servers"] == [SITE + "/api/auth"], "Wrong issuer")
    discovery = json.loads(get("/.well-known/oauth-authorization-server/api/auth"))
    check(discovery["issuer"] == SITE + "/api/auth", "Wrong OAuth issuer")
    for key in ("authorization", "registration", "token"):
        check(discovery[key + "_endpoint"] == auth[key + "Url"], "Check " + key)
    check("S256" in discovery["code_challenge_methods_supported"], "Check PKCE")
    for host in (SITE, "https://app.khmerbible.com"):
        request = Request(host + "/mcp", b'{"jsonrpc":"2.0","id":1,"method":"tools/list"}',
                          {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "User-Agent": AGENT})
        try:
            with urlopen(request, timeout=15):
                raise SystemExit("Anonymous MCP still responds on " + host)
        except HTTPError as error:
            check(error.code == 401 and host + "/.well-known/oauth-protected-resource/mcp"
                  in error.headers.get("WWW-Authenticate", ""), "Check login challenge on " + host)


def build():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verified-demo", help="HTTPS video URL already checked for content and reviewer access")
    args = parser.parse_args()
    source = ROOT / "khmerbible"
    manifest = json.loads((source / "plugin.json").read_text())
    mcp = json.loads((source / "mcp.json").read_text())
    app = manifest["extensions"]["com.openai"]
    listing, review = app["interface"], app["review"]
    server = mcp["mcpServers"]["khmerbible"]
    auth = server["extensions"]["com.openai"]["auth"]
    check(server["type"] == "streamable-http" and server["url"] == SITE + "/mcp", "Check transport")
    check(auth["type"] == "oauth" and auth["client"] == {"mode": "dcr"}, "OAuth DCR required")
    check(auth["baseScopes"] == auth["defaultScopes"] == ["study:read", "offline_access"], "Unexpected scopes")
    check(set(server) == {"url", "type", "extensions"} and "apps" not in app, "Check public package")
    check(args.verified_demo or not review.get("demo_recording_url"), "Supply the verified demo at build time")
    check(all(listing[key] == SITE + path for key, (path, _) in PAGES.items()), "Check listing URLs")
    if args.verified_demo:
        verify_live(auth)
        url = urlparse(args.verified_demo)
        check(url.scheme == "https" and url.hostname and not url.username and not url.password, "Use a public HTTPS recording")
        review["demo_recording_url"] = args.verified_demo
    name = "khmerbible-review.zip" if args.verified_demo else "khmerbible-draft.zip"
    output = ROOT / name
    files = {"plugin.json": json.dumps(manifest, ensure_ascii=False, indent=2).encode(),
             "mcp.json": (source / "mcp.json").read_bytes()}
    icons = {"logo": 512, "logoDark": 512, "composerIcon": 192, "composerIconDark": 192}
    for field, size in icons.items():
        path = listing[field]
        check(path.startswith("./assets/") and Path(path).parent == Path("assets")
              and path.endswith(".png"), "Invalid path for " + field)
        files[path.removeprefix("./")] = (ROOT.parent / f"brand/icons/icon-{size}.png").read_bytes()
    with ZipFile(output, "w", compression=ZIP_DEFLATED) as archive:
        for filename, data in files.items():
            archive.writestr(filename, data)
    with ZipFile(output) as archive:
        check(archive.namelist() == list(files) and archive.testzip() is None, "Invalid ZIP")
        check(json.loads(archive.read("mcp.json")) == mcp, "Wrong server")
        saved = json.loads(archive.read("plugin.json"))["extensions"]["com.openai"]
        check(saved == app, "Metadata mismatch")
        fields = saved["interface"]
        for key, limit in (("displayName", 30), ("shortDescription", 30), ("longDescription", 4000), ("developerName", 80)):
            check(0 < len(fields[key].strip()) <= limit, key)
        check(fields["developerName"] == manifest["author"]["name"] == "Nathan Wells", "Check individual publisher")
        check(fields["category"] == "Education & Research", "Check listing category")
        check(len(set(fields["defaultPrompt"])) == 3 and all(0 < len(p) <= 128 for p in fields["defaultPrompt"]), "Check prompts")
        check(saved["publication"]["countries"] == [] and saved["review"]["commerce"] is False, "Check availability")
        for group, count in (("positive", 5), ("negative", 3)):
            cases = saved["review"]["test_cases"][group]
            keys = ["description", "prompt"] + (["tools_triggered", "expected_behavior"] if group == "positive" else [])
            check(len(cases) == count and all(c[k].strip() for c in cases for k in keys), group)
        for key, size in icons.items():
            icon = archive.read(fields[key].removeprefix("./"))
            check(icon.startswith(b"\x89PNG\r\n\x1a\n") and len(icon) <= 5 * 1024 * 1024, key)
            check(struct.unpack(">II", icon[16:24]) == (size, size), "Check icon size")
            check(icon == (ROOT.parent / f"brand/icons/icon-{size}.png").read_bytes(), "Check blue mark for " + key)
    print(output)
    if not args.verified_demo:
        print("Draft only. The service and listing pages are live. A verified ChatGPT recording is still required.")


if __name__ == "__main__":
    build()
