"""Build the Jetpack from nothing, without the UI:

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
      --python art/tools/build_jetpack.py

Writes public/assets/models/gear/jetpack.glb. The game hangs it on the player's back
(src/render/views/JetpackModel.ts): origin at the middle of the pack, up +Y, and its front (the face
against the wearer's back) +Z, metres, root scale 1 and no rotation.

A high-tech pack: a graphite core housing with a glowing reactor and vents on its back, two
white thruster pods on struts, banded in silver and lit by a cyan ring, swept fins with an orange
edge, and a flared bell nozzle under each pod with a glowing throat.

Two nodes and one material are part of the contract with the game:
    nozzle_L, nozzle_R   empties at the mouth of each nozzle: the flames start there, pointing -Y
    jetpack_glow         the emissive cyan: the game brightens it while the jet burns

Blender is Z-up and the glTF exporter maps Blender +Z to glTF +Y and Blender -Y to glTF +Z, so
everything here is built in Blender's frame: x across, -y toward the wearer, +y toward the camera
behind them, z up. Smooth shaded with sharp edges by angle; flat colours, no images; under 7,000
triangles.
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector

TOOLS = os.path.dirname(os.path.abspath(__file__ if '__file__' in globals() else bpy.context.space_data.text.filepath))
REPO = os.path.abspath(os.path.join(TOOLS, '..', '..'))
OUT = os.path.join(REPO, 'public', 'assets', 'models', 'gear', 'jetpack.glb')

NAME = 'jetpack'
MAX_TRIS = 7000

# Core housing: half extents (x, y, z) and its bevel.
HULL = (0.125, 0.06, 0.2)
HULL_BEVEL = 0.035
# Thruster pods: centre x (each side), y, radius, z span.
POD_X, POD_Y, POD_R = 0.172, 0.012, 0.068
POD_Z0, POD_Z1 = -0.17, 0.16
# The bell nozzle under each pod: throat radius, mouth radius, its z span.
NOZ_R0, NOZ_R1 = 0.046, 0.066
NOZ_Z0, NOZ_Z1 = -0.25, -0.185
# Segments round a pod and its nozzle, and round the reactor.
ROUND = 28
REACTOR = 24

PALETTE = {
    # name: (base colour, metallic, roughness, emission strength)
    'hull': ((0.045, 0.05, 0.06), 0.65, 0.32, 0),
    'panel': ((0.11, 0.12, 0.14), 0.55, 0.4, 0),
    'pod': ((0.86, 0.88, 0.92), 0.25, 0.28, 0),
    'trim': ((0.62, 0.65, 0.7), 0.95, 0.22, 0),
    'nozzle': ((0.07, 0.07, 0.08), 0.9, 0.38, 0),
    'heat': ((0.35, 0.16, 0.08), 0.85, 0.3, 0),
    'accent': ((1.0, 0.38, 0.05), 0.2, 0.35, 0),
    'glow': ((0.0, 0.72, 1.0), 0.0, 0.2, 4.0),
}


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.images):
        for block in list(coll):
            coll.remove(block)


def make_material(key):
    colour, metallic, roughness, emission = PALETTE[key]
    # The glow keeps a plain name: the game finds it by name to drive it.
    mat = bpy.data.materials.new('jetpack_glow' if key == 'glow' else f'{NAME}_{key}')
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*colour, 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*colour, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission
    mat.diffuse_color = (*colour, 1.0)
    return mat


def link(obj, parent, mat):
    if obj.name not in bpy.context.scene.collection.objects:
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def apply_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.view_layer.objects:
        o.select_set(o is obj)
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def smooth(obj, angle=35):
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.view_layer.objects:
        o.select_set(o is obj)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))


def box(name, half, at, mat, parent, bevel=0.0, segments=3):
    bpy.ops.mesh.primitive_cube_add(size=2, location=at)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = half
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        m = obj.modifiers.new('bevel', 'BEVEL')
        m.width = bevel
        m.segments = segments
        m.limit_method = 'ANGLE'
        apply_modifiers(obj)
    smooth(obj)
    return link(obj, parent, mat)


def cylinder(name, r, depth, at, mat, parent, verts=32, rot=(0, 0, 0), fill='NGON'):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=at, rotation=rot, end_fill_type=fill)
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    smooth(obj)
    return link(obj, parent, mat)


def lathe(name, profile, at, mats, parent, verts=32, closed=False, slots=None, cap_top=False):
    """
    A surface of revolution round z from (r, z) points. Faces wind so that a profile walked
    counterclockwise in the (r, z) plane (up the outside, in across the top, down the inside) faces
    out of the solid; an open profile walked upward faces away from the axis. `slots`: a material
    index per profile segment.
    """
    bm = bmesh.new()
    rings = [[bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in (2 * math.pi * i / verts for i in range(verts))] for r, z in profile]
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for k, (lo, hi) in enumerate(pairs):
        for i in range(verts):
            j = (i + 1) % verts
            f = bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
            f.material_index = slots[k] if slots else 0
    if cap_top:
        bm.faces.new(rings[-1])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = at
    obj.parent = parent
    for m in mats if isinstance(mats, list) else [mats]:
        mesh.materials.append(m)
    smooth(obj)
    return obj


def prism(name, outline, y0, y1, mat, parent, bevel=0.0):
    """An outline in the x-z plane, extruded from y0 to y1."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y0, z)) for x, z in outline]
    back = [bm.verts.new((x, y1, z)) for x, z in outline]
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], front[j], back[j], back[i]))
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if bevel:
        m = obj.modifiers.new('bevel', 'BEVEL')
        m.width = bevel
        m.segments = 2
        m.limit_method = 'ANGLE'
        apply_modifiers(obj)
    smooth(obj)
    return link(obj, parent, mat)


