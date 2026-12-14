"""Batch 5 (docs/ASSET-QA-BATCH-5.md): a Higgsfield H3.1 mesh -> a rigged, animated game GLB (headless Blender).

Blender -b --python art/tools/batch5_creature.py -- IN.glb OUT.glb --rig meshy|auto --profile P
  [--height 1.8] [--tris 9000] [--tex 512] [--yaw -90] [--npc] [--seed 0]

IN is the H3.1 GLB (--rig auto) or Meshy's 3d_rigging GLB of it (--rig meshy: its 24-joint humanoid
skeleton, in a T-pose). Both face glTF +X; --yaw turns the model to face Blender -Y (glTF +Z, the
game's yaw 0). The output stands --height m tall with its feet at y = 0 and its origin between them, so
the manifest's fitHeight is that height. OUT is an uncompressed glTF export: art/tools/batch5-glb.mjs
makes the shipped file (WebP textures, meshopt).

--rig auto builds a small skeleton for a non-humanoid body and weights it from the vertex positions:
  float, blob, plant, crystal, serpent: a four-bone chain up the body (sways, bends, squashes)
  flyer: a two-bone body plus a wing bone each side (flaps)
  quad: a spine and head along the body, a bone per leg quarter (gait)

Clips (24 fps), the names HumanoidEnemyView plays (src/render/views/EnemyBodies.ts):
  idle (loop), walk, run (locomotion loops), hit, stun (loop), defeat, jump (leaps),
  attack (a strike, contact at half way), slam (a big two-handed or whole-body blow, contact at half
  way), spell (a cast forward, peak at half way), charge (a rush loop).
--npc writes idle and walk only (NpcView).
"""
import bpy, sys, os, math, argparse, random
from mathutils import Matrix, Vector, Quaternion

argv = sys.argv[sys.argv.index('--') + 1:]
p = argparse.ArgumentParser()
p.add_argument('inp'); p.add_argument('out')
p.add_argument('--rig', choices=['meshy', 'auto'], required=True)
p.add_argument('--profile', default='biped', choices=['biped', 'quad', 'flyer', 'float', 'blob', 'plant', 'crystal', 'serpent'])
p.add_argument('--height', type=float, default=1.8)
p.add_argument('--tris', type=int, default=9000)
p.add_argument('--tex', type=int, default=512)
p.add_argument('--yaw', type=float, default=-90)
p.add_argument('--npc', action='store_true')
p.add_argument('--seed', type=int, default=0)
p.add_argument('--arms', type=float, default=62.0, help='degrees the humanoid arms come down from the T-pose')
a = p.parse_args(argv)
rng = random.Random(a.seed)
FPS = 24
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
bpy.ops.import_scene.gltf(filepath=os.path.abspath(a.inp))
for act in list(bpy.data.actions):
    bpy.data.actions.remove(act)

arm = next((o for o in scene.objects if o.type == 'ARMATURE'), None)
if a.rig == 'meshy':
    for o in list(scene.objects):
        if o.type == 'MESH' and o.parent is None:
            bpy.data.objects.remove(o)  # Meshy's stray Icosphere
    body = next(o for o in scene.objects if o.type == 'MESH')
    if arm.animation_data:
        arm.animation_data.action = None
        for tr in list(arm.animation_data.nla_tracks):
            arm.animation_data.nla_tracks.remove(tr)
else:
    meshes = [o for o in scene.objects if o.type == 'MESH']
    for o in meshes:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    for o in list(scene.objects):
        if o.type != 'MESH':
            bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def tris(o):
    return sum(len(poly.vertices) - 2 for poly in o.data.polygons)


def decimate(target):
    t = tris(body)
    if t <= target:
        return
    mods = [(m.name, m.object) for m in body.modifiers if m.type == 'ARMATURE']
    for m in [m for m in body.modifiers if m.type == 'ARMATURE']:
        body.modifiers.remove(m)
    bpy.context.view_layer.objects.active = body
    d = body.modifiers.new('dec', 'DECIMATE'); d.ratio = target / t; d.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
    for name, ob in mods:
        m = body.modifiers.new(name, 'ARMATURE'); m.object = ob


t_raw = tris(body)
decimate(a.tris)

