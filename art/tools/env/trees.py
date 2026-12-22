"""Sproutvale arboretum. Run via node tools/build-trees.mjs, in a fresh Blender process."""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / 'art/source/env/trees'
ARGS = sys.argv[sys.argv.index('--') + 1:]
ATLAS = Path(ARGS[0])
UP = Vector((0, 0, 1))
GOLDEN = pi * (3 - 5**.5)


def v(x=0, y=0, z=0):
    return Vector((x, y, z))


def radial(angle):
    return v(cos(angle), sin(angle))


def pigment(rgb):
    return Vector(tuple((x / 255)**2.2 for x in bytes.fromhex(rgb)))


BARK = pigment('99603e')
MOSS = pigment('96ac39')


class Tree:
    """Shared rings for limbs. Each bent spray is one double-sided cutout with a soft normal field."""
    def __init__(self, name, kind, far):
        self.name, self.kind, self.far = name, kind, far
        self.pos, self.uv, self.rgb, self.normals, self.faces = [], [], [], [], []
        self.rand = Random(name).uniform
        self.detail = Random(name + 'detail').uniform

    def vertex(self, p, uv, color, normal):
        self.pos.append(p)
        self.uv.append(uv)
        self.rgb.append((*color, 1))
        self.normals.append(normal.normalized())
        return len(self.pos) - 1

    def limb(self, points, radii, sides, color=BARK, moss=0):
        # Parallel transport keeps the wood grain running along a crooked branch.
        u = None
        for j, (p, r) in enumerate(zip(points, radii)):
            tangent = (points[min(j+1, len(points)-1)] - points[max(0, j-1)]).normalized()
            if u is None:
                u = tangent.orthogonal()
            u = (u - tangent * u.dot(tangent)).normalized()
            w = tangent.cross(u)
            t = j/(len(points)-1)
            for i in range(sides+1):
                a = tau * i/sides + .19*t
                n = u*cos(a) + w*sin(a)
                flute = .07*sin(a*3 + 2*t) + .06*cos(a*5 - t)
                col = color * (.9 + 1.65*flute + n.z*.14)
                if moss:
                    col = col.lerp(MOSS, moss * max(0, n.z*.8 + .32*sin(a*2) + .15))
                k = self.vertex(p + n*r*(1+flute), (.777 + .2*i/sides, .025 + .95*t), col, n)
                if i and j:
                    self.faces.append((k-sides-2, k-sides-1, k, k-1))

    def roots(self, base, r, color, count=7):
        if self.far:
            return
        for i in range(count):
            d = radial(i*tau/count + self.detail(-.24, .24))
            side = UP.cross(d)*self.detail(-.58, .58)
            attach = v()
            if self.kind == 'oak':
                attach = v(-.42,.14)
            if self.kind == 'willow':
                attach = v(.33,.07)
            self.limb([base + attach + d*r*.2 + UP*r*1.49, base + d*r + UP*r*.63,
                       base + (d*1.8+side)*r + UP*r*.21,
                       base + (d*self.detail(2.9, 4.15)+side)*r - UP*r*.23],
                      [r*.32, r*.57, r*.32, r*.07], 5, color, .85)

    def spray(self, start, delta, width, fold, col, rise=0, simple=False, roll=0):
        # UV v=0 at the twig and v=1 at its tip. Fold across the midrib to catch the sky.
        right = delta.cross(UP).normalized()
        top = right.cross(delta).normalized()
        right = right*cos(roll) + top*sin(roll)
        top = right.cross(delta).normalized()
        cols = 2 if self.far or self.name == 'grove_pines' or (simple and self.kind == 'oak') else 3
        rows = 2 if simple or self.far else 3
        for j in range(rows):
            t = j/(rows-1)
            for i in range(cols):
                x = 2*i/(cols-1) - 1
                p = start + delta*t + right*(x*width*.5)
                p += top*(rise*4*t*(1-t) - (x*x if cols == 3 else .28)*fold)
                normal = top + right*x*.57 + delta.normalized()*(t-.4)*.75 + UP*.3
                c = col * ((.87 + .35*t) * (1 - .085*abs(x)))
                k = self.vertex(p, (.37+.303*x, .026+.948*t), c, normal)
                if i and j:
                    self.faces.append((k-cols-1, k-cols, k, k-1))

    def tuft(self, center, r, h, col, count=15):
        # A loose spiral of terminal shoots around a twig, with a skirt below the branch.
        for i in range(count):
            a = i*GOLDEN + center.x + self.detail(-.28,.28)
            d = radial(a)
            t = (i+.5)/count
            reach = r*(1-.47*t**4)*self.detail(.79,1.17)
            slope = h*(2*t-1)*self.detail(.7,1.07)
            length = reach*(1.14 if self.far else 1)
            self.spray(center - d*(r*.05) + UP*slope*.15,
                       d*length + UP*slope, r*(1.58 if self.far else 1.1),
                       .17*h, col*(.83 + t*.4)*self.detail(.85,1.18),
                       h*.22, simple=self.kind=='oak', roll=self.detail(-.58,.58))

    def crown(self, center, r, h, idx, azimuth=0):
        # Arched rosettes. The stem emerges below a cool skirt, the sunlit leaves
        # radiate from the high point and curl down around the perimeter.
        maple = self.kind == 'maple'
        birch = self.kind == 'birch'
        willow = self.kind == 'willow'
        if maple:
            palette = ['ff4d31','ff6832','ff382e','f44524'] if 'red' in self.name else ['ff921c','ffb129','ff7024','ff9923']
            shade = pigment('c82234' if 'red' in self.name else 'dc441f')
        else:
            palette = ['cbdc35','dfdf36','bad83d','d4df40'] if not willow else ['bddc38','aad83d','cde340','99cb36']
            shade = pigment('539247' if not birch else '88b532')
        sun = pigment(palette[idx%4])
        n = 6 if self.far else 9 if birch or self.kind=='oak' else 11
        for i in range(n):
            a = i*tau/n + azimuth + self.detail(-.14,.14)
            d = radial(a)
            size = self.detail(.87,1.11)
            color = sun.lerp(shade, self.detail(.02,.39))
            # The rise is measured in the local normal direction of each bough.
            self.spray(center + UP*(h*.81) - d*r*.10, d*r*size*1.14-UP*h*self.detail(.84,1.21),
                       r*(1.46 if self.far else 1.18 if self.kind=='oak' else 1.05),h*.21,color,
                       h*.29,roll=self.detail(-.22,.22))
        if self.far:
            if willow:
                for i in range(5):
                    d = radial(azimuth + (i-2)*.84)
                    self.spray(center+d*r*.53,d*r*.38-UP*min(center.z-1.6,self.detail(2.3,4.1)),r*.64,.1,shade.lerp(sun,.63))
            return
        for i in range(4 if birch or self.kind=='oak' else 7):
            d = radial(i*GOLDEN + azimuth)
            self.spray(center + UP*(h*.24),d*r*self.detail(.71,1.07) - UP*h*self.detail(.53,1.12),
                       r*.85,.1*h,shade.lerp(sun,self.detail(.08,.31)),.24*h,
                       simple=True,roll=self.detail(-.55,.55))
        if willow:
            # Long pendulous leaf chains with a folded shoulder and a fine, drifting end.
            for i in range(11):
                a = azimuth + (i/10-.5)*3.96
                d = radial(a)
                side = UP.cross(d)
                drop = min(center.z-1.65,self.detail(1.89,4.69))
                width = self.detail(.31,.72)
                color = shade.lerp(sun,self.detail(.49,.98))
                drift = self.detail(-.38,.38)
                for j,(out,down,w) in enumerate([(.26,-.12,.76),(.79,.016,1),(.97,.33,.94),(.89,.73,.64),(.82,1,.21)]):
                    p = center+d*(r*out)-UP*(drop*down)+side*drift*down
                    for sign in (-1,1):
                        k = self.vertex(p + side*width*w*sign*.5, (.37-.30*sign,.04+.92*j/4),
                                        color*(1.27-.11*j), d+UP*(1.5-.24*j)+side*sign*.32)
                        if j and sign==1:
                            self.faces.append((k-1,k,k-2,k-3))

    def apple(self, at, radius):
        # Amber blush over a russet underside, tucked up just beneath the leaf skirt.
        for j,(height,scale,tint) in enumerate([(-.95,.14,'a43716'),(-.32,.96,'df4815'),(.55,.89,'ff9421'),(.91,.19,'ffd654')]):
            for i in range(6):
                d = radial(i*tau/6)
                k = self.vertex(at+(d*scale+UP*height)*radius,(.852,.24),pigment(tint),d*scale+UP*height)
                if j:
                    nxt = k+1 if i<5 else k-5
                    self.faces.append((k-6,nxt-6,nxt,k))
        self.limb([at+UP*radius*.75,at+UP*radius*4.6],[.026,.018],3,BARK)

    def broadleaf(self):
        maple = self.kind=='maple'
        willow = self.kind=='willow'
        orange = 'orange' in self.name
        # Control points follow the concept's profile. Depth separates the fans in the round.
        # Each fork gives a trunk index, elbow, terminal, crown radius and crown height.
        if maple:
            wood = pigment('805036')
            spine = [(0,0,-.16),(.09,0,.48),(-.44,.11,1.20),(-.35,.06,1.66),
                     (.45,-.13,2.14),(1.78,-.08,2.62),(2.36,.16,3.29),
                     (1.53,.3,3.92),(1.84,.12,4.38),(3.30,.26,5.19),(3.54,.42,6.03)]
            radii = [.68,.47,.39,.36,.32,.28,.24,.21,.18,.12,.068]
            forks = [(4,(.88,-.3,2.63),(.44,-.60,3.53),1.72,.64),
                     (5,(2.78,-.55,2.45),(4.17,-.66,2.15),1.64,.65),
                     (5,(1.68,1.71,2.71),(.75,2.68,3.53),1.7,.64),
                     (6,(3.33,.14,3.36),(4.43,.29,4.18),1.53,.72),
                     (7,(.53,.05,4.43),(-.08,.38,4.88),1.58,.77),
                     (7,(1.58,-1.74,4.12),(1.47,-2.44,4.65),1.56,.74),
                     (8,(2.38,1.9,4.31),(3.22,2.38,5.12),1.68,.74),
                     (8,(2.1,-.42,5.17),(1.96,-.32,5.43),1.68,.72),
                     (9,(3.5,.1,5.53),(3.78,.08,6.13),1.74,.84)]
        elif willow:
            wood = pigment('966443')
            spine = [(0,0,-.23),(.12,0,.74),(.66,.22,1.97),(1.73,.15,2.53),
                     (2.17,.08,3.11),(2.34,0,3.83),(1.77,.05,4.59),(1.63,.24,5.38),
                     (2.19,.14,6.29),(1.92,-.05,7.49),(1.32,.08,8.42)]
            radii = [.88,.66,.54,.49,.42,.4,.32,.25,.20,.15,.08]
            forks = [(5,(.89,-.1,4.36),(-.88,-.22,5.6),1.53,1.42),
                     (5,(1.12,1.3,4.23),(.3,2.41,5.59),1.58,1.39),
                     (6,(2.73,-.54,4.86),(3.89,-.38,5.98),1.36,1.32),
                     (7,(.66,.16,5.85),(-.17,.32,7.27),1.59,1.34),
                     (7,(.83,-1.53,6.03),(.26,-2.02,6.78),1.46,1.28),
                     (8,(2.14,1.65,6.7),(2.31,2.57,7.64),1.51,1.41),
                     (8,(3.21,.6,7.18),(3.46,.3,8.10),1.36,1.27),
                     (9,(1.99,-1.48,7.42),(2.20,-1.88,8.16),1.39,1.38),
                     (9,(1.49,.14,8.13),(1.30,.18,8.75),1.7,1.5)]
        else:
            wood = pigment('ac6b40')
            spine = [(0,0,-.19),(.17,.04,.61),(-.65,.22,1.79),(-.7,.12,2.65),
                     (-.31,-.04,3.50),(.47,.05,4.23),(.99,.17,4.81),
                     (1.12,.26,5.55),(.18,.31,6.34),(.47,.14,6.99),(.73,.1,8.19)]
            radii = [1.32,1.03,.94,.91,.79,.69,.54,.44,.37,.28,.16]
            forks = [(3,(-1.48,-.01,4.25),(-2.47,-.24,4.82),1.89,1.63),
                     (4,(-.98,1.25,4.16),(-1.04,2.47,5.05),1.92,1.49),
                     (5,(2.54,.02,4.54),(3.64,-.12,5.60),1.65,1.34),
                     (6,(1.85,-1.65,5.28),(2.16,-2.27,6.53),1.94,1.57),
                     (6,(1.83,1.52,5.34),(2.11,2.41,6.89),2.03,1.74),
                     (7,(-.99,.24,6.28),(-2.01,.13,7.36),2.07,1.49),
                     (8,(-1.06,-1.41,6.71),(-.88,-2.36,7.87),1.96,1.65),
                     (8,(1.69,.37,6.87),(2.42,.29,7.72),2.22,1.66),
                     (9,(-.46,1.35,7.57),(-.74,1.94,8.37),2.10,1.56),
                     (9,(.8,-.43,7.94),(.85,-.52,8.82),2.66,1.94)]
        def point(x,y,z):
            return v(-x*.83 if orange else x,y,z)
        spine = [point(*p) for p in spine]
        if self.far:
            self.limb(spine,radii,5,wood,.32)
        else:
            path, widths = [spine[0]], [radii[0]]
            for j in range(1,len(spine)-1):
                for neighbor in [j-1,j+1]:
                    path.append(spine[j].lerp(spine[neighbor],.24))
                    widths.append(.76*radii[j]+.24*radii[neighbor])
            self.limb(path+[spine[-1]],widths+[radii[-1]],10,wood,.44)
        self.roots(v(), radii[1], wood)
        for i,(j,bend,tip,r,h) in enumerate(forks):
            start,mid,end = spine[j],point(*bend),point(*tip)
            d = (end-start)*v(1,1,0)
            a = d.to_2d().angle_signed(v(1,0).to_2d())
            side = UP.cross(d.normalized())
            thick = radii[j]*.61
            points = [start,start.lerp(mid,.57)+UP*.22,mid,mid.lerp(end,.54)-UP*.13,end]
            if self.far:
                self.limb([start,mid,end],[thick,thick*.68,.05],3,wood)
            else:
                self.limb(points,[thick,thick*.88,thick*.68,thick*.46,.062],5,wood,.35)
                for sign in [-1,1]:
                    bud = end + side*r*.54*sign - d.normalized()*r*.18
                    if self.kind == 'oak':
                        self.limb([points[3],bud],[thick*.44,.03],3,wood)
                    else:
                        self.limb([points[3],bud-UP*.19,bud+UP*.24],[thick*.42,.063,.016],3,wood)
            self.crown(end,r,h,i,a)
            if self.kind=='oak' and not self.far and i in [0,2,3,6]:
                for sign in ([-1,1] if i in [0,2] else [1]):
                    self.apple(end+v(sign*r*.32,-r*.56,-h*(.46+.085*sign)),.19 if sign==1 else .143)

    def birch(self, base, tilt, height, r, phase):
        wood = pigment('fff9df')
        spine = [base+v(x+tilt*t,.15*sin(t*12),height*t) for x,t in
                 [(0,-.017),(.03,.05),(-.14,.13),(-.64,.26),(-.78,.33),
                  (.15,.48),(.48,.55),(.33,.66),(.32,.74),(.88,.86),(.83,.94)]]
        self.limb(spine,[r*f for f in [1.72,1.28,1,.97,.89,.77,.68,.56,.45,.28,.09]],
                  5 if self.far else 9,wood)
        self.roots(base,r,wood,5)
        for i,(j,a,t,reach,size) in enumerate([(4,-.14,.39,2.46,1.14),(5,2.92,.52,2.1,1.22),
                (5,-1.63,.54,1.74,1.02),(6,.42,.62,1.83,1.18),(7,1.48,.72,1.73,1.16),
                (7,3.39,.78,1.31,1.35),(8,-1.1,.81,1.25,1.12),(9,.1,.94,.38,1.54)]):
            d = radial(a+phase)
            end = spine[j]+d*reach
            end.z = height*t
            mid = spine[j].lerp(end,.56)-UP*.19+UP.cross(d)*.22
            self.limb([spine[j],mid,end], [r*.49,r*.29,.025], 3 if self.far else 5, wood*.78)
            self.crown(end,size*1.06,size*.81,i,a)
            if not self.far:
                twig = mid+UP.cross(d)*.62+UP*.44
                self.limb([mid,twig],[.065,.019],4,wood*.51)
                self.tuft(twig,.67,.45,pigment('adc541'),4)

    def pine(self, base, height, radius, trunk, tiers, green, lean=0, snow=False, group=False):
        def axis(t):
            return base + v((lean*t**2 + .012*sin(9*t)*t)*height, height*.014*sin(6*t)*t, t*height)
        rings = [-.018,.045,.29,.54,.76,1] if group else [-.02,.043,.14,.29,.41,.54,.66,.78,.91,1]
        if self.far:
            rings = [-.018,.31,.97]
        wood = pigment('a56f4c')
        self.limb([axis(t) for t in rings], [trunk*(1.025-t+max(0,.11-t)*(1.3 if group else 4.4)) for t in rings],
                  3 if self.far and group else 4 if self.far else 5 if group else 8, wood, .17)
        common = self.name in ('river_pine','mtn_pine','mtn_pine_small','wf_pine')
        if not group:
            self.roots(base,trunk,wood,4 if common else 5)
        color = pigment(green)
        phase = self.rand(0,tau)
        if self.name == 'mtn_pine':
            radius *= 1.17
        for j in range(tiers):
            t = j/(tiers-1)
            level = .304 + t*.68
            size = radius*(1-.81*t**1.42)*self.rand(.87,1.02)
            n = (3 if group else 5) if self.far else (6 if group else 7 if common else 9)
            for i in range(n):
                a = phase + j*GOLDEN + i*tau/n + self.detail(-.21,.21)
                d = radial(a)
                length = size*self.detail(.79,1.21)
                start = axis(level + self.detail(-.02,.02))
                slope = self.detail(-.74,-.25) - .75*t**3
                delta = (d + UP*slope)*length
                if group or self.far:
                    delta -= UP*(height*(.033 if group else .025))
                shade = color*(.9+.56*t)*self.detail(.78,1.25)
                if not snow:
                    shade = shade.lerp(pigment('b4c646'),.035+.43*t**3+.19*max(0,-d.x))
                if snow and (i+j)%4 != 0:
                    shade = shade.lerp(pigment('dcfaff'), self.detail(.7,1))
                self.spray(start,delta,size*((2.0 if self.far else 1.4) if group else (1.4 if self.far else 1.08)),size*.19,shade,
                           -size*.086,simple=group or (common and i%3!=0),roll=self.detail(-.55,.55))
                if not self.far and not group and i%(4 if common else 2)==0:
                    # Split the silhouette with small off-axis tips between the main whorls.
                    self.spray(start+delta*.32, (radial(a+.52)+UP*(slope-.31))*length*.61,
                               size*.53,size*.12,shade*.9,simple=True,roll=-.51)
                    if j<2:
                        self.limb([start,start+delta*.64], [trunk*.26,.022],4,wood)
        for i in range(3 if self.far or group else 5):
            d = radial(phase + GOLDEN*i)
            self.spray(axis(.921), d*radius*.067+UP*height*.088, radius*.142,radius*.01,
                       pigment('d9faff') if snow else pigment('b4c646'),simple=True)
        if not group and not self.far:
            for t,a in [(.44,.3),(.685,3.45),(.777,.16)]:
                start = axis(t)
                d = radial(a+phase)
                self.limb([start,start+d*radius*.51+UP*.18,start+d*radius*.69+UP*.47],
                          [trunk*.25,trunk*.16,.028],4,wood)

    def heartwood(self):
        # The arena is a separate scene. Keep the exterior sealed against its 12 m collider.
        bark = pigment('956042')
        self.limb([v(z=-1),v(z=2),v(.1,0,8),v(-.4,0,15),v(1,0,23),v(0,-1,31),
                   v(-2,1,37),v(1,1,42),v(0,0,51)], [13,12.4,11.7,10.6,9,8.2,7,5,1],
                  16 if self.far else 32,bark,.23)
        for i in range(13):
            a = tau*(i+.5)/13 - pi/2
            d = radial(a)
            side = UP.cross(d)
            root = [d*8+UP*22,d*10+UP*13+side,d*11.7+UP*7,
                    d*14+UP*3-side,d*18+UP*1.5,d*self.rand(20,24)-UP]
            self.limb(root,[1.4,1.7,2.5,2.85,1.63,.34],5 if self.far else 9,bark,.72)
        for i in range(24):
            a = i*GOLDEN
            t = i/23
            d, side = radial(a), radial(a+pi/2)
            end = d*self.rand(16,21)*(1-t**3) + UP*(35+18*t)
            start = UP*(18+21*t)
            mid = start.lerp(end,.65)+side*self.rand(-4,4)-UP*2
            self.limb([start,start.lerp(mid,.58)+UP*2,mid,end.lerp(mid,.52)-side*2,end],
                      [3.35,2.8,2.05,1.27,.3],4 if self.far else 8,bark,.35)
            col = pigment(['846cc4','9963cc','7a69bd','ad86de'][i%4])*(.85+.45*t)
            self.tuft(end,10,7.8,col,9 if self.far else 27)
            for sign in [-1,1]:
                tip = end + side*sign*5 - UP*2
                if not self.far:
                    self.limb([mid,tip.lerp(mid,.5)-d,tip],[1.35,.88,.21],5,bark)
                    self.tuft(tip,5.7,4.7,col*.8,11)
                self.spray(tip, d*2-UP*self.rand(4,9),2,.6,pigment('84edc2'),1.4)
        # The four moonstones on the south face follow the arch of the entrance.
        for sign in [-1,1]:
            for j in range(2):
                self.limb([v(sign*6,-11,-.4),v(sign*5,-11.6,6),v(sign*4,-11.1,10),
                           v(sign*1.6,-10.6,13),v(0,-10.2,16+j*2)],
                          [1.8,1.5,1.38,1,.24],7,pigment('bb894c') if j==0 else bark)
            for x,y,z in [(4.95,-13.12,6),(3.1,-12.18,11.1)]:
                at = v(sign*x,y,z)
                self.limb([at-UP*1.55,at,at+UP*1.55],[.06,.9,.06],6,pigment('b9fff5'))

    def build(self):
        if self.name == 'pacha_heartwood_tree':
            self.heartwood()
        elif self.kind == 'fir':
            if self.name=='grove_pines':
                # Matches the individual posts in src/content/world/propSolids.ts (Blender Y = -game Z).
                for x,y,h,r,w,c in [(-5,1,18,3.42,.62,'41845a'),(1,3,23.5,4.25,.8,'397c57'),
                                    (6,-2,15.5,2.87,.5,'548949'),(-1,-3,12.7,2.65,.42,'5c964e')]:
                    self.pine(v(x,y),h,r,w,8,c,group=True)
            else:
                spec = {'river_pine': (12.15,2.93,.4,10,'3b9063',.026),
                        'wf_pine': (16,3.22,.45,12,'338373',-.048),
                        'mtn_pine': (14,3.06,.35,11,'377466',.027),
                        'mtn_pine_small': (7,1.77,.2,8,'558f64',-.041),
                        'frostspine_rime_fir': (7.53,1.87,.27,9,'528c98',-.026,True),
                        'frostspine_bent_spruce': (3.81,1,.27,7,'448490',.37,True)}
                self.pine(v(),*spec[self.name])
        elif self.kind == 'birch':
            if 'pair' in self.name:
                self.birch(v(-.26,.05),-.92,10.3,.21,1.44)
                self.birch(v(.26,-.05),1.12,8.74,.19,0)
            else:
                self.birch(v(),.41,10.56,.32,.08)
        else:
            self.broadleaf()

    def export(self, collection):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.pos, [], self.faces)
        mesh.update()
        mesh.shade_smooth()
        mesh.normals_split_custom_set_from_vertices(self.normals)
        uv = mesh.uv_layers.new(name='Atlas')
        uv.data.foreach_set('uv', [c for loop in mesh.loops for c in self.uv[loop.vertex_index]])
        paint = mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
        for attr, color in zip(paint.data, self.rgb):
            attr.color = color
        obj = bpy.data.objects.new(self.name, mesh)
        collection.objects.link(obj)
        mat = bpy.data.materials.new('canopy_' + self.name)
        mat.use_nodes = True
        mat.use_backface_culling = False
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        surface = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
        surface.inputs['Roughness'].default_value = .94
        tex = nodes.new('ShaderNodeTexImage')
        tex.location = (-690, 260)
        tex.image = bpy.data.images.load(str(ATLAS / (('copse' if self.name == 'grove_pines' else self.kind) + ('-far' if self.far else '') + '.png')),check_existing=True)
        links.new(tex.outputs['Color'],surface.inputs['Base Color'])
        clip = nodes.new('ShaderNodeMath')
        clip.operation = 'GREATER_THAN'
        clip.location = (-350,-200)
        clip.inputs[1].default_value = .46
        links.new(tex.outputs['Alpha'], clip.inputs[0])
        links.new(clip.outputs[0],surface.inputs['Alpha'])
        mesh.materials.append(mat)
        path = SOURCE / ('lod1' if self.far else '') / (self.name+'.glb')
        path.parent.mkdir(exist_ok=True,parents=True)
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,
                                  export_vertex_color='ACTIVE',export_animations=False,
                                  export_normals=True,export_yup=True,export_texcoords=True)
        # Show the glTF vertex colour multiplication in Blender's material preview too.
        color = nodes.new('ShaderNodeVertexColor')
        color.layer_name = paint.name
        color.location = (-685,-60)
        mul = nodes.new('ShaderNodeMixRGB')
        mul.blend_type = 'MULTIPLY'
        mul.location = (-330,260)
        mul.inputs[0].default_value = 1
        links.new(tex.outputs['Color'],mul.inputs[1])
        links.new(color.outputs['Color'],mul.inputs[2])
        links.new(mul.outputs['Color'],surface.inputs['Base Color'])
        return obj


