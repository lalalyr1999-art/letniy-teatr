import bpy
import math
import sys
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'verification' / 'blender-core'
OUT.mkdir(parents=True, exist_ok=True)
(ROOT / 'models').mkdir(exist_ok=True)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
    for block in list(datablocks):
        if block.users == 0:
            datablocks.remove(block)

core = bpy.data.collections.new('CORE — export to site')
context = bpy.data.collections.new('CONTEXT — render only')
bpy.context.scene.collection.children.link(core)
bpy.context.scene.collection.children.link(context)

# Inputs use the site's coordinates: X across the stage, Y up, Z toward the audience.
# Blender is Z-up and glTF export converts back to Y-up.
def point(x, y, z):
    return (x, -z, y)

def find_bsdf(mat):
    return next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) \
        or mat.node_tree.nodes.new('ShaderNodeBsdfPrincipled')

def material(name, color, roughness=0.75, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = find_bsdf(mat)
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    return mat

white = material('White painted brick', (0.82, 0.83, 0.80), 0.88)
red = material('Coral red canopy', (0.64, 0.035, 0.022), 0.60)
dark = material('Stage shadow', (0.018, 0.022, 0.026), 0.95)
floor_mat = material('Neutral floor', (0.31, 0.33, 0.32), 0.95)

# Real-scale masonry and roof-panel joints for visual inspection in Blender.
def add_brick_nodes(mat, brick_width, row_height, mortar, colors):
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    coords = nodes.new('ShaderNodeTexCoord')
    brick = nodes.new('ShaderNodeTexBrick')
    brick.inputs['Color1'].default_value = (*colors[0], 1)
    brick.inputs['Color2'].default_value = (*colors[1], 1)
    brick.inputs['Mortar'].default_value = (*colors[2], 1)
    brick.inputs['Scale'].default_value = 3.0
    brick.inputs['Mortar Size'].default_value = mortar
    brick.inputs['Brick Width'].default_value = brick_width
    brick.inputs['Row Height'].default_value = row_height
    links.new(coords.outputs['UV'], brick.inputs['Vector'])
    links.new(brick.outputs['Color'], find_bsdf(mat).inputs['Base Color'])

add_brick_nodes(white, 0.48, 0.18, 0.008, ((0.86, 0.87, 0.84), (0.78, 0.80, 0.77), (0.57, 0.59, 0.57)))
add_brick_nodes(red, 1.65, 1.20, 0.010, ((0.70, 0.045, 0.027), (0.62, 0.030, 0.020), (0.38, 0.018, 0.012)))

def mesh_object(name, vertices, faces, mat, collection=core):
    mesh = bpy.data.meshes.new(name + ' geometry')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj.data.materials.append(mat)
    for polygon in mesh.polygons:
        polygon.use_smooth = False
    # Metric UVs preserve the real brick size after glTF export. The projection
    # follows the dominant face axis instead of stretching one UV island everywhere.
    uv = mesh.uv_layers.new(name='Metric UV')
    for polygon in mesh.polygons:
        normal = polygon.normal
        for loop_index in polygon.loop_indices:
            co = mesh.vertices[mesh.loops[loop_index].vertex_index].co
            if abs(normal.z) > abs(normal.x) and abs(normal.z) > abs(normal.y):
                value = (co.x / 3.0, co.y / 3.0)
            elif abs(normal.y) > abs(normal.x):
                value = (co.x / 3.0, co.z / 3.0)
            else:
                value = (co.y / 3.0, co.z / 3.0)
            uv.data[loop_index].uv = value
    return obj

def cube(name, location, scale, mat, collection=context):
    bpy.ops.mesh.primitive_cube_add(size=1, location=point(*location))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (scale[0], scale[2], scale[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj

# A constant-thickness plate, not a triangular buttress. The inner and outer
# edges have independent slopes measured from the front photograph.
# The top edge follows the underside of the inclined canopy: 7.34 at the
# rear plane and 7.24 at the front lip, so no white wall pokes above the red.
def make_support(side):
    base_inner, base_outer = 6.72, 8.18
    top_inner, top_outer = base_inner, 7.57
    base_y = 0.46
    base_front, base_back = 2.18, 1.46
    top_front, top_back = 1.60, 0.88
    vertices = []
    for z_front, z_back, y_front, y_back, inner, outer in (
        (base_front, base_back, base_y, base_y, base_inner, base_outer),
        (top_front, top_back, 7.24, 7.34, top_inner, top_outer),
    ):
        for z, y in ((z_front, y_front), (z_back, y_back)):
            vertices.extend((point(side * inner, y, z), point(side * outer, y, z)))
    faces = [
        (0, 1, 3, 2), (4, 6, 7, 5),
        (0, 4, 5, 1), (2, 3, 7, 6),
        (0, 2, 6, 4), (1, 5, 7, 3),
    ]
    obj = mesh_object(('Right' if side > 0 else 'Left') + ' inclined plate', vertices, faces, white)
    obj['construction'] = 'constant-thickness plate; flat normals; no separate sidewall'
    return obj

supports = [make_support(-1), make_support(1)]

# The enclosure starts at the support's rear plane. It never overlaps the
# visible front plate, so no false triangular buttress or z-fighting appears.
def make_side_enclosure(side):
    inner = 6.72
    bottom = 0.46
    rear_z = -5.50
    front_bottom_z, front_top_z = 1.46, 0.88
    outer_bottom, outer_top = 8.18, 7.57
    vertices = []
    # The top edge rises toward the back together with the inclined canopy:
    # 7.34 under the front of the shell, 8.26 under its high rear edge.
    for z, y, outer in (
        (front_bottom_z, bottom, outer_bottom),
        (front_top_z, 7.34, outer_top),
        (rear_z, bottom, outer_bottom),
        (rear_z, 8.26, outer_bottom),
    ):
        vertices.extend((point(side * inner, y, z), point(side * outer, y, z)))
    faces = [
        (0, 1, 3, 2), (4, 6, 7, 5),
        (0, 4, 5, 1), (2, 3, 7, 6),
        (0, 2, 6, 4), (1, 5, 7, 3),
    ]
    return mesh_object(('Right' if side > 0 else 'Left') + ' rear enclosure', vertices, faces, white)

enclosures = [make_side_enclosure(-1), make_side_enclosure(1)]

# Thin shell with a subtly bowed front edge. Its thickness is constant: 0.24 m.
# The shell is the theatre's signature inclined plane: high at the stage house
# (8.30 at the rear plane) sloping down toward the audience to the front lip
# (6.85 above the proscenium), как на исходных фотографиях и рендере 15-original.
CANOPY = {
    'rear_z': -5.72,
    'run': 9.60,
    'rear_bottom': 8.30,
    'front_bottom': 6.85,
    'rear_half_width': 10.42,
    'front_half_width': 10.60,
    'thickness': 0.24,
    'front_bow': 0.58,
}

def canopy_point(u, v, upper=False):
    half_width = CANOPY['rear_half_width'] + (CANOPY['front_half_width'] - CANOPY['rear_half_width']) * v
    bottom = CANOPY['rear_bottom'] + (CANOPY['front_bottom'] - CANOPY['rear_bottom']) * v
    # Very shallow transverse camber; both surfaces share it, so the rim stays thin.
    bottom += 0.10 * (1 - u * u)
    z = CANOPY['rear_z'] + v * (CANOPY['run'] + CANOPY['front_bow'] * (1 - u * u))
    return point(u * half_width, bottom + (CANOPY['thickness'] if upper else 0), z)

U, V = 24, 12
vertices = []
for upper in (False, True):
    for v in range(V + 1):
        for u in range(U + 1):
            vertices.append(canopy_point(u / U * 2 - 1, v / V, upper))
layer_size = (U + 1) * (V + 1)
faces = []
for layer in range(2):
    for v in range(V):
        for u in range(U):
            a = layer * layer_size + v * (U + 1) + u
            face = (a, a + U + 1, a + U + 2, a + 1)
            faces.append(tuple(reversed(face)) if layer else face)
for u in range(U):
    faces.append((u, u + 1, layer_size + u + 1, layer_size + u))
    a = V * (U + 1) + u
    faces.append((a + 1, a, layer_size + a, layer_size + a + 1))
for v in range(V):
    a, b = v * (U + 1), (v + 1) * (U + 1)
    faces.append((b, a, layer_size + a, layer_size + b))
    faces.append((a + U, b + U, layer_size + b + U, layer_size + a + U))
canopy = mesh_object('Thin red canopy — sharp edges', vertices, faces, red)
canopy['thickness_m'] = CANOPY['thickness']

# Minimal context makes the structural relationships readable in test renders.
cube('Stage floor', (0, 0.25, -1.52), (18.8, 0.46, 8.0), floor_mat)
cube('Rear dark opening', (0, 3.38, -5.48), (13.4, 5.85, 0.18), dark)
cube('White proscenium header', (0, 6.625, 2.02), (13.4, 0.85, 0.42), white)
cube('Ground', (0, -0.08, 0), (200, 0.12, 200), floor_mat)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x = 800
scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = False
scene.world.color = (0.65, 0.65, 0.65)
scene.world.use_nodes = True
scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value = (0.72, 0.76, 0.80, 1)
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value = 0.65
scene.view_settings.view_transform = 'AgX'

bpy.ops.object.light_add(type='SUN', location=point(-28, 38, 28))
sun = bpy.context.object
sun.name = 'Daylight'
sun.data.energy = 2.0
sun.data.angle = math.radians(12)
sun.rotation_euler = (math.radians(28), math.radians(-24), math.radians(-32))

bpy.ops.object.camera_add()
camera = bpy.context.object
camera.name = 'Inspection camera'
scene.camera = camera
camera.data.clip_start = 0.1
camera.data.clip_end = 500
camera.data.lens = 48

def look_from(name, position, target, lens=48):
    camera.location = point(*position)
    direction = Vector(point(*target)) - camera.location
    camera.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    camera.data.lens = lens
    scene.render.filepath = str(OUT / (name + '.png'))
    bpy.ops.render.render(write_still=True)

# Save editable source and a site-ready geometry-only export before rendering.
bpy.ops.object.select_all(action='DESELECT')
for obj in core.objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = canopy
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'blender' / 'theatre-core.blend'))
bpy.ops.export_scene.gltf(
    filepath=str(ROOT / 'models' / 'theatre-core.glb'),
    export_format='GLB',
    use_selection=True,
    export_yup=True,
    export_apply=True,
)

mode = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if '--full' in mode:
    for index in range(8):
        angle = math.radians(index * 45)
        position = (math.sin(angle) * 34, 13, math.cos(angle) * 34 - 1)
        look_from(f'orbit-{index + 1:02d}', position, (0, 4.0, -1), 48)
    look_from('top', (0, 45, -1), (0, 0, -1), 48)
    for index, (position, target) in enumerate((
        ((-14, 5, 10), (-7.5, 4.0, 1.4)),
        ((14, 5, 10), (7.5, 4.0, 1.4)),
        ((-12, 4.0, 5.5), (-7.4, 4.4, 1.4)),
        ((12, 4.0, 5.5), (7.4, 4.4, 1.4)),
        ((0, 4.0, 12), (7.3, 4.5, 1.4)),
    )):
        look_from(f'supports-close-{index + 1}', position, target, 58)
    for index, (position, target) in enumerate((
        ((0, 4.0, 18), (0, 7.4, 0)),
        ((-18, 5.5, 15), (0, 7.4, 0)),
        ((18, 5.5, 15), (0, 7.4, 0)),
        ((0, 15, 18), (0, 7.4, 0)),
        ((20, 10, -2), (0, 7.4, -1)),
    )):
        look_from(f'canopy-close-{index + 1}', position, target, 52)
else:
    look_from('front', (0, 2.2, 38), (0, 4.0, -0.8), 44)
    look_from('side', (34, 5.0, 2.5), (0, 4.2, -1.0), 44)
    look_from('audience', (-24, 8.0, 27), (0, 4.4, -0.8), 44)
    look_from('underside', (-12, 2.8, 13.5), (0, 6.5, -0.2), 42)

print('CORE_OBJECTS=' + str(len(core.objects)))
print('CANOPY_THICKNESS=0.24')
print('BLEND=' + str(ROOT / 'blender' / 'theatre-core.blend'))
print('GLB=' + str(ROOT / 'models' / 'theatre-core.glb'))