# ---------- place: face -Y, feet at 0, centred, --height tall ----------
root = bpy.data.objects.new('root', None)
scene.collection.objects.link(root)
if a.rig == 'meshy':
    mw = arm.matrix_world.copy(); arm.parent = root; arm.matrix_world = mw
    bpy.context.view_layer.update()
    vs = [body.matrix_world @ v.co for v in body.data.vertices]
    h0 = max(v.z for v in vs) - min(v.z for v in vs)
    s = a.height / h0
    root.rotation_euler = (0, 0, math.radians(a.yaw))
    root.scale = (s, s, s)
    bpy.context.view_layer.update()
    vs = [body.matrix_world @ v.co for v in body.data.vertices]
    cx = (max(v.x for v in vs) + min(v.x for v in vs)) / 2
    cy = (max(v.y for v in vs) + min(v.y for v in vs)) / 2
    root.location = (-cx, -cy, -min(v.z for v in vs))
else:
    body.rotation_mode = 'XYZ'
    body.rotation_euler = (0, 0, math.radians(a.yaw))
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.select_all(action='DESELECT'); body.select_set(True)
    bpy.ops.object.transform_apply(rotation=True)
    vs = [v.co for v in body.data.vertices]
    h0 = max(v.z for v in vs) - min(v.z for v in vs)
    s = a.height / h0
    cx = (max(v.x for v in vs) + min(v.x for v in vs)) / 2
    cy = (max(v.y for v in vs) + min(v.y for v in vs)) / 2
    z0 = min(v.z for v in vs)
    for v in body.data.vertices:
        v.co = Vector(((v.co.x - cx) * s, (v.co.y - cy) * s, (v.co.z - z0) * s))
    body.data.update()

bpy.context.view_layer.update()
vs = [body.matrix_world @ v.co for v in body.data.vertices]
H = max(v.z for v in vs)
W = max(v.x for v in vs) - min(v.x for v in vs)
D = max(v.y for v in vs) - min(v.y for v in vs)
ymin, ymax = min(v.y for v in vs), max(v.y for v in vs)
print('MODEL tris', t_raw, '->', tris(body), 'height', round(H, 3), 'width', round(W, 3), 'depth', round(D, 3))


# ---------- auto rig ----------
def find_feet():
    """Where the four feet stand: the centroid of the lowest vertices in each quarter round their middle."""
    low = [v.co for v in body.data.vertices if v.co.z < 0.1 * H]
    mx = sum(p.x for p in low) / len(low); my = sum(p.y for p in low) / len(low)
    feet = {}
    for end, fy in (('F', -1), ('B', 1)):
        for side, fx in (('L', 1), ('R', -1)):
            q = [p for p in low if (p.x - mx) * fx > 0 and (p.y - my) * fy > 0]
            if not q:
                q = [Vector((mx + fx * 0.25 * W, my + fy * 0.3 * D, 0))]
            feet[f'leg_{end}{side}'] = (sum(p.x for p in q) / len(q), sum(p.y for p in q) / len(q))
    return feet


FEET = {}
BIP = {}


def pct(xs, q):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, max(0, int(q * (len(xs) - 1))))] if xs else 0.0


