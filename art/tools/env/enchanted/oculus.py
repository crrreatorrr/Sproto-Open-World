"""The Oculus at Mistwatch. Blender metres, +Z up. Bake both distances together."""
from math import cos, sin, pi, tau
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from enchanted.springs import Spring, ring
import envkit as ek

STONE = ('8c8985','84817e','89857d','7e7d7c','939088','888580')
LIP, SOFFIT, JOINT, TOP = .92, 4.55, 5.27, 5.84
POOL, HEADER = .885, 6.118
R, DRUM, STEP = 3.8, 3.09, tau/36


def polar(r,a,z):
    return (r*sin(a), -r*cos(a), z)


class Oculus(Spring):
    def seam(self, points):
        # A gold core and dark iron channel wrap from the apron onto the risers.
        for size, tint in ((.048,'493425'),(.029,'ffaf29')):
            for (a,r,z),(b,s,h) in zip(points,points[1:]):
                da, dz = (size/r,0) if z!=h else (0,size)
                d = .006 if size>.03 else .014
                pts = [polar(aR+d,t+side*da,H+side*dz) for t,aR,H,side in
                       ((a,r,z,-1),(a,r,z,1),(b,s,h,1),(b,s,h,-1))]
                if z==h and b>a:
                    pts.reverse()
                if d>.01:
                    self.wet(pts,tint,[(.765,.3)]*4)
                else:
                    self.face(pts,tint)

    def casting(self, r, inner, z, h, a, tint, holes=False, arc=STEP):
        # Shuttered concrete slabs with recessed mortar lines and bevels.
        def row(height,d):
            return [polar(rad,a+side*(.5*arc-.001-d/r),height)
                    for rad,side in [(r-d,-1),(r-d,1),(inner+d,1),(inner+d,-1)]]
        low,high=row(z+.003,.0),row(h-.021,0)
        # Internal division faces are hidden by the backing course.
        for j in (0,2):
            self.face([low[j],low[j+1],high[j+1],high[j]],tint)
        bevel=row(h,.018)
        for j in (0,2):
            self.face([high[j],high[j+1],bevel[j+1],bevel[j]],'c6bbab')
        self.face(bevel,tint)
        if z>2:
            self.face(low[::-1],'736d68')
        if z==SOFFIT:
            for i in (1,3):
                k=(i+1)%4
                self.face([low[i],low[k],high[k],high[i]],'6b6860')
        if holes:
            # Small dark tie sockets with a crescent catching the sun.
            for ang in (a-arc*.255, a+arc*.255):
                for height in (z+.17,h-.172):
                    p=polar(r*cos(arc/2)/cos(ang-a)+.003,ang,height)
                    self.frame(p,ang)
                    self.face([(0,-.001,-.029),(.026,-.001,0),(0,-.001,.018),(-.026,-.001,0)],'393635')
                    self.face([(-.026,0,0),(0,0,-.043),(.026,0,0),(0,0,-.024)],'ead6ac')
            self.frame()

    def structure(self):
        self.frame()
        if self.far:
            for r,s,z,h in [(R,3.55,-.11,LIP),(DRUM,.04,SOFFIT,TOP),(2.63,2.35,TOP,6.24)]:
                self.skin(ring(r,z,24),ring(r,h,24),'938b80')
                self.skin(ring(r,h,24),ring(s,h,24),'c0b29f')
                self.skin(ring(s,h,24),ring(s,z,24),'716f68')
                if z>2:self.skin(ring(s,z,24),ring(r,z,24),'6e645b')
        else:
            self.skin(ring(R-.04,-.16,36,STEP/2),ring(R-.04,.89,36,STEP/2),'514d49')
            self.skin(ring(DRUM-.06,JOINT,36,STEP/2),ring(DRUM-.06,TOP-.04,36,STEP/2),'49484a')
            self.lathe(0,0,[(SOFFIT+.006,2.73,'514e4c'),(TOP-.015,2.73,'514e4c')],36,STEP/2)
            for j in range(36):
                a=j*STEP
                # A narrow apron of weathered stones around the pool.
                self.casting(4.28,3.76,-.12,.055,a,self.random.choice(('867d71','9f8c78','a99b86')))
                self.casting(R,3.55,.018,LIP,a,self.random.choice(STONE),j%3!=0)
                self.casting(DRUM,2.57,JOINT,TOP,a,self.random.choice(STONE),j%2==0)
                if j%6:
                    shift={1:.25,5:-.25}.get(j%6,0)
                    self.casting(DRUM,2.58,SOFFIT,JOINT,a+shift*STEP,
                                 self.random.choice(STONE),j%6==4,STEP*(1-2*abs(shift)))
                else:
                    # Side jambs and lintel extend into a real inset spillway.
                    self.frame(angle=a)
                    self.box((0,-2.78,4.91),(1.08,.12,.716),'383635')
                    self.box((0,-2.925,4.61),(1.08,.26,.117),'575b56')
                    self.box((0,-2.919,5.20),(1.07,.24,.138),'585755')
                    self.frame()
                if j%6==2:
                    self.seam([(a-.5*STEP,DRUM,SOFFIT),(a-.5*STEP,DRUM,TOP)])
                if j%9==2:
                    self.seam([(a-.5*STEP,R,.045),(a-.5*STEP,R,.412),
                               (a-.5*STEP+.039,R,.412),(a-.5*STEP+.039,R,.92)])
            for j in range(30):
                a=(j+.5)*tau/30
                def point(s,r,z):
                    return polar(r,a+s*(pi/30-.002),z)
                row=[point(-1,2.65,TOP-.012),point(1,2.65,TOP-.012),
                     point(1,2.39,TOP-.012),point(-1,2.39,TOP-.012)]
                self.prism(row,[(x,y,6.245) for x,y,_ in row],self.random.choice(STONE))
        # Three cast Y bents. Each fork cradles two adjacent ring segments.
        for j in range(3):
            self.frame(angle=tau*j/3)
            def section(x,r,z,w,d):
                b=.04
                return [(x+u,v-r,z) for u,v in
                        [(-w+b,-d),(w-b,-d),(w,-d+b),(w,d-b),(w-b,d),(-w+b,d),(-w,d-b),(-w,-d+b)]]
            self.prism(section(0,1.70,.47,.415,.37),section(0,1.42,2.57,.40,.36),'807d76')
            for s in [-1,1]:
                self.prism(section(.17*s,1.42,2.38,.25,.38),
                           section(s*1.56,1.65,4.60,.338,.345),'8e8982')
            if not self.far:
                self.prism(section(0,1.7,.69,.49,.455),section(0,1.66,1.025,.465,.44),'706a63')
                self.prism(section(0,1.49,2.04,.44,.41),section(0,1.49,2.055,.44,.41),'625b51')
                for side in (-1,1):
                    for z in (1.23,1.89,2.37):
                        self.kite(.245*side,-(2.07-.139*(z-.47))-.011,z,.029,.036,'413c39')
        self.frame()
        self.lathe(0,0,[(5.79,.46,'4b4946'),(6.12,.4,'81796b'),(6.17,.32,'c8baa7'),
                        (6.19,.23,'736c5e')],12)


    def moss(self):
        # Draping stems and flat leaf clusters catch the rim light.
        rng=self.random
        for r,z,angles in [(R,LIP,(.81,-.55,2.03,3.43,4.53)),
                           (DRUM,TOP,(-.78,.45,1.66,2.28,3.63,4.85)),
                           (2.65,6.24,(-.94,.62,2.9,4.53))]:
            for a in angles:
                self.frame(polar(r,a,z),a)
                n=2 if self.far else 6
                for i in range(n):
                    x=(i/(n-1)-.5)*.65
                    length=rng.uniform(.28,.88) * (1-abs(x)*1.5)
                    w=.145 if self.far else .09
                    top=(x,.24,.01)
                    bend=(x,-.046,.072+rng.random()*.052)
                    end=(x+.043*sin(i),-.067,-length)
                    self.blade(top,bend,(w,0,0),'91a128','c0c839')
                    self.blade(bend,end,(-w,0,0),'688223','91a819')
                    if self.far:continue
                    for q in range(4):
                        k=q/4
                        u=x+.038*sin(q*2.5+i)
                        v=-.072-.045*sin(q+i)**2
                        h=.074-k*length
                        tint=['b8ca32','99b027','92a927','73962a','628129'][q]
                        self.blade((u,v,h),(u+(-1)**q*.076,v-.055,h-.139),(-.071,0,.023),tint,'bdd04a')
        self.frame()

    def basin(self,r,z):
        self.frame()
        pts=ring(r,z,24 if self.far else 36,STEP/2)
        self.wet(pts,'289fa8',[(.242,.5)]*len(pts))

    def veil(self):
        # Broad spillway. Time-sampled gravity gives the moving streaks a
        # horizontal launch followed by an accelerating, nearly vertical fall.
        n,m=(4,2) if self.far else (7,6)
        for j in range(n+1):
            t=j/n
            height=4.975-(4.975-POOL+.012)*t*t
            radius=(3.117 if self.far else 2.91)+(.085 if self.far else .292)*(1-(1-t)**12)+.061*t
            half=.46+.019*sin(9*t)-.075*t+.034*t**8
            row=[]
            for i in range(m+1):
                x=2*i/m-1
                d=radius+.016*sin(i*5+t*8)+.018*(1-x*x)
                row.append((x*half,-d,height))
            if j:
                for i in range(m):
                    u,v=.255+.024*i/m,.255+.024*(i+1)/m
                    f=[row[i],row[i+1],prev[i+1],prev[i]]
                    uv=[(u,t),(v,t),(v,t-1/n),(u,t-1/n)]
                    self.wet(f,('98dbe1','3dabb8','66c1ca','479fac','63bace','a1e4e6')[i],uv)
                    self.wet(f[::-1],'5db2c2',uv[::-1])
            prev=row
        self.splash(0,-3.17,POOL,.621)
        if not self.far:
            for sign in [-1,1]:
                self.splash(.328*sign,-3.261,POOL+.008,.303,True)

            # Uneven whitewater curls up along the impact line, inside the rim.
            for i in range(13):
                x=self.random.uniform(-.48,.48)
                y=-self.random.uniform(3.28,3.414)
                h=self.random.uniform(.074,.23)
                b=self.random.uniform(.048,.119)
                base=[(x+u,y+v,POOL+.006) for u,v,_ in ring(b,0,5)]
                for k in range(5):
                    self.wet([base[k-1],base[k],(x+.04,y-.035,POOL+h)],
                             'c6eef2',[(.588,.36),(.676,.35),(.63,.61)])

    def plume(self):
        # A central column with several smaller diverging filaments.
        rng=self.random
        for i in range(1 if self.far else 9):
            self.frame(angle=i*2.4)
            rise=3.06 if i==0 else rng.uniform(1.05,2.81)
            radius=.173 if not i else rng.uniform(.038,.069)
            n,k=(7,5) if self.far else (14,8) if not i else (12,4)
            spread=.02 if not i else rng.uniform(.116,.39)
            for j in range(n+1):
                t=j/n
                z=6.10+4*rise*t*(1-t)
                v=spread*t
                size=radius*(.96-.535*sin(pi*t))
                row=[(x+.034*sin(j*2+i),y-v+.019*sin(j*4+i),z) for x,y,_ in ring(size,0,k,j*.15)]
                if j:
                    for l in range(k):
                        u,w=.29+.17*l/k,.29+.17*(l+1)/k
                        self.wet([prev[l-1],prev[l],row[l],row[l-1]],
                                 ('8ed4e5','dafbff','66c4dd','b7f5fa')[l%4],
                                 [(u,t-1/n),(w,t-1/n),(w,t),(u,t)])
                prev=row
        if not self.far:
            self.frame()
            self.splash(0,0,HEADER,1.14)
            for j in range(147):
                a=rng.uniform(0,tau)
                x,y,z=polar(rng.uniform(.05,.339),a,6.18+rng.uniform(0,2.86))
                s=rng.uniform(.014,.039)
                uv=[(.81+.18*rng.random(),rng.uniform(.12,.95))]*3
                base=[(x+u,y+v,z) for u,v,_ in ring(s,0,3)]
                for k in range(3):
                    self.wet([base[k-1],base[k],(x,y,z+s*2.6)],'dcfaff',uv)
                self.wet(base[::-1],'b7eff9',uv)


if __name__=='__main__':
    for far in (False,True):
        ek.reset()
        model=Oculus('wf_oculus_fountain',far)
        model.structure()
        model.moss()
        model.basin(3.578,POOL)
        model.basin(2.44,HEADER)
        for i in range(6):
            model.frame(angle=i*tau/6)
            model.veil()
        model.plume()
        model.export(10000,far=far)