def build_core(mats, root):
    hx, hy, hz = HULL
    parts = [box('jetpack_hull', HULL, (0, 0, 0), mats['hull'], root, HULL_BEVEL, 3)]
    # The back panel (toward the camera), set into the housing, with three vents across its top.
    parts.append(box('jetpack_panel', (hx - 0.03, 0.008, hz - 0.045), (0, hy + 0.002, -0.005), mats['panel'], root, 0.008, 2))
    for i, z in enumerate((0.135, 0.115, 0.095)):
        parts.append(box(f'jetpack_vent{i}', (0.06, 0.006, 0.005), (0, hy + 0.012, z), mats['nozzle'], root, 0.002, 1))
    # The reactor: a silver ring with a glowing core, and a light strip running down from it.
    up = (math.pi / 2, 0, 0)
    parts.append(cylinder('jetpack_reactor_ring', 0.052, 0.022, (0, hy + 0.014, 0.02), mats['trim'], root, REACTOR, up))
    parts.append(cylinder('jetpack_reactor_seat', 0.042, 0.02, (0, hy + 0.02, 0.02), mats['nozzle'], root, REACTOR, up))
    parts.append(cylinder('jetpack_reactor_core', 0.032, 0.012, (0, hy + 0.028, 0.02), mats['glow'], root, REACTOR, up))
    parts.append(box('jetpack_strip', (0.01, 0.004, 0.06), (0, hy + 0.012, -0.1), mats['glow'], root, 0.003, 1))
    # Two short glow ticks either side of the strip.
    for side in (-1, 1):
        parts.append(box(f'jetpack_tick{side}', (0.022, 0.004, 0.005), (side * 0.045, hy + 0.012, -0.135), mats['glow'], root, 0.002, 1))
    # A cowl across the top, bridging the pods, with a light bar along its back edge.
    cw = POD_X + 0.01
    cowl = [(-cw, hz - 0.02), (cw, hz - 0.02), (cw - 0.03, hz + 0.035), (-cw + 0.03, hz + 0.035)]
    parts.append(prism('jetpack_cowl', cowl, -hy + 0.005, hy + 0.03, mats['hull'], root, 0.012))
    parts.append(box('jetpack_lightbar', (0.07, 0.004, 0.006), (0, hy + 0.032, hz + 0.008), mats['glow'], root, 0.002, 1))
    # A harness plate on the front, against the wearer's back.
    parts.append(box('jetpack_harness', (hx - 0.01, 0.01, hz - 0.03), (0, -hy - 0.004, 0), mats['panel'], root, 0.01, 2))
    return parts