def measure_biped():
    """Where a T-posed body's joints sit, from its vertices (it faces -Y, arms out along X, feet at 0)."""
    P = [v.co.copy() for v in body.data.vertices]
    xh = pct([abs(p.x) for p in P], 0.995)  # finger tips
    arm_pts = [p for p in P if abs(p.x) > 0.75 * xh]
    za = sum(p.z for p in arm_pts) / len(arm_pts)  # hand height
    ya = sum(p.y for p in arm_pts) / len(arm_pts)
    # the torso under the arms: its half width is where the shoulder joint goes
    band = [abs(p.x) for p in P if za - 0.16 * H < p.z < za - 0.06 * H and abs(p.x) < 0.5 * xh]
    xs = max(0.06 * H, min(0.45 * xh, pct(band, 0.9) if band else 0.12 * H))
    upper = [p for p in P if 1.05 * xs < abs(p.x) < 1.05 * xs + 0.25 * (xh - xs)]
    zs = sum(p.z for p in upper) / len(upper) if upper else za
    zs = max(zs, za - 0.08 * H)
    # the feet, and the crotch: the first slice up from the ground with body between the legs
    low = [p for p in P if p.z < 0.06 * H]
    fl = [p for p in low if p.x > 0] or [Vector((0.1 * H, 0, 0))]
    fr = [p for p in low if p.x < 0] or [Vector((-0.1 * H, 0, 0))]
    fxl = sum(p.x for p in fl) / len(fl); fxr = sum(p.x for p in fr) / len(fr)
    fyl = sum(p.y for p in fl) / len(fl); fyr = sum(p.y for p in fr) / len(fr)
    gap = 0.3 * (fxl - fxr) / 2
    zc = 0.3 * H
    z = 0.04 * H
    while z < 0.6 * H:
        if any(abs(p.x) < gap and abs(p.z - z) < 0.012 * H for p in P):
            zc = z
            break
        z += 0.01 * H
    zc = max(0.2 * H, min(0.55 * H, zc))
    yc = sum(p.y for p in P if abs(p.z - zs) < 0.1 * H and abs(p.x) < xs) / max(1, sum(1 for p in P if abs(p.z - zs) < 0.1 * H and abs(p.x) < xs))
    BIP.update(xh=xh, za=za, ya=ya, xs=xs, zs=zs, zc=zc, yc=yc, fxl=fxl, fxr=fxr, fyl=fyl, fyr=fyr,
               toe=min((p.y for p in low), default=-0.1 * H))
    print('BIPED', {k: round(v, 3) for k, v in BIP.items()})


def build_auto():
    global FEET
    if a.profile == 'quad':
        FEET = find_feet()
    if a.profile == 'biped':
        measure_biped()
    global arm
    ad = bpy.data.armatures.new('rig')
    arm = bpy.data.objects.new('rig', ad)
    scene.collection.objects.link(arm)
    arm.parent = root
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = ad.edit_bones
    bones = {}

    def bone(name, head, tail, parent=None):
        b = eb.new(name); b.head = Vector(head); b.tail = Vector(tail)
        if parent:
            b.parent = eb[parent]; b.use_connect = False
        bones[name] = (Vector(head), Vector(tail))
        return b

    pr = a.profile
    if pr in ('float', 'blob', 'plant', 'crystal', 'serpent'):
        z = [0, 0.25 * H, 0.5 * H, 0.75 * H, H]
        bone('c0', (0, 0, z[0]), (0, 0, z[1]))
        for i in range(1, 4):
            bone(f'c{i}', (0, 0, z[i]), (0, 0, z[i + 1]), f'c{i - 1}')
    elif pr == 'flyer':
        bone('c0', (0, 0, 0.0), (0, 0, 0.5 * H))
        bone('c1', (0, 0, 0.5 * H), (0, 0, H), 'c0')
        wx = 0.16 * W
        bone('wing_L', (wx, 0, 0.55 * H), (W / 2, 0, 0.55 * H), 'c0')
        bone('wing_R', (-wx, 0, 0.55 * H), (-W / 2, 0, 0.55 * H), 'c0')
    elif pr == 'biped':
        q = BIP
        zh = q['zc'] + 0.03 * H; zs = q['zs']; yc = q['yc']
        zn = zs + 0.04 * H; zhd = zs + 0.1 * H
        bone('Hips', (0, yc, zh), (0, yc, zh + 0.06 * H))
        sp = [zh + 0.06 * H + (zn - 0.04 * H - zh - 0.06 * H) * k / 3 for k in range(4)]
        bone('Spine', (0, yc, sp[0]), (0, yc, sp[1]), 'Hips')
        bone('Spine01', (0, yc, sp[1]), (0, yc, sp[2]), 'Spine')
        bone('Spine02', (0, yc, sp[2]), (0, yc, sp[3]), 'Spine01')
        bone('neck', (0, yc, sp[3]), (0, yc, zhd), 'Spine02')
        bone('Head', (0, yc, zhd), (0, yc, H), 'neck')
        for side, sx in (('Left', 1), ('Right', -1)):
            xs, xh, ya = q['xs'], q['xh'], q['ya']
            xe = xs + 0.5 * (xh - xs); xw = xh - 0.16 * (xh - xs)
            ze = (zs + q['za']) / 2
            bone(f'{side}Shoulder', (sx * 0.3 * xs, yc, sp[3]), (sx * xs, ya, zs), 'Spine02')
            bone(f'{side}Arm', (sx * xs, ya, zs), (sx * xe, ya, ze), f'{side}Shoulder')
            bone(f'{side}ForeArm', (sx * xe, ya, ze), (sx * xw, ya, q['za']), f'{side}Arm')
            bone(f'{side}Hand', (sx * xw, ya, q['za']), (sx * xh, ya, q['za']), f'{side}ForeArm')
            fx = q['fxl'] if sx > 0 else q['fxr']; fy = q['fyl'] if sx > 0 else q['fyr']
            bone(f'{side}UpLeg', (fx, fy, zh), (fx, fy, zh * 0.52), 'Hips')
            bone(f'{side}Leg', (fx, fy, zh * 0.52), (fx, fy, 0.06 * H), f'{side}UpLeg')
            bone(f'{side}Foot', (fx, fy, 0.06 * H), (fx, (fy + q['toe']) / 2, 0.02 * H), f'{side}Leg')
    elif pr == 'quad':
        zb = 0.55 * H
        bone('c0', (0, 0.15 * D, zb), (0, -0.1 * D, zb))
        bone('c1', (0, -0.1 * D, zb), (0, ymin + 0.25 * D, 0.75 * H), 'c0')
        bone('head', (0, ymin + 0.25 * D, 0.75 * H), (0, ymin, 0.9 * H), 'c1')
        bone('tail', (0, 0.15 * D, zb), (0, ymax, 0.6 * H), 'c0')
        for n, (fx, fy) in FEET.items():
            bone(n, (fx, fy, 0.42 * H), (fx, fy, 0.0), 'c0' if n[4] == 'B' else 'c1')
    bpy.ops.object.mode_set(mode='OBJECT')
    weight_auto(bones)
    m = body.modifiers.new('rig', 'ARMATURE'); m.object = arm
    body.parent = arm


