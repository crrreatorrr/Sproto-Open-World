"""Blender's BVH contact bake. The driver supplies uncompressed, transformed game-space vertices."""
import json
import math
import sys
from array import array
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def read_array(path, kind):
    values = array(kind)
    values.frombytes(path.read_bytes())
    return values


def triples(values):
    return zip(values[::3], values[1::3], values[2::3])


def bake(folder):
    points = [Vector(p) for p in triples(read_array(folder / 'points', 'f'))]
    normals = triples(read_array(folder / 'normals', 'f'))
    triangles = list(triples(read_array(folder / 'faces', 'I')))
    tree = BVHTree.FromPolygons(points, triangles, all_triangles=True)
    # Short rays keep the broad colour keys intact. Limit the range on giant landmarks.
    reach = min(1.7, max(0.15, (max(p.y for p in points) - min(p.y for p in points)) * 0.12))
    epsilon = max(0.001, reach * 0.005)
    baked = bytearray()
    cache = {}
    for point, n in zip(points, normals):
        key = tuple(point) + n
        if key not in cache:
            normal = Vector(n).normalized()
            tangent = normal.orthogonal().normalized()
            bitangent = normal.cross(tangent)
            origin = point + normal * epsilon
            hits = 0.0
            for i in range(8):
                phi = i * math.pi * (3 - math.sqrt(5))
                ring = math.sqrt((i + 0.5) / 8)
                direction = normal * math.sqrt(1 - ring * ring) + (tangent * math.cos(phi) + bitangent * math.sin(phi)) * ring
                distance = tree.ray_cast(origin, direction, reach)[3]
                if distance is not None:
                    hits += 1 - distance / reach
            cache[key] = round(7 * hits / 8)
        baked.append(cache[key])
    (folder / 'contact').write_bytes(baked)


root = Path(sys.argv[sys.argv.index('--') + 1])
for prop in json.loads((root / 'list.json').read_text()):
    folder = root / prop
    path = folder / 'effect-positions'
    if path.exists():
        coords = read_array(path, 'h')
        step = 32 if prop.endswith('-lod1.glb') else 8
        for i, value in enumerate(coords):
            if abs(value) < 32760:
                coords[i] = max(-32767, min(32767, round(value / step) * step))
        path.write_bytes(coords.tobytes())
    else:
        bake(folder)
