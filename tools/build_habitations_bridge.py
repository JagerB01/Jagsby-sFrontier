"""Build the optional Frontier discovery bridge from Habitations 1.0.5."""

import argparse
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
import struct
from zipfile import ZipFile
import zlib

from addon import ROOT, archive

BP = "Jagsbys-Habitations-BP/"
RP = "Jagsbys-Habitations-RP/"
VERSION = [1, 0, 6]
MARKER = "rev:frontier_landmark"
KIND_STATE = "rev:landmark_kind"

# Each entry changes a top-level pool, or in the castle's case its first
# full-size piece. Shared watchposts in camps stay on their original pool.
LANDMARKS = [
    ("illager_hamlet", "village/cobbled_hamlet/town_centers", "villages_plus/hamlets/cob_ham_start", (4, 4, 4)),
    ("illager_camp", "illager_structures/illager_camp_town_center", "villages_plus/illager_structures/ic-tc-1", (9, 3, 9)),
    ("illager_camp", "illager_structures/illager_small_camp", "villages_plus/illager_structures/illager_small_camp", (10, 9, 10)),
    ("illager_camp", "illager_structures/wild_camp_start", "villages_plus/illager_structures/ill_enc_lay_03", (32, 9, 32)),
    ("illager_outpost", "illager_structures/illager_watchpost", "villages_plus/illager_structures/illager_watch_hut", (3, 2, 3)),
    ("illager_outpost", "illager_structures/illager_watchtower", "villages_plus/illager_structures/illager_watch_tower", (5, 2, 6)),
    ("illager_stronghold", "illager_structures/illager_fortress_start", "villages_plus/illager_structures/illager_fortress", (21, 3, 21)),
    ("illager_stronghold", "illager_structures/illager_castle_start", "villages_plus/illager_structures/illager_castle_1", (25, 2, 32)),
    ("illager_mine", "illager_structures/illager_mine_start", "villages_plus/illager_structures/ill_min_start", (8, 113, 7)),
]


def nbt_string(value):
    encoded = value.encode()
    return struct.pack("<H", len(encoded)) + encoded


def nbt_field(kind, name):
    return bytes([kind]) + nbt_string(name)


def named_payload(raw, kind, name):
    field = nbt_field(kind, name)
    return raw.index(field) + len(field)


def read_string(stream):
    length, = struct.unpack("<H", stream.read(2))
    return stream.read(length).decode()


def read_palette_value(stream, tag):
    numeric = {1: "b", 2: "h", 3: "i", 4: "q", 5: "f", 6: "d"}
    if tag in numeric:
        code = "<" + numeric[tag]
        return struct.unpack(code, stream.read(struct.calcsize(code)))[0]
    if tag == 8:
        return read_string(stream)
    if tag == 10:
        fields = {}
        while (kind := stream.read(1)[0]):
            name = read_string(stream)
            fields[name] = read_palette_value(stream, kind)
        return fields
    raise ValueError(f"Unexpected block palette NBT tag {tag}")


def place_marker(template, position, kind):
    size_at = named_payload(template, 9, "size")
    sx, sy, sz = struct.unpack_from("<iii", template, size_at + 5)
    x, y, z = position
    if not (0 <= x < sx and 0 <= y < sy and 0 <= z < sz):
        raise ValueError(f"Marker position {position} is outside the structure")
    index = (x * sy + y) * sz + z

    compressed = nbt_field(7, "structure") in template[:100]
    if compressed:
        length_at = named_payload(template, 7, "structure")
        length, = struct.unpack_from("<I", template, length_at)
        end = length_at + 4 + length
        raw = bytearray(zlib.decompress(template[length_at + 4:end]))
    else:
        raw = bytearray(template)

    indices_at = named_payload(raw, 9, "block_indices")
    list_type, layers = struct.unpack_from("<BI", raw, indices_at)
    if list_type not in (9, 11) or not 1 <= layers <= 2:
        raise ValueError("Unexpected structure block index format")
    layer_start = indices_at + 5
    primary_index_at = None
    for layer in range(layers):
        if list_type == 9:
            if raw[layer_start] != 3:
                raise ValueError("Expected integer block indices")
            layer_start += 1
        count, = struct.unpack_from("<I", raw, layer_start)
        if count != sx * sy * sz:
            raise ValueError("Unexpected structure block index count")
        coordinate_at = layer_start + 4 + index * 4
        block_index, = struct.unpack_from("<i", raw, coordinate_at)
        if layer == 0:
            primary_index_at, original_index = coordinate_at, block_index
        elif block_index != -1:
            raise ValueError(f"Marker position {position} has a secondary block")
        layer_start += 4 + count * 4

    palette_at = named_payload(raw, 9, "block_palette")
    element_type, palette_count = struct.unpack_from("<BI", raw, palette_at)
    if element_type != 10:
        raise ValueError("Expected compounds in the structure block palette")
    stream = BytesIO(raw)
    stream.seek(palette_at + 5)
    palette = [read_palette_value(stream, 10) for _ in range(palette_count)]
    if original_index >= 0 and palette[original_index]["name"] not in {"minecraft:air", "minecraft:structure_void"}:
        raise ValueError(f"Marker position {position} would overwrite {palette[original_index]['name']}")

    metadata_at = named_payload(raw, 10, "block_position_data")
    tick_entry = nbt_field(10, str(index))
    if tick_entry in raw[metadata_at:]:
        raise ValueError(f"Marker position {position} already has metadata")
    # Use the same scheduled tick data Habitations uses for generated spawners.
    tick_entry += nbt_field(9, "tick_queue_data") + struct.pack("<BI", 10, 1)
    tick_entry += nbt_field(3, "tick_delay") + struct.pack("<i", 60) + b"\0\0"
    new_entry = nbt_field(8, "name") + nbt_string(MARKER)
    new_entry += nbt_field(10, "states") + nbt_field(8, KIND_STATE) + nbt_string(kind) + b"\0"
    new_entry += nbt_field(3, "version") + struct.pack("<i", palette[0]["version"]) + b"\0"

    struct.pack_into("<i", raw, primary_index_at, palette_count)
    struct.pack_into("<I", raw, palette_at + 1, palette_count + 1)
    raw[metadata_at:metadata_at] = tick_entry
    raw[stream.tell():stream.tell()] = new_entry
    if compressed:
        packed = zlib.compress(raw, level=9)
        return template[:length_at] + struct.pack("<I", len(packed)) + packed + template[end:]
    return bytes(raw)