def seg_dist(p, h, t):
    d = t - h; L = d.length_squared
    u = 0 if L == 0 else max(0, min(1, (p - h).dot(d) / L))
    return (p - (h + d * u)).length


def biped_weights(p, bones):
    """Inverse distance to the nearest bones, kept to the vertex's own side and region."""
    q = BIP
    zh = q['zc'] + 0.03 * H
    ds = []
    for n, (h, t) in bones.items():
        d = seg_dist(p, h, t)
        side = 1 if n.startswith('Left') else -1 if n.startswith('Right') else 0
        if side and p.x * side < -0.02 * H:
            continue  # never the other side's limb
        if 'Arm' in n or 'Hand' in n:
            if abs(p.x) < 0.85 * q['xs'] or p.z < q['zs'] - 0.3 * H:
                continue
        if 'Leg' in n or 'Foot' in n:
            if p.z > zh + 0.04 * H:
                continue
        ds.append((d, n))
    ds.sort()
    ds = ds[:3]
    w = {n: 1 / (d ** 4 + (0.01 * H) ** 4) for d, n in ds}
    tot = sum(w.values())
    return {n: x / tot for n, x in w.items()}


def weight_auto(bones):
    pr = a.profile
    groups = {n: body.vertex_groups.new(name=n) for n in bones}
    for v in body.data.vertices:
        p = v.co
        w = {}
        if pr == 'biped':
            w = biped_weights(p, bones)
        if pr in ('float', 'blob', 'plant', 'crystal', 'serpent'):
            f = max(0, min(3.999, p.z / H * 4 - 0.5))
            i = int(f); u = f - i
            w[f'c{i}'] = 1 - u
            if i + 1 < 4:
                w[f'c{i + 1}'] = u
        elif pr == 'flyer':
            ax = abs(p.x); wx = 0.16 * W
            ww = max(0, min(1, (ax - wx) / (0.12 * W)))
            core = 'c1' if p.z > 0.55 * H else 'c0'
            if ww > 0:
                w['wing_L' if p.x > 0 else 'wing_R'] = ww
            if ww < 1:
                w[core] = 1 - ww
        elif pr == 'quad':
            leg_top = 0.42 * H
            leg, dmin = min(((n, math.hypot(p.x - fx, p.y - fy)) for n, (fx, fy) in FEET.items()), key=lambda x: x[1])
            r = 0.16 * min(W, D)
            lw = max(0, min(1, (leg_top - p.z) / (0.15 * H))) * max(0, min(1, 1 - (dmin - r) / (0.6 * r)))
            if p.y < ymin + 0.25 * D and p.z > 0.55 * H:
                spine = 'head'
            elif p.y > ymax - 0.15 * D and p.z > 0.4 * H:
                spine = 'tail'
            else:
                spine = 'c1' if p.y < (ymin + ymax) / 2 else 'c0'
            if lw > 0:
                w[leg] = lw
            if lw < 1:
                w[spine] = 1 - lw
        for n, x in w.items():
            if x > 1e-4:
                groups[n].add([v.index], x, 'REPLACE')


