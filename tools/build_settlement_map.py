"""Map geometry uses explicit rectangles; markers expose ordinary hover panels."""
import copy
from build_guard_entities import GUARD_COLORS
from build_ui_art import Canvas, button_texture, map_tooltip_texture

CELL = 6
COLUMNS, ROWS = 40, 25
WIDTH, HEIGHT = COLUMNS * CELL, ROWS * CELL
ART_SIZE = 16
ART_INSET = (ART_SIZE - CELL) // 2
TOOLTIP_WIDTH, TOOLTIP_GAP = 108, 4
TOOLTIP_MARGIN = 42
TOOLTIP_ORIGIN = [-TOOLTIP_WIDTH - TOOLTIP_GAP - ART_INSET, -TOOLTIP_MARGIN]
GRID_X, GRID_Y = 110, 68
X_TICKS = range(0, WIDTH + 1, 40)
Z_TICKS = range(0, HEIGHT + 1, 30)
MAP_LAYOUT = {"columns": COLUMNS, "rows": ROWS, "cells": COLUMNS * ROWS, "width": WIDTH, "height": HEIGHT}
MAP_LAYOUT.update({key: i for i, key in enumerate([
    "back", "fit", "zoomOut", "zoomIn", "west", "east", "north", "south", "dimension", "refresh",
    "nextPage", "provinceLines", "zoneLines"])})
MAP_LAYOUT["xTicks"] = list(range(MAP_LAYOUT["zoneLines"] + 1, MAP_LAYOUT["zoneLines"] + 1 + len(X_TICKS)))
MAP_LAYOUT["zTicks"] = list(range(MAP_LAYOUT["xTicks"][-1] + 1, MAP_LAYOUT["xTicks"][-1] + 1 + len(Z_TICKS)))
MAP_LAYOUT["headerName"] = MAP_LAYOUT["zTicks"][-1] + 1
MAP_LAYOUT["pinBase"] = MAP_LAYOUT["headerName"] + 1
MAP_LAYOUT["item"] = {
    "point": "[pin]", "province": "[prv]", "fill": "[own]", "tagLength": 5,
    "lines": {"province": {"x": "[pxl]", "z": "[pzl]"}, "zone": {"x": "[zxl]", "z": "[zzl]"}},
    "xBits": "ABCDEFGH", "zBits": "IJKLMNOP",
    "tooltipXBits": "UVWXYZab", "tooltipZBits": "cdefghj",
    "fillHeightBits": "cdefghjk",
    "cellSize": CELL, "artSize": ART_SIZE, "tooltipWidth": TOOLTIP_WIDTH, "tooltipGap": TOOLTIP_GAP,
    "tooltipOrigin": TOOLTIP_ORIGIN,
}