def add_bridge(entries):
    def load(path):
        return json.loads(entries[path].decode("utf-8-sig"))

    def save(path, value):
        entries[path] = (json.dumps(value, indent=2, ensure_ascii=False) + "\n").encode()

    manifests = {root: load(root + "manifest.json") for root in (BP, RP)}
    if any(manifest["header"]["version"] != [1, 0, 5] for manifest in manifests.values()):
        raise ValueError("This builder expects the supplied Habitations 1.0.5 archive.")
    pack_ids = {manifest["header"]["uuid"] for manifest in manifests.values()}
    if pack_ids != {"5c3c174b-b3a8-571c-8466-c5b42313b04a", "16ce4231-7b93-5484-b508-92e660ae5222"}:
        raise ValueError("The source archive is not Jagsby's Habitations.")
    for root, manifest in manifests.items():
        header = manifest["header"]
        header["version"] = VERSION
        header["name"] = header["name"].replace("1.0.5", "1.0.6")
        for module in manifest["modules"]:
            module["version"] = VERSION
        for dependency in manifest.get("dependencies", []):
            if dependency.get("uuid") in pack_ids:
                dependency["version"] = VERSION
        save(root + "manifest.json", manifest)

    for kind, pool_path, structure, position in LANDMARKS:
        pool_file = BP + f"worldgen/template_pools/{pool_path}.json"
        pool = load(pool_file)
        pool_data = pool["minecraft:template_pool"]
        element, = (item["element"] for item in pool_data["elements"] if item["element"].get("location") == structure)
        marked_structure = structure + "_frontier"
        base = BP + f"structures/{structure}.mcstructure"
        entries[BP + f"structures/{marked_structure}.mcstructure"] = place_marker(entries[base], position, kind)
        element["location"] = marked_structure
        if kind == "illager_hamlet":
            # Peaceful Cobbled Hamlets use the original plaza and start pool.
            old_pool = pool_data["description"]["identifier"]
            new_pool = "rev:frontier_illager_hamlet_start"
            pool_data["description"]["identifier"] = new_pool
            pool_file = BP + "worldgen/template_pools/frontier_illager_hamlet_start.json"
            hamlet_file = BP + "worldgen/structures/illager_hamlet.json"
            hamlet = load(hamlet_file)
            if hamlet["minecraft:jigsaw"]["start_pool"] != old_pool:
                raise ValueError("Illager Hamlet no longer shares the Cobbled Hamlet start pool")
            hamlet["minecraft:jigsaw"]["start_pool"] = new_pool
            save(hamlet_file, hamlet)
        save(pool_file, pool)

    source_block = load(BP + "blocks/villages_plus/vindicator_miner_spawner.json")
    marker = deepcopy(source_block)
    marker["minecraft:block"]["description"] = {
        "identifier": MARKER,
        "menu_category": {"category": "none", "is_hidden_in_commands": True},
        "states": {KIND_STATE: sorted({kind for kind, *_ in LANDMARKS})},
    }
    components = marker["minecraft:block"]["components"]
    del components["rev:village_vindicator_miner_spawner"]
    components.update({
        "rev:report_frontier_landmark": {},
        "minecraft:display_name": "Frontier Landmark Marker",
        "minecraft:tick": {"interval_range": [80, 120], "looping": True},
        "minecraft:light_dampening": 0,
        "minecraft:collision_box": False,
        "minecraft:selection_box": False,
    })
    save(BP + "blocks/frontier_landmark.json", marker)

    entries[BP + "scripts/frontier_landmarks.js"] = (ROOT / "tools/habitations/frontier-landmarks.mjs").read_bytes()
    entry = BP + "scripts/main.js"
    entries[entry] = b'import "./frontier_landmarks.js";\n' + entries[entry].decode("utf-8-sig").encode()
    return entries


def build(source, destination):
    with ZipFile(source) as addon:
        entries = {name: addon.read(name) for name in addon.namelist() if not name.endswith("/")}
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(archive(add_bridge(entries).items()))
    print(f"Built {destination}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / "dist/Jagsbys_Habitations_1.0.6.mcaddon")
    args = parser.parse_args()
    build(args.source, args.output)
