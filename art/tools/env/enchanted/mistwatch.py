"""Veilfalls expedition camp. Ground origins, metres, front -Y.
Rebuild with blender -b --factory-startup -P art/tools/env/enchanted/mistwatch.py
then node tools/build-env-props.mjs enchanted and bake the waterfalls region and map.
"""
import sys
from math import cos, sin, pi, tau
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from mathutils import Vector as V, Matrix
import envkit as ek
from enchanted.village import Green
from enchanted.bellmere import OAK, CEDAR, DARK, EMISSIVE

GOLD, SUN, BRASS = 'ffbf35', 'fff49a', 'be6822'
NIGHT, TEAL, BLUE = '101d4a', '0a4268', '22439a'
GEM = ('02bfdb', '44f5ff', '96ffff', '129abc', '29dbef', 'ebffff')


class Observatory(Green):
    def telescope(self):
        # Timber tripod with ferrules and triangular spreader.
        for i in range(3):
            a = i*tau/3 - pi/2
            def leg(z, angle=a):
                r = 1.06 - .44*z
                return V((r*cos(angle), r*sin(angle), z))
            self.rod(leg(0), leg(1.82), .191, CEDAR, 4, .138)
            self.rod(leg(-.032), leg(.24), .226, GOLD, 4, .205)
            if self.far:
                continue
            self.rod(leg(.64), leg(.76), .193, GOLD)
            self.rod(leg(.69), leg(.69, a+tau/3), .064, DARK)
            self.rod(leg(1.59), leg(1.78), .17, BRASS)
            self.jewel(*(leg(.134)+V((.16*cos(a), .16*sin(a), 0))), .046, OAK)
        n = 8 if self.far else 16
        self.lathe(0, 0, [(1.71,.429,DARK),(1.77,.47,BRASS),(1.88,.47,GOLD),
                          (1.91,.39,SUN),(1.92,.26,BRASS),(2.31,.26,GOLD)], n)
        for side in (-1, 1):
            self.frame(angle=pi if side > 0 else 0)
            self.rod((0,-.1,1.99), (0,-.488,2.365), .13, BRASS, 6)
            self.disk(0,-.634,2.39,.36,.225,GOLD,n)
            self.disk(0,-.65,2.39,.303,.045,NIGHT,n)
            self.star(0,-.659,2.39,.263,SUN)
        self.frame((0,0,2.69))
        self.matrix = Matrix.Rotation(-.408, 3, 'Y')
        # Turned sections from eyepiece to recessed objective.
        profile = [(-1.93,.187,GOLD),(-1.85,.187,GOLD),(-1.83,.144,BRASS),
                   (-1.39,.18,TEAL),(-1.385,.239,SUN),(-1.29,.239,GOLD),
                   (-1.27,.222,BRASS),(-.84,.265,TEAL),(-.83,.342,GOLD),
                   (-.71,.342,GOLD),(-.69,.315,BRASS),(-.02,.382,TEAL),
                   (0,.445,GOLD),(.121,.445,GOLD),(.14,.416,BRASS),
                   (1.357,.527,TEAL),(1.38,.603,SUN),(1.6,.603,GOLD),
                   (1.642,.55,SUN),(1.642,.488,GOLD),(1.538,.461,BRASS),
                   (1.57,.388,GEM[3]),(1.604,.313,GEM[0]),(1.631,.19,GEM[1])]
        if self.far:
            profile = [profile[k] for k in [0,3,8,9,15,17,19]]
        for i,(x,r,c) in enumerate(profile):
            ring = [(x,r*cos(j*tau/n),r*sin(j*tau/n)) for j in range(n)]
            if i:
                self.skin(previous,ring,c)
            else:
                self.face(ring[::-1],BRASS)
            previous = ring
        self.face(ring,GEM[2])
        if self.far:
            return
        for x,r in [(-.766,.352),(.063,.462),(.834,.508)]:
            self.rod((x,0,r-.06),(x,0,r+.057),.05,BRASS,8)
            self.rod((x,0,r+.03),(x,0,r+.101),.106,GOLD,8,.077)
        for s in (-1,1):
            self.rod((.1,.28*s,-.29),(1.41,.375*s,-.377),.019,GOLD,5)
            self.rod((.1,.28*s,.29),(1.41,.375*s,.377),.019,GOLD,5)
            # Raised rays follow the taper of the tube.
            for x,r in [(.78,.323),(.309,.082),(1.172,.077),(-.43,.117)]:
                def ray(t, d):
                    u,v = x+d*r*cos(t), d*r*sin(t)
                    return (u, s*(.414+.092*u+.015-.88*v*v), v)
                for j in range(8):
                    t = j*pi/4
                    q = ray(t,1 if j%2==0 else .62)
                    self.face([ray(t,0),q,ray(t-s*pi/8,.22)],SUN)
                    self.face([ray(t,0),ray(t+s*pi/8,.22),q],GOLD)
        for y,z,r in [(-.2,.189,.083),(-.103,.28,.039),(.216,-.139,.043)]:
            self.jewel(1.616,y,z,r,GEM[-1])

    def moon_rug(self):
        # Oval braided borders, tassels and a crescent stitched in curved strips.
        n = 16 if self.far else 48
        def point(a,r,h):
            return (r*cos(a),1.43*r*sin(a),h)
        rows = [(1,.002,BRASS),(1,.042,GOLD),(.933,.059,SUN),(.84,.062,NIGHT),
                (.782,.064,GOLD),(.756,.064,SUN)]
        if self.far:
            rows = [rows[1],rows[4]]
        for i,(r,h,c) in enumerate(rows):
            ring = [point(tau*j/n,r,h) for j in range(n)]
            if i:
                self.skin(previous,ring,c)
            previous = ring
        self.face(ring, BLUE)
        m = 9 if self.far else 24
        for j in range(m+1):
            t = pi*j/m
            x,y = .504*sin(t),.504*cos(t)
            # Offset the inner arc so the horns sweep back around the star.
            row = [(.256-1.53*x,y,.077),(.256-1.23*x,y,.077),(.256-.72*x,y,.077)]
            if j:
                for k in range(2):
                    quad = [last[k],row[k],row[k+1],last[k+1]]
                    self.face(quad[1:] if j==1 else [quad[0],*quad[2:]] if j==m else quad,
                              GOLD if k else SUN)
            last = row
        for x,y,r in [(.323,0,.203),(-.03,.773,.16),(-.03,-.773,.16)]:
            for j in range(4):
                def p(k,d):
                    return (x+r*d*cos(k*pi/2),y+r*d*sin(k*pi/2),.08)
                self.face([p(j-.5,.355),p(j,1),p(j+.5,.355),p(j,0)], SUN if j%2 else GOLD)
        if self.far:
            return
        for j in range(64):
            a = tau*j/64
            self.face([point(a,.855,.07),point(a+.046,.887,.07),
                       point(a,.921,.07),point(a-.046,.887,.07)],GOLD)
        for i in range(4):
            t = pi/4+i*pi/2
            self.jewel(*point(t,1,.081),.104,GOLD)
            self.rod(point(t,1,.076),point(t,1.145,.078),.047,BRASS,6)
            self.rod(point(t,1.089,.08),point(t,1.143,.08),.101,SUN,8)
            for j in range(-2,3):
                self.rod(point(t,1.139,.075), point(t+j*.045,1.322,.043), .021,
                         GOLD if j%2 else 'fca227',4,.05)

    def crystal_lantern(self):
        for x,y,h,r in [(0,.163,1.61,.361),(-.43,-.266,.89,.283),(.437,-.21,1.18,.274)]:
            self.lathe(x,y,[(-.23,r,'303042'),(h-.085,r,'444559'),(h-.079,r+.014,BRASS),
                            (h-.018,r+.014,GOLD),(h,r,SUN),(h,r-.051,GOLD),
                            (h+.017,r-.076,'766573')],6,pi/6)
        # The crystal catches light on alternating facets.
        def facet(i,r,h):
            a = tau*i/6+.14
            return (r*cos(a),.163+r*sin(a),h)
        for j in range(6):
            a,b = [facet(k,.19,1.608) for k in (j,j+1)]
            c,d = [facet(k,.248,2.01) for k in (j,j+1)]
            self.face([a,b,d],GEM[j%5])
            self.face([a,d,c],GEM[(j+3)%6])
            self.face([c,d,(0,.163,2.315)],GEM[(j+1)%6])
            if not self.far:
                self.rod(a,c,.008,GEM[2],3)
                self.rod(c,(0,.163,2.315),.008,GEM[-1],3)
        if self.far:
            return
        for x,y,r in [(-.478,-.592,.267),(.05,-.645,.17),(-.669,.05,.206),(.414,.269,.27)]:
            self.lathe(x,y,[(-.083,r,'454353'),(.33*r,1.19*r,'6a6875'),
                            (.94*r,.68*r,'84818b'),(r,.5*r,'92ab30')],5,r*8)
        for x,y,h in [(.657,-.426,.858),(.85,-.235,.68),(-.732,-.183,.653),(-.129,-.512,.465)]:
            for i in range(9):
                t = i*2.4+x
                a,b = cos(t),sin(t)
                self.blade((x,y,-.045),(x+.338*a,y+.338*b,h*(.48+i*.048)),
                           (-b*.076,a*.076,.03),'3b7534','9dbb38')
            if h<.68:
                continue
            self.rod((x,y,0),(x,y,h),.012,'689232')
            for i in range(6):
                t = tau*i/6
                r = .093 if i%2 else .238
                self.blade((x,y,h),(x+r*cos(t),y+r*sin(t),h+(.19 if i%2 else -.074)),
                           (-.066*sin(t),.066*cos(t),.102 if i%2==0 else .02),'8453ce','d399ff')
            self.jewel(x,y,h+.035,.052,SUN)


if __name__ == '__main__':
    EMISSIVE.update(GEM[2::3])
    for name in ek.only_args() or ['telescope','moon_rug','crystal_lantern']:
        for far in (False,True):
            ek.reset()
            model = Observatory('wf_'+name,far)
            getattr(model,name)()
            model.export(4000,far=far)
