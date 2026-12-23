"""Drifting Spores | Rootdeep. Blender -b --factory-startup -P this_file."""
from math import sin, cos, pi, tau
from pathlib import Path
import sys
import bpy
from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from enchanted.springs import Spring, ring, UP
from enchanted.bellmere import EMISSIVE
from enchanted.gouache import pigment
import envkit as ek

# Padded islands of spore_glaze.jpg, in pixels. V follows each growth axis.
CAP = (0, 0, 2048, 416)
GILL = (0, 416, 2048, 608)
VEIN = (0, 608, 896, 1024)
BUTTON = (896, 608, 1408, 816)
PEARL = (1408, 608, 1792, 816)
GEM = (1792, 608, 2048, 816)
LEAF = (896, 816, 1472, 1024)
RIM = (1472, 816, 2048, 1024)
POOL = .86


def polar(r, a, z):
    return V((r*cos(a), r*sin(a), z))


class Spores(Spring):
    @staticmethod
    def paint_face(points, c):
        return [ek.hex_rgb(v) for v in (c if isinstance(c, tuple) else [c]*len(points))]

    def wash(self, points, colors, u, v=0):
        if self.far:
            EMISSIVE.add(colors)
        self.wet(points, colors, [(u, v)]*len(points))

    def apply_glaze(self, pts, island, coords):
        l,t,r,b = island
        self.glaze[len(self.faces)] = [((l+8+u*(r-l-16))/2048, 1-(t+8+v*(b-t-16))/1024)
                                       for u,v in coords]
        self.face(pts, 'fffaff')

    def finish(self, obj):
        # Reuse the kit's vertex colour multiply, with a dedicated glaze
        # so the other buildings continue to batch on the shared paper.
        mesh = obj.data
        mat = pigment(ek.mat_kit(), False).copy()
        mat.name = 'spore_glow'
        nt = mat.node_tree
        shader = next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
        tex = next(n for n in nt.nodes if n.type=='TEX_IMAGE')
        tex.image = bpy.data.images.load(str(Path(__file__).with_name('spore_glaze.jpg')))
        shader.inputs['Roughness'].default_value = .33
        slot = len(mesh.materials)
        mesh.materials.append(mat)
        uv = mesh.uv_layers.active
        for index, coords in self.glaze.items():
            f = mesh.polygons[index]
            f.material_index = slot
            for i, value in zip(f.loop_indices, coords):
                uv.data[i].uv = value
                mesh.color_attributes['Col'].data[i].color = ek.hex_rgb('fffbff')

    def surface(self, rows, island, levels=None, repeat=1):
        # Split the UV seam, including each new repeat on the obsidian frieze.
        n = len(rows[0])//repeat
        if levels is None:
            levels = [j/(len(rows)-1) for j in range(len(rows))]
        for k,(row,top) in enumerate(zip(rows,rows[1:])):
            for j in range(len(row)):
                pts, colors = zip(row[j-1], row[j], top[j], top[j-1])
                if self.far:
                    if island==RIM:
                        self.face(pts,colors)
                    else:
                        self.wash(pts,colors,.765)
                    continue
                u = (j-1)%n/n
                v, w = levels[k:k+2]
                self.apply_glaze(pts,island,[(u,v),(u+1/n,v),(u+1/n,w),(u,w)])

    def stem(self):
        # Spiral flutes are continuous from roots to tip. The broad pale ridges
        # split into narrow warm and cool highlights as they catch the light.
        stations = [
            (.79,1.14,0),(.96,.92,.005),(1.14,.77,.015),(1.36,.66,.04),
            (1.57,.54,.10),(1.77,.47,.18),(2.00,.45,.25),(2.21,.46,.29),
            (2.40,.46,.25),(2.57,.46,.18),(2.76,.45,.07),(2.96,.43,-.07),
            (3.15,.40,-.18),(3.32,.37,-.24),(3.48,.348,-.26),(3.65,.30,-.22),
            (3.82,.26,-.13),(3.96,.22,-.02),(4.1,.18,.066),(4.23,.15,.087),
            (4.36,.116,.055),(4.54,.094,0)]
        colors = ['382454','7650ae','c79bea','ffc891','ffe5fe','a584df','634390']
        rows = []
        n = 12 if self.far else 35
        for j,(z,r,x) in enumerate(stations):
            if self.far and j%2 and j<21:
                continue
            row = []
            for i in range(n):
                k = (i%3)*2 if self.far else i%7
                a = tau*i/n + .239*j + .12*sin(z*3)
                size = [1,.99,1.12,1.17,1.18,1.15,1.09][k]
                c = colors[k]
                if k==3 and (i//7)%2:
                    c='a7ceff'
                if j<3:
                    c=['2d1d45','493568','674289','ab78ac','bb9dde','7a5b99','503266'][k]
                row.append((polar(r*size,a,z)+V((x,.12*sin(2*z),0)),c))
            rows.append(row)
        self.surface(rows,VEIN)

    def crown(self):
        n = 24 if self.far else 64
        rows = []
        # Alternating knife edges beneath the canopy converge at the pearl.
        for k,(r,z,depth,light,dark) in enumerate([
            (.09,4.93,.005,'ffffff','ffebff'),(.28,5.09,.04,'ffffff','e8c2ff'),
            (.59,5.22,.09,'fdf5ff','8b4cdc'),(1.05,5.36,.108,'c99dff','492391'),
            (1.51,5.46,.085,'ba8bf9','3b2179'),(1.93,5.49,.06,'9c72ea','32165d'),
            (2.23,5.48,0,'f8ace6','6641bc')]):
            if self.far and k in (1,3,5):
                continue
            row=[]
            for i in range(n):
                a=tau*i/n-.20*(1-r/2.23)
                wave=self.wave(a)*(r/2.23)**2
                row.append((polar(1.06*r,a,z+wave+depth*(i%2)),dark if i%2 else light))
            rows.append(row)
        self.surface(rows,GILL,[0,.08,.22,.43,.65,.86,1])
        profile = [(2.23,5.48,'9061c5'),(2.30,5.52,'ffbfad'),(2.324,5.565,'ffefff'),
                   (2.31,5.63,'be85e4'),(2.23,5.73,'7442c2'),(2.04,5.86,'a576f5'),
                   (1.82,5.96,'8860ea'),(1.57,6.09,'4733b5'),(1.33,6.31,'3034a8'),
                   (1.09,6.62,'3e39c5'),(.865,6.94,'5842d2'),(.61,7.19,'8f57ea'),
                   (.384,7.33,'bf75ec'),(.18,7.39,'8fabff'),(.001,7.405,'ffe1ff')]
        rows=[]
        for j,(r,z,c) in enumerate(profile):
            if self.far and j in (1,3,5,7,9,11,13):
                continue
            row=[]
            for i in range(n):
                a=tau*i/n
                tint=c
                if 3<=j<=12:
                    h=sin(7*a+.65*j)+.55*cos(13*a-.32*j)
                    if h>1.22:
                        tint='d8b6ff' if j<7 else '568bf3'
                    elif h<-1.2:
                        tint='592991' if j<7 else '3e1f93'
                row.append((polar(1.06*r,a,z+self.wave(a)*(r/2.23)**2),tint))
            rows.append(row)
        self.surface(rows,CAP,[0,.07,.125,.19,.25,.325,.395,.47,.56,.65,.735,.82,.89,.95,1])

    @staticmethod
    def wave(a):
        return .147*cos(5*(a+1.4))+.085*cos(3*(a+1.68))+.052*sin(12*a)-.20*sin(a)

    def pearl(self):
        rows=[]
        n=8 if self.far else 20
        for j,c in enumerate(['fff8f1','f7cfff','6ca5fb','9aeaff','a082ef','698ffb','e5f3ff','ffffff','ffffff']):
            if self.far and j%2:
                continue
            t=pi*j/8
            rows.append([(polar(.321*sin(t)+.0001,i*tau/n,4.706-.308*cos(t)),
                          'ffffff' if (j,i) in [(5,10),(3,13),(6,10)] else c) for i in range(n)])
        self.surface(rows,PEARL)

    def satellite(self,x,y,z,r):
        n=7 if self.far else 14
        rows=[]
        for j,(d,h,c) in enumerate([
            (.15,-.53,'965dd1'),(.26,-.46,'f5b3f0'),(.14,-.25,'fff4c3'),
            (.37,-.15,'fff1bc'),(.93,-.012,'d23675'),(1,.062,'fff3fb'),
            (.92,.21,'7646cb'),(.58,.46,'5a9cef'),(.29,.58,'ffb2f8'),(.001,.62,'ffffeb')]):
            if self.far and j in (1,3,6,8):
                continue
            rows.append([(V((x,y,z))+polar(r*d,i*tau/n,r*h),
                          'ffe9a0' if j==4 and i%2 else c) for i in range(n)])
        self.surface(rows,BUTTON)
        self.stream(lambda t: V((x,y,z-(z-POOL+.03)*t)),.022,3,3)
        self.splash(x,y,POOL,.206,True)


    def stream(self,path,width,steps,sides):
        for j in range(steps+1):
            t=j/steps
            axis=(path(t+.001)-path(t-.001)).normalized()
            u=axis.cross(V((1,0,0))).normalized()
            v=axis.cross(u)
            radius=width*(.65+.52*t+.115*cos(t*32))
            row=[path(t)+radius*(u*cos(a)+v*sin(a)) for a in (tau*i/sides for i in range(sides))]
            if j:
                for i in range(sides):
                    a,b=.47+.024*i/sides,.47+.024*(i+1)/sides
                    pts=[last[i-1],last[i],row[i],row[i-1]]
                    color=('67dfff','9ff9ff','45b6ed','defaff','488ed9')[i]
                    if self.far:
                        EMISSIVE.add(color)
                    self.wet(pts,color,[(a,t-1/steps),(b,t-1/steps),(b,t),(a,t)])
            last=row

    def spiral(self,phase):
        def path(t):
            # Ease into a vertical pour at the foot, clear of the lower caps.
            a=phase+.34-tau*(1.04*t-.13*sin(pi*t)-.07*t**12)
            r=1.71+.62*sin(t*pi)+.18*t
            return polar(r,a,5.69-3.78*t-1.09*t**9)
        self.stream(path,.054,19 if self.far else 54,3 if self.far else 5)
        p=path(1)
        self.splash(p.x,p.y,POOL,.44)
        if self.far:
            return
        for i in range(30):
            t=.07+i*.028+self.random.uniform(-.013,.013)
            p=path(t)-UP*self.random.uniform(.07,.29)
            h=self.random.uniform(.021,.061)
            for k in range(3):
                a=p+polar(h*.48,tau*k/3,0)
                b=p+polar(h*.48,tau*(k+1)/3,0)
                self.wash([a,b,p+UP*h*1.8],'9ddcff',.772,t)
                self.wash([b,a,p-UP*h*.65],'c9ffff',.772,t)

    def basin(self):
        n=24 if self.far else 64
        rows=[]
        for j,(r,z,c) in enumerate([
            (2.93,-.036,'171731'),(3.015,.066,'796794'),(3.02,.19,'262542'),
            (2.97,.245,'101327'),(3.09,.59,'574977'),(3.14,.835,'373555'),
            (3.13,.925,'9aa8ca'),(3.07,.954,'393958'),(2.947,.945,'202039'),
            (2.918,.91,'979bcc'),(2.91,.77,'252242')]):
            if self.far and j in (2,3,4,6,8):
                continue
            rows.append([(polar(r,a,z+(.045*cos(a*8) if j>=5 else 0)),c)
                         for a in (i*tau/n for i in range(n))])
        self.surface(rows,RIM,[0,.08,.14,.22,.48,.68,.76,.81,.87,.94,1],8)
        self.face(ring(2.93,-.036,n)[::-1],'1c1b31')
        self.wash(ring(2.964,POOL,n),'2759a8',.248)
        for j in range(8):
            a=j*tau/8-pi/2
            # Mirrored leaves sweep out of the bezel and meet under the lip.
            if not self.far:
                for side in (-1,1):
                    last=None
                    for t in (0,.18,.38,.62,.83,1):
                        angle=a+side*(.012+.376*t)
                        r=3.065+.093*t
                        z=.061+.892*(t+.122*sin(pi*t)+.06*sin(2*pi*t))
                        size=sin(pi*t)*.242+.026
                        row=[polar(r+dr*size,angle,z+h*size) for dr,h in
                             [(-.22,-1),(.40,-.54),(.76,.24),(.56,.47),(-.22,1)]]
                        if last:
                            for k in range(4):
                                pts=[last[k],row[k],row[k+1],last[k+1]]
                                self.apply_glaze(pts[::side], LEAF,
                                            [(previous,k/4),(t,k/4),(t,(k+1)/4),(previous,(k+1)/4)][::side])
                        previous=t
                        last=row
            for side in ((0,) if self.far else (-1,0,1)):
                h=.737 if side==0 else .406
                start=polar(3.091,a+side*.041,.102)
                axis=UP*h+polar(.105,a,0)+polar(side*.195+.118,a+pi/2,0)
                loops=[]
                for t,r in [(0,.03),(.52,.27),(.78,.177),(1,.001)]:
                    loops.append([start+t*axis+polar(r*h,k*tau/5+a,0) for k in range(5)])
                for i,(base,top) in enumerate(zip(loops,loops[1:])):
                    for k,c in enumerate(('ea82ff','832cf6','52108d','9c39fd','7520de')):
                        edge='ffe4ff' if i==0 else 'ec8eff' if i==2 else '9a31e9'
                        pts=[base[k-1],base[k],top[k],top[k-1]]
                        if self.far:
                            self.wash(pts,(edge,c,c,edge),.772)
                        else:
                            v,w=[0,.52,.78,1][i:i+2]
                            self.apply_glaze(pts,GEM,[(k/5,v),((k+1)/5,v),((k+1)/5,w),(k/5,w)])

    def fountain(self):
        self.glaze = {}
        self.frame()
        self.basin()
        self.stem()
        self.pearl()
        self.crown()
        for phase in (0,pi):
            self.spiral(phase)
        for args in [(-1.19,.44,3.93,.422),(1.13,.38,3.22,.512),
                     (-1.13,-.41,2.55,.433),(1.63,-.35,1.89,.245)]:
            self.satellite(*args)


if __name__=='__main__':
    for far in (False,True):
        ek.reset()
        model=Spores('rootdeep_fountain',far)
        model.fountain()
        model.export(10000,far=far,finish=None if far else model.finish)
