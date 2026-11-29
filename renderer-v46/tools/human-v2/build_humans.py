#!/usr/bin/env python3
"""Build the experimental Human V2 library from MPFB's CC0 core assets.

Run with Blender, for example:
  blender -b --python tools/human-v2/build_humans.py -- \
    --mpfb /path/to/mpfb2/src/mpfb/data --output web/human-v2-assets

No MPFB/GPL Python code is imported or copied. This script reads only the CC0
mesh, target, rig, weight and vertex-group data shipped with MPFB.
"""

import argparse
import gzip
import json
import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
RECIPES = json.loads((Path(__file__).parent / "identities.json").read_text())["identities"]
KEEP_GROUPS = ("body", "helper-l-eye", "helper-r-eye", "helper-lower-teeth", "helper-upper-teeth", "helper-tongue")


def arguments():
    raw = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--mpfb", required=True, type=Path)
    parser.add_argument("--output", default=ROOT / "web/human-v2-assets", type=Path)
    parser.add_argument("--only", default="", help="Comma-separated identity ids")
    parser.add_argument("--lod1-ratio", default=0.46, type=float)
    return parser.parse_args(raw)


def intervals(groups, names):
    result = set()
    for name in names:
        for first, last in groups[name]:
            result.update(range(first, last + 1))
    return result


def read_obj(path):
    vertices, uvs, faces = [], [], []
    for line in path.read_text().splitlines():
        if line.startswith("v "):
            vertices.append(tuple(map(float, line.split()[1:4])))
        elif line.startswith("vt "):
            uvs.append(tuple(map(float, line.split()[1:3])))
        elif line.startswith("f "):
            face = []
            for token in line.split()[1:]:
                bits = token.split("/")
                face.append((int(bits[0]) - 1, int(bits[1]) - 1 if len(bits) > 1 and bits[1] else -1))
            faces.append(face)
    return vertices, uvs, faces


def read_target(path):
    values = {}
    if not path.exists():
        raise FileNotFoundError(path)
    with gzip.open(path, "rt") as stream:
        for line in stream:
            bits = line.split()
            if len(bits) == 4:
                values[int(bits[0])] = tuple(map(float, bits[1:4]))
    return values


def add_target(vertices, target, factor=1.0):
    for index, delta in target.items():
        x, y, z = vertices[index]
        vertices[index] = (x + delta[0] * factor, y + delta[1] * factor, z + delta[2] * factor)


def target_path(data, name):
    return data / "targets" / (name + ".target.gz")


def macro_targets(recipe):
    muscle = recipe["muscle"].replace("average", "averagemuscle")
    weight = recipe["weight"].replace("average", "averageweight")
    return [
        (f"macrodetails/{recipe['macro']}-{recipe['gender']}-{recipe['age']}", 1.0),
        (f"macrodetails/universal-{recipe['gender']}-{recipe['age']}-{muscle}-{weight}", 1.0),
        (f"macrodetails/height/{recipe['gender']}-{recipe['age']}-{muscle}-{weight}-{recipe['height']}", recipe["heightAmount"]),
    ]


def transformed(co):
    # MakeHuman: X left/right, Y vertical, Z depth. Blender: X, Y depth, Z vertical.
    return Vector((co[0] * 0.1, -co[2] * 0.1, co[1] * 0.1))


