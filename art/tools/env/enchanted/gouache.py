"""Project the four gouache samples onto the kit's flat facets in Blender.
The map supplies brushwork. Col supplies local colour, lighting and patina.
"""
from math import sin, floor
from pathlib import Path
import bpy
from mathutils import Vector

TIMBER, LIMEWASH, SLATE, FIELDSTONE = range(4)
UP = Vector((0, 0, 1))


def pigment(base, orchard):
    key = 'sprout_gouache' if orchard else 'regional_gouache'
    mat = bpy.data.materials.get(key)
    if mat:
        return mat
    mat = base.copy()
    mat.name = key
    tree = mat.node_tree
    shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    col = next(n for n in tree.nodes if n.type == 'VERTEX_COLOR')
    image = tree.nodes.new('ShaderNodeTexImage')
    image.image = bpy.data.images.load(str(Path(__file__).with_name('orchard.jpg' if orchard else 'gouache.jpg')), check_existing=True)
    image.location = (-810, 520)
    col.location = (-810, 150)
    multiply = tree.nodes.new('ShaderNodeMixRGB')
    multiply.blend_type = 'MULTIPLY'
    multiply.inputs[0].default_value = 1
    multiply.location = (-390, 310)
    tree.links.new(col.outputs['Color'], multiply.inputs[1])
    tree.links.new(image.outputs['Color'], multiply.inputs[2])
    tree.links.new(multiply.outputs['Color'], shader.inputs['Base Color'])
    return mat


def finish(name, normal, height, rgb):
    """Recognize the regional swatches after the individual generators' washes."""
    r, g, b = rgb
    slope = .08 < normal.z < .989
    cool = b > r * 1.19 or g > r * 1.13
    if name == 'wf_oculus_fountain':
        # Vertical shuttering impressed in the cast concrete.
        return TIMBER if abs(normal.z) < .15 and height > .2 and max(rgb)-min(rgb) < 55 else LIMEWASH
    if name in ('zen_fountain', 'mountains_fountain'):
        # The bronze plates, glass surround and honed rims use the unpatterned brush swatch.
        return LIMEWASH
    if name.startswith('sprout_'):
        if slope and g > r*.94 and b < g*.92 and height > 1.4:
            return SLATE
        if name == 'sprout_barn' and slope and height > 3 and r > 143 and g > 98 and b < g*.71:
            return TIMBER
        if r > g > b and r < g*1.22 and b > g*.65:
            return FIELDSTONE
        if r > g*1.22 and r < 212 and g > b*1.08:
            return TIMBER
        return LIMEWASH
    if name.startswith(('pacha_', 'rootdeep_')):
        # Glazed fungi and silk keep a brushed surface, never coursed masonry.
        if r > g * 1.23 and b < g and r < 215:
            return TIMBER
        if name == 'pacha_bookshop' and height < .99 and b > r:
            return FIELDSTONE
        if name in ('pacha_wizards_spire', 'pacha_library_wall', 'pacha_bookshop') and b > g * 1.25 and slope:
            return SLATE
        if name in ('pacha_wizards_spire', 'pacha_library_wall', 'pacha_moon_gate') and b > r and b < g * 1.3:
            return FIELDSTONE
        return LIMEWASH
    if slope and height > .24 and cool and b < 225:
        return SLATE
    if slope and name.startswith(('town_', 'bellmere_', 'river_')) and height > 1:
        if r > g * 1.48 and r > 128 and g < 145:
            return SLATE
    if r > 1.14 * g and g > b * 1.035 and r < 213:
        return TIMBER
    if (max(rgb) - min(rgb) < 42 and max(rgb) < 203) or (
            name.startswith('river_') and 135 < r < 214 and r > g > b and r < g * 1.14):
        return FIELDSTONE
    return LIMEWASH


def unwrap(obj, name):
    mesh = obj.data
    opaque = [m.name == 'env_kit' for m in mesh.materials]
    assert any(opaque), name
    for j, keep in enumerate(opaque):
        if keep:
            mesh.materials[j] = pigment(mesh.materials[j], name.startswith('sprout_'))
    uv = mesh.uv_layers.active or mesh.uv_layers.new(name='Gouache')
    colors = mesh.color_attributes['Col'].data
    for face in mesh.polygons:
        if not opaque[face.material_index]:
            continue
        center, n = face.center, face.normal
        ids = face.loop_indices
        rgb = [sum(colors[i].color_srgb[c] for i in ids) * 255 / len(ids) for c in range(3)]
        kind = finish(name, n, center.z, rgb)
        points = [mesh.vertices[i].co for i in face.vertices]
        # Timber follows the beam, including diagonal braces. Roof courses,
        # stone and render stay horizontal on every side of a building.
        if kind == TIMBER or abs(n.z) > .998:
            edges = [p - points[i-1] for i, p in enumerate(points)]
            tangent = max(edges, key=lambda edge: edge.length_squared).normalized()
        else:
            tangent = UP.cross(n).normalized()
        if name == 'wf_oculus_fountain' and kind == TIMBER:
            tangent = (UP - n*UP.dot(n)).normalized()
        across = n.cross(tangent).normalized()
        u = [p.dot(tangent) for p in points]
        v = [p.dot(across) for p in points]
        w, h = max(u)-min(u), max(v)-min(v)
        # Keep small boards and isolated stones from displaying a whole wall.
        if kind == FIELDSTONE and (w < 1.36 or h < .76):
            kind = LIMEWASH
        seed = center.dot(Vector((5.61, 14.34, 23.95)))
        a = .5 + .49 * sin(seed)
        b = .5 + .49 * sin(seed * 3.712)
        if kind == SLATE:
            # Snap the UV edges to whole shingles, so alternate courses start
            # on a fresh tile and the painted lips meet the modelled eaves.
            count = min(8, max(1, round(w / .53)))
            du, dv = count / 8, 1
            start = floor((9-count)*a)/8
        else:
            sx, sy = ((3.4, 1.05), (4.2, 3.6), (1, 1), (3.7, 3.0))[kind]
            if name == 'wf_oculus_fountain' and kind == TIMBER:
                sx, sy = 2.25, .71
            du, dv = min(1,w/sx), min(1,h/sy)
            start = (1-du)*a
        for i, x, y in zip(ids, u, v):
            s = start + du * (x-min(u))/max(w,1e-5)
            t = (1-dv)*b + dv * (y-min(v))/max(h,1e-5)
            if name == 'zen_fountain' and center.z > 1 and abs(n.z) < .01:
                # Continuous across the subdivided metal plates, no per-quad tiling.
                s, t = .5 + x*.35, (y-1.64)*.34
            # Inset from quadrant boundaries for mipmapped samples.
            uv.data[i].uv = ((kind % 2)*.5+.009+.482*s, (1-kind//2)*.5+.009+.482*t)
            # Linear compensation for the paper's mid-tone in sRGB.
            r,g,blue,alpha = colors[i].color
            colors[i].color = (min(1,1.32*r), min(1,1.32*g), min(1,1.32*blue), alpha)
