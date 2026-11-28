#!/usr/bin/env python3
"""Enhance existing Human V2 GLBs without rebuilding their anatomy.

The input is the verified block-1 library. This stage preserves identity,
skeleton, morphs, animation and LOD policy while replacing temporary painted
regions with project-authored hair, eye and fitted-cloth geometry/materials.
"""

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.kdtree import KDTree


ROOT = Path(__file__).resolve().parents[2]
RECIPES = json.loads((Path(__file__).parent / "identities.json").read_text())["identities"]


def arguments():
    raw = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default=ROOT / "web/human-v2-assets", type=Path)
    parser.add_argument("--output", default=ROOT / "web/human-v2-assets", type=Path)
    parser.add_argument("--only", default="", help="Comma-separated identity ids")
    parser.add_argument("--lod", choices=("0", "1", "both"), default="both")
    return parser.parse_args(raw)


def clear_scene():
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in (
        bpy.data.meshes, bpy.data.armatures, bpy.data.materials,
        bpy.data.curves, bpy.data.images,
    ):
        for block in list(collection):
            collection.remove(block)


def generated_image(name, kind, color, seed=0, size=128):
    image = bpy.data.images.new(name, width=size, height=size, alpha=True)
    pixels = []
    for y in range(size):
        v = y / size
        for x in range(size):
            u = x / size
            if kind == "skin":
                broad = math.sin((u * 4 + seed * .071) * math.tau) * math.sin((v * 3 - seed * .053) * math.tau)
                pore = math.sin((u * 37 + v * 19 + seed) * math.tau) * math.sin((v * 31 - u * 11) * math.tau)
                warmth = math.sin((u * 2 - v * 2.5 + seed * .017) * math.tau)
                variation = broad * .018 + pore * .006
                pixels.extend((
                    max(0, min(1, color[0] * (1 + variation + warmth * .010))),
                    max(0, min(1, color[1] * (1 + variation))),
                    max(0, min(1, color[2] * (1 + variation - warmth * .007))),
                    1.0,
                ))
            elif kind == "cloth-normal":
                warp = math.sin(u * size * math.pi) * .085
                weft = math.sin(v * size * math.pi) * .085
                irregular = math.sin((u * 3.1 + v * 1.7 + seed * .013) * math.tau) * .022
                nx, ny = warp + irregular, weft - irregular * .55
                nz = math.sqrt(max(.001, 1 - nx * nx - ny * ny))
                pixels.extend((nx * .5 + .5, ny * .5 + .5, nz * .5 + .5, 1.0))
            elif kind == "iris":
                dx, dy = u - .5, v - .5
                radius = math.sqrt(dx * dx + dy * dy)
                angle = math.atan2(dy, dx)
                fibers = math.sin(angle * 31 + radius * 94 + seed) * .15
                ring = math.sin(radius * 116) * .055
                shade = max(.16, min(1.18, 1.04 - radius * .72 + fibers + ring))
                pixels.extend((color[0] * shade, color[1] * shade, color[2] * shade, 1.0))
            else:
                pixels.extend((*color, 1.0))
    image.pixels = pixels
    if kind == "cloth-normal":
        image.colorspace_settings.name = "Non-Color"
    image.pack()
    return image


