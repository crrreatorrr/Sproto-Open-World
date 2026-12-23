"""One original sculpt per prop, exported with its lightweight distance mesh.
Run via npm run build:nature. Blender axes are X right, Y away, Z up.
"""
import json
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
BOUNDS = json.loads((HERE / "bounds.json").read_text())
PHI = pi * (3 - sqrt(5))


def v(x=0, y=0, z=0):
    return Vector((x, y, z))


Z = v(0, 0, 1)


def radial(a):
    return v(cos(a), sin(a))


def color(c):
    if isinstance(c, str):
        return Vector([(x / 255) ** 2.2 for x in bytes.fromhex(c)])
    return c


def mix(a, b, t):
    return color(a).lerp(color(b), t)


def material(name, emission=0, image=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = False
    nodes = mat.node_tree.nodes
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    paint = nodes.new('ShaderNodeVertexColor')
    paint.layer_name = 'Pigment'
    paint.location = (-460, 220)
    output = paint.outputs['Color']
    if image:
        nodes = mat.node_tree.nodes
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = image
        tex.location = (-780, 570)
        paint.location = (-790, 220)
        mul = nodes.new('ShaderNodeMixRGB')
        mul.blend_type = 'MULTIPLY'
        mul.inputs[0].default_value = 1
        mul.location = (-390, 310)
        mat.node_tree.links.new(output, mul.inputs[1])
        mat.node_tree.links.new(tex.outputs['Color'], mul.inputs[2])
        output = mul.outputs['Color']
    mat.node_tree.links.new(output, shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value = .88
    if emission:
        mat.node_tree.links.new(output, shader.inputs['Emission Color'])
        shader.inputs['Emission Strength'].default_value = emission
    return mat


class Mesh:
    def __init__(self, name, far):
        self.name = name
        self.far = far
        self.points, self.colors, self.faces, self.finish = [], [], [], []
        self.uv = []
        self.tile = None
        self.atlas = None
        if not far:
            if name in ('river_boulder','river_boulder_large','river_shoal','wf_basalt_columns',
                        'pacha_frozen_pool','pacha_ember_vent'):
                self.atlas = 'minerals'
                self.tile = 'river'
            elif any(k in name for k in ['boulder', 'rock_', 'storm_rock', 'crystal', 'prism',
                                          'lichen', 'stepping', 'hedge', 'zen_shrub']):
                self.atlas = 'terrain'
                self.tile = 'stone'
            elif any(k in name for k in ['azalea','fern','fiddlehead','flower','petal','mushroom',
                                           'lilypad','cattail','pumpkin','iris','buttercup','vines','thistle']):
                self.atlas = 'botany'
        # The layout random stream never depends on the amount of surface detail.
        self.r = Random(name).uniform
        self.jitter = Random(name + '-detail').uniform

    def point(self, p, c, coords=None):
        self.uv.append((self.tile, coords))
        self.points.append(p.copy())
        self.colors.append(color(c))
        return len(self.points)-1

    def face(self, ids, smooth=True, glow=False):
        self.faces.append(ids)
        self.finish.append((smooth, int(glow)))

    def join(self, a, b, smooth=True, glow=False, closed=True):
        for i in range(len(a) if closed else len(a)-1):
            j = (i+1) % len(a)
            self.face([a[i], a[j], b[j], b[i]], smooth, glow)

    def lathe(self, p, profile, sides, aspect=1, phase=0, tilt=None, warp=None,
              smooth=True, glow=False, caps=True):
        """Loft tinted rings. Optional warp cuts ribs, facets or veins into the surface."""
        prev = None
        for j, (h, radius, tint) in enumerate(profile):
            row = []
            for i in range(sides):
                a = phase + tau*i/sides
                q = v(radius*cos(a), radius*aspect*sin(a), h)
                c = color(tint)
                if warp:
                    q, c = warp(q, c, i, j, a)
                if tilt is not None:
                    q += tilt*h
                row.append(self.point(p+q, c))
            if prev:
                self.join(prev, row, smooth, glow)
            elif caps:
                self.face(row[::-1], False, glow)
            prev = row
        if caps:
            self.face(row, False, glow)
        return row

    def tube(self, coords, radii, shades, n=5, glow=False):
        tangent_u = None
        for i, p in enumerate(coords):
            axis = (coords[min(i+1, len(coords)-1)] - coords[max(i-1, 0)]).normalized()
            if tangent_u is None:
                tangent_u = axis.orthogonal()
            tangent_u = (tangent_u - axis*tangent_u.dot(axis)).normalized()
            tangent_v = axis.cross(tangent_u)
            ring = []
            for j in range(n):
                a = tau*j/n
                q = p + (cos(a)*tangent_u + sin(a)*tangent_v)*radii[i]
                ring.append(self.point(q, color(shades[i])*(.9+.14*cos(a))))
            if i:
                self.join(last, ring, glow=glow)
            last = ring
        self.face(last, False, glow)

    def blade(self, p, delta, width, arch, base, tip, *, side=None, fold=.18, steps=3, glow=False):
        """A folded leaf or petal with independently curved midrib and pointed ends."""
        if side is None:
            side = delta.cross(Z).normalized()
        if self.far:
            steps = 2
        prev_tile = self.tile
        if self.atlas == 'botany':
            self.tile = 'leaf' if color(base).y > color(base).x and not glow else 'petal'
            if self.tile == 'leaf' and self.name not in ('pacha_ice_petals','pacha_ember_flowers','pacha_glow_flowers'):
                base = mix(base,'8b9873',.42)
                tip = mix(tip,'ffffdf',.81)
            elif self.tile == 'leaf':
                self.tile = 'petal'
        root = self.point(p, base, (.5,0))
        last = []
        for i in range(1, steps):
            t = i/steps
            middle = p + t*delta + 4*arch*t*(1-t)
            w = width*sin(pi*t)**(.5 if self.tile == 'petal' else .67)
            c = mix(base, tip, t)
            row = [self.point(middle-side*w, c*.81, (.06,t))]
            if not self.far and fold:
                row.append(self.point(middle+Z*w*fold, c*1.17, (.5,t)))
            row.append(self.point(middle+side*w, c, (.94,t)))
            if last:
                self.join(last, row, closed=False, glow=glow)
            else:
                for j in range(len(row)-1):
                    self.face([root, row[j+1], row[j]], glow=glow)
            last = row
        end = self.point(p+delta, tip, (.5,1))
        self.tile = prev_tile
        for j in range(len(last)-1):
            self.face([last[j], last[j+1], end], glow=glow)

    def bud(self, p, r, tint, aspect=1, glow=False):
        c = color(tint)
        self.lathe(p, [(-r*.72, r*.41, c*.54), (0, r, c), (r*.75, r*.48, c*1.3)],
                   5, aspect, glow=glow)

    def fit(self):
        # Retain the old game-space bounds, including buried feet and hanging vines.
        x0, z0, ny1, x1, z1, ny0 = BOUNDS[self.name]
        target_min = v(x0, -ny0, z0)
        target_max = v(x1, -ny1, z1)
        for axis in range(3):
            low = min(p[axis] for p in self.points)
            high = max(p[axis] for p in self.points)
            scale = (target_max[axis]-target_min[axis])/(high-low)
            for p in self.points:
                p[axis] = target_min[axis] + (p[axis]-low)*scale

    def unwrap(self, me):
        """Separate projections for whole rocks, individual leaves and round fruit."""
        tiles = {'stone':(0,1),'moss':(1,1),'thicket':(0,0),'gem':(1,0),
                 'river':(0,1),'basalt':(1,1),'ice':(0,0),'lava':(1,0),
                 'leaf':(0,1),'petal':(1,1),'cap':(0,0),'rind':(1,0)}
        coords = me.uv_layers.new(name='Paint')
        lo = Vector(tuple(min(p[i] for p in self.points) for i in range(3)))
        hi = Vector(tuple(max(p[i] for p in self.points) for i in range(3)))
        for poly in me.polygons:
            # Box map whole planes, preserving the fine grain across adjacent facets.
            axis = max(range(3), key=lambda i: abs(poly.normal[i]))
            for j in poly.loop_indices:
                k = me.loops[j].vertex_index
                tile, pair = self.uv[k]
                if tile is None:
                    coords.data[j].uv = (.789,.893) if self.atlas == 'botany' else (.847,.303)
                    continue
                x,y,z = [(self.points[k][i]-lo[i])/(hi[i]-lo[i]) for i in range(3)]
                if pair is not None:
                    u,w = pair
                elif tile in ('moss','ice','lava'):
                    u,w = (x,y)
                else:
                    u,w = [(y,z),(x,z),(x,y)][axis]
                a,b = tiles[tile]
                coords.data[j].uv = ((a+.021+.958*u)*.5,(b+.021+.958*w)*.5)

    def export(self, collection, folder):
        self.fit()
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.points, [], self.faces)
        me.materials.append(MATTE)
        if any(glow for _, glow in self.finish):
            me.materials.append(GLOW)
        for poly, (smooth, glow) in zip(me.polygons, self.finish):
            poly.use_smooth = smooth
            poly.material_index = glow
        me.update()
        if self.atlas:
            self.unwrap(me)
        # Bake short-range occlusion into linear vertex colour. Keep thin leaf tips luminous.
        bvh = BVHTree.FromPolygons(self.points, self.faces)
        paint = me.color_attributes.new(name='Pigment', type='BYTE_COLOR', domain='POINT')
        reach = min(.55, .11*max(p.z for p in self.points)-.11*min(p.z for p in self.points))
        for vertex, attr, c in zip(me.vertices, paint.data, self.colors):
            n = vertex.normal
            u = n.orthogonal().normalized()
            w = n.cross(u)
            shade = 0
            for i in range(5):
                direction = (n + (u*cos(i*PHI)+w*sin(i*PHI))*(.35+i*.36)).normalized()
                d = bvh.ray_cast(vertex.co + n*reach*.015, direction, reach)[3]
                if d is not None:
                    shade += (1-d/reach)*.089
            tile = self.uv[vertex.index][0]
            if self.atlas and tile in ('basalt','river','ice','lava'):
                if tile == 'river' and self.name == 'wf_basalt_columns':
                    c = c.lerp(v(1,.62,.12),.44)
                elif tile == 'lava':
                    c = v(1,.66,.52)
                else:
                    c = mix(c,'fff9f7',.84)*min(1.21,.42+1.62*max(c))
            elif self.atlas and tile == 'gem':
                c = c.lerp(v(.5,.79,.87),.19)
            elif self.atlas and tile == 'rind':
                c = c.lerp(v(.96,.82,.68),.53) * (.52+.45*max(c))
            elif self.atlas and tile in ('stone','thicket','moss','cap'):
                lift = {'stone':.79,'thicket':.84,'moss':.66,'cap':.91}[tile]
                c = c.lerp(v(1,.97,.95),lift) * min(1.15,.38+1.22*max(c))
            attr.color = (c.x*(1-shade), c.y*(1-.87*shade), c.z*(1-.67*shade), 1)
        obj = bpy.data.objects.new(self.name, me)
        collection.objects.link(obj)
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        if self.atlas:
            obj['atlas'] = self.atlas
        path = folder / (self.name + ('-lod1' if self.far else '') + '.glb')
        bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_format='GLB',
                                  export_extras=True, export_vertex_color='ACTIVE', export_animations=False,
                                  export_texcoords=bool(self.atlas), export_normals=not self.far, export_yup=True)
        if self.atlas:
            for i in range(len(me.materials)):
                if not (i == 1 and self.name=='pacha_illusion_hedge'):
                    me.materials[i] = PAINTS[self.atlas][i]
        return obj