if a.rig == 'auto':
    build_auto()

# ---------- posing ----------
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
pbs = arm.pose.bones
for pb in pbs:
    pb.rotation_mode = 'QUATERNION'
names = set(pbs.keys())
MESHY = a.rig == 'meshy' or a.profile == 'biped'  # a humanoid with Meshy's joint names
if os.environ.get('B5_DEBUG'):
    bpy.context.view_layer.update()
    for n in ('Hips', 'Spine02', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand'):
        if n in names:
            print('JOINT', n, tuple(round(x, 2) for x in arm.matrix_world @ pbs[n].head))
    gi = {g.index: g.name for g in body.vertex_groups}
    acc = {}
    for v in body.data.vertices:
        for g in v.groups:
            nm = gi.get(g.group)
            if nm and g.weight > 0.5:
                p = body.matrix_world @ v.co
                s0 = acc.setdefault(nm, [0, 0, 0, 0]); s0[0] += p.x; s0[1] += p.y; s0[2] += p.z; s0[3] += 1
    for nm, (x, y, z, c) in sorted(acc.items()):
        print('WEIGHT', nm, round(x / c, 2), round(y / c, 2), round(z / c, 2), c)


def rot(name, axis, deg):
    """Turn a pose bone deg about a world axis through its head."""
    if name not in names or abs(deg) < 1e-6:
        return
    pb = pbs[name]
    bpy.context.view_layer.update()
    h = arm.matrix_world @ pb.head
    Rw = Matrix.Translation(h) @ Quaternion(axis, math.radians(deg)).to_matrix().to_4x4() @ Matrix.Translation(-h)
    pb.matrix = arm.matrix_world.inverted() @ Rw @ arm.matrix_world @ pb.matrix


def move(name, offset):
    """Shift a pose bone by a world offset (m)."""
    if name not in names:
        return
    pb = pbs[name]
    bpy.context.view_layer.update()
    m = arm.matrix_world @ pb.matrix
    m.translation += Vector(offset)
    pb.matrix = arm.matrix_world.inverted() @ m


def squash(name, k):
    if name in names:
        pbs[name].scale = (1 / math.sqrt(k), k, 1 / math.sqrt(k))


def reset():
    for pb in pbs:
        pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)


ease = lambda x: 0.5 - 0.5 * math.cos(math.pi * max(0.0, min(1.0, x)))
ph = [rng.uniform(0, 2 * math.pi) for _ in range(4)]
SW = 1.0 + rng.uniform(-0.2, 0.2)


# ---- humanoid (Meshy names) ----
def h_base(arms=None, breath=0.0, sway=0.0):
    arms = a.arms if arms is None else arms
    rot('Spine02', X, -0.6 * breath); rot('Spine01', X, -0.9 * breath)
    rot('Spine02', Y, 1.4 * sway); rot('Spine01', Y, 0.9 * sway)
    rot('LeftArm', Y, arms); rot('LeftArm', X, -6)
    rot('RightArm', Y, -arms); rot('RightArm', X, -6)
    rot('LeftForeArm', X, -14); rot('RightForeArm', X, -14)


def h_legs(swing, knee=0.0, lift=0.0):
    rot('LeftUpLeg', X, swing); rot('RightUpLeg', X, -swing)
    rot('LeftLeg', X, max(0, -swing) * 0.9 + knee); rot('RightLeg', X, max(0, swing) * 0.9 + knee)


