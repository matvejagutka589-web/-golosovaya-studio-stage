#!/usr/bin/env python3
"""Render a neutral QA turntable frame for a generated Human V2 GLB."""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


raw = sys.argv[sys.argv.index("--") + 1:]
if len(raw) not in (2, 3):
    raise SystemExit("usage: blender -b --python render_preview.py -- model.glb output.png [portrait]")
model, output = map(Path, raw[:2])
portrait = len(raw) == 3 and raw[2] == "portrait"

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(model))

body = next(obj for obj in bpy.context.scene.objects if obj.type == "MESH")
for polygon in body.data.polygons:
    polygon.use_smooth = True

def track(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()

bpy.ops.object.camera_add(location=(0.0, -0.78, 0.89) if portrait else (0.0, -3.65, 0.02))
camera = bpy.context.object
camera.data.lens = 64 if portrait else 55
track(camera, (0.0, -0.02, 0.89) if portrait else (0.0, 0.0, 0.02))
bpy.context.scene.camera = camera

for location, energy, size, color in (
    ((1.7, 2.2, 2.1), 360, 2.0, (1.0, 0.82, 0.68)),
    ((-1.8, 1.0, 1.0), 250, 2.2, (0.58, 0.72, 1.0)),
    ((0.0, -1.2, 2.0), 290, 1.6, (1.0, 0.95, 0.86)),
):
    bpy.ops.object.light_add(type="AREA", location=location)
    light = bpy.context.object
    light.data.energy, light.data.shape, light.data.size, light.data.color = energy, "DISK", size, color
    track(light, (0.0, 0.0, 0.2))

bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, -0.86))
floor = bpy.context.object
floor_mat = bpy.data.materials.new("QA floor")
floor_mat.diffuse_color = (0.035, 0.04, 0.055, 1.0)
floor.data.materials.append(floor_mat)

scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE_NEXT"
scene.render.resolution_x = 720
scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = str(output)
scene.render.film_transparent = False
scene.world.color = (0.012, 0.016, 0.025)
scene.view_settings.look = "AgX - Medium High Contrast"
bpy.ops.render.render(write_still=True)