species = {'grove_tree':'oak','river_birch':'birch','river_birch_pair':'birch',
           'river_willow':'willow','zen_maple_red':'maple','zen_maple_orange':'maple',
           'river_pine':'fir','mtn_pine':'fir','mtn_pine_small':'fir','wf_pine':'fir',
           'frostspine_rime_fir':'fir','frostspine_bent_spruce':'fir','grove_pines':'fir','pacha_heartwood_tree':'oak'}

bpy.ops.wm.read_factory_settings(use_empty=True)
for far in (False, True):
    collection = bpy.data.collections.new('Distance' if far else 'Close')
    bpy.context.scene.collection.children.link(collection)
    for name,kind in species.items():
        tree = Tree(name, kind, far)
        tree.build()
        tree.export(collection)
        tris = sum(len(f)-2 for f in tree.faces)
        limit = (3000 if far else 10000) if name == 'pacha_heartwood_tree' else 4000
        assert tris <= limit, (name, tris, limit)
    collection.hide_viewport = collection.hide_render = far


def studio():
    """Frame the concept lineup. Other trees stay at their game scale to the right."""
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new('Daylight')
    scene.world.color = (.82,.87,.94)
    scene.render.resolution_x, scene.render.resolution_y = 2100, 738
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    for level in ['Close', 'Distance']:
        others = 0
        for obj in bpy.data.collections[level].objects:
            name = obj.name.split('.')[0]
            x = {'grove_tree':-19, 'mtn_pine':-9.2, 'river_birch':-2.8,
                 'river_willow':4.3, 'zen_maple_red':15.4}.get(name)
            if x is None:
                x = 30 + others*12
                if name == 'pacha_heartwood_tree':
                    x += 36
                others += 1
            obj.location = (x,0,0)
    camera = bpy.data.cameras.new('Lineup')
    camera.type = 'ORTHO'
    camera.ortho_scale = 50
    cam = bpy.data.objects.new('Lineup',camera)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (0,-50,10.1)
    cam.rotation_euler = (v(0,0,6.72) - cam.location).to_track_quat('-Z','Y').to_euler()
    for name, pos, tint, energy in [('Sun',(-13,-15,24),(1,.87,.71),3.7),('Rim',(7,12,15),(.78,.9,1),2.3)]:
        light = bpy.data.lights.new(name,'SUN')
        light.color, light.energy, light.angle = tint, energy, .23
        lamp = bpy.data.objects.new(name,light)
        scene.collection.objects.link(lamp)
        lamp.location = pos
        lamp.rotation_euler = (-v(*pos)).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = bpy.data.objects['grove_tree']
    bpy.context.preferences.filepaths.save_version = 0
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.region_3d.view_location = (0,0,6.72)
            space.region_3d.view_distance = 54
            space.region_3d.view_rotation = cam.rotation_euler.to_quaternion()
            space.region_3d.view_perspective = 'ORTHO'
            space.shading.type = 'MATERIAL'
            space.overlay.show_overlays = False


if len(ARGS)>1:
    studio()
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=ARGS[1],compress=True)