def h_pose(clip, u):
    t = 2 * math.pi * u
    if clip == 'idle':
        b = math.sin(2 * t + ph[0]); sw = math.sin(t + ph[1]) * SW
        h_base(a.arms + 1.5 * math.sin(t + ph[3]), b, sw)
        rot('neck', Y, -0.8 * sw); rot('Head', Z, 8 * math.sin(t + ph[2]) * SW); rot('Head', X, 2 * math.sin(2 * t))
    elif clip in ('walk', 'run'):
        amp = 24 if clip == 'walk' else 38
        sw = math.sin(t)
        h_base(a.arms - (0 if clip == 'walk' else 8), 0, 0)
        rot('LeftArm', X, -amp * 0.7 * sw); rot('RightArm', X, amp * 0.7 * sw)
        h_legs(amp * sw)
        rot('Spine01', Z, 5 * sw)
        if clip == 'run':
            rot('Spine', X, 10)
        move('Hips', (0, 0, -0.03 * H * abs(math.cos(t)) * (1.6 if clip == 'run' else 1)))
    elif clip == 'hit':
        k = math.sin(math.pi * u) * (1 - 0.3 * u)
        h_base(a.arms + 10 * k)
        rot('Spine', X, -14 * k); rot('Spine02', X, -8 * k); rot('Head', X, -14 * k)
    elif clip == 'stun':
        sw = math.sin(t)
        h_base(a.arms + 14)
        rot('Spine', X, 16); rot('Spine01', Y, 6 * sw); rot('Head', X, 18); rot('Head', Y, 10 * sw)
        h_legs(0, 18)
        move('Hips', (0, 0, -0.05 * H))
    elif clip == 'defeat':
        k = ease(u / 0.7)
        h_base(a.arms + 20 * k)
        rot('Hips', X, -80 * k); rot('Spine', X, 10 * k); rot('Head', X, 20 * k)
        h_legs(-30 * k, 50 * k)
        move('Hips', (0, 0.2 * H * k, -0.42 * H * k))
    elif clip == 'jump':
        c = math.sin(math.pi * min(1, u / 0.25)) if u < 0.25 else (math.sin(math.pi * (u - 0.8) / 0.2) if u > 0.8 else 0)
        air = 0.25 <= u <= 0.8
        h_base(a.arms - (40 if air else 0))
        h_legs(30 if air else 0, 50 * c + (40 if air else 0))
        move('Hips', (0, 0, -0.12 * H * c))
    elif clip == 'attack':
        w = ease(u / 0.42); s = ease((u - 0.42) / 0.16); r = ease((u - 0.7) / 0.3)
        k = w * (1 - s)
        h_base()
        rot('RightArm', Y, (a.arms - 10) * (k - s * (1 - r)))
        rot('RightArm', X, 50 * k - 80 * s * (1 - r))
        rot('Spine01', Z, -22 * k + 26 * s * (1 - r))
        rot('Spine', X, -6 * k + 10 * s * (1 - r))
    elif clip == 'slam':
        w = ease(u / 0.42); s = ease((u - 0.42) / 0.1); r = ease((u - 0.72) / 0.28)
        k = w * (1 - s); hold = s * (1 - r)
        h_base()
        for n, sg in (('LeftArm', 1), ('RightArm', -1)):
            rot(n, Y, sg * (-(a.arms + 70) * k + 10 * hold))
            rot(n, X, -70 * hold)
        rot('Spine', X, -12 * k + 28 * hold)
        h_legs(0, 25 * hold + 10 * k)
        move('Hips', (0, 0, -0.08 * H * hold))
    elif clip == 'spell':
        w = ease(u / 0.45); s = ease((u - 0.45) / 0.12); r = ease((u - 0.7) / 0.3)
        k = w * (1 - s); hold = s * (1 - r)
        h_base()
        for n, sg in (('LeftArm', 1), ('RightArm', -1)):
            rot(n, Y, sg * (-(a.arms * 0.5) * k - a.arms * 0.8 * hold))
            rot(n, X, 40 * k - 70 * hold)
        rot('Spine', X, -8 * k + 12 * hold)
    elif clip == 'charge':
        sw = math.sin(t)
        h_base(a.arms - 30)
        rot('LeftArm', X, 30); rot('RightArm', X, 30)
        h_legs(42 * sw)
        rot('Spine', X, 24)
        move('Hips', (0, 0, -0.05 * H * abs(math.cos(t))))


