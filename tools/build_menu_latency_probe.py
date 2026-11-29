"""Build the minimal menu comparison pack from the published Frontier 0.0.150 addon."""
import io
import json
import zipfile

from addon import ROOT, archive, validate_ui
from build_charter_ui import WHEAT, control, image, label


BASELINE = ROOT / "downloads/Jagsbys_Frontier_v0.0.150.mcaddon"
OUTPUT = ROOT / "downloads/Jagsbys_Frontier_v0.0.151_Menu_Latency_Test.mcaddon"
VERSION = [0, 0, 151]
CHARTER_UI = "ui/jagsby_frontier/charter.json"


def probe_ui(original):
    # Keep the standalone and MineScape entry points and the same title bindings.
    router = original["jf_router"]
    routes = {name: definition for entry in router["controls"] for name, definition in entry.items()}
    stations = {
        "charter@jagsby_frontier.jf_dashboard": "Village Charter",
        "waystone@jagsby_frontier.jf_waystone": "Waystone",
        "map@jagsby_frontier.jf_settlement_map": "Map Table",
    }
    # These panels do not access form_buttons. The normal payload still reaches
    # Bedrock, but the Charter, Waystone and map controls are absent from the pack.
    diagnostic_routes = [
        control(name.split("@")[0] + "@jagsby_frontier.jf_latency_panel", {
            **routes[name], "visible": False, "enabled": False, "$station_name": station,
        })
        for name, station in stations.items()
    ]
    return {
        "namespace": original["namespace"],
        "jf_router": {**router, "controls": [
            control("vanilla@$msfm_standard_long_form", routes["vanilla@$msfm_standard_long_form"]),
            *diagnostic_routes,
        ]},
        "jf_latency_panel": {
            "type": "panel", "size": [176, 54],
            "anchor_from": "center", "anchor_to": "center",
            "controls": [
                control("border", image("frontier/solid", [176, 54], layer=1, color=[0.56, 0.42, 0.22])),
                control("background", image("frontier/solid", [174, 52], (1, 1), layer=2, color=[0.09, 0.10, 0.11])),
                control("station", label("$station_name", [136, 13], (10, 11), WHEAT)),
                control("caption", label("Menu timing test", [150, 12], (10, 32), scale=0.7)),
                control("close@common.close_button", {"layer": 12, "bindings": []}),
            ],
        },
        "jf_modal_router": original["jf_modal_router"],
        "jf_rename": original["jf_rename"],
    }


def encode(data):
    return (json.dumps(data, indent=2) + "\n").encode()


def build_variant(baseline_path, output, version, label, description, transform_ui):
    entries = []
    version_name = ".".join(map(str, version))
    with zipfile.ZipFile(baseline_path) as baseline:
        for name in baseline.namelist():
            with zipfile.ZipFile(io.BytesIO(baseline.read(name))) as pack:
                files = {path: pack.read(path) for path in pack.namelist()}
            manifest = json.loads(files["manifest.json"])
            header = manifest["header"]
            assert header["version"] < version
            header["name"] = f"Jagsby's Frontier {version_name} [{label}]"
            header["description"] = description
            for entry in [header, *manifest["modules"], *manifest.get("dependencies", [])]:
                if "uuid" in entry:
                    entry["version"] = version
            files["manifest.json"] = encode(manifest)
            if CHARTER_UI in files:
                ui = transform_ui(json.loads(files[CHARTER_UI]))
                validate_ui(ui, CHARTER_UI)
                files[CHARTER_UI] = encode(ui)
            entries.append((name, archive(files.items())))
    output.write_bytes(archive(entries))
    print(f"Built {output}")


def build():
    build_variant(BASELINE, OUTPUT, VERSION, "Menu Latency Test",
                  "Timing comparison for the Village Charter, Waystone and Map Table. Based on Frontier 0.0.150.",
                  probe_ui)


if __name__ == "__main__":
    build()