def material(name, color, roughness=0.75, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def make_mesh(recipe, data, base_vertices, source_uvs, source_faces, groups):
    vertices = list(base_vertices)
    for name, amount in macro_targets(recipe):
        add_target(vertices, read_target(target_path(data, name)), amount)
    for name, amount in recipe["modifiers"].items():
        add_target(vertices, read_target(target_path(data, name)), amount)

    keep = intervals(groups, KEEP_GROUPS)
    original = sorted(keep)
    remap = {old: new for new, old in enumerate(original)}
    faces, face_uvs, originals = [], [], []
    for face in source_faces:
        if all(vertex in keep for vertex, _ in face):
            faces.append([remap[vertex] for vertex, _ in face])
            face_uvs.append([uv for _, uv in face])
            originals.append([vertex for vertex, _ in face])

    mesh = bpy.data.meshes.new("HumanV2Mesh")
    mesh.from_pydata([transformed(vertices[i]) for i in original], [], faces)
    mesh.update()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new("HumanV2Body", mesh)
    bpy.context.collection.objects.link(obj)

    uv_layer = mesh.uv_layers.new(name="UVMap")
    for polygon, uv_ids in zip(mesh.polygons, face_uvs):
        for loop_index, uv_id in zip(polygon.loop_indices, uv_ids):
            if uv_id >= 0:
                uv_layer.data[loop_index].uv = source_uvs[uv_id]

    skin_tones = {"caucasian": (0.56, 0.31, 0.20), "asian": (0.50, 0.27, 0.15), "african": (0.19, 0.075, 0.035)}
    wardrobe = {
        "male": ((0.055, 0.12, 0.20), (0.075, 0.085, 0.10)),
        "female": ((0.18, 0.055, 0.09), (0.07, 0.08, 0.12)),
    }
    for mat in (
        material("mh_skin", skin_tones[recipe["macro"]], 0.82),
        material("mh_eyes", (0.72, 0.74, 0.70), 0.3),
        material("mh_mouth", (0.30, 0.055, 0.045), 0.7),
        material("human_v2_shirt", wardrobe[recipe["gender"]][0], 0.9),
        material("human_v2_trousers", wardrobe[recipe["gender"]][1], 0.94),
    ):
        obj.data.materials.append(mat)

    eye_set = intervals(groups, ("helper-l-eye", "helper-r-eye"))
    mouth_set = intervals(groups, ("helper-lower-teeth", "helper-upper-teeth", "helper-tongue"))
    body_end = groups["body"][0][1]
    for polygon, original_face in zip(mesh.polygons, originals):
        values = [vertices[i] for i in original_face]
        height = sum(v[1] for v in values) / len(values)
        width = sum(abs(v[0]) for v in values) / len(values)
        if all(i in eye_set for i in original_face):
            polygon.material_index = 1
        elif all(i in mouth_set for i in original_face):
            polygon.material_index = 2
        elif all(i <= body_end for i in original_face) and 0.7 < height < 5.45 and width < 3.2:
            polygon.material_index = 3
        elif all(i <= body_end for i in original_face) and -4.8 < height <= 1.05 and width < 2.15:
            polygon.material_index = 4

    # Basis plus expression keys. The identity targets are baked into the basis.
    obj.shape_key_add(name="Basis")
    expression_specs = (
        ("jawOpen", "mouth-open", None),
        ("eyeBlinkLeft", "eye-left-closure", None),
        ("eyeBlinkRight", "eye-right-closure", None),
        ("browInnerUp", "eyebrows-left-inner-up", "eyebrows-right-inner-up"),
        ("mouthSmileLeft", "mouth-corner-puller", "left"),
        ("mouthSmileRight", "mouth-corner-puller", "right"),
        ("mouthPucker", "mouth-pursing", None),
    )
    expression_root = f"expression/units/{recipe['macro']}"
    for key_name, first, second in expression_specs:
        key = obj.shape_key_add(name=key_name)
        deltas = read_target(target_path(data, f"{expression_root}/{first}"))
        if second and second not in ("left", "right"):
            extra = read_target(target_path(data, f"{expression_root}/{second}"))
            deltas = {i: tuple(a + b for a, b in zip(deltas.get(i, (0, 0, 0)), extra.get(i, (0, 0, 0)))) for i in set(deltas) | set(extra)}
        for local, source in enumerate(original):
            delta = deltas.get(source)
            if not delta or (second == "left" and vertices[source][0] < 0) or (second == "right" and vertices[source][0] > 0):
                continue
            key.data[local].co += transformed(delta)

    return obj, vertices, remap


def cube_center(groups, name, vertices):
    points = [vertices[i] for first, last in groups[name] for i in range(first, last + 1)]
    return tuple(sum(p[axis] for p in points) / len(points) for axis in range(3))


def point(spec, groups, vertices):
    if spec["strategy"] == "CUBE":
        return transformed(cube_center(groups, spec["cube_name"], vertices))
    ids = spec.get("vertex_indices", [])
    if spec["strategy"] == "MEAN" and ids:
        return transformed(tuple(sum(vertices[i][axis] for i in ids) / len(ids) for axis in range(3)))
    return transformed(spec["default_position"])


def make_armature(data, vertices, groups, obj, remap):
    rig = json.loads((data / "rigs/standard/rig.game_engine.json").read_text())
    weights = json.loads((data / "rigs/standard/weights.game_engine.json").read_text())["weights"]
    armature = bpy.data.armatures.new("HumanV2Rig")
    arm_obj = bpy.data.objects.new("HumanV2Rig", armature)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, definition in rig.items():
        bone = armature.edit_bones.new(name)
        bone.head = point(definition["head"], groups, vertices)
        bone.tail = point(definition["tail"], groups, vertices)
        if (bone.tail - bone.head).length < 0.001:
            bone.tail.z += 0.01
    for name, definition in rig.items():
        if definition["parent"]:
            armature.edit_bones[name].parent = armature.edit_bones.get(definition["parent"])
            armature.edit_bones[name].use_connect = bool(definition.get("use_connect", False))
    bpy.ops.object.mode_set(mode="OBJECT")

    for bone, values in weights.items():
        group = obj.vertex_groups.new(name=bone)
        for source, weight in values:
            local = remap.get(source)
            if local is not None and weight > 0:
                group.add([local], weight, "REPLACE")
    modifier = obj.modifiers.new("HumanV2Armature", "ARMATURE")
    modifier.object = arm_obj
    obj.parent = arm_obj

    # A deterministic two-second breathing/weight-shift clip keeps the asset
    # immediately compatible with the existing animation validation.
    action = bpy.data.actions.new("Idle")
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = action
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    for frame, phase in ((1, 0.0), (31, 1.0), (61, 0.0)):
        for name, amplitude in (("spine_02", 0.012), ("neck_01", -0.007), ("upperarm_l", 0.005), ("upperarm_r", -0.005)):
            bone = arm_obj.pose.bones.get(name)
            if bone:
                bone.rotation_mode = "XYZ"
                bone.rotation_euler[1] = amplitude * phase
                bone.keyframe_insert("rotation_euler", frame=frame)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = 61
    bpy.context.scene.render.fps = 30
    return arm_obj


def export(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=True,
        export_animations=True, export_morph=True, export_skins=True,
        export_yup=True, export_apply=False,
    )


def clear_scene():
    bpy.ops.object.mode_set(mode="OBJECT") if bpy.context.object and bpy.context.object.mode != "OBJECT" else None
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.actions):
        for block in list(collection):
            collection.remove(block)


