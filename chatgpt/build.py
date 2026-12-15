"""Build an update from the original RocketBids ZIP, retaining the approved artwork."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
SKILL = "skills/earthwork-balance-haul/SKILL.md"


def build(original, video, output):
    if urlparse(video).scheme != "https" or not urlparse(video).hostname:
        raise ValueError("An accessible HTTPS review video URL is required.")
    meta = json.loads((ROOT / "plugin.json").read_text(encoding="utf8"))
    config = json.loads((ROOT / "mcp.json").read_text(encoding="utf8"))
    name = meta["name"]
    with ZipFile(original) as source:
        previous = json.loads(source.read("plugin.json"))
        old_config = json.loads(source.read("mcp.json"))
        if previous["name"] != name or previous["version"] != "1.0.0":
            raise ValueError("Use the published RocketBids 1.0.0 package.")
        if old_config["mcpServers"][name]["url"] != config["mcpServers"][name]["url"]:
            raise ValueError("MCP server mismatch.")
        files = {}
        for asset in ("assets/icon.png", "assets/logo.png"):
            if source.getinfo(asset).file_size > 8_000_000:
                raise ValueError("Unexpected asset size.")
            files[asset] = source.read(asset)
            if not files[asset].startswith(b"\x89PNG\r\n\x1a\n"):
                raise ValueError("Expected PNG artwork.")
    meta["extensions"]["com.openai"]["review"]["demo_recording_url"] = video
    files["plugin.json"] = json.dumps(meta, indent=2, ensure_ascii=False).encode("utf8")
    files["mcp.json"] = (ROOT / "mcp.json").read_bytes()
    files[SKILL] = (ROOT / SKILL).read_bytes()
    with ZipFile(output, "x", compression=ZIP_DEFLATED) as package:
        for path, content in files.items():
            package.writestr(path, content)
    with ZipFile(output) as check:
        if check.testzip() is not None or set(check.namelist()) != set(files):
            raise ValueError("ZIP verification failed.")
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--original", type=Path, default=Path.home() / "Downloads" / "rocketbids-earthwork-chatgpt-plugin-v1.0.0.zip")
    parser.add_argument("--video", required=True, help="Public HTTPS walkthrough covering this update")
    parser.add_argument("--output", type=Path, default=Path("rocketbids-earthwork-chatgpt-plugin-v1.1.0.zip"))
    args = parser.parse_args()
    print(build(args.original, args.video, args.output))
