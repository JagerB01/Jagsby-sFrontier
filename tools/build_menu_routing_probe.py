"""Package an in-game test of building only the selected Frontier station menu."""

from addon import ROOT
from build_menu_latency_probe import build_variant


BASELINE = ROOT / "downloads/Jagsbys_Frontier_v0.0.152.mcaddon"
OUTPUT = ROOT / "downloads/Jagsbys_Frontier_v0.0.153_Menu_Routing_Test.mcaddon"
STATIONS = {"charter", "waystone", "map"}


def probe_ui(original):
    router = original["jf_router"]
    routes = []
    for entry in router["controls"]:
        (key, route), = entry.items()
        name, template = key.split("@", 1)
        if name not in STATIONS:
            routes.append(entry)
            continue

        selected = next(binding["source_property_name"] for binding in route["bindings"]
                        if binding.get("target_property_name") == "#visible")
        # The launcher grid has no form collection. Each generated menu owns
        # its original form_buttons scopes and action indices as before.
        routes.append({name: {
            "type": "grid",
            "size": router["size"],
            "grid_dimensions": [1, 1],
            "grid_rescaling_type": "none",
            "grid_item_template": template,
            "maximum_grid_items": 0,
            "visible": False,
            "enabled": False,
            "bindings": [*route["bindings"], {
                "binding_type": "view",
                "source_property_name": f"({selected} * 1)",
                "target_property_name": "#maximum_grid_items",
            }],
        }})
    return {**original, "jf_router": {**router, "controls": routes}}


if __name__ == "__main__":
    build_variant(BASELINE, OUTPUT, [0, 0, 153], "Menu Routing Test",
                  "Full Frontier 0.0.152 menus with experimental station routing.", probe_ui)