def physical_material(name, color, roughness, *, texture=None, seed=0, transmission=0.0, alpha=1.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = (*color, alpha)
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.45
    if "Coat Weight" in bsdf.inputs and name.endswith("cornea"):
        bsdf.inputs["Coat Weight"].default_value = .35
        bsdf.inputs["Coat Roughness"].default_value = .06
    if transmission and "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
        material.surface_render_method = "BLENDED"
    if texture:
        image = generated_image(name + "_texture", texture, color, seed)
        image_node = material.node_tree.nodes.new("ShaderNodeTexImage")
        image_node.image = image
        if texture == "cloth-normal":
            normal = material.node_tree.nodes.new("ShaderNodeNormalMap")
            normal.inputs["Strength"].default_value = .38
            material.node_tree.links.new(image_node.outputs["Color"], normal.inputs["Color"])
            material.node_tree.links.new(normal.outputs["Normal"], bsdf.inputs["Normal"])
        else:
            material.node_tree.links.new(image_node.outputs["Color"], bsdf.inputs["Base Color"])
    return material


def palette(recipe):
    seed = sum(ord(char) for char in recipe["id"])
    skin = {
        "caucasian": (.56, .31, .20),
        "asian": (.49, .265, .15),
        "african": (.18, .072, .034),
    }[recipe["macro"]]
    outfits = (
        ((.035, .075, .135), (.055, .060, .072)),
        ((.18, .043, .066), (.052, .061, .095)),
        ((.045, .135, .103), (.108, .073, .048)),
        ((.205, .127, .040), (.050, .061, .068)),
        ((.105, .065, .155), (.064, .071, .077)),
    )
    hairs = ((.007, .004, .003), (.045, .016, .006), (.095, .038, .012), (.018, .014, .011), (.060, .033, .014))
    irises = ((.075, .18, .29), (.14, .28, .12), (.26, .145, .055), (.12, .085, .045), (.20, .25, .23))
    top, trousers = outfits[seed % len(outfits)]
    return seed, skin, top, trousers, hairs[seed % len(hairs)], irises[(seed // 3) % len(irises)]


def copy_nearest_weights(source, target):
    """Transfer the verified rig weights without changing the source body."""
    tree = KDTree(len(source.data.vertices))
    for index, vertex in enumerate(source.data.vertices):
        tree.insert(vertex.co, index)
    tree.balance()
    for group in list(target.vertex_groups):
        target.vertex_groups.remove(group)
    groups = [target.vertex_groups.new(name=group.name) for group in source.vertex_groups]
    for local, vertex in enumerate(target.data.vertices):
        _, source_local, _ = tree.find(vertex.co)
        for membership in source.data.vertices[source_local].groups:
            if membership.weight > 0:
                groups[membership.group].add([local], membership.weight, "REPLACE")


def build_shell(name, source, polygons, material, offset, lod):
    vertex_ids = sorted({index for polygon in polygons for index in polygon.vertices})
    remap = {old: new for new, old in enumerate(vertex_ids)}
    edge_counts = {}
    for polygon in polygons:
        ids = list(polygon.vertices)
        for index, first in enumerate(ids):
            edge = tuple(sorted((first, ids[(index + 1) % len(ids)])))
            edge_counts[edge] = edge_counts.get(edge, 0) + 1
    boundary_source = {index for edge, count in edge_counts.items() if count == 1 for index in edge}
    vertices = []
    for source_index in vertex_ids:
        source_vertex = source.data.vertices[source_index]
        co = source_vertex.co.copy()
        normal = source_vertex.normal.normalized() if source_vertex.normal.length_squared else Vector((0, -1, 0))
        fold = 0.0
        if lod == 0 and name == "HumanV2Top":
            waist = max(0.0, 1.0 - abs(co.z - .13) / .19)
            elbow = max(0.0, 1.0 - abs(abs(co.x) - .34) / .105)
            fold = math.sin(co.x * 49 + co.y * 27 + co.z * 17) * .0022 * waist
            fold += math.sin(co.z * 79 + co.y * 21) * .0016 * elbow
        elif lod == 0 and name == "HumanV2Trousers":
            knee = max(0.0, 1.0 - abs(co.z + .28) / .145)
            hip = max(0.0, 1.0 - abs(co.z - .01) / .145)
            fold = math.sin(co.x * 31 + co.y * 25 + co.z * 51) * (.0023 * knee + .0014 * hip)
        co += normal * (offset + fold)
        vertices.append(co)
    faces = [[remap[index] for index in polygon.vertices] for polygon in polygons]
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    shell = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(shell)
    shell.data.materials.append(material)
    copy_nearest_weights(source, shell)
    boundary = shell.vertex_groups.new(name="GarmentBoundary")
    boundary.add([remap[index] for index in boundary_source], 1.0, "REPLACE")
    smooth = shell.modifiers.new("BoundarySmooth", "SMOOTH")
    smooth.vertex_group = boundary.name
    smooth.factor = .42
    smooth.iterations = 5 if lod == 0 else 3
    if lod == 0:
        subdivision = shell.modifiers.new("FabricSurface", "SUBSURF")
        subdivision.levels = 1
        subdivision.render_levels = 1
    solidify = shell.modifiers.new("FabricThickness", "SOLIDIFY")
    solidify.thickness = .0022 if lod == 0 else .0016
    solidify.offset = .30
    return shell


def mesh_object(name, vertices, faces, material):
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj


def tube_part(rings, segments, center_at, radii_at, phase=0.0):
    vertices, faces = [], []
    for ring in range(rings):
        t = ring / max(1, rings - 1)
        center = center_at(t)
        rx, ry = radii_at(t)
        for segment in range(segments):
            angle = math.tau * segment / segments + phase
            vertices.append(center + Vector((math.cos(angle) * rx, math.sin(angle) * ry, 0)))
    for ring in range(rings - 1):
        for segment in range(segments):
            current = ring * segments + segment
            following = ring * segments + (segment + 1) % segments
            upper = (ring + 1) * segments + segment
            upper_following = (ring + 1) * segments + (segment + 1) % segments
            faces.append((current, following, upper_following, upper))
    return vertices, faces


def axis_tube_part(start, end, rings, segments, radius_at):
    axis = end - start
    direction = axis.normalized()
    basis_a = direction.cross(Vector((0, 1, 0))).normalized()
    basis_b = direction.cross(basis_a).normalized()
    vertices, faces = [], []
    for ring in range(rings):
        t = ring / max(1, rings - 1)
        center = start.lerp(end, t)
        ra, rb = radius_at(t)
        for segment in range(segments):
            angle = math.tau * segment / segments
            vertices.append(center + basis_a * (math.cos(angle) * ra) + basis_b * (math.sin(angle) * rb))
    for ring in range(rings - 1):
        for segment in range(segments):
            current = ring * segments + segment
            following = ring * segments + (segment + 1) % segments
            upper = (ring + 1) * segments + segment
            upper_following = (ring + 1) * segments + (segment + 1) % segments
            faces.append((current, following, upper_following, upper))
    return vertices, faces


def combine_parts(parts):
    vertices, faces = [], []
    for part_vertices, part_faces in parts:
        offset = len(vertices)
        vertices.extend(part_vertices)
        faces.extend(tuple(index + offset for index in face) for face in part_faces)
    return vertices, faces


def fit_garment(obj, body, lod, kind, seed):
    """Project a clean garment cage to the anatomical surface, then add cloth detail."""
    shrink = obj.modifiers.new("AnatomicalFit", "SHRINKWRAP")
    shrink.target = body
    shrink.wrap_method = "NEAREST_SURFACEPOINT"
    shrink.wrap_mode = "OUTSIDE_SURFACE"
    shrink.offset = .0068 if kind == "top" else .0076
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=shrink.name)
    for vertex in obj.data.vertices:
        co = vertex.co
        if kind == "top":
            waist = max(0.0, 1.0 - abs(co.z - .10) / .24)
            underarm = max(0.0, 1.0 - abs(co.z - .32) / .13)
            amplitude = .0015 + .0021 * waist + .0012 * underarm
            wave = math.sin(co.z * 49 + abs(co.x) * 27 + seed * .11)
            wave += .45 * math.sin(co.y * 73 - co.z * 21)
        else:
            knee = max(0.0, 1.0 - abs(co.z + .29) / .15)
            hip = max(0.0, 1.0 - abs(co.z - .01) / .14)
            amplitude = .0013 + .0026 * knee + .0015 * hip
            wave = math.sin(co.z * 57 + abs(co.x) * 31 + seed * .09)
            wave += .40 * math.sin(co.y * 69 + co.z * 17)
        vertex.co += vertex.normal.normalized() * amplitude * wave
    obj.data.update()
    copy_nearest_weights(body, obj)
    if lod == 0:
        subdivision = obj.modifiers.new("FabricSurface", "SUBSURF")
        subdivision.levels = 1
        subdivision.render_levels = 1
    solidify = obj.modifiers.new("FabricThickness", "SOLIDIFY")
    solidify.thickness = .0024 if lod == 0 else .0018
    solidify.offset = .15
    return obj


def fitted_clothing(body, recipe, top_material, trouser_material, lod):
    seed = sum(ord(char) for char in recipe["id"])
    style = seed % 3

    def body_section(name, location, dimensions, material, kind, rotation_y=0.0):
        depsgraph = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(
            body.evaluated_get(depsgraph), preserve_all_data_layers=True, depsgraph=depsgraph,
        )
        section = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(section)
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = section
        section.select_set(True)
        bpy.ops.mesh.primitive_cube_add(location=location, rotation=(0, rotation_y, 0))
        cutter = bpy.context.object
        cutter.name = name + "Cut"
        cutter.dimensions = dimensions
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        boolean = section.modifiers.new("PatternCut", "BOOLEAN")
        boolean.operation = "INTERSECT"
        boolean.solver = "EXACT"
        boolean.object = cutter
        bpy.context.view_layer.objects.active = section
        section.select_set(True)
        bpy.ops.object.modifier_apply(modifier=boolean.name)
        bpy.data.objects.remove(cutter, do_unlink=True)
        section.data.materials.clear()
        section.data.materials.append(material)
        for polygon in section.data.polygons:
            polygon.material_index = 0
            polygon.use_smooth = True
        for vertex in section.data.vertices:
            co = vertex.co
            if kind == "top":
                focus = max(0.0, 1.0 - abs(co.z - .16) / .27)
                wave = math.sin(co.z * 47 + abs(co.x) * 29 + seed * .11)
                amplitude = .0013 + .0022 * focus
            else:
                knee = max(0.0, 1.0 - abs(co.z + .28) / .16)
                wave = math.sin(co.z * 59 + abs(co.x) * 33 + seed * .09)
                amplitude = .0012 + .0027 * knee
            if vertex.normal.length_squared:
                vertex.co += vertex.normal.normalized() * (.0072 + amplitude * wave)
        section.data.update()
        if lod == 1:
            decimate = section.modifiers.new("MobileGarmentReduction", "DECIMATE")
            decimate.ratio = .38
            decimate.use_collapse_triangulate = True
            bpy.context.view_layer.objects.active = section
            bpy.ops.object.modifier_apply(modifier=decimate.name)
        copy_nearest_weights(body, section)
        solidify = section.modifiers.new("FabricThickness", "SOLIDIFY")
        solidify.thickness = .0025 if lod == 0 else .0018
        solidify.offset = 1.0
        bevel = section.modifiers.new("SoftSeams", "BEVEL")
        bevel.width = .0014 if lod == 0 else .0010
        bevel.segments = 2 if lod == 0 else 1
        attach_armature(section, next(obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"))
        return section

    hem = (-.02, .01, -.045)[style]
    neck = (.64, .60, .68)[style]
    sleeve_span = (.76, .88, .70)[style]
    top = body_section(
        "HumanV2Top", (0, -.03, (hem + neck) / 2),
        (sleeve_span, .58, neck - hem), top_material, "top",
    )

    low = (-.59, -.53, -.64)[style]
    trousers = body_section(
        "HumanV2Trousers", (0, -.025, (low + .115) / 2),
        (.47, .42, .115 - low), trouser_material, "trousers",
    )
    return [top], [trousers]


def attach_armature(obj, armature):
    modifier = obj.modifiers.new("HumanV2Armature", "ARMATURE")
    modifier.object = armature
    obj.parent = armature


def hair_cap(body, recipe, material, lod):
    points = [vertex.co for vertex in body.data.vertices]
    max_z = max(point.z for point in points)
    head = [point for point in points if point.z > max_z - .30 and abs(point.x) < .19]
    center_y = sum(point.y for point in head) / len(head)
    seed = sum(ord(char) for char in recipe["id"])
    rings = 9 if lod == 0 else 6
    segments = 28 if lod == 0 else 18
    vertices, faces = [], []
    for ring in range(rings):
        t = ring / max(1, rings - 1)
        phi = t * 1.48
        for segment in range(segments):
            angle = math.tau * segment / segments
            widow = .010 * max(0.0, -math.sin(angle)) ** 6
            side_raise = .050 * abs(math.cos(angle)) ** 3
            front_raise = .105 * max(0.0, -math.sin(angle)) ** 4
            vertices.append(Vector((
                math.sin(phi) * math.cos(angle) * .116,
                center_y + math.sin(phi) * math.sin(angle) * .100,
                max_z + .004 - (1 - math.cos(phi)) * .142 - widow + side_raise + front_raise,
            )))
    for ring in range(rings - 1):
        for segment in range(segments):
            a = ring * segments + segment
            b = ring * segments + (segment + 1) % segments
            c = (ring + 1) * segments + (segment + 1) % segments
            d = (ring + 1) * segments + segment
            faces.append((a, b, c, d))
    cap = mesh_object("HumanV2Hair", vertices, faces, material)
    shrink = cap.modifiers.new("HairlineFit", "SHRINKWRAP")
    shrink.target = body
    shrink.wrap_method = "NEAREST_SURFACEPOINT"
    shrink.wrap_mode = "OUTSIDE_SURFACE"
    shrink.offset = .0038
    bpy.context.view_layer.objects.active = cap
    cap.select_set(True)
    bpy.ops.object.modifier_apply(modifier=shrink.name)
    copy_nearest_weights(body, cap)
    if lod == 0:
        subdivision = cap.modifiers.new("HairSurface", "SUBSURF")
        subdivision.levels = 1
        subdivision.render_levels = 1
    solidify = cap.modifiers.new("HairMass", "SOLIDIFY")
    solidify.thickness = .0035 if lod == 0 else .0028
    solidify.offset = 1.0
    return cap


def eye_centers(body, eye_index):
    indices = {index for polygon in body.data.polygons if polygon.material_index == eye_index for index in polygon.vertices}
    result = {}
    for side, predicate in (("L", lambda x: x < 0), ("R", lambda x: x >= 0)):
        points = [body.data.vertices[index].co for index in indices if predicate(body.data.vertices[index].co.x)]
        center = sum(points, Vector()) / len(points)
        radius = max((point - center).length for point in points) * .47
        front = min(point.y for point in points)
        result[side] = center, radius, front
    return result


def rigid_eye(name, center, radius, depth, material, armature, lod):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=24 if lod == 0 else 12,
        ring_count=16 if lod == 0 else 8,
        location=center,
    )
    eye = bpy.context.object
    eye.name = name
    eye.scale = (radius, depth, radius)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    eye.data.materials.append(material)
    world = eye.matrix_world.copy()
    eye.parent = armature
    eye.parent_type = "BONE"
    eye.parent_bone = "head"
    eye.matrix_world = world
    return eye


def hair_groom(recipe, body, armature, material, lod):
    points = [vertex.co for vertex in body.data.vertices]
    max_z = max(point.z for point in points)
    head = [point for point in points if point.z > max_z - .31 and abs(point.x) < .20]
    center = Vector((0, sum(point.y for point in head) / len(head), max_z - .125))
    seed = sum(ord(char) for char in recipe["id"])
    if recipe["gender"] == "female":
        style = seed % 3
        if style == 0:
            return None
        if style == 1:
            bpy.ops.mesh.primitive_uv_sphere_add(
                segments=24 if lod == 0 else 16,
                ring_count=16 if lod == 0 else 10,
                location=(0, center.y + .105, max_z - .045),
            )
            bun = bpy.context.object
            bun.name = "HumanV2HairBun"
            bun.scale = (.068, .055, .073)
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            for polygon in bun.data.polygons:
                polygon.use_smooth = True
            bun.data.materials.append(material)
            world = bun.matrix_world.copy()
            bun.parent = armature
            bun.parent_type = "BONE"
            bun.parent_bone = "head"
            bun.matrix_world = world
            return bun
        curve = bpy.data.curves.new("HumanV2HairPonytail", "CURVE")
        curve.dimensions = "3D"
        curve.resolution_u = 2
        curve.bevel_depth = .009 if lod == 0 else .011
        curve.bevel_resolution = 2 if lod == 0 else 1
        for index in range(5 if lod == 0 else 3):
            x = (index - 2) * .009
            spline = curve.splines.new("BEZIER")
            spline.bezier_points.add(2)
            for point, position in zip(spline.bezier_points, (
                Vector((x, center.y + .090, max_z - .055)),
                Vector((x * 1.4, center.y + .120, max_z - .185)),
                Vector((x * .6 + .015 * math.sin(seed + index), center.y + .105, max_z - .380)),
            )):
                point.co = position
                point.handle_left_type = "AUTO"
                point.handle_right_type = "AUTO"
        ponytail = bpy.data.objects.new("HumanV2HairPonytail", curve)
        bpy.context.collection.objects.link(ponytail)
        ponytail.data.materials.append(material)
        world = ponytail.matrix_world.copy()
        ponytail.parent = armature
        ponytail.parent_type = "BONE"
        ponytail.parent_bone = "head"
        ponytail.matrix_world = world
        return ponytail
    paths = []
    if recipe["gender"] == "male":
        style = seed % 3
        rings = ((.18, 5), (.40, 8), (.64, 10)) if lod == 0 else ((.24, 4), (.52, 7))
        for ring, (phi, count) in enumerate(rings):
            for index in range(count):
                angle = math.tau * (index + .5 * (ring % 2)) / count
                start = center + Vector((math.cos(angle) * .108 * math.sin(phi * math.pi / 2), math.sin(angle) * .092 * math.sin(phi * math.pi / 2), math.cos(phi * math.pi / 2) * .139))
                sweep = -.010 if style == 0 else .010 if style == 1 else math.cos(angle) * .009
                paths.append((
                    start,
                    start + Vector((sweep * .45, -.020 + math.sin(angle) * .004, .010 if ring < 2 else .003)),
                    start + Vector((sweep, -.038 + math.sin(angle) * .007, .003 if ring < 2 else -.008)),
                ))
        width = .0065 if lod == 0 else .008
    else:
        style = seed % 3
        count = 12 if lod == 0 else 8
        for index in range(count):
            angle = math.pi * (.055 + .89 * index / max(1, count - 1))
            x = math.cos(angle) * .117
            y = center.y + math.sin(angle) * .094
            start = Vector((x, y, max_z - .105 - abs(x) * .17))
            length = (.35, .24, .29)[style] * (.88 + (index % 5) * .03)
            wave = .021 * math.sin(index * 1.73 + seed)
            end = Vector((x * 1.05 + wave, y + .018, start.z - length))
            middle = (start + end) * .5 + Vector((wave, .022 if style == 2 else .009, .012))
            paths.append((start, middle, end))
        width = .016 if lod == 0 else .022
    if recipe["gender"] == "female":
        curve = bpy.data.curves.new("HumanV2HairGroom", "CURVE")
        curve.dimensions = "3D"
        curve.resolution_u = 2
        curve.bevel_depth = .0068 if lod == 0 else .0085
        curve.bevel_resolution = 2 if lod == 0 else 1
        curve.fill_mode = "FULL"
        for path in paths:
            spline = curve.splines.new("BEZIER")
            spline.bezier_points.add(len(path) - 1)
            for point, position in zip(spline.bezier_points, path):
                point.co = position
                point.handle_left_type = "AUTO"
                point.handle_right_type = "AUTO"
        groom = bpy.data.objects.new("HumanV2HairStrands", curve)
        bpy.context.collection.objects.link(groom)
        groom.data.materials.append(material)
        bpy.ops.object.select_all(action="DESELECT")
        groom.select_set(True)
        bpy.context.view_layer.objects.active = groom
        bpy.ops.object.convert(target="MESH")
        groom.data.materials.clear()
        groom.data.materials.append(material)
        world = groom.matrix_world.copy()
        groom.parent = armature
        groom.parent_type = "BONE"
        groom.parent_bone = "head"
        groom.matrix_world = world
        return groom
    vertices, faces = [], []
    for path_index, path in enumerate(paths):
        tangent = (path[-1] - path[0]).normalized()
        side = tangent.cross(Vector((0, 1, 0)))
        if side.length_squared < .001:
            side = Vector((1, 0, 0))
        side.normalize()
        ribbon_width = width * (.82 + (path_index % 4) * .08)
        base = len(vertices)
        for point_index, point in enumerate(path):
            taper = 1.0 - .64 * point_index / max(1, len(path) - 1)
            vertices.extend((point - side * ribbon_width * taper, point + side * ribbon_width * taper))
        for point_index in range(len(path) - 1):
            a = base + point_index * 2
            faces.append((a, a + 1, a + 3, a + 2))
    groom = mesh_object("HumanV2HairStrands", vertices, faces, material)
    solidify = groom.modifiers.new("HairLockThickness", "SOLIDIFY")
    solidify.thickness = .0012
    solidify.offset = 0.0
    world = groom.matrix_world.copy()
    groom.parent = armature
    groom.parent_type = "BONE"
    groom.parent_bone = "head"
    groom.matrix_world = world
    return groom


def material_index(body, pattern):
    for index, material in enumerate(body.data.materials):
        if pattern in material.name.lower():
            return index
    raise RuntimeError(f"Missing material {pattern}")


def export(path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=True,
        export_animations=True, export_morph=True, export_skins=True,
        export_yup=True, export_apply=False,
    )


def enhance(recipe, lod, source_path, output_path):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=str(source_path))
    body = max((obj for obj in bpy.context.scene.objects if obj.type == "MESH"), key=lambda obj: len(obj.data.vertices))
    armature = next(obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE")
    seed, skin_color, top_color, trouser_color, hair_color, iris_color = palette(recipe)
    skin = physical_material("mh_skin", skin_color, .57, texture="skin", seed=seed)
    sclera = physical_material("mh_eye_sclera", (.76, .745, .70), .22)
    mouth = physical_material("mh_mouth", (.285, .047, .039), .48)
    top_material = physical_material("human_v2_shirt", top_color, .80, texture="cloth-normal", seed=seed)
    trouser_material = physical_material("human_v2_trousers", trouser_color, .86, texture="cloth-normal", seed=seed + 7)
    hair_material = physical_material("human_v2_hair", hair_color, .40)
    iris_material = physical_material("human_v2_iris", iris_color, .19, texture="iris", seed=seed)
    pupil_material = physical_material("human_v2_pupil", (.003, .0025, .002), .15)
    cornea_material = physical_material("human_v2_cornea", (.035, .050, .065), .035, transmission=1.0, alpha=.035)

    eye_index = material_index(body, "mh_eyes")
    mouth_index = material_index(body, "mh_mouth")
    shirt_index = material_index(body, "human_v2_shirt")
    trousers_index = material_index(body, "human_v2_trousers")
    body.data.materials[0] = skin
    body.data.materials[eye_index] = sclera
    body.data.materials[mouth_index] = mouth
    # Keep the verified anatomical garment regions as a no-gap underlayer.
    # The fitted shell above them supplies silhouette, seams and thickness.
    body.data.materials[shirt_index] = top_material
    body.data.materials[trousers_index] = trouser_material

    tops, trousers = fitted_clothing(body, recipe, top_material, trouser_material, lod)
    cap = hair_cap(body, recipe, hair_material, lod)
    attach_armature(cap, armature)

    for side, (center, radius, front) in eye_centers(body, eye_index).items():
        position = Vector((center.x, front - radius * .04, center.z))
        rigid_eye(f"HumanV2Iris{side}", position, radius * .55, radius * .085, iris_material, armature, lod)
        rigid_eye(f"HumanV2Pupil{side}", position + Vector((0, -radius * .075, 0)), radius * .285, radius * .055, pupil_material, armature, lod)
        rigid_eye(f"HumanV2Cornea{side}", position + Vector((0, -radius * .035, 0)), radius * .68, radius * .11, cornea_material, armature, lod)
    if recipe["gender"] == "female":
        hair_groom(recipe, body, armature, hair_material, lod)
    export(output_path)
    print(f"HUMAN_V2_APPEARANCE {recipe['id']} lod={lod} output={output_path}")


def main():
    args = arguments()
    args.output.mkdir(parents=True, exist_ok=True)
    wanted = set(filter(None, args.only.split(",")))
    selected = [recipe for recipe in RECIPES if not wanted or recipe["id"] in wanted]
    missing = wanted - {recipe["id"] for recipe in selected}
    if missing:
        raise SystemExit(f"Unknown identities: {sorted(missing)}")
    lods = (0, 1) if args.lod == "both" else (int(args.lod),)
    for recipe in selected:
        for lod in lods:
            source = args.input / f"{recipe['id']}-lod{lod}.glb"
            if not source.exists():
                raise FileNotFoundError(source)
            enhance(recipe, lod, source, args.output / source.name)
    manifest_path = args.output / "manifest.json"
    manifest = json.loads((args.input / "manifest.json").read_text())
    manifest["version"] = 2
    manifest["appearance"] = "human-v2-realistic-materials"
    manifest["appearanceLicense"] = "Project-authored; MPFB geometry remains CC0"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