# ---- auto rigs ----
def c_pose(clip, u):
    """Chain bodies (float, blob, plant, crystal, serpent) and the body of a flyer or quad."""
    t = 2 * math.pi * u
    pr = a.profile
    rigid = pr == 'crystal'
    bend = 0.35 if rigid else 1.0
    chain = ['c0', 'c1', 'c2', 'c3']

    def lean(deg, axis=X):
        for i, n in enumerate(chain):
            rot(n, axis, deg * bend * (0.4 if i == 0 else 0.25))

    if clip == 'idle':
        b = math.sin(t + ph[0])
        lean(3 * math.sin(t + ph[1]) * SW, Y); lean(2 * math.sin(2 * t + ph[2]), X)
        squash('c0', 1 + (0.015 if rigid else 0.035) * b)
    elif clip in ('walk', 'run'):
        r = clip == 'run'
        lean(6 if r else 3)
        lean((6 if r else 4) * math.sin(t), Y)
        squash('c0', 1 + (0.06 if r else 0.04) * math.sin(2 * t))
        if pr == 'blob' or pr == 'serpent':
            lean(5 * math.sin(2 * t), X)
    elif clip == 'hit':
        k = math.sin(math.pi * u) * (1 - 0.3 * u)
        lean(-16 * k); squash('c0', 1 - 0.08 * k)
    elif clip == 'stun':
        lean(10); lean(8 * math.sin(t), Y); squash('c0', 0.92 + 0.03 * math.sin(2 * t))
    elif clip == 'defeat':
        k = ease(u / 0.7)
        if pr in ('blob', 'plant', 'crystal'):
            lean(-25 * k); squash('c0', 1 - 0.45 * k)
        else:
            rot('c0', X, -70 * k); lean(-10 * k)
            move('c0', (0, 0.25 * H * k, -0.2 * H * k))
    elif clip == 'jump':
        c = math.sin(math.pi * min(1, u / 0.25)) if u < 0.25 else (math.sin(math.pi * (u - 0.8) / 0.2) if u > 0.8 else 0)
        squash('c0', 1 - 0.18 * c + (0.08 if 0.25 <= u <= 0.8 else 0))
        lean(-8 * c)
    elif clip in ('attack', 'slam', 'spell'):
        wu = 0.42 if clip != 'spell' else 0.45
        w = ease(u / wu); s = ease((u - wu) / 0.12); r = ease((u - 0.7) / 0.3)
        k = w * (1 - s); hold = s * (1 - r)
        big = 1.5 if clip == 'slam' else 1.0
        lean((-14 * k + 24 * hold) * big)
        if clip == 'slam':
            squash('c0', 1 + 0.12 * k - 0.2 * hold)
        elif clip == 'spell':
            squash('c0', 1 + 0.08 * k - 0.05 * hold)
    elif clip == 'charge':
        lean(22); lean(5 * math.sin(t), Y); squash('c0', 1 + 0.05 * math.sin(2 * t))


def f_pose(clip, u):
    """Wings: flap on every clip, harder when it moves or strikes."""
    t = 2 * math.pi * u
    rate, amp = 2, 26
    if clip in ('walk', 'run', 'charge'):
        rate, amp = (3, 34) if clip == 'walk' else (4, 40)
    elif clip in ('hit', 'defeat'):
        rate, amp = 1, 14
    elif clip == 'stun':
        rate, amp = 1, 10
    elif clip in ('attack', 'slam', 'spell'):
        rate, amp = 2, 38
    if clip == 'defeat':
        k = ease(u / 0.7)
        rot('wing_L', Y, -40 * k); rot('wing_R', Y, 40 * k)
        return
    f = amp * math.sin(rate * t + ph[3])
    rot('wing_L', Y, -f); rot('wing_R', Y, f)