class Stone(Mesh):
    def block(self, p, w, d, h, tint, tilt=.12, n=8, roundness=False):
        """Differential erosion around one tilted course. The chips follow the grain."""
        c = color(tint)
        phase = self.jitter(0, tau)
        edges = [self.jitter(.84, 1.12) for _ in range(n)]
        def erode(q, col, i, j, a):
            r = edges[i]*self.jitter(.965,1.03)
            q.x *= r
            q.y *= r
            q.x += (q.z/h-.4)*w*tilt
            q.z += h*(tilt*.66*cos(a) + .047*sin(a*3+phase))*min(1, j)
            return q, col*(.97+.12*cos(a*3+phase)+self.jitter(-.08,.08))
        if roundness:
            sections = [(0,.65,.41),(.26,.98,.61),(.6,1,.9),(.88,.72,1.16),(1,.32,1.3)]
        else:
            sections = [(0,.9,.45),(.18,1,.69),(.69,.94,.91),(.94,.85,1.2),(1,.67,1.08)]
        if self.far:
            sections = [sections[0], sections[2], sections[4]]
        return self.lathe(p, [(h*z,w*r,c*s) for z,r,s in sections],
                          n, d/w, phase, warp=erode, smooth=roundness)

    def lichen(self, size, count, gold=False):
        # Project irregular colonies down onto the actual fractured rock, including ledges.
        self.tile = 'river' if gold else 'moss'
        bvh = BVHTree.FromPolygons(self.points, self.faces)
        hi = max(p.z for p in self.points)
        for j in range(count):
            p = radial(j*PHI)*self.jitter(.12,.92)*size
            tint = ('ffc556','e09134','f8e487') if gold else ('bad745','7aa142','8fbd39')
            for _ in range(1 if self.far else 3 if self.name=='grove_boulder' else 8):
                o = p + radial(self.jitter(0,tau))*self.jitter(.01,.16)*size
                hit, n, _, _ = bvh.ray_cast(o+Z*(hi+1), -Z)
                if hit is None or n.z < .39:
                    continue
                s = self.jitter(.037,.114)*size*(.46 if gold else 1)
                self.lathe(hit, [(-s*.31,s*1.27,'667637'),(s*.15,s*.74,tint[j%3])],
                           5, .84, j)
                # Conform both rings to the ledge tangent.
                for q in self.points[-10:]:
                    q.z -= ((q.x-hit.x)*n.x+(q.y-hit.y)*n.y)/n.z

    def crag(self):
        garden = self.name.startswith('zen')
        storm = self.name == 'pacha_storm_rock'
        lean = -.25 if garden else .22
        shades = ('545d7b','404365','7877a0') if storm else (
            ('686c70','83877a','a2a18c') if garden else ('858697','686c81','aba59f'))
        courses = [(-.25,.13,.8,.75,1.55),(.4,-.25,.57,.57,.99),(-.46,-.42,.56,.45,.58),
                   (.49,.48,.41,.5,1.31),(.71,-.47,.39,.39,.37)]
        if 'flat' in self.name or 'low' in self.name:
            courses = [(-.1,.06,1,.89,1),(.58,-.42,.52,.47,.61),(-.6,-.54,.38,.32,.4)]
        if self.name=='grove_boulder':
            courses = courses[:3]
        for j,(x,y,w,d,h) in enumerate(courses):
            self.block(v(x,y),w,d,h,shades[j%3],lean,5 if self.far or self.name=='grove_boulder' else 8)
        if not self.far and self.name != 'grove_boulder':
            for j in range(7):
                p = radial(j*PHI)*self.jitter(.76,1)
                self.block(p,.18,.13,self.jitter(.12,.31),shades[j%3],-.27,5)
        if storm:
            for i in range(5):
                self.prism(radial(i*PHI)*.73,1.32,.13,i*PHI,.41,True)
        else:
            self.lichen(1.02, (4 if self.far else 12) if garden else (2 if self.far or self.name=='grove_boulder' else 8))

    def stones(self):
        shoal = self.name == 'river_shoal'
        scree = 'snow' in self.name
        bank = 'boulder' in self.name
        loose = self.name == 'grove_stones'
        if bank:
            # Flattened, water-worn domes with a continuous colour wash over the crown.
            for j,(x,y,r,h) in enumerate([(-.25,.25,.71,.83),(.51,-.24,.58,.57),
                     (-.65,-.41,.39,.36),(.51,.55,.31,.34),(-.96,.18,.27,.29),
                     (-.13,-.69,.24,.18),(.23,-.77,.19,.14),(-.97,-.5,.16,.12),
                     (.94,.21,.19,.14),(.62,-.75,.12,.09),(-.27,-.43,.18,.22)]):
                if self.far and j>5:
                    break
                def worn(q,c,i,k,a):
                    q.z += (.18*q.x+.063*q.y)*sin(j+1.24)*min(1,k)
                    return q,c*(.84+.13*cos(3*a+j))
                profile = [(0,.67,'3e3840'),(.22,.96,'443e45'),(.5,1,'566780'),(.76,.86,'74879c'),
                           (.91,.61,'92a2bf'),(1,.28,'bdbfca')]
                if self.far:
                    profile = profile[::2]
                self.lathe(v(x,y),[(t*h,w*r,c) for t,w,c in profile],
                           7 if self.far else 14 if j<3 else 9,.81,j,warp=worn)
            return
        count = 30 if shoal else 7 if loose else 9
        for i in range(count):
            a = i*PHI
            s = (1-i/count)**.83*.32 + .12
            p = radial(a)*sqrt(i/count)
            p.y *= .56
            if i == 0 and scree:
                s = .79
            if i == 0 and not (shoal or loose):
                p.x -= .11
            c = ['7d8899','636e86','858a94','a29687'][i%4]
            if scree and i%3 != 2:
                c = 'd6eeff'
            if self.far and i >= count*.68:
                break
            self.block(p, s, s*.78, s*self.r(.66,1.09), c,.12,5 if self.far or loose else 9,True)
        if 'lichen' in self.name and not self.far:
            self.lichen(.94,9)

    def steps(self):
        for i in range(5):
            p = v(-2.6+1.3*i,.7*sin(pi*i*.3-.4),-.06)
            self.block(p,.54,.41,.24,['9c9990','8c8d84','a59d8a'][i%3],.045,7 if self.far else 11)

    def basalt(self):
        # The same nine posts as src/content/world/propSolids.ts, with Y reversed.
        self.tile = 'basalt'
        posts = [(0,0,.8,6),(1.42,.12,.75,3.9),(.58,1.42,.7,3.4),(-.82,1.12,.72,5.3),
                 (-1.46,-.07,.76,5.3),(-.65,-1.43,.7,5.3),(.78,-1.19,.76,3.9),
                 (.4,-2.35,.56,.9),(-1.4,-2,.51,.55)]
        for i,(x,y,r,h) in enumerate(posts):
            c = color(['566176','505564','616879','565775'][i%4])
            row = [(-1,r,'30384f'), (h-.13,r,c), (h,r*.87,c*1.58)]
            if not self.far:
                level = h*.69
                row[1:1] = [(h*.17,r*1.04,c*.81),(level-.09,r,c*.89),
                            (level,r*.95,c*.62),(level+.045,r,c*1.14)]
            self.lathe(v(x,y),row,6,1,i*.63,smooth=False)
        if not self.far:
            self.lichen(2.3, 10, True)
            for i in [2,1,4,6]:
                x,y,r,h = posts[i]
                for j in range(5):
                    self.blade(v(x,y,h-.02), radial(j*PHI)*.32+Z*.22,.049,Z*.15,
                               '84af49','eaeb81',steps=3)

    def prism(self, p, height, radius, a, tilt, ice=False):
        self.tile = 'gem'
        shades = ['4e518d','477fbb','87e6fa','deffff'] if ice else ['146473','13b7bc','77faf7','f0ffff']
        def facets(q, c, i, j, ang):
            q.z += (.036*height*cos(ang)) if j else 0
            return q, c*(.26+.79*(i%3)/2)
        rings = [(0,radius*.85,shades[0]), (.76*height,radius,shades[2]),
                 (height,.035*radius,shades[3])]
        if not self.far:
            rings[1:1] = [(.34*height,radius,shades[1]), (.704*height,radius,shades[2])]
        self.lathe(p,rings,6,1,a,radial(a)*tilt,facets,False,True)
        self.tile = 'stone'

    def minerals(self):
        for i in range(5 if self.far else 10):
            self.block(radial(i*PHI)*.39,.29,.24,.24+.22*sin(i)**2,'455469',.31,5 if self.far else 7)
        ice = self.name.startswith('alpine')
        for i in range(5 if self.far else 11):
            a = .36+i*PHI
            h = [1.61,1.05,.94,.83,.62,.32,.43,.57,.48,.39,.63][i]
            self.prism(radial(a)*(.48 if i else 0)+v(z=.08), h, .09+.079*h, a, .24 if i==0 else .58, ice)

    def pool(self):
        fire = 'vent' in self.name
        c = ['ff5e16','ffcc41','ac3222'] if fire else ['93eaff','b9f6ff','649ac6']
        self.tile = 'ice' if not fire else 'lava'
        self.lathe(v(), [(0,.96,c[2]),(.16,.94,c[0]),(.17,.53,c[1])],24,glow=fire)
        self.tile = 'basalt' if fire else 'ice'
        for i in range(14):
            a = tau*i/14
            s = self.r(.18,.31)
            self.block(radial(a)*.93,s,s*.79,self.r(.28,.61) if fire else .21,
                       ['5c4251','59333c','443c4e'][i%3] if fire else 'd7f4ff',
                       .14,5 if self.far else 7)
        if not self.far:
            # Split the crust into offset, broken plates. Lit seams stay below the plates.
            for j in range(10):
                a = j*tau/10
                def rim(i):
                    return radial(i*tau/10)*(.33+.15*sin(9*i))
                corners = [rim(j),radial(a)*.91,radial(a+tau/10)*.91,rim(j+1)]
                center = sum(corners,v())/4
                self.tile = 'basalt' if fire else 'ice'
                tint = '35202c' if fire else '72adc9'
                ring = [self.point(q.lerp(center,.09)+Z*.175,tint) for q in corners]
                upper = [self.point(q.lerp(center,.18)+Z*self.r(.18,.203),tint) for q in corners]
                self.join(ring,upper,False)
                self.face(upper,False)