def province_fill_textures():
    for index, (_, rgb) in enumerate(GUARD_COLORS):
        color = rgb if index else (151, 164, 158)
        canvas = Canvas(2, 2, (*color, 86))
        yield f"textures/ui/frontier/province_fills/{index}.png", canvas.png_bytes()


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
    flag_count = len(item["xBits"] + item["zBits"] + item["tooltipXBits"] + item["tooltipZBits"])
    prefix = f"('%.{item['tagLength'] + flag_count}s' * #form_button_text)"
    fill_flag_count = flag_count - len(item["tooltipZBits"]) + len(item["fillHeightBits"])
    fill_prefix = f"('%.{item['tagLength'] + fill_flag_count}s' * #form_button_text)"
    tag = f"('%.{item['tagLength']}s' * #form_button_text)"

    def gate(expression, target="#visible"):
        return {"binding_type": "view", "source_property_name": expression, "target_property_name": target}

    def tag_is(value):
        return f"({tag} = '{value}')"

    def bit(flag, span):
        return f"(not (({span} - '{flag}') = {span}))"

    def spacer(name, pixels, axis, predicate):
        return c(name, {"type": "panel", "size": [pixels, 1] if axis == "x" else [1, pixels],
                        "bindings": [*bindings, gate(predicate)]})

    def spacers(bits, axis, span=prefix):
        return [spacer(f"space_{i}", 1 << i, axis, bit(flag, span)) for i, flag in enumerate(bits)]

    def position(x_steps, z_steps, child, offset=(0, 0)):
        # The native stacks add the widths and heights of visible spacers.
        frame = {"type": "stack_panel", "anchor_from": "top_left", "anchor_to": "top_left",
                 "allow_clipping": False, "size": [WIDTH + CELL, HEIGHT]}
        return {**frame, "offset": list(offset), "orientation": "vertical", "controls": [
            *z_steps, c("position_x", {**frame, "orientation": "horizontal", "controls": [*x_steps, child]}),
        ]}

    texture_bindings = [
        {"binding_type": "collection", "binding_collection_name": "form_buttons",
         "binding_name": source, "binding_name_override": target}
        for source, target in (("#form_button_texture", "#texture"),
                               ("#form_button_texture_file_system", "#texture_file_system"))
    ]
    point, province = (tag_is(item[k]) for k in ("point", "province"))
    def pin_sprite(texture, size, offset, layer, predicate):
        return {**sprite(texture, size, offset), "layer": layer,
                "bindings": [*bindings, *texture_bindings, gate(predicate)]}

    ui["jf_map_point_idle"] = pin_sprite("poi_markers/village", [CELL, CELL], [0, 0], 8, point)
    for state, size, layer in (("idle", CELL, 8), ("hover", ART_SIZE, 20)):
        padded = size + CELL
        art = pin_sprite("province_pins/0_0", [padded, padded], [(CELL - padded) // 2] * 2, layer, province)
        art.update({"uv": [0 if state == "idle" else 2 * CELL * 4, 0], "uv_size": [padded * 4, padded * 4]})
        ui["jf_map_province_" + state] = art

    hover_art = pin_sprite("poi_markers/village", [ART_SIZE, ART_SIZE], [0, 0], 20, point)
    hover_art.update({"anchor_from": "center", "anchor_to": "center"})
    tooltip_texture = map_tooltip_texture().removeprefix("frontier/")
    ui["jf_map_pin_details"] = {
        **sprite(tooltip_texture, [TOOLTIP_WIDTH, "100%cm + 10px"], [0, 0]),
        "layer": 100, "allow_clipping": False, "nineslice_size": 7,
        "anchor_from": "top_left", "anchor_to": "left_middle",
        "controls": [c("text", {
            **label("#text", [TOOLTIP_WIDTH - 12, "default"], (6, 5), scale=0.65),
            "font_type": "unicode", "localize": False,
            "bindings": [*bindings, gate(f"(#form_button_text - {prefix})", "#text")],
        })],
    }
    tooltip = position(spacers(item["tooltipXBits"], "x"), spacers(item["tooltipZBits"], "z"),
                       c("anchor", {"type": "panel", "size": [1, 1], "allow_clipping": False,
                                    "controls": [c("card@jagsby_frontier.jf_map_pin_details", {})]}),
                       TOOLTIP_ORIGIN)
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
                c("hover_art", hover_art), c("province_art@jagsby_frontier.jf_map_province_hover", {}),
                c("tooltip", tooltip),
            ]}),
        ],
    }
    line_controls = []
    for axis, size in (("x", [1, HEIGHT]), ("z", [WIDTH, 1])):
        for name, color, layer, textures in (
            ("province", province_color, 7, []), ("zone", zone_color, 6, texture_bindings),
        ):
            line = image(size, [0, 0], color)
            line.update({"layer": layer, "allow_clipping": False,
                         "bindings": [*bindings, *textures, gate(tag_is(item["lines"][name][axis]))]})
            line_controls.append(c(name + "_" + axis, line))

    fill = tag_is(item["fill"])
    shade = pin_sprite("province_fills/0", ["100%sm", "100%sm"], [0, 0], 4, fill)
    ui["jf_map_province_fill"] = {
        "type": "panel", "size": [CELL, CELL], "allow_clipping": False,
        "anchor_from": "top_left", "anchor_to": "top_left",
        "bindings": [*bindings, gate(fill)],
        "controls": [
            # The two rulers set the width and height of the single tinted image.
            c("width", {"type": "stack_panel", "orientation": "horizontal", "size": ["100%c", 1],
                "anchor_from": "top_left", "anchor_to": "top_left", "allow_clipping": False,
                "controls": [c("minimum", {"type": "panel", "size": [1, 1]}),
                             *spacers(item["tooltipXBits"], "x", fill_prefix)]}),
            c("height", {"type": "stack_panel", "orientation": "vertical", "size": [1, "100%c"],
                "anchor_from": "top_left", "anchor_to": "top_left", "allow_clipping": False,
                "controls": [c("minimum", {"type": "panel", "size": [1, 1]}),
                             *spacers(item["fillHeightBits"], "z", fill_prefix)]}),
            c("shade", {**shade, "allow_clipping": False}),
        ],
    }

    # Zero-height factory items place their controls at the same map origin.
    ui["jf_map_item_slot"] = {
        "type": "panel", "size": [0, 0], "anchor_from": "top_left", "anchor_to": "top_left",
        "allow_clipping": False,
        "bindings": [*bindings, gate("(" + " or ".join([
            point, province, fill, *(tag_is(value) for group in item["lines"].values() for value in group.values()),
        ]) + ")")],
        "controls": [c("position_z", position(spacers(item["xBits"], "x"), spacers(item["zBits"], "z"),
                      c("art", {"type": "panel", "size": [CELL, CELL],
                               "anchor_from": "top_left", "anchor_to": "top_left",
                               "allow_clipping": False, "controls": [*line_controls,
                                   c("fill@jagsby_frontier.jf_map_province_fill", {}),
                                   c("pin@jagsby_frontier.jf_map_pin", {})]})))],
    }
    content=copy.deepcopy([item for item in frame if 'title' not in item])
    name = scope("jf_data_overview", MAP_LAYOUT["headerName"], [134, 12], [30, 34])
    name["clips_children"] = True
    content += [c("header_name", name), subtitle]
    content.append(c("z_axis", label("Z", [28, 8], (GRID_X + WIDTH + 2, GRID_Y - 20), scale=0.55)))
    grid=[c("border", {**image([WIDTH+2, HEIGHT+2], [-1, -1], [0.32, 0.34, 0.30]), "layer": 2}),
          c("black", image([WIDTH, HEIGHT], [0, 0], [0.025, 0.035, 0.03]))]
    for i, x in enumerate(X_TICKS):
        grid.append(c(f"x{i}", {**image([1, HEIGHT], [min(WIDTH - 1, x), 0], [0.10, 0.14, 0.11]), "layer": 5}))
        content.append(c(f"x_tick{i}", scope("jf_map_x_tick", MAP_LAYOUT["xTicks"][i], [40, 8],
                                             [GRID_X + x - 20, GRID_Y - 11])))
    for i, z in enumerate(Z_TICKS):
        grid.append(c(f"z{i}", {**image([WIDTH, 1], [0, min(HEIGHT - 1, z)], [0.10, 0.14, 0.11]), "layer": 5}))
        content.append(c(f"z_tick{i}", scope("jf_map_z_tick", MAP_LAYOUT["zTicks"][i], [28, 8],
                                             [GRID_X + WIDTH + 2, GRID_Y + z - 4])))
    grid.append(c("items", {
        "type": "stack_panel", "orientation": "vertical", "size": [WIDTH, HEIGHT],
        "anchor_from": "top_left", "anchor_to": "top_left",
        "collection_name": "form_buttons",
        "property_bag": {"#collection_length": 0},
        "factory": {"name": "buttons", "control_ids": {"button": "jagsby_frontier.jf_map_item_slot"}},
        "bindings": [{"binding_name": "#form_button_contents", "binding_name_override": "#collection_length"}],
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
        if key == "nextPage" or key in overlay_controls:
            button["bindings"].extend(
                {"binding_type": "view", "source_property_name": "(not (#form_button_text = ''))",
                 "target_property_name": prop} for prop in ("#visible", "#enabled"))
        ui[template+'@common.button']=button
        target = content if key == "nextPage" or key in overlay_controls else panel
        target.append(c(key,scope(template,MAP_LAYOUT[key],[width,height],[x,y])))
    content.append(c('controls',{'type':'panel','size':[76,162],'offset':[26,61],
        'anchor_from':'top_left','anchor_to':'top_left','controls':panel}))
    ui['jf_settlement_map']={"type":"panel","size":[380,240],"controls":content}
