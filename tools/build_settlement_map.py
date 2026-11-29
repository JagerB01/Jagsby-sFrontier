"""Map geometry uses explicit rectangles; markers expose ordinary hover panels."""
import copy
from build_ui_art import Canvas, button_texture, map_tooltip_texture

CELL = 6
COLUMNS, ROWS = 40, 25
WIDTH, HEIGHT = COLUMNS * CELL, ROWS * CELL
ART_SIZE = 16
TOOLTIP_WIDTH, TOOLTIP_GAP = 108, 4
GRID_X, GRID_Y = 110, 68
X_TICKS = range(0, WIDTH + 1, 40)
Z_TICKS = range(0, HEIGHT + 1, 30)
MAP_LAYOUT = {"columns": COLUMNS, "rows": ROWS, "cells": COLUMNS * ROWS, "width": WIDTH, "height": HEIGHT}
MAP_LAYOUT.update({key: i for i, key in enumerate([
    "back", "fit", "zoomOut", "zoomIn", "west", "east", "north", "south", "dimension", "refresh",
    "nextPage", "provinceLines", "zoneLines"])})
MAP_LAYOUT["xTicks"] = list(range(MAP_LAYOUT["zoneLines"] + 1, MAP_LAYOUT["zoneLines"] + 1 + len(X_TICKS)))
MAP_LAYOUT["zTicks"] = list(range(MAP_LAYOUT["xTicks"][-1] + 1, MAP_LAYOUT["xTicks"][-1] + 1 + len(Z_TICKS)))
MAP_LAYOUT["poiTravel"] = MAP_LAYOUT["zTicks"][-1] + 1
MAP_LAYOUT["headerName"] = MAP_LAYOUT["poiTravel"] + 1
MAP_LAYOUT["pinBase"] = MAP_LAYOUT["headerName"] + 1
MAP_LAYOUT["pin"] = {
    "marker": "[pin]", "columnBits": "ABCDEF", "rowBits": "GHIJK", "edgeBits": "LMNO", "tooltipBits": "PQ",
    "cellSize": CELL, "artSize": ART_SIZE, "tooltipWidth": TOOLTIP_WIDTH, "tooltipGap": TOOLTIP_GAP,
}
ZONE_EDGE_BASE = MAP_LAYOUT["pinBase"]
MAP_LAYOUT["zoneEdges"] = {
    "x": list(range(ZONE_EDGE_BASE, ZONE_EDGE_BASE + COLUMNS + 1)),
    "z": list(range(ZONE_EDGE_BASE + COLUMNS + 1, ZONE_EDGE_BASE + COLUMNS + ROWS + 2)),
}


def zone_span_textures():
    # Each texture has one opaque span and a transparent margin. The map
    # selects a clipped span by its endpoints, so a whole line uses one image.
    for axis, cells in (("x", ROWS), ("z", COLUMNS)):
        length = cells * CELL
        for start in range(cells):
            for end in range(start + 1, cells + 1):
                first, stop = start * CELL, min(end * CELL + 1, length)
                if axis == "x":
                    canvas = Canvas(1, length, (0, 0, 0, 0))
                    canvas.rect(0, first, 1, stop - first, (255, 255, 255))
                else:
                    canvas = Canvas(length, 1, (0, 0, 0, 0))
                    canvas.rect(first, 0, stop - first, 1, (255, 255, 255))
                yield f"textures/ui/frontier/zone_spans/{axis}_{start}_{end}.png", canvas.png_bytes()