class Garden(Stone):
    def rosette(self, p, size, count, colors, width=.15, lift=.56, simple=False):
        for i in range(count):
            d = radial(i*PHI + p.x*7)
            t = (i+.5)/count
            reach = (1-t*.56)*size
            rise = lift*(.45+t)*size
            self.blade(p, d*reach+Z*rise, size*width, Z*.31*size, colors[0], colors[1+i%2],
                       steps=2 if simple else 6 if self.name.startswith('pacha') else 3, fold=0 if simple else .35)

    def blossom(self, p, r, colors, phase=0, long=False, glow=False, count=6):
        # Bell-shaped corollas lift out of the throat and roll back towards the ground.
        for j in range(count):
            d = radial(phase + tau*j/count)
            h = r*(.18+.14*sin(j*2.7+phase))
            length = r*(1+.09*sin(j*4))
            if self.far or not long:
                if self.name=='zen_azalea':
                    # Tilt the bells out of the shrub and furl the petal lips.
                    axis = v(p.x,p.y,.14+.41*p.z).normalized()
                    u = axis.cross(Z).normalized()
                    d = u*d.x+axis.cross(u)*d.y
                    self.blade(p,d*length+axis*(h+.22*r),r*.465,-axis*r*.185,colors[0],colors[2],
                               side=d.cross(axis),steps=4,fold=-.12)
                    continue
                self.blade(p, d*length+Z*(h+r*.23), .425*r, Z*r*.18, colors[0],colors[2],
                           steps=3, fold=-.28, glow=glow)
                continue
            side = d.cross(Z)
            self.tile = 'petal'
            last = None
            for t,w,z,c in [(0,.048,0,colors[0]),(.27,.145,.38,colors[0]),(.45,.193,.56,colors[1]),
                            (.69,.218,.65,colors[2]),(.84,.176,.58,colors[2]),(.98,.09,.36,colors[2]),
                            (.966,.049,.226,colors[2]),(.9,.009,.18,colors[2])]:
                mid = p + d*(length*t) + Z*(r*z + h*t)
                row = [self.point(mid+side*r*w*x+Z*(.22*r*w*abs(x)),
                                  color(c)*(.54 if x else 1.36),(.5+.46*x,.93*t)) for x in [-1,0,1]]
                if last:
                    self.join(last,row,closed=False,glow=glow)
                last = row
        self.tile = None
        if self.name=='zen_azalea':
            return
        if not long:
            self.lathe(p,[(0,r*.213,'ed8422'),(.29*r,r*.185,'ffdb52')],6,glow=glow)
        if not self.far and long:
            for j in range(4):
                tip = p + radial(j*pi/2)*(.223*r) + Z*(.895*r)
                self.tube([p,tip],[.022*r,.016*r],['ffa625','fff0a1'],3,glow)
                self.bud(tip,.053*r,'ffe56a',glow=glow)

    def lilies(self):
        pads = [(-1,.3,.5),(-.25,-.45,.42),(.55,.35,.55),(1.2,-.35,.38),(.3,-.05,.3),
                (-1.25,-.55,.32),(-.55,.65,.28),(1,.75,.3),(.05,.75,.22),(1.35,.25,.22)]
        for i,(x,y,r) in enumerate(pads):
            p = v(x,y,.003*i+.024)
            if i==0:
                self.lathe(p, [(-.024,.027,'646f36'),(.002,.036,'91ab46')],5)
            phase = i*PHI
            self.tile = 'leaf'
            center = self.point(p,'edffb4',(.5,.1))
            n = 10 if self.far else 22
            last = None
            for j in range(n+1):
                a = phase+(tau-.33)*j/n
                d = radial(a)
                m = p+d*r*(.97+.032*sin(6*a)) + Z*.014
                edge = self.point(m, ['958978','889ca2','ba9867'][i%3], (.5+.32*cos(4*a),.94))
                if self.far:
                    if j:
                        self.face([center,outer,edge])
                else:
                    rib = self.point(p+d*.61*r+Z*.021, 'a59887' if j%2 else 'e6ccac',(.5+.21*cos(4*a),.63))
                    lip = self.point(m+d*.045*r+Z*.007,'ffcc7b' if j%3 else 'e0af5a',(.5+.34*cos(4*a),.95))
                    if j:
                        self.face([center,last[0],rib])
                        self.join(last,[rib,edge,lip],closed=False)
                    last = [rib,edge,lip]
                outer = edge
            self.tile = None
            if i in [0,2]:
                for layer in range(1 if self.far else 2):
                    for j in range(8):
                        d = radial(j*pi/4+.38*layer)
                        self.blade(p+Z*.026, d*(.32-.147*layer)+Z*(.134+.072*layer),
                                   .092, -Z*.044,'fa7d93' if i else 'ffc4ab','fffbea',fold=-.27,steps=5)
                self.bud(p+Z*.134,.068,'ffca34')
                if not self.far:
                    for j in range(9):
                        d = radial(j*tau/9)
                        self.tube([p+Z*.115,d*.063+p+Z*.199],[.009,.006],['ff7826','ffcb29'],3)
            if i==3:
                self.tube([p,p+Z*.12,p+Z*.168,p+Z*.222],[.013,.02,.052,.008],
                          ['486137','5e9342','ff8f96','fff6dc'],5)

    def reeds(self):
        cattails = self.name == 'river_cattails'
        if cattails:
            for k in range(7):
                self.rosette(radial(k*PHI)*.32,.59,4 if self.far else 9,['42562d','8fa039','adb953'],.061,.96)
        for i in range(6 if cattails else 4):
            a = PHI*i
            d = radial(a)
            p = d*self.r(.09,.25 if cattails else .61)
            h = self.r(1.29,1.88) if cattails else self.r(1.13,1.66)
            axis = Z + d*self.r(.1,.3)
            stem = p+axis*h
            self.tube([p,stem],[.025,.016],['496535','b6b456'],3 if self.far else 5)
            if cattails:
                profile = [(-.409,.037,'5c3425'),(-.367,.062,'884022'),(-.052,.058,'ad622e'),
                           (0,.031,'d89854'),(.012,.009,'764426'),(.098,.004,'efc481')]
            else:
                profile = [(-.18,.012,'8a7b39'),(-.076,.04,'dbac54'),(.117,.004,'ffe39b')]
            if self.far:
                profile = [profile[0],profile[1],profile[-1]]
            self.lathe(stem,profile,4 if self.far else 7,tilt=axis-Z)
            for j in range(4 if self.far else 8):
                aim = radial(j*PHI+a)
                length = self.jitter(.34,1.26 if cattails else 1.5)
                self.blade(p,aim*self.jitter(.38,.98) + Z*length, self.jitter(.032,.069),
                           Z*self.jitter(.26,.72)-aim*.21,'355c37',
                           ['c0cb47','9cb533','e0bd51','81bd4f'][j%4],steps=8 if cattails else 3)

    def fern(self):
        patch = self.name.startswith('wet')
        for i in range(11 if not self.far else 7):
            d = radial(i*PHI)
            w = Z.cross(d)
            h = .17 + .044*i
            reach = .86 - .047*i
            def spine(t):
                return d*(t*reach)+Z*(t*h+.32*sin(t*pi))
            steps = 4 if self.far else 8
            for j in range(steps):
                t = j/steps
                u = (j+1)/steps
                a = spine(t)
                b = spine(u)
                width = .014
                self.face([self.point(a+w*width,'708f38'), self.point(a-w*width,'518036'),
                           self.point(b-w*width,'95c452'), self.point(b+w*width,'bcda5f')])
                factor = .51+.49*sin(pi*t)
                for sign in [-1,1]:
                    delta = (b-a)*.73 + sign*w*factor*(.158-.095*t) + Z*(.056-.071*t)
                    self.blade(a+(b-a)*.21,delta,.04*factor,(b-a)*.24+Z*.022,'307447',
                               mix('80b242','ddee63',t),side=(delta.cross(Z)).normalized(),
                               fold=0,steps=3 if i<6 else 4)
        if not self.far:
            self.rosette(v(),.49,15,['415c39','699342','718e37'],.14,.53)
            for j in range(4 if patch else 2):
                d = radial(-1.3+j*2.1)
                h = .53+.112*j
                points = [v(),d*.27+Z*h*.65]
                for i in range(13):
                    a = pi*(1-i*.158)
                    points.append(d*.38+Z*h+(d*cos(a)+Z*sin(a))*(.09-i*.005))
                self.tube(points,[.021]*len(points),['82aa3a']*5+['d9ce45']*10,5)

    def vines(self):
        for i in range(10):
            start = v(-1.4+i*.31,self.r(-.15,.15))
            length = self.r(2.4,5.1)
            points = [start + v(.13*sin(i+t*.86),.13*cos(i+t*.81),-length*t/9) for t in range(10)]
            self.tube(points,[.026-.002*j for j in range(10)],['558039']*10,3)
            for j,p in enumerate(points[:-1]):
                d = v((1 if j%2 else -1)*.21, -.14, -.35)
                self.blade(p,d,.124,Z*.04,'327546','a8c945',side=v(1,0,.18),steps=3)

    def pumpkin(self):
        # Use the same rib centres and shoulder in both meshes so the fruit
        # doesn't change shape when the distance mesh takes over.
        profile = [(-.15,.525,'ae4611'), (.021,.79,'ed7116'),
                   (.322,.926,'ff881d'), (.598,.895,'ff9420'),
                   (.812,.761,'ff9f2c'), (.922,.59,'ffad36'), (.957,.387,'ffb03a'),
                   (.882,.187,'e06b1a'), (.813,.068,'9b4519')]
        if self.far:
            profile = [profile[i] for i in (0,1,2,4,6,8)]
        ribs = 10
        samples = 2 if self.far else 4
        sides = ribs*samples

        def lobe(q, c, i, j, a):
            # Narrow seams with a rounded belly and a puckered crown.
            swell = sin(pi*(i % samples)/samples)**.61
            seam = 1-swell
            size = 1 + .021*cos(3*a+.4) + .013*sin(5*a)
            radius = size * (1 - (.094 if self.far else .115)*seam)
            crown = max(0, q.z-.56)
            q.z += crown*(.03*sin(3*a)-.113*seam)
            if self.far:
                c = v(c.x, .46*c.y, .33*c.z)
            return v(q.x*radius, q.y*radius, q.z), c*(.27+.75*swell)

        self.tile = 'rind'
        self.lathe(v(),profile,sides,warp=lobe)
        # Vary the sampled strip on each rib while sharing UVs at the seams.
        edges = [.08,.67,.23,.94,.14,.81,.33,.87,.21,.73]
        for i in range(len(self.points)):
            row, column = divmod(i, sides)
            rib, offset = divmod(column, samples)
            u = edges[rib] + (edges[(rib+1) % ribs]-edges[rib])*offset/samples
            self.uv[i] = ('rind',(u,row/(len(profile)-1)))
        self.tile = None
        rind = BVHTree.FromPolygons(self.points, self.faces)

        # A flared stalk seated in the dimple, curving away from the larger leaf.
        stalk = [(v(0,0,.8),.146,'65401b'), (v(0,0,.92),.092,'88612d'),
                 (v(-.034,.008,1.06),.071,'6e7535'), (v(-.096,.026,1.168),.058,'78853c'),
                 (v(-.184,.037,1.225),.053,'889642'), (v(-.266,.033,1.234),.059,'aaae51'),
                 (v(-.282,.031,1.232),.046,'ebc276')]
        if self.far:
            stalk = [stalk[i] for i in (0,2,3,5)]
        start = len(self.points)
        self.tube(*zip(*stalk), n=5 if self.far else 10)
        if not self.far:
            # Carry five woody ridges up the bend to the cut end.
            for i in range(start, len(self.points), 2):
                center = stalk[(i-start)//10][0]
                self.points[i] = center.lerp(self.points[i], .81)
                self.colors[i] *= .61
        foliage_start = len(self.faces)

        # The two runners arch over opposite shoulders, then follow the ground.
        runners = [
            [v(0,0,1.02),v(.25,.102,1.061),v(.476,.138,1.033),v(.694,.149,.954),
             v(.878,.04,.79),v(.935,-.176,.657),v(.862,-.51,.572),v(.732,-.675,.47),
             v(.519,-.853,.404),v(.326,-.912,.215),v(.143,-.893,.08),v(-.058,-.967,.014)],
            [v(-.041,0,1.03),v(-.226,.125,1.1),v(-.479,.19,1.074),v(-.733,.073,.944),
             v(-.849,-.192,.826),v(-.892,-.318,.642),v(-.876,-.425,.445),v(-.81,-.492,.214),
             v(-.761,-.436,.066),v(-.625,-.596,.041),v(-.477,-.79,.015),v(-.338,-.896,.037)]]
        for path in runners:
            if self.far:
                path = [path[i] for i in (0,2,3,4,5,7,9,10,11)]
            self.tube(path,[.036-.0015*i for i in range(len(path))],
                      ['56702a','9daa43','758432']*4,3)

        outline = [(0,.02),(.214,.423),(.28,.328),(.552,.473),
                   (.62,.239),(.726,.286),(1,.004)]
        if self.far:
            outline = [outline[i] for i in (0,3,6)]
        leaves = []

        def leaf(root, angle, length, slope, tilt=0):
            start = len(self.faces)
            d = radial(angle)
            side = Z.cross(d)
            self.tile = 'leaf'
            last = None
            for t, width in outline:
                row = []
                for f in ((-1,1) if self.far else (-1,0,1)):
                    y = f*width*1.04
                    height = .14*sin(pi*t) - slope*t**1.84 - abs(y)*.21 + tilt*y
                    p = root + length*(d*t + side*y + Z*height)
                    tint = mix('385225','8ca33d',t) if self.far else mix('aebe89','f4eeb6',t)
                    row.append(self.point(p,tint*(1-.46*abs(y)),(.5+y*.94,t)))
                if last:
                    self.join(row,last,closed=False)
                last = row
            self.tile = None
            leaves.append((start,len(self.faces)))

        for angle, length, lift, slope in [(-.59,.544,.10,.49), (.85,.465,.15,.28),
                                           (1.98,.58,.34,.35), (3.51,.566,.148,.48)]:
            root = v(-.031,.008,1.041) + radial(angle)*.237 + Z*lift
            self.tube([v(-.034,.008,1.04),root],[.02,.012],['667335','afbc51'],3)
            leaf(root,angle,length,slope,.11)

        # Turn the lower leaves sideways to frame the fruit instead of covering its face.
        for runner, i, angle, length, slope, tilt in [
                (0,4,.71,.415,.73,.33), (0,5,-.32,.401,.83,-.51),
                (0,7,-.21,.512,.69,.46), (0,9,-.49,.494,.48,-.36),
                (0,10,-1.39,.313,.28,.25), (1,3,2.4,.421,.82,.22),
                (1,4,3.22,.486,.765,-.54), (1,6,3.97,.503,.669,.29),
                (1,8,2.84,.377,.269,-.27), (1,9,4.02,.421,.24,.24),
                (1,10,4.79,.335,.184,-.23)]:
            if not self.far or i in (3,4,5,7,9,10):
                leaf(runners[runner][i],angle,length,slope,tilt)

        if not self.far:
            # Coil the free tips in different planes.
            def spiral(origin, angle, radius, rise):
                direction = radial(angle)
                center = origin + direction*(1.27*radius) + Z*rise
                curl = [origin]
                for j in range(13):
                    a = 2.24 - .66*j
                    curl.append(center + (direction*cos(a)+Z*sin(a))*radius*(1-.068*j))
                self.tube(curl,[.019-.00089*i for i in range(len(curl))],
                          ['98b339']*len(curl),3)
            spiral(v(-.067,-.053,1.102), -2.085,.114,.047)
            spiral(runners[0][-1], -2.88,.121,.106)
            spiral(runners[0][5], .33,.114,.197)
            spiral(runners[1][4], 3.31,.118,.141)

        foliage = BVHTree.FromPolygons(self.points, self.faces[foliage_start:])
        if rind.overlap(foliage):
            raise ValueError('Pumpkin foliage intersects the rind')

        # Check leaf surfaces independently. Their petioles deliberately
        # meet the runners, but the blades must not cut through each other.
        blades = [BVHTree.FromPolygons(self.points,self.faces[a:b]) for a,b in leaves]
        if any(blade.overlap(other) for i,blade in enumerate(blades) for other in blades[:i]):
            raise ValueError('Pumpkin leaves intersect')

    def crops(self):
        for i in range(7):
            for j in [-1,1]:
                p = v((i-3)*.57,j*.43,-.15)
                h = self.r(.42,.64)
                self.rosette(p,h,5 if self.far else 8,['235c39','91b934','bed748'],width=.21,
                             lift=.88,simple=True)
                if not self.far:
                    self.lathe(p+Z*h*.51,[(0,.11,'5e9c34'),(.18,.17,'a9ce4d'),(.29,.076,'cadd66')],5)

    def shrub(self):
        hedge = self.name=='grove_hedge'
        snow = 'snow' in self.name
        base = '1f5438' if not snow else '205569'
        high = '80b844' if not snow else '70b6be'
        # Continuous interior gives hedges depth from below their leaves.
        def square(q,c,i,j,a):
            k = (abs(cos(a))**6+abs(sin(a))**6)**(-1/6)
            return v(q.x*k,q.y*k,q.z), c*(.86+.18*sin(a*3))
        if self.atlas == 'terrain':
            self.tile = 'thicket'
        if hedge:
            self.lathe(v(), [(0,.86,base),(.44,.95,'356e3d'),(1.62,.98,'579836'),
                             (1.92,.84,high),(1.99,.45,'96c849')],12,warp=square)
        elif self.far or (self.name != 'zen_azalea' and not snow):
            self.lathe(v(), [(0,.42,base),(.47,.91,base),(.89,.79,'427e46' if not snow else '4a7978'),
                            (1.23,.43,high)],10)
        count = 34 if hedge else 60 if self.name=='zen_azalea' else 40
        if self.far:
            count = 14
        for i in range(count):
            d = radial(PHI*i)
            f = (i+.5)/count
            h = .27+f*(1.62 if hedge else 1.02)
            radius = (.92/max(abs(d.x),abs(d.y)) if hedge else .89*sqrt(max(0,1-((h-.51)/.82)**2)))
            p = d*radius + Z*h
            if hedge and f>.85:
                p = d*(1-f)*5+Z*1.91
            shade = mix('559145' if not snow else '4c8684',high,f)
            if not hedge and not self.far:
                self.tube([v(), p*.71, p], [.036,.027,.013],['63402a','77543a',base],3)
            for k in range(3 if hedge or self.far else 6):
                direction = radial(PHI*i+k*1.7)
                self.blade(p-d*.055,direction*.359+Z*self.jitter(-.16,.31), .129, Z*.093,
                           base, shade*self.jitter(.9,1.53), steps=2 if hedge else 3,fold=0 if hedge or self.name=='zen_azalea' else .25)
            if self.name=='zen_azalea' and (i%2==0 if self.far else i in (7,11,13,16,19,22,25,28,31,34,37,40,43,46,49,52,55,57,59)):
                self.blossom(p+d*.221+Z*.148,.244+.038*sin(i),['e72840','ff354c','ff899a'],i,count=5)
                if not self.far:
                    self.bud(p+d*.285+Z*.19,.031,'ff6582')
            if snow and i%6==0 and not self.far:
                self.block(p+Z*.13,.255,.213,.113,'e1f5ff',.08,7,True)
            if snow and i%4==0:
                for j in range(2 if not self.far else 1):
                    self.bud(p+d*.134+Z*(.04+.11*j),.079,'f0493e' if j else 'ff8968')

    def meadow(self):
        iris = 'iris' in self.name
        wild = 'wild' in self.name
        n = (12 if self.far else 22) if wild else 6 if iris else (6 if self.far else 11)
        for i in range(n):
            d = radial(i*PHI)
            origin = d*sqrt(i/n)*(.83 if wild else .28)
            height = self.r(.43,.81) if wild else self.r(.5,.94)
            p = origin+d*.095+Z*height
            self.tube([origin,p],[.013,.008],['376a45','8fab40'],3)
            if wild and i%3==0:
                for j in range(3 if self.far else 8):
                    aim = radial(j*PHI)
                    base = p-Z*j*.033
                    self.tube([base, base+aim*.051+Z*.039,base+aim*.072+Z*.069],
                              [.019,.037,.023],['413a82','6251ad','a89bff'],4)
            else:
                colors = (['ffd842','967adf','a689ff'] if iris else
                          ['ffbb21','fff7f1','fffbec'] if wild and i%3==1 else
                          ['ff9627','ffc72a','ffe650'])
                self.blossom(p,.15 if iris else .129,colors,i,long=iris,count=6 if iris else 7)
            for k in range(3 if self.far else 11 if wild else 6):
                aim = radial(k*PHI+i)
                self.blade(origin,aim*(.28 if wild else .19)+Z*self.jitter(.19,.65)*(.99 if not iris else 1.66),
                           .039,Z*.072,'2a663f','94c64e',steps=2,fold=0 if wild else .25)
            if wild and i%2==0 and not self.far:
                top = p+d*.18+Z*.218
                self.tube([origin,p,top],[.009,.006,.004],['819238','b99e46','ddbf76'],3)
                for j in range(5):
                    self.blade(top-(d*.036+Z*.044)*j,radial(j*PHI)*.048+Z*.116,.022,Z*.01,
                               'c89a42','f6e085',steps=2,fold=0)

    def fantasy(self):
        colors, leaves = {
            'pacha_ember_flowers': (['fff558','ff7723','ae2840'],['162337','30585e','938961']),
            'pacha_ice_petals': (['fee597','4fc7fe','d7feff'],['153c67','567ecd','5caacf']),
            'pacha_glow_flowers': (['fbff91','fe7ab5','b250f2'],['253a63','50aa94','64ce92'])
        }[self.name]
        for i,(x,y,h,r) in enumerate([(-.08,.08,.85,.42),(.304,-.15,.54,.322),(-.317,-.21,.36,.297)]):
            p = v(x,y)
            top = p + radial(i*PHI)*.088 + Z*h
            self.tube([p, p.lerp(top,.54)+v(-.062,0), top],
                      [.035,.023,.015],leaves,4 if self.far else 6)
            self.rosette(p,.51,5 if self.far else 12,leaves,.166,.72)
            self.blossom(top,r,colors,i,True,True,7)
            if not self.far:
                for j in range(2):
                    self.blade(p.lerp(top,.36+.2*j),radial(i+j*pi)*.288+Z*.22,
                               .071,Z*.067,leaves[0],leaves[2])

    def mushrooms(self):
        # Fan the caps out from a shared mossy mound. The youngest caps are
        # rounder and closer to the ground than the broad open parasols.
        colony = [(-.097,.105,1.34,.579, .223,-.457,48),
                  (.619,.169,.821,.336,-.16,-.412,32),
                  (-.557,-.142,.59,.25,.32,-.31,20),
                  (.212,-.419,.391,.183,-.12,-.08,16),
                  (-.061,-.518,.279,.108,.11,.08,12)]
        for j,(x,y,h,r,lean,pitch,segments) in enumerate(colony):
            if self.far and j>=4:
                break
            n = (10 if j<2 else 6) if self.far else segments
            center = v(x,y,h)
            foot = v(.725*x-.052,.76*y)
            bend = v(.138 if j==0 else -.107*x,-.063)
            # Share the neck ring between the stem and the gills. A lower
            # segment count along the curved stem leaves room for fine pleats.
            neck = center-Z*r*.684
            stem = [(foot,.335,'241728'), (foot.lerp(neck,.2)-bend*.19,.238,'533e4d'),
                    (foot.lerp(neck,.48)+bend*.32,.19,'775960'),
                    (foot.lerp(neck,.78)+bend*.41,.172,'857b8d'), (neck,.154,'55bde8')]
            if self.far:
                stem = stem[::2]
            step = 2 if self.far or j>=2 else 4
            last = None
            for origin,width,tint in stem:
                row = []
                for i in range(0,n,step):
                    a = i*tau/n
                    ridge = .85+.147*cos(5*a+j)
                    p = origin + radial(a)*(width*r*(.89+.12*ridge))
                    row.append(self.point(p,color(tint)*ridge))
                if last:
                    self.join(last,row,glow=True)
                last = row

            def ring(width, z, shade, fluted=False):
                row = []
                for i in range(n):
                    a = tau*i/n
                    wave = .081*sin(3*a+j)+.058*cos(5*a-j)+.018*cos(7*a+j)
                    span = width*(1+wave*.63)
                    p = radial(a)*span
                    bulge = .21*(1-width) if j>=3 and z>0 else 0
                    p.z = z + bulge + width*(lean*cos(a)+pitch*sin(a)) + width**2*wave
                    c = color(shade)
                    if fluted and i%2:
                        p.z -= .043
                        # Keep the blue light on the raised ribs, fading into teal between them.
                        c = v(.27*c.x, .41*c.y, .22*c.z)
                    if z>0:
                        p.x += .075*z*sin(j+1)
                    uv = (.5+.449*p.x,.5+.449*p.y)
                    row.append(self.point(center+r*p,c,uv))
                return row

            # One pleated gill surface, bright at the throat and dark at the rim.
            inner = ring(.239,-.407,'88efff',not self.far)
            for i in range(n):
                old = i//step
                new = (i+1) % n
                self.face([last[old],inner[new],inner[i]],glow=True)
                if new % step == 0:
                    self.face([last[old],last[new//step],inner[new]],glow=True)
            outer = ring(.557,-.247,'49aeff',not self.far)
            lip = ring(.912,-.153,'2f4065')
            self.join(inner,outer,glow=True)
            self.join(outer,lip,glow=True)

            # Duplicate the lip for a continuous rolled edge with separate cap UVs.
            self.tile = 'cap'
            cap = [(.912,-.153,'4b1c75'),(1,-.072,'8338ab'),(.966,.124,'a856dc'),
                   (.69,.292,'945ae0'),(.423,.548,'a26ef6'),(.195,.594,'ceb1ff')]
            if self.far:
                cap = [cap[i] for i in (0,2,5)]
            last = None
            for width,z,tint in cap:
                row = ring(width,z,tint)
                if last:
                    self.join(last,row)
                last = row
            self.face(last)
            self.tile = None

        # Clumps of curled indigo leaves and patches of gold-green undergrowth.
        self.tile = 'leaf'
        self.lathe(v(),[(0,.532,'40334a'),(.11,.56,'716654'),(.166,.34,'979673')],
                   8 if self.far else 13,.76)
        self.tile = None
        for j in range(5 if self.far else 14):
            a = j*PHI
            p = v(.49*cos(a),.33*sin(a),.09)
            for k in range(4 if self.far else 7):
                d = radial(a+k*PHI)
                height = self.r(.064,.231) * (1.31 if p.y>0 else .73)
                size = self.r(.135,.31)
                self.blade(p,d*size+Z*height,size*.224,Z*(height*.49+.044),
                           '37234b', ['61739a','8a5571','abbb51','417d72'][j%4],
                           steps=3,fold=.36)
        if not self.far:
            for j in range(7):
                a = PHI*j
                p = v(.574*cos(a),.488*sin(a))
                s = self.r(.071,.165)
                self.block(p,s,s*.74,s*.795,['695351','746173','6e6e73'][j%3],.19,5)

    def maze(self):
        # Keep the passage clue at the original five world-space offsets.
        self.tile = 'thicket'
        illusion = 'illusion' in self.name
        def clipped(q,c,i,j,a):
            # The interaction plane on the Glade side sits immediately behind
            # the old 0.8 m face. Keep the face continuous across section joins.
            x,y = cos(a),sin(a)
            k = max(abs(x),abs(y))
            return v(q.x/k,q.y/k,q.z),c*(1+.2*cos(3*a))
        for j in range(6):
            start = len(self.points)
            p = v(-5+2*j,0)
            h = 3.15+.05*sin(j*PHI)
            rings = [(0,1.021,'254539'),(.4,1.025,'4c8061'),(h-.41,1.027,'78a764'),(h,.91,'adce6d')]
            self.lathe(p,rings,8 if self.far else 16,.78,warp=clipped)
            for i in range(start,len(self.points)):
                q = self.points[i]-p
                self.uv[i] = ('thicket',(.5+.43*q.x,.04+.91*q.z/h))
            if not self.far:
                for k in range(16):
                    side = (-1)**k
                    a = p+v(.92*sin(k*PHI),.782*side,self.jitter(.2,2.93))
                    self.blade(a,v(.29*cos(k),side*.039,.21*sin(k)),.104,Z*.103,
                               '4f8244','b6d669',fold=0)
        if illusion:
            # The old five mint markers remain visible from the Glade side.
            for i in range(5):
                p = v(-4+2*i,-.85,1+i%2)
                self.lathe(p,[(-.133,.013,'79c89c'),(0,.12,'caffec'),(.133,.013,'e7ffff')],
                           4,glow=True,smooth=False)

    def thistle(self):
        coords = [v(),v(-.14,.1,2),v(.23,-.2,4.1),v(-.05,.13,7),v(.18,0,9.4)]
        self.tube(coords,[.67,.59,.4,.36,.46],['285341','4a8861','68a556','437366','7368af'],8)
        for j in range(3):
            self.rosette(coords[j],1.62-.16*j,8,['203654','54b470','638485'],.16,.91)
        tip = coords[-1]
        self.lathe(tip,[(-1,.36,'386561'),(-.25,1.04,'654698'),(.77,1.26,'ad5aed'),
                        (1.28,.78,'e088ff')],11)
        for i in range(21 if not self.far else 10):
            d = radial(i*PHI)
            self.blade(tip+d*.43-Z*.61,d*1.08+Z*1.85,.31,d*.36,'614385','ce8ef5')
            self.blade(tip+Z*.91,d*self.r(.28,1.15)+Z*self.r(1.21,2.32),.18,Z*.36,
                       'a948fc','ffd585',glow=True)


RECIPES = {
    'crag': 'grove_boulder mtn_boulder mtn_boulder_flat mtn_rock_large zen_rock_moss zen_rock_low pacha_storm_rock',
    'stones': 'grove_stones river_shoal river_boulder river_boulder_large wet_lichen_shelf mtn_snow_drift frostspine_snow_scree',
    'steps': 'zen_stepping_stones',
    'basalt': 'wf_basalt_columns',
    'minerals': 'wf_crystals wf_crystals_small alpine_prism_spire',
    'pool': 'pacha_ember_vent pacha_frozen_pool',
    'maze': 'pacha_hedge_wall pacha_illusion_hedge',
    'shrub': 'zen_azalea zen_shrub grove_hedge frostspine_snowberry',
    'lilies': 'river_lilypads',
    'reeds': 'river_cattails grove_reeds',
    'fern': 'wf_fern wet_fiddlehead_patch',
    'vines': 'wf_vines',
    'pumpkin': 'grove_pumpkin',
    'crops': 'grove_crops',
    'meadow': 'mtn_wildflowers wet_iris_clump wet_buttercup_bank',
    'fantasy': 'pacha_glow_flowers pacha_ember_flowers pacha_ice_petals',
    'mushrooms': 'pacha_glow_mushrooms',
    'thistle': 'pacha_thistle_spire',
}


def build(args):
    methods = {name: recipe for recipe, names in RECIPES.items() for name in names.split()}
    assert set(BOUNDS) == set(methods)
    for far in (False, True):
        collection = bpy.data.collections.new('Distance' if far else 'Full detail')
        bpy.context.scene.collection.children.link(collection)
        for i, name in enumerate(BOUNDS):
            model = Garden(name, far)
            getattr(model, methods[name])()
            obj = model.export(collection, Path(args[0]))
            # A uniformly spaced inspection gallery in the .blend only. GLBs stay in metres.
            obj.scale *= 2.9/max(obj.dimensions)
            obj.location = v((i%7-3)*3.9,(i//7)*4.2,0)
            if name == 'wf_vines':
                obj.location.z = 2.76
        collection.hide_viewport = collection.hide_render = far
    if len(args)>1:
        bpy.ops.object.select_all(action='DESELECT')
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.region_3d.view_location = (0,10,1)
                space.region_3d.view_distance = 27
                space.region_3d.view_rotation = v(0,1,-.86).to_track_quat('-Z','Y')
                space.shading.type = 'MATERIAL'
                space.shading.color_type = 'VERTEX'
                space.shading.show_cavity = True
                space.overlay.show_overlays = False
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=args[1],compress=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
MATTE = material('env_kit')
GLOW = material('fx_glow', .34)
PAINTS = {}
for texture in ['botany','terrain','minerals']:
    atlas = bpy.data.images.load(str(HERE/(texture+'.png')))
    atlas.pack()
    PAINTS[texture] = (material(texture, image=atlas),material(texture+' glow',.34,atlas))
build(sys.argv[sys.argv.index('--')+1:])