def build_pod(mats, root, side):
    tag = 'L' if side < 0 else 'R'
    x = side * POD_X
    parts = []
    # The pod: a sleek body of revolution, tapering into the engine at the bottom, straight through
    # the middle and drawn up to an ogive nose.
    nose = [(POD_R * math.cos(a) ** 0.6, POD_Z1 + 0.085 * math.sin(a)) for a in (math.pi / 2 * i / 7 for i in range(1, 7))]
    body = [(POD_R * 0.9, POD_Z0), (POD_R, POD_Z0 + 0.05)] + [(POD_R, POD_Z1)] + nose
    parts.append(lathe(f'jetpack_pod_{tag}', body, (x, POD_Y, 0), mats['pod'], root, ROUND, cap_top=True))
    # A dark intake band under the nose, silver bands, and the cyan ring between them.
    parts.append(cylinder(f'jetpack_intake_{tag}', POD_R + 0.003, 0.03, (x, POD_Y, POD_Z1 - 0.005), mats['nozzle'], root, ROUND))
    for i, z in enumerate((0.105, -0.095)):
        parts.append(cylinder(f'jetpack_band{i}_{tag}', POD_R + 0.006, 0.02, (x, POD_Y, z), mats['trim'], root, ROUND))
    parts.append(cylinder(f'jetpack_ring_{tag}', POD_R + 0.004, 0.012, (x, POD_Y, 0.03), mats['glow'], root, ROUND))
    # Glowing slits down the back of the pod (toward the camera).
    for i, z in enumerate((-0.02, -0.055)):
        parts.append(box(f'jetpack_slit{i}_{tag}', (0.006, 0.01, 0.012), (x, POD_Y + POD_R - 0.004, z), mats['glow'], root, 0.002, 1))
    # The collar the nozzle hangs from, tapering down to the throat.
    parts.append(lathe(f'jetpack_collar_{tag}', [(NOZ_R0 + 0.01, NOZ_Z1), (POD_R - 0.004, POD_Z0 - 0.012), (POD_R, POD_Z0 + 0.001)],
                       (x, POD_Y, 0), mats['trim'], root, ROUND))
    # A flared bell, walled: up the outside, in at the throat, down the hot inside, and out across a lip.
    n = 6
    outer = [(NOZ_R0 + 0.006 + (NOZ_R1 - NOZ_R0) * t ** 1.6, NOZ_Z1 - (NOZ_Z1 - NOZ_Z0) * t) for t in (1 - i / n for i in range(n + 1))]
    inner = [(r - 0.006, z) for r, z in reversed(outer)]
    lip = [(NOZ_R1 + 0.012, NOZ_Z0 - 0.002), (NOZ_R1 + 0.012, NOZ_Z0 + 0.012)]
    profile = lip + outer[1:] + inner
    slots = [2] + [0] * (len(outer) - 1) + [1] * len(inner) + [2]
    parts.append(lathe(f'jetpack_bell_{tag}', profile, (x, POD_Y, 0), [mats['nozzle'], mats['heat'], mats['trim']], root, ROUND, closed=True, slots=slots[: len(profile)]))
    parts.append(cylinder(f'jetpack_throat_{tag}', NOZ_R0, 0.006, (x, POD_Y, NOZ_Z1 - 0.006), mats['glow'], root, ROUND))
    # Struts to the housing.
    for i, z in enumerate((0.1, -0.1)):
        parts.append(box(f'jetpack_strut{i}_{tag}', (0.03, 0.03, 0.022), (side * (HULL[0] + 0.012), POD_Y, z), mats['trim'], root, 0.008, 2))
    # A swept wing on the outside, raked back and down, with an orange leading edge and a glowing tip.
    out = x + side * (POD_R - 0.012)
    fin = [(out, 0.12), (out + side * 0.12, 0.0), (out + side * 0.13, -0.075), (out + side * 0.09, -0.06), (out, -0.03)]
    if side < 0:
        fin.reverse()
    parts.append(prism(f'jetpack_fin_{tag}', fin, POD_Y - 0.008, POD_Y + 0.008, mats['hull'], root, 0.003))
    edge = [(out + side * 0.004, 0.12), (out + side * 0.12, 0.002), (out + side * 0.123, -0.016), (out + side * 0.004, 0.098)]
    if side < 0:
        edge.reverse()
    parts.append(prism(f'jetpack_finedge_{tag}', edge, POD_Y - 0.009, POD_Y + 0.009, mats['accent'], root, 0.002))
    parts.append(box(f'jetpack_fintip_{tag}', (0.006, 0.011, 0.03), (out + side * 0.127, POD_Y, -0.045), mats['glow'], root, 0.003, 1))
    # Where the flame starts: the mouth of the nozzle.
    nozzle = bpy.data.objects.new(f'nozzle_{tag}', None)
    bpy.context.scene.collection.objects.link(nozzle)
    nozzle.parent = root
    nozzle.location = (x, POD_Y, NOZ_Z0)
    nozzle.empty_display_size = 0.04
    return parts, nozzle


def main():
    clear_scene()
    mats = {k: make_material(k) for k in PALETTE}
    root = bpy.data.objects.new(NAME, None)
    bpy.context.scene.collection.objects.link(root)
    root['item_id'] = 'charm_jetpack'
    root['contract'] = {
        'origin': 'middle of the pack',
        'up': '+Y',
        'forward': '+Z (the face against the wearer)',
        'units': 'metres',
        'nodes': 'nozzle_L, nozzle_R: flame origins, pointing -Y',
        'glow_material': 'jetpack_glow',
    }
    root['note'] = 'The Jetpack. Built by art/tools/build_jetpack.py.'

    objs = build_core(mats, root)
    empties = []
    for side in (-1, 1):
        parts, nozzle = build_pod(mats, root, side)
        objs += parts
        empties.append(nozzle)

    # One mesh (a draw call per material in the game), parented to the root; the nozzle empties stay apart.
    for o in bpy.context.view_layer.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = 'jetpack_body'
    body.data.name = 'jetpack_body'
    objs = [body]

    bpy.context.view_layer.update()
    tris = 0
    lo = Vector((1e9,) * 3)
    hi = Vector((-1e9,) * 3)
    for o in objs:
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
        for vert in o.data.vertices:
            w = o.matrix_world @ vert.co
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    print('JETPACK_BOUNDS_BLENDER', tuple(round(c, 4) for c in lo), tuple(round(c, 4) for c in hi), 'tris', tris)
    assert tris < MAX_TRIS, tris

    for o in bpy.data.objects:
        o.select_set(o in objs or o in empties or o is root)
    bpy.context.view_layer.objects.active = root
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    result = bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format='GLB',
        use_selection=True,
        export_extras=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials='EXPORT',
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
    )
    print('JETPACK_BUILT', result, OUT, len(objs), 'meshes', tris, 'tris')


main()