def q_pose(clip, u):
    t = 2 * math.pi * u
    legs = (('leg_FL', 0), ('leg_BR', 0), ('leg_FR', math.pi), ('leg_BL', math.pi))
    if clip in ('walk', 'run', 'charge'):
        amp = {'walk': 14, 'run': 24, 'charge': 28}[clip]
        for n, o in legs:
            rot(n, X, amp * math.sin(t + o))
        rot('head', X, 4 * math.sin(2 * t))
        rot('tail', Z, 12 * math.sin(t))
        move('c0', (0, 0, -0.025 * H * abs(math.cos(t))))
    elif clip == 'idle':
        rot('head', Z, 10 * math.sin(t + ph[2]) * SW); rot('head', X, 3 * math.sin(2 * t))
        rot('tail', Z, 10 * math.sin(t + ph[1]))
    elif clip in ('attack', 'spell'):
        w = ease(u / 0.42); s = ease((u - 0.42) / 0.12); r = ease((u - 0.7) / 0.3)
        k = w * (1 - s); hold = s * (1 - r)
        rot('head', X, -16 * k + 26 * hold)
        rot('leg_FL', X, -20 * k + 20 * hold); rot('leg_FR', X, -10 * k + 10 * hold)
    elif clip == 'slam':
        w = ease(u / 0.42); s = ease((u - 0.42) / 0.1); r = ease((u - 0.72) / 0.28)
        k = w * (1 - s); hold = s * (1 - r)
        rot('c0', X, -16 * k + 4 * hold); move('c0', (0, 0, 0.08 * H * k))
        rot('leg_FL', X, -20 * k); rot('leg_FR', X, -20 * k)
        rot('leg_BL', X, 18 * k); rot('leg_BR', X, 18 * k)
    elif clip == 'jump':
        air = 0.25 <= u <= 0.8
        for n, o in legs:
            rot(n, X, (-30 if 'F' in n else 30) if air else 0)
    elif clip == 'defeat':
        k = ease(u / 0.7)
        rot('c0', Y, 80 * k); move('c0', (0, 0, -0.25 * H * k))
        for n, o in legs:
            rot(n, X, 15 * k)
        rot('head', X, 25 * k)
    elif clip == 'stun':
        rot('head', X, 18); rot('head', Z, 10 * math.sin(t))
        move('c0', (0, 0, -0.06 * H))
    elif clip == 'hit':
        k = math.sin(math.pi * u) * (1 - 0.3 * u)
        rot('head', X, -18 * k)


def pose(clip, u):
    reset()
    if MESHY:
        h_pose(clip, u)
        return
    pr = a.profile
    if pr == 'quad':
        q_pose(clip, u)
        # the body still bobs and leans with the chain moves
        if clip in ('hit', 'idle'):
            rot('c0', X, (6 if clip == 'hit' else 1.2 * math.sin(2 * math.pi * u)) * (math.sin(math.pi * u) if clip == 'hit' else 1))
        return
    c_pose(clip, u)
    if pr == 'flyer':
        f_pose(clip, u)


# frames per clip, and whether it loops
CLIPS = {
    'idle': 96, 'walk': 26, 'run': 16, 'hit': 12, 'stun': 36, 'defeat': 36, 'jump': 24,
    'attack': 24, 'slam': 32, 'spell': 28, 'charge': 14,
}
order = ['idle', 'walk'] if a.npc else list(CLIPS)
arm.animation_data_create()
STEP = 2
for clip in order:
    n = CLIPS[clip]
    act = bpy.data.actions.new(clip)
    arm.animation_data.action = act
    for f in list(range(0, n + 1, STEP)) + ([n] if n % STEP else []):
        pose(clip, f / n)
        bpy.context.view_layer.update()
        for pb in pbs:
            pb.keyframe_insert('rotation_quaternion', frame=f)
            pb.keyframe_insert('location', frame=f)
            if not MESHY:
                pb.keyframe_insert('scale', frame=f)
    act.use_fake_user = True
    arm.animation_data.action = None
bpy.ops.object.mode_set(mode='OBJECT')
reset()

# ---------- textures and export ----------
for mat in body.data.materials:
    for node in mat.node_tree.nodes:
        if node.type == 'TEX_IMAGE' and node.image and node.image.size[0] > a.tex:
            node.image.scale(a.tex, a.tex)
root.name = os.path.splitext(os.path.basename(a.out))[0]
body.name = body.data.name = root.name + '_body'
arm.name = root.name + '_rig'
os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(a.out), export_format='GLB', export_yup=True, export_animations=True,
                          export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
                          export_image_format='JPEG', export_jpeg_quality=90, export_cameras=False, export_lights=False,
                          export_def_bones=False, export_apply=False)
print('WROTE', a.out, os.path.getsize(a.out), 'clips', ','.join(order), 'height', round(H, 3))
