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
MAP_LAYOUT["item"] = {
    "point": "[pin]", "province": "[prv]", "tagLength": 5,
    "lines": {"province": {"x": "[pxl]", "z": "[pzl]"}, "zone": {"x": "[zxl]", "z": "[zzl]"}},
    "xBits": "ABCDEFGH", "zBits": "IJKLMNOP", "edgeBits": "QRST", "tooltipBits": "UV",
    "cellSize": CELL, "artSize": ART_SIZE, "tooltipWidth": TOOLTIP_WIDTH, "tooltipGap": TOOLTIP_GAP,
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

    item = MAP_LAYOUT["item"]
    flag_count = len(item["xBits"] + item["zBits"] + item["edgeBits"] + item["tooltipBits"])
    prefix = f"('%.{item['tagLength'] + flag_count}s' * #form_button_text)"
    tag = f"('%.{item['tagLength']}s' * #form_button_text)"

    def gate(expression, target="#visible"):
        return {"binding_type": "view", "source_property_name": expression, "target_property_name": target}

    def tag_is(value):
        return f"({tag} = '{value}')"

    def bit(flag):
        return f"(not (({prefix} - '{flag}') = {prefix}))"

    def group(*predicates):
        return "(" + " and ".join(predicates) + ")"

    texture_bindings = [
        {"binding_type": "collection", "binding_collection_name": "form_buttons",
         "binding_name": source, "binding_name_override": target}
        for source, target in (("#form_button_texture", "#texture"),
                               ("#form_button_texture_file_system", "#texture_file_system"))
    ]
    point, province = (tag_is(item[k]) for k in ("point", "province"))
    left, right, top, bottom = map(bit, item["edgeBits"])
    tooltip_left, tooltip_bottom = map(bit, item["tooltipBits"])
    inset = (ART_SIZE - CELL) // 2

    def pin_sprite(texture, size, offset, layer, predicate):
        return {**sprite(texture, size, offset), "layer": layer,
                "bindings": [*bindings, *texture_bindings, gate(predicate)]}

    ui["jf_map_point_idle"] = pin_sprite("poi_markers/village", [CELL, CELL], [0, 0], 8, point)
    for state, size, layer in (("idle", CELL, 8), ("hover", ART_SIZE, 20)):
        padded = size + CELL
        art = pin_sprite("province_pins/0_0", [padded, padded], [(CELL - padded) // 2] * 2, layer, province)
        art.update({"uv": [0 if state == "idle" else 2 * CELL * 4, 0], "uv_size": [padded * 4, padded * 4]})
        ui["jf_map_province_" + state] = art

    # Clip the enlarged landmark art to the same in-bounds coordinates as the
    # previous map. The nine combinations use literal offsets.
    x_clamps = [(0, left), (-inset, f"(not ({left} or {right}))"), (-2 * inset, right)]
    z_clamps = [(0, top), (-inset, f"(not ({top} or {bottom}))"), (-2 * inset, bottom)]
    hover_art = [
        c(f"art_{x}_{z}", pin_sprite("poi_markers/village", [ART_SIZE, ART_SIZE], [dx, dz], 20,
                                    group(point, x_visible, z_visible)))
        for x, (dx, x_visible) in enumerate(x_clamps)
        for z, (dz, z_visible) in enumerate(z_clamps)
    ]
    tooltip_texture = map_tooltip_texture().removeprefix("frontier/")
    ui["jf_map_pin_details"] = {
        **sprite(tooltip_texture, [TOOLTIP_WIDTH, "100%cm + 10px"], [0, 0]),
        "layer": 100, "allow_clipping": False, "nineslice_size": 7,
        "controls": [c("text", {
            **label("#text", [TOOLTIP_WIDTH - 12, "default"], (6, 5), scale=0.65),
            "font_type": "unicode", "localize": False,
            "bindings": [*bindings, gate(f"(#form_button_text - {prefix})", "#text")],
        })],
    }
    tooltip_variants = []
    for anchor, vertical in (("top_left", f"(not {tooltip_bottom})"), ("bottom_left", tooltip_bottom)):
        for dx, edge, on_left in (
            (0, left, False), (-inset, f"(not {left})", False),
            (-inset, f"(not {right})", True), (-2 * inset, right, True),
        ):
            offset = dx - TOOLTIP_WIDTH - TOOLTIP_GAP if on_left else dx + ART_SIZE + TOOLTIP_GAP
            side = tooltip_left if on_left else f"(not {tooltip_left})"
            tooltip_variants.append(c(f"tooltip_{len(tooltip_variants)}@jagsby_frontier.jf_map_pin_details", {
                "offset": [offset, 0], "anchor_from": anchor, "anchor_to": anchor,
                "bindings": [*bindings, gate(group(vertical, edge, side))],
            }))
    pin_present = f"({point} or {province})"
    ui["jf_map_pin"] = {
        "type": "button", "size": [CELL, CELL], "allow_clipping": False,
        "anchor_from": "top_left", "anchor_to": "top_left",
        "focus_enabled": True, "hover_enabled": True, "button_mappings": [],
        "default_control": "idle", "hover_control": "info", "pressed_control": "info",
        "bindings": [*bindings, gate(pin_present), gate(pin_present, "#enabled")],
        "controls": [
            c("idle", {"type": "panel", "size": [CELL, CELL], "allow_clipping": False, "controls": [
                c("art@jagsby_frontier.jf_map_point_idle", {}),
                c("province_art@jagsby_frontier.jf_map_province_idle", {}),
            ]}),
            c("info", {"type": "panel", "size": [CELL, CELL], "allow_clipping": False, "controls": [
                *hover_art, c("province_art@jagsby_frontier.jf_map_province_hover", {}), *tooltip_variants,
            ]}),
        ],
    }
    line_controls = []
    for axis, size in (("x", [1, HEIGHT]), ("z", [WIDTH, 1])):
        for name, color, layer, textures in (
            ("province", province_color, 5, []), ("zone", zone_color, 4, texture_bindings),
        ):
            line = image(size, [0, 0], color)
            line.update({"layer": layer, "allow_clipping": False,
                         "bindings": [*bindings, *textures, gate(tag_is(item["lines"][name][axis]))]})
            line_controls.append(c(name + "_" + axis, line))

    # Place each occupied item in two plain stacks. Visible spacers add exact
    # pixel widths/heights; the outer zero-height factory item shares the origin.
    def spacers(bits, axis):
        return [c(f"space_{i}", {"type": "panel", "size": [1 << i, 1] if axis == "x" else [1, 1 << i],
                                "bindings": [*bindings, gate(bit(flag))]})
                for i, flag in enumerate(bits)]

    ui["jf_map_item_slot"] = {
        "type": "panel", "size": [0, 0], "anchor_from": "top_left", "anchor_to": "top_left",
        "allow_clipping": False,
        "bindings": [*bindings, gate("(" + " or ".join([
            point, province, *(tag_is(value) for group in item["lines"].values() for value in group.values()),
        ]) + ")")],
        "controls": [c("position_z", {
            "type": "stack_panel", "orientation": "vertical", "size": [WIDTH, HEIGHT],
            "anchor_from": "top_left", "anchor_to": "top_left", "allow_clipping": False,
            "controls": [*spacers(item["zBits"], "z"), c("position_x", {
                "type": "stack_panel", "orientation": "horizontal", "size": [WIDTH + CELL, HEIGHT],
                "anchor_from": "top_left", "anchor_to": "top_left", "allow_clipping": False,
                "controls": [*spacers(item["xBits"], "x"), c("art", {
                    "type": "panel", "size": [CELL, CELL], "anchor_from": "top_left", "anchor_to": "top_left",
                    "allow_clipping": False, "controls": [
                        *line_controls, c("pin@jagsby_frontier.jf_map_pin", {}),
                    ],
                })],
            })],
        })],
    }
    content=copy.deepcopy([item for item in frame if 'title' not in item])
    name = scope("jf_data_overview", MAP_LAYOUT["headerName"], [134, 12], [30, 34])
    name["clips_children"] = True
    content += [c("header_name", name), subtitle]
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
    grid.append(c("items", {
        "type": "stack_panel", "orientation": "vertical", "size": [WIDTH, HEIGHT],
        "anchor_from": "top_left", "anchor_to": "top_left",
        "collection_name": "form_buttons",
        "factory": {"name": "buttons", "control_ids": {"button": "jagsby_frontier.jf_map_item_slot"}},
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
