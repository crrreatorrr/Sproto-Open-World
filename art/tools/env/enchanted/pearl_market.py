"""The three Pearl Tide market ornaments. Blender metres, front -Y, ground Z=0.

Rebuild from the repository root with the regional architecture pipeline:
    blender -b --factory-startup --python-exit-code 1 -P art/tools/env/enchanted/pearl_market.py
    node tools/build-env-props.mjs enchanted
    npm run bake:world -- town
    node tools/bake-map.mjs town
"""
import sys
from math import cos, sin, tau, pi
from pathlib import Path
from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.village import Green

BRONZE, GOLD, SUN = 'b06820', 'fdb431', 'ffe884'
INK, LAPIS, JADE = '192348', '223c96', '009698'
LEAVES = ('225627', '488220', '86b530', 'bacf46')
BLOOMS = (('fc416a','ff95a2'), ('ef493a','ff8163'), ('fff4c0','fffdf3'))
SANDSTONE = ('efc18c', 'eebd97', 'f3ce9a', 'dfaa82', 'f5d6a9')


def polar(t, r, z):
    return V((r*cos(t), r*sin(t), z))


class Market(Green):
    def compass(self, center, x, up):
        """Inlaid eight-point star, each long point split at its highlight."""
        for j in range(8):
            a = j*tau/8
            tip = center+(cos(a)*x+sin(a)*up)*(1 if j%2==0 else .73)
            for side,col in ((-1,SUN),(1,GOLD)):
                b = a+side*pi/8
                root = center+(cos(b)*x+sin(b)*up)*.32
                self.face([center,tip,root] if side>0 else [center,root,tip],col)

    def mosaic(self):
        # Just above the tallest existing setts. The inner edge disappears
        # under the 4.36 m radius base of the sculpture, with no extra step.
        n = 48 if self.far else 96

        def course(r, outer, z, palette, joint=0, offset=0):
            for j in range(n):
                a = tau*(j+offset)/n
                b = a+tau/n-joint
                a += joint
                self.face([polar(a,r,z),polar(a,outer,z),polar(b,outer,z),polar(b,r,z)],
                          self.random.choice(palette))
        course(4.16,7.06,.118,['b17f5c'] if not self.far else ['f3c895'])
        if not self.far:
            for j in range(4):
                r = 4.2+j*.416
                course(r,r+.393,.13,SANDSTONE,.002,.5*(j%2))
            course(6.57,7.06,.13,SANDSTONE,.002)
        for i in range(n):
            a,b = tau*i/n,tau*(i+1)/n
            self.face([polar(a,7.06,.01),polar(b,7.06,.01),polar(b,7.06,.13),polar(a,7.06,.13)],'c68f69')
        course(5.83,6.59,.133,[GOLD])
        course(5.89,6.53,.141,[LAPIS,'283a86','273278'])
        for j in range(32):
            t = j*tau/32
            p = polar(t,6.21,.15)
            if j%8==0:
                for radius,color,dz in ((.565,GOLD,0),(.512,INK,.009)):
                    self.face([p+polar(a*tau/24,radius,dz) for a in range(24)],color)
                self.compass(p+V((0,0,.018)),V((.46,0,0)),V((0,.46,0)))
            elif not self.far:
                self.face([p+polar(t+pi*k/2,.19 if k%2==0 else .29,0) for k in range(4)],GOLD)
                self.face([p+polar(t+pi*k/2,.098,.009) for k in range(4)],SUN)

    def standard(self):
        # Ribbed cast foot, reeded shaft, folded leaves around the pearl.
        self.lathe(0,0,[(-.08,.5,INK),(.23,.46,GOLD),(.97,.23,INK),(1.1,.24,GOLD),
                        (1.22,.13,INK),(4.76,.12,INK),(5.02,.23,GOLD)] if self.far else [
            (-.09,.56,INK),(.09,.56,INK),(.16,.52,GOLD),(.19,.46,SUN),(.23,.46,INK),
            (.29,.46,BRONZE),(.34,.4,GOLD),(.99,.255,INK),(1.05,.305,BRONZE),
            (1.14,.305,GOLD),(1.18,.25,SUN),(1.29,.19,INK),(1.33,.19,GOLD),(1.36,.134,SUN),
            (4.32,.123,INK),(4.38,.17,GOLD),(4.46,.185,INK),(4.58,.185,GOLD),(4.65,.14,BRONZE),
            (4.86,.235,GOLD),(4.92,.22,SUN)],8 if self.far else 16)
        if not self.far:
            for j in range(10):
                a=tau*j/10
                self.rod(polar(a,.391,.32),polar(a,.256,.99),.033,'43486c',4,.023)
                self.rod(polar(a,.13,1.33),polar(a,.12,4.33),.014,'3f4260',3)
        self.lathe(0,0,[(4.91,.09,'b08fc9'),(5.04,.244,'8bc5e7'),(5.18,.238,'fff1d7'),
                        (5.31,.147,'eaffff'),(5.35,.04,'fffefa')],6 if self.far else 12)
        self.rod((-1.61,0,4.53),(1.61,0,4.53),.085,INK,6)
        for side,cloth in ((-1,LAPIS),(1,JADE)):
            self.jewel(side*1.61,0,4.53,.146,GOLD)
            if not self.far:
                curl = [(.06,4.7),(.23,4.91),(.39,4.99),(.5,4.95),(.53,4.85),(.46,4.78)]
                for (x,z),(u,h) in zip(curl,curl[1:]):
                    self.rod((side*x,0,z),(side*u,0,h),.061,GOLD,6)
                for x in (.32,1.32,1.46):
                    self.rod((side*x,0,4.32),(side*x,0,4.61),.066,GOLD,6)
            for face in (-1,1):
                def flag(x,z,d):
                    return V((side*.82+x*face,-d*face,z))
                for inset,c,d in ((0,GOLD,.01),(.065,cloth,.024)):
                    w = .55-inset
                    self.face([flag(x,h,d) for x,h in [
                        (-w,2.38+2*inset),(0,2.88+1.3*inset),(w,2.38+2*inset),
                        (w,4.47-inset),(-w,4.47-inset)]],c)
                self.compass(flag(0,3.62,.042),V((.431*face,0,0)),V((0,0,.45)))

    def urn(self):
        # Petal ribs follow the glaze from the foot to the rolled rim.
        self.lathe(0,0,[(-.05,.52,BRONZE),(.22,.45,GOLD),(.44,.72,JADE),(.83,.82,JADE),
                        (.95,.84,GOLD)] if self.far else [
            (-.06,.55,BRONZE),(.066,.56,GOLD),(.1,.54,SUN),(.156,.45,BRONZE),
            (.23,.4,'bb502c'),(.26,.49,GOLD),(.31,.53,SUN),(.43,.689,'06686d'),
            (.617,.782,'068585'),(.79,.809,'17a1a1'),(.84,.82,BRONZE),
            (.907,.85,GOLD),(.949,.81,SUN),(.947,.712,GOLD),(.88,.701,'64371e')],
            10 if self.far else 30)
        if not self.far:
            for j in range(10):
                def rib(i,w):
                    a = pi*i/8
                    t = (j+.5+.5*cos(a))*tau/10
                    h = .33+(.46+w)*sin(a)
                    r = .581+.58*sin(a)-.339*sin(a)**2+w*.33
                    return polar(t,r,h)
                for i in range(8):
                    self.face([rib(i,0),rib(i,.046),rib(i+1,.046),rib(i+1,0)],GOLD)
        self.lathe(0,0,[(.875,.72,LEAVES[0]),(1.14,.85,LEAVES[1]),
                        (1.406,.51,LEAVES[1]),(1.49,.216,LEAVES[2])],10)
        for j in range(13):
            t = j*tau/13
            if not self.far:
                for k in range(6):
                    a = t+k*.191
                    s = 1 if k%2==0 else -1
                    self.blade(polar(a,.46,1.19),polar(a+.12*s,self.random.uniform(.91,1.135),
                               self.random.uniform(.86,1.31)),polar(a-pi/2,.14,.041*s),
                               self.random.choice(LEAVES[:2]),self.random.choice(LEAVES[1:]))
            for k in range(2 if j%2==0 else 1):
                angle = t+.15*k
                center = polar(angle,.8-.388*k,1.249+.207*k+self.random.uniform(-.045,.072))
                colors = BLOOMS[(j+k)%3]
                if self.far:
                    self.jewel(*center,.215,colors[0])
                    continue
                normal = polar(angle,1,.52+k).normalized()
                tangent = polar(angle+pi/2,1,0)
                vertical = normal.cross(tangent)
                for b in range(3):
                    a = b*tau/3+j
                    p = center+(cos(a)*tangent+sin(a)*vertical)*.119
                    r = self.random.uniform(.104,.157)
                    for l in range(5):
                        def petal(da,d,h):
                            u = l*tau/5+da+a
                            return p+r*(d*(cos(u)*tangent+sin(u)*vertical)+normal*h)
                        self.face([p,petal(-.64,.72,.2),petal(0,1,.37),petal(.64,.72,.2)],colors[l%2])
                    self.jewel(*(p+normal*.016),r*.33,GOLD)


if __name__ == '__main__':
    for name in ek.only_args() or ['mosaic','standard','urn']:
        for far in (False,True):
            ek.reset()
            m = Market('bellmere_'+name,far)
            getattr(m,name)()
            m.export(4000,far=far)