def build(recipe, args, data, base_vertices, uvs, faces, groups):
    clear_scene()
    obj, vertices, remap = make_mesh(recipe, data, base_vertices, uvs, faces, groups)
    armature = make_armature(data, vertices, groups, obj, remap)
    export(args.output / f"{recipe['id']}-lod0.glb", [obj, armature])

    # LOD1 intentionally drops facial morphs and reduces rendered triangles,
    # while retaining the same skeleton and baked identity/anatomy.
    if obj.data.shape_keys:
        obj.shape_key_clear()
    decimate = obj.modifiers.new("MobileLOD", "DECIMATE")
    decimate.ratio = args.lod1_ratio
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    export(args.output / f"{recipe['id']}-lod1.glb", [obj, armature])
    print(f"HUMAN_V2_BUILT {recipe['id']} vertices={len(obj.data.vertices)} triangles={sum(len(p.vertices)-2 for p in obj.data.polygons)}")


def main():
    args = arguments()
    data = args.mpfb.resolve()
    args.output.mkdir(parents=True, exist_ok=True)
    groups = json.loads((data / "mesh_metadata/basemesh_vertex_groups.json").read_text())
    base_vertices, uvs, faces = read_obj(data / "3dobjs/base.obj")
    wanted = set(filter(None, args.only.split(",")))
    selected = [recipe for recipe in RECIPES if not wanted or recipe["id"] in wanted]
    if wanted - {recipe["id"] for recipe in selected}:
        raise SystemExit(f"Unknown identities: {sorted(wanted - {recipe['id'] for recipe in selected})}")
    for recipe in selected:
        build(recipe, args, data, base_vertices, uvs, faces, groups)
    manifest = {
        "version": 1,
        "source": "MakeHuman/MPFB core assets (CC0)",
        "sourceCommit": json.loads((Path(__file__).parent / "identities.json").read_text())["sourceCommit"],
        "identities": [{k: recipe[k] for k in ("id", "gender", "age", "macro")} for recipe in selected],
    }
    (args.output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