def build_map_ui(ui, frame, subtitle):
    province_color = [0.66, 0.51, 0.26]
    zone_color = [0.30, 0.65, 0.62]
    overlay_controls = ("provinceLines", "zoneLines")
    caption_colors = {"provinceLines": (0.93, 0.78, 0.49), "zoneLines": (0.55, 0.85, 0.81)}

    def c(name, value): return {name: value}
    def label(text, size, offset=(0, 0), color=(0.88, 0.91, 0.86), scale=0.6):
        return {"type": "label", "text": text, "size": size, "offset": list(offset),
                "anchor_from": "top_left", "anchor_to": "top_left", "layer": 8,
                "color": list(color), "font_scale_factor": scale}
    def image(size, offset, color):
        return {"type": "image", "texture": "textures/ui/frontier/solid", "size": size,
                "offset": offset, "anchor_from": "top_left", "anchor_to": "top_left", "color": color,
                "keep_ratio": False, "bilinear": False, "layer": 3}
    bindings = [{"binding_type": "collection_details", "binding_collection_name": "form_buttons"},
                {"binding_name": "#form_button_text", "binding_type": "collection", "binding_collection_name": "form_buttons"}]
    def scope(template, index, size, offset):
        return {"type": "stack_panel", "orientation": "vertical", "collection_name": "form_buttons",
                "size": size, "offset": offset, "anchor_from": "top_left", "anchor_to": "top_left",
                "controls": [c("record@jagsby_frontier." + template, {"collection_index": index})]}
    def sprite(texture, size, offset):
        return {"type": "image", "texture": "textures/ui/frontier/"+texture, "size": size,
                "offset": offset, "anchor_from": "top_left", "anchor_to": "top_left", "layer": 8,
                "keep_ratio": False, "bilinear": False}
    for key, width, alignment in [("x_tick", 40, "center"), ("z_tick", 28, "left")]:
        ui["jf_map_" + key] = {
            **label("#form_button_text", [width, 8], scale=0.45),
            "text_alignment": alignment, "bindings": copy.deepcopy(bindings)}

    pin = MAP_LAYOUT["pin"]
    marker = pin["marker"]
    flag_count = len(pin["columnBits"] + pin["rowBits"] + pin["edgeBits"] + pin["tooltipBits"])
    prefix = f"('%.{len(marker) + flag_count}s' * #form_button_text)"
    flags = f"({prefix} - '{marker}')"

    def view(expression, target):
        return {"binding_type": "view", "source_property_name": expression, "target_property_name": target}

    def bit(flag):
        return f"(not (({flags} - '{flag}') = {flags}))"

    def coordinate(flag_names):
        return "(" + " + ".join(f"({bit(flag)} * {CELL << index})"
                                for index, flag in enumerate(flag_names)) + ")"

    def anchored(element, x, y):
        element["use_anchored_offset"] = True
        element["property_bag"] = {"#anchored_offset_value_x": 0, "#anchored_offset_value_y": 0}
        element["bindings"].extend([view(x, "#anchored_offset_value_x"), view(y, "#anchored_offset_value_y")])
        return element

    left, right, top, bottom = map(bit, pin["edgeBits"])
    tooltip_left, tooltip_bottom = map(bit, pin["tooltipBits"])
    inset = (ART_SIZE - CELL) // 2
    art_x = f"(-{inset} + ({left} * {inset}) - ({right} * {inset}))"
    art_z = f"(-{inset} + ({top} * {inset}) - ({bottom} * {inset}))"
    tooltip_x = f"({art_x} + {ART_SIZE + TOOLTIP_GAP} - ({tooltip_left} * {ART_SIZE + TOOLTIP_GAP * 2 + TOOLTIP_WIDTH}))"

    texture_bindings = [
        {"binding_type": "collection", "binding_collection_name": "form_buttons",
         "binding_name": source, "binding_name_override": target}
        for source, target in (("#form_button_texture", "#texture"),
                               ("#form_button_texture_file_system", "#texture_file_system"))
    ]
    province_mode = "(not ((#form_text - '[JF:provinceView]') = #form_text))"
    for state, size, layer in (("idle", CELL, 8), ("hover", ART_SIZE, 20)):
        for province in (False, True):
            padding = CELL if province else 0
            canvas_size = size + padding
            offset = [(CELL - canvas_size) // 2] * 2 if province else [0, 0]
            key = f"jf_map_{'province' if province else 'point'}_{state}"
            art = sprite("province_pins/0_0" if province else "poi_markers/village",
                         [canvas_size, canvas_size], offset)
            art.update({"layer": layer, "bindings": [
                copy.deepcopy(bindings[0]), *copy.deepcopy(texture_bindings),
                {**view(province_mode if province else f"(not {province_mode})", "#visible"),
                 "source_control_name": "jf_map_boundary_state"},
            ]})
            if province:
                art.update({"uv": [0 if state == "idle" else 2 * CELL * 4, 0],
                            "uv_size": [canvas_size * 4, canvas_size * 4]})
            elif state == "hover":
                art["bindings"].append(copy.deepcopy(bindings[1]))
                anchored(art, art_x, art_z)
            ui[key] = art

    tooltip_texture = map_tooltip_texture().removeprefix("frontier/")
    for anchor, visible in (("top_left", f"(not {tooltip_bottom})"), ("bottom_left", tooltip_bottom)):
        ui[f"jf_map_pin_details_{anchor}"] = anchored({
            **sprite(tooltip_texture, [TOOLTIP_WIDTH, "100%cm + 10px"], [0, 0]),
            "anchor_from": anchor, "anchor_to": anchor,
            "layer": 100, "allow_clipping": False, "nineslice_size": 7,
            "bindings": [*copy.deepcopy(bindings), view(visible, "#visible")],
            "controls": [c("text", {
                **label("#text", [TOOLTIP_WIDTH - 12, "default"], (6, 5), scale=0.65),
                "font_type": "unicode", "localize": False,
                "bindings": [*copy.deepcopy(bindings), view(f"(#form_button_text - {prefix})", "#text")],
            })],
        }, tooltip_x, "0")

    # A zero-height native factory item lets every pin start at the map origin.
    # Its button has the original fixed hit area and relative hover anchors.
    pin_present = f"(('%.{len(marker)}s' * #form_button_text) = '{marker}')"
    ui["jf_map_pin"] = anchored({
        "type": "button", "size": [CELL, CELL], "offset": [0, 0],
        "anchor_from": "top_left", "anchor_to": "top_left", "allow_clipping": False,
        "focus_enabled": True, "hover_enabled": True, "button_mappings": [],
        "default_control": "idle", "hover_control": "info", "pressed_control": "info",
        "bindings": copy.deepcopy(bindings) + [view(pin_present, prop) for prop in ("#visible", "#enabled")],
        "controls": [
            c("idle", {
                "type": "panel", "size": [CELL, CELL], "anchor_from": "top_left", "anchor_to": "top_left",
                "allow_clipping": False, "controls": [
                    c("art@jagsby_frontier.jf_map_point_idle", {}),
                    c("province_art@jagsby_frontier.jf_map_province_idle", {}),
                ],
            }),
            c("info", {
                "type": "panel", "size": [CELL, CELL], "anchor_from": "top_left", "anchor_to": "top_left",
                "allow_clipping": False, "controls": [
                    c("art@jagsby_frontier.jf_map_point_hover", {}),
                    c("province_art@jagsby_frontier.jf_map_province_hover", {}),
                    c("upper@jagsby_frontier.jf_map_pin_details_top_left", {}),
                    c("lower@jagsby_frontier.jf_map_pin_details_bottom_left", {}),
                ],
            }),
        ],
    }, coordinate(pin["columnBits"]), coordinate(pin["rowBits"]))
    ui["jf_map_pin_slot"] = {
        "type": "panel", "size": [0, 0], "anchor_from": "top_left", "anchor_to": "top_left",
        "allow_clipping": False, "controls": [c("pin@jagsby_frontier.jf_map_pin", {})],
    }
    content=copy.deepcopy([item for item in frame if 'title' not in item])
    name = scope("jf_data_overview", MAP_LAYOUT["headerName"], [134, 12], [30, 34])
    name["clips_children"] = True
    content += [c("header_name", name), subtitle]
    content.append(c("jf_map_boundary_state", {
        "type": "panel", "size": [0, 0], "property_bag": {"#form_text": ""},
        "bindings": [{"binding_name": "#form_text", "binding_type": "none", "binding_condition": "always"}]}))
    content.append(c("z_axis", label("Z", [28, 8], (GRID_X + WIDTH + 2, GRID_Y - 20), scale=0.55)))
    grid=[c("border", image([WIDTH+2, HEIGHT+2], [-1, -1], [0.32, 0.34, 0.30])),
          c("black", image([WIDTH, HEIGHT], [0, 0], [0.025, 0.035, 0.03]))]
    for i, x in enumerate(X_TICKS):
        grid.append(c(f"x{i}", image([1, HEIGHT], [min(WIDTH - 1, x), 0], [0.10, 0.14, 0.11])))
        content.append(c(f"x_tick{i}", scope("jf_map_x_tick", MAP_LAYOUT["xTicks"][i], [40, 8],
                                             [GRID_X + x - 20, GRID_Y - 11])))
    for i, z in enumerate(Z_TICKS):
        grid.append(c(f"z{i}", image([WIDTH, 1], [0, min(HEIGHT - 1, z)], [0.10, 0.14, 0.11])))
        content.append(c(f"z_tick{i}", scope("jf_map_z_tick", MAP_LAYOUT["zTicks"][i], [28, 8],
                                             [GRID_X + WIDTH + 2, GRID_Y + z - 4])))
    def boundary_line(size, offset, color, layer, marker):
        boundary = image(size, offset, color)
        boundary["layer"] = layer
        boundary["bindings"] = [{
            "binding_type": "view", "source_control_name": "jf_map_boundary_state",
            "source_property_name": f"(not ((#form_text - '{marker}') = #form_text))",
            "target_property_name": "#visible",
        }]
        return boundary

    for axis, count in (("x", WIDTH), ("z", HEIGHT)):
        for pixel in range(count):
            size, offset = ([1, HEIGHT], [pixel, 0]) if axis == "x" else ([WIDTH, 1], [0, pixel])
            grid.append(c(f"province_{axis}{pixel}",
                          boundary_line(size, offset, province_color, 5, f"[JF:province:{axis}:{pixel}]")))
    for axis, length in (("x", HEIGHT), ("z", WIDTH)):
        size = [1, length] if axis == "x" else [length, 1]
        template = f"jf_map_zone_{axis}"
        edge = image(size, [0, 0], zone_color)
        edge.update({"layer": 4, "bindings": copy.deepcopy(bindings) + [
            {"binding_name": source, "binding_name_override": target, "binding_type": "collection",
             "binding_collection_name": "form_buttons"}
            for source, target in (("#form_button_texture", "#texture"),
                                   ("#form_button_texture_file_system", "#texture_file_system"))
        ] + [{"binding_type": "view", "source_property_name": "(#form_button_text = '[JF:zone]')",
              "target_property_name": "#visible"}]})
        ui[template] = edge
        across = WIDTH if axis == "x" else HEIGHT
        for line, index in enumerate(MAP_LAYOUT["zoneEdges"][axis]):
            perpendicular = min(line * CELL, across - 1)
            offset = [perpendicular, 0] if axis == "x" else [0, perpendicular]
            grid.append(c(f"zone_{axis}{line}", scope(template, index, size, offset)))
    grid.append(c("pins", {
        "type": "stack_panel", "orientation": "vertical", "size": [WIDTH, HEIGHT],
        "anchor_from": "top_left", "anchor_to": "top_left",
        "collection_name": "form_buttons",
        "factory": {"name": "buttons", "control_ids": {"button": "jagsby_frontier.jf_map_pin_slot"}},
        "bindings": [{"binding_name": "#form_button_contents", "binding_name_override": "#collection_length",
                      "binding_condition": "always_when_visible"}],
    }))
    content.append(c("grid", {"type":"panel","size":[WIDTH,HEIGHT],"offset":[GRID_X,GRID_Y],
        "anchor_from":"top_left","anchor_to":"top_left","clips_children":True,"controls":grid}))
    # One framed control panel, kept outside the drawing area.
    panel=[c("edge", image([76, 162], [0, 0], [0.30, 0.32, 0.28])),
           c("background", image([74, 160], [1, 1], [0.075, 0.09, 0.08])),
           c("heading", label("Controls", [64, 10], (6, 4), color=(0.86, 0.73, 0.44), scale=0.65))]
    controls=[("fit",62,16,7,17), ("zoomOut",29,16,7,36), ("zoomIn",29,16,40,36),
              ("north",28,14,24,56), ("west",28,14,7,73), ("east",28,14,40,73),
              ("south",28,14,24,90), ("dimension",62,16,7,109),
              ("refresh",62,14,7,128), ("back",62,14,7,145),
              ("nextPage",120,12,GRID_X,221),
              ("poiTravel",108,12,242,221),
              ("provinceLines",90,16,168,34), ("zoneLines",90,16,262,34)]
    for key,width,height,x,y in controls:
        template="jf_map_"+key
        states=[]
        for state in ['default','hover','pressed']:
            states.append(c(state,{"type":"panel","size":[width,height],"controls":[
                c('face', {**sprite(button_texture(width, height, state).removeprefix("frontier/"),
                                    [width, height], [0, 0]), "layer": 3}),
                c('caption',{**label('#form_button_text',[width-4,10],(2,3),
                    color=caption_colors.get(key, (0.88, 0.91, 0.86)),scale=0.6),
                    'text_alignment':'center','bindings':copy.deepcopy(bindings)})]}))
        button={"size":[width,height],"focus_enabled":True,"hover_enabled":True,
            "$pressed_button_name":"button.form_button_click","bindings":copy.deepcopy(bindings),
            "default_control":"default","hover_control":"hover","pressed_control":"pressed",
            "button_mappings":[{"from_button_id":"button.menu_select","to_button_id":"button.form_button_click","mapping_type":"pressed"},
                {"from_button_id":"button.menu_ok","to_button_id":"button.form_button_click","mapping_type":"focused"}],"controls":states}
        if key in ['zoomIn','zoomOut']:
            button['button_mappings'].append({'from_button_id':'button.menu_up' if key=='zoomIn' else 'button.menu_down',
                'to_button_id':'button.form_button_click','mapping_type':'global','scope':'view','input_mode_condition':'gamepad_and_not_gaze'})
        if key in ("nextPage", "poiTravel") or key in overlay_controls:
            button["bindings"].extend(
                {"binding_type": "view", "source_property_name": "(not (#form_button_text = ''))",
                 "target_property_name": prop} for prop in ("#visible", "#enabled"))
        ui[template+'@common.button']=button
        target = content if key in ("nextPage", "poiTravel") or key in overlay_controls else panel
        target.append(c(key,scope(template,MAP_LAYOUT[key],[width,height],[x,y])))
    content.append(c('controls',{'type':'panel','size':[76,162],'offset':[26,61],
        'anchor_from':'top_left','anchor_to':'top_left','controls':panel}))
    ui['jf_settlement_map']={"type":"panel","size":[380,240],"controls":content}
