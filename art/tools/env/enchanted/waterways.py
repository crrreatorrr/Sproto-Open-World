"""Willowrun and Veilfalls architecture. Run in Blender background mode.
Blender metres, Z up, -Y facing the street. Decks follow propSolids.ts.
"""
import sys
from pathlib import Path
from math import pi, sin, cos, sqrt, tau
from random import Random
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from enchanted.gouache import unwrap
import envkit as ek
import river
from river import V, X, Y, Z, MB, hexa, box, beam, cyl, tube, ico

DARK = '5d4433'
WALNUT = '805435'
OAK = 'a47549'
HONEY = 'c49563'
BRASS = 'daa35a'
GILT = 'f6ce74'
EMBER = 'be7226'
GLASS = 'a77952'
PLASTER = 'ecdcbe'
MORTAR = 'a69882'
STONE = ['c9bfa0','d6cbaf','c6b390','e1d6b5','b8ab91']
CLAY = ['9e5034','b96140','d17c48','c56c43','ad5738']
WILLOW = ['377362','4a8269','729663','517d64','588e69']
STRAW = ['c38a48','d4a358','d19750','ebc174','c4924e']
TEAL = '316f60'
WATER = '58b7bb'
NAVY = '344765'
SEA = ['306882','458e9c','39788d','407d93','56a0a4']
LEAF = ['92af36','669147','b7d083','7a8f3c']
rng = Random(913)


def place(m,part,center,angle=0,scale=(1,1,1)):
    mat = Matrix.Translation(center) @ Matrix.Rotation(angle,4,'Z') @ Matrix.Diagonal(Vector((*scale,1)))
    m.extend(part.transform(mat))


def pole(m,a,b,r,c,n=6,end=None,caps=True,mat='kit'):
    cyl(m,a,b,r,r if end is None else end,n,c,caps=caps,mat=mat)


def rod(m,a,b,w,c):
    beam(m,a,b,w,w,c)


def line(m,pts,r,c,n=5):
    tube(m,[Vector(p) for p in pts],r if isinstance(r,list) else [r]*len(pts),n,c)


def point(m,p,r,h,c,glow=False,n=6):
    p=Vector(p)
    for dz,clr in ((h*.38,c),(-h*.62,c if not glow else '53a7ee')):
        pole(m,p,p+Z*dz,r,clr,n,0,False,'glow' if glow else 'kit')


def star(m,p,r,n=8):
    p=Vector(p)
    ring=[p+V(cos(pi*i/n),0,sin(pi*i/n))*r*(.29 if i%2 else (.65 if i%4 else 1)) for i in range(2*n)]
    for j,q in enumerate(ring):
        m.add([p-Y*r*.24,q,ring[(j+1)%len(ring)]],[(0,1,2)],GILT if j%2 else BRASS,'glow',orient=False)


def lantern(m,x,y,z,s):
    p=V(x,y,z)
    pole(m,p,p-Z*.56*s,.035*s,DARK,5)
    for h,r,t,k,c in [(-.65,.32,.08,.3,WALNUT),(-1.19,.168,.256,.54,EMBER),(-1.25,.09,.26,.13,BRASS)]:
        a=p+Z*h*s
        pole(m,a,a+Z*k*s,r*s,c,6,t*s,True,'glow' if c==EMBER else 'kit')
    for i in range(4):
        d=V(cos(i*pi/2),sin(i*pi/2),0)
        rod(m,p+(d*.262-Z*.63)*s,p+(d*.175-Z*1.19)*s,.037*s,WALNUT)


def rose(m,x,y,z,r,spokes=8):
    p=V(x,y,z)
    for depth,rad,c in [(.20,1.17,DARK),(.235,1.105,HONEY),(.26,.97,WALNUT),(.29,.85,GLASS),(.4,.24,OAK),(.46,.14,GILT)]:
        n=12 if rad>.3 else 6
        row=[p+V(cos(tau*i/n)*r*rad,-r*depth,sin(tau*i/n)*r*rad) for i in range(n)]
        m.add(row,[tuple(range(n))],c,'glow' if c==GLASS else 'kit',orient=False)
        if rad>1.1:
            pole(m,p,p-Y*r*depth,r*rad,c,n,caps=False)
    for i in range(spokes):
        a=i*tau/spokes
        q=p-Y*.30*r
        stop=q+V(cos(a),0,sin(a))*r*.90
        half=V(-sin(a),0,cos(a))*r*.052
        m.add([q-half,stop-half,stop+half,q+half],[(0,1,2,3)],WALNUT,orient=False)


def arch(m,x,y,z,w,h,door=False,barn=False):
    """Recessed arched frame with a planked door or fanlight window."""
    # Front-facing mesh. Lintel and reveal have their own depth.
    r=w*.5
    n=8
    center=V(x,y,z+h-r)
    def arc(radius,off):
        return [center+V(-cos(i*pi/n)*radius,off,sin(i*pi/n)*radius) for i in range(n+1)]
    def frame(radius,off,thickness,c):
        # A mitred ribbon follows the arch. Extrude the outer return for oblique views.
        def contour(r,depth):
            return [V(x-r,y+depth,z)]+arc(r,depth)+[V(x+r,y+depth,z)]
        front=off-thickness*.55
        rows=[contour(radius-thickness*.63,front),contour(radius+thickness,front)]
        if thickness>r*.10:
            rows.append(contour(radius+thickness,.051))
        for inner,outer in zip(rows,rows[1:]):
            for i in range(len(inner)-1):
                m.add([inner[i],inner[i+1],outer[i+1],outer[i]],[(0,1,2,3)],c,orient=False)
    fill=TEAL if door else GLASS
    if barn: fill='953529'
    edge=[V(x-r,y-.04,z)]+arc(r,-.04)+[V(x+r,y-.04,z)]
    m.add(edge,[tuple(reversed(range(len(edge))))],fill,'kit' if door else 'glow',orient=False)
    frame(r,-.036,r*.19,WALNUT if not barn else 'f0d598')
    frame(r*.978,-.14,r*.058,HONEY)
    if door:
        for i in range(7):
            dx=(i-3)*r*.276
            top=h-r+r*sqrt(1-(dx/r)**2)
            c=['a0402c','bd5233','953226'] if barn else ['256758','397956','32847a']
            box(m,(x+dx,y-.067,z),(.267*r,.058,top-.036),c[i%3])
        if barn:
            for f in (-1,1):
                rod(m,(x+f*.07,y-.13,z+.12),(x+f*r*.95,y-.13,z+h-r),.085*w,HONEY)
            box(m,(x,y-.17,z),(.12,.14,h),DARK)
        else:
            rose(m,x,y-.09,z+h-.79*r,.43*r,6)
        for side in ((-1,1) if barn else (1,)):
            p=V(x+side*r*(.19 if barn else .54),y-.23,z+h*.41)
            pole(m,p,p+Y*.18,.095*r,GILT,7)
            line(m,[p+V(sin(t*pi/5),0,cos(t*pi/5)-1)*.13*r for t in range(11)],.033*r,BRASS,4)
    else:
        rod(m,(x,y-.093,z),(x,y-.093,z+h),r*.115,WALNUT)
        rod(m,(x-r,y-.092,z+h*.48),(x+r,y-.092,z+h*.48),r*.115,WALNUT)
        box(m,(x,y-.09,z-.12),(w*1.26,.34,.16),OAK)


def garland(m,x,y,z,width,count,blossom=False):
    for i in range(count):
        p=V(x+width*((i+.5)/count-.5),y+rng.uniform(-.085,.085),z+rng.uniform(-.10,.10))
        r=width/count*.86
        ico(m,p,r,rng.choice(LEAF),scale=(1.22,.97,.71),jit=.12*r,seed=i)
        if blossom:
            for j in range(3):
                point(m,p-Y*r*.8-Z*(.45+j*.74)*r,r*(.63-j*.1),r*1.32,['b378dd','d6b0ff','f1d6ff'][j],n=4)
        else:
            point(m,p-Y*r*.86,r*.47,r*.83,'ffe577' if i%2 else 'fff7eb',n=5)


def roof(m,w,d,base,rise,palette,leaf=False,panels=9,tiles=False):
    """Swept gable with a dropped waist, carved bargeboards and high corners."""
    rw=w*.5
    # Sample from ridge towards the eaves. Curl the tip up on a clay roof.
    xs=[0,.10,.234,.39,.58,.78,.926,1]
    heights=[1,.939,.701,.43,.219,.09,.059,.123] if not leaf else [1,.882,.617,.451,.322,.22,.095,-.087]
    def at(side,i,t):
        x=xs[i]
        return V(side*rw*x,t*d*.5,base+heights[i]*rise+(.10*rise+.12*x)*(abs(t)**2))
    for s in (-1,1):
        for i in range(7):
            for j in range(panels):
                a,b=2*j/panels-1,2*(j+1)/panels-1
                q=[at(s,i,a),at(s,i+1,a),at(s,i+1,b),at(s,i,b)]
                if tiles:
                    # Overlapping rounded tiles with terracotta returns.
                    subdivisions=2 if panels>8 else 1
                    for k in range(subdivisions):
                        v0=a+(b-a)*k/subdivisions
                        v1=a+(b-a)*(k+1)/subdivisions
                        u,v=at(s,i+1,v0),at(s,i+1,v1)
                        lift=Z*(.12+.017*sin(2*i+j))
                        tip=(u+v)*.5
                        bevel=V(.088*s,0,-.035)
                        m.add([at(s,i,v0),at(s,i,v1),v+lift,tip+lift+bevel,u+lift],
                              [(4,3,2,1,0)],rng.choice(palette),orient='up')
                        m.add([u+lift,tip+lift+bevel,v+lift,v,tip,u],
                              [(0,1,4,5),(1,2,3,4)],'8a3720',orient='up')
                else:
                    m.add(q,[(0,1,2,3)],palette[(i+j*2+(s+1))%len(palette)],orient='up')
                    if leaf and i in (2,4,5):
                        start=q[0]+Z*.071
                        end=(q[1]+q[2])*.5+Z*.058
                        m.add([start-Y*.049,end,start+Y*.049],[(0,1,2)],'bee178',orient='up')
        for t in (-1,1):
            line(m,[at(s,i,t)-Z*.081 for i in range(8)],.15,WALNUT,6)
            line(m,[at(s,i,t)+Z*.053 for i in range(8)],.077,BRASS if leaf else HONEY,5)
        for t in ([-.5,0,.5] if leaf else []):
            for i in range(7):
                p,q=at(s,i,t)+Z*.045,at(s,i+1,t)+Z*.045
                m.add([p-Y*.031,p+Y*.031,q+Y*.031,q-Y*.031],[(0,1,2,3)],GILT,orient='up')
        edge=[at(s,7,2*i/panels-1) for i in range(panels+1)]
        line(m,edge,.11,BRASS if leaf else palette[-1],5)
        # The underside shadows the plaster. Follow the same sag as the tiled surface.
        for i in range(7):
            for j in range(4):
                a=j/2-1
                pts=[at(s,i,a)-Z*.106,at(s,i+1,a)-Z*.106,at(s,i+1,a+.5)-Z*.106,at(s,i,a+.5)-Z*.106]
                m.add(pts,[(3,2,1,0) if s>0 else (0,1,2,3)],DARK,orient=False)
    line(m,[at(1,0,i*.25)+Z*.085 for i in range(-4,5)],.148,HONEY if not leaf else BRASS,6)
    if leaf:
        # Half-open young frond cut in silhouette above the street-facing gable.
        q=at(1,0,-1)
        pts=[q+X*.48-Z*.44,q]
        for i in range(13):
            a=pi*(.32+i*.126)
            r=(1-i*.058)*.864
            pts.append(q+V(-.70+r*cos(a),-.10,.13+r*sin(a)))
        line(m,pts,[.25-i*.012 for i in range(len(pts))],TEAL,7)
        line(m,[p-Y*(.26-i*.013) for i,p in enumerate(pts)],.034,GILT,4)


def chimney(m,x,y,z,h):
    for i in range(6):
        box(m,(x,y,z+i*h/6),(.88,.89,h/6-.013),STONE[i%5],rz=.035*sin(i))
    box(m,(x,y,z+h),(.98,1,.20),MORTAR)
    box(m,(x,y,z+h+.20),(.64,.66,.30),DARK)
    box(m,(x,y,z+h+.48),(1,1,.14),CLAY[0])


def cottage(w,d,h,rise,kind):
    """A street of distinct trades sharing the same construction method."""
    m=MB()
    mill=kind=='mill'
    hut=kind=='herbalist'
    leaf=hut or kind=='cottage'
    small=kind=='shed'
    y=-d*.5
    box(m,(0,0,.08),(w,d,h-.08),'f3e5c9' if mill else 'ead6af' if hut else 'e6d8b8')
    # Carved uprights, tapered knees and rear service shutter.
    for side in (-1,1):
        for t in (-1,1):
            x=side*w*.485
            beam(m,(x,y*t,.22),(x,y*t,h),.364,.315,OAK,up=Y,w1=.486,h1=.422)
            box(m,(x,y*t,.11),(.517,.519,.73),STONE[1])
        rod(m,(side*w*.147,y,h-.056),(side*w*.099,y,h+rise*.657),.154,OAK)
    hatch=MB()
    box(hatch,(0,-.06,.341),(1.63,.23,2.447),DARK)
    for i in range(7):
        box(hatch,((i-3)*.217,-.2,.337),(.204,.069,2.344),OAK if i%2 else WALNUT)
    for z in (.641,2.387):
        box(hatch,(0,-.266,z),(1.61,.063,.132),HONEY)
    place(m,hatch,(0,-y,0),pi)
    # Back-lane windows sit under the long gutters. Broad frame planes, no hidden backs.
    for s in (-1,1):
        for j in range(2 if h>5 else 1):
            z=1.152+j*2.763
            for width,height,c,push in ((1.14,1.49,OAK,0.05),(.89,1.23,GLASS,.066),(.096,1.29,WALNUT,.084),(1.06,.106,WALNUT,.097)):
                p=V(w*.263*s,-y+push,z+.69)
                m.add([p+X*x*width+Z*t*height for x,t in ((-.5,-.5),(-.5,.5),(.5,.5),(.5,-.5))],[(0,1,2,3)],c,
                      mat='glow' if c==GLASS else 'kit',orient=False)
            box(m,(w*.263*s,-y+.116,z-.13),(1.33,.27,.132),WALNUT)
    box(m,(0,0,.02),(w+.18,d+.18,.45),MORTAR)
    for s in (-1,1):
        for t in (-1,1):
            a,b=s*w*.489,t*d*.49
            box(m,(a,b,.39),(.267,.269,h-.30),WALNUT)
            rod(m,(a,b,h-1.24),(a-s*1.22,b,h),.18,OAK)
            rod(m,(a,b,h-1.24),(a,b-t*1.22,h),.18,OAK)
        box(m,(0,s*d*.5,h-.24),(w+.36,.255,.244),OAK)
        box(m,(s*w*.5,0,h-.24),(.265,d+.36,.243),OAK)
        # Gable framing below the bent rafters.
        for edge in (-1,1):
            c=V(0,s*d*.5,h-.024)
            g=[c,c+X*edge*w/2]+[c+V(edge*w*x,0,rise*k) for x,k in ((.477,.098),(.33,.19),(.208,.423),(.08,.872),(0,.99))]
            m.add(g,[tuple(range(7)) if s*edge<0 else tuple(reversed(range(7)))],PLASTER,orient=False)
        box(m,(0,s*d*.5,h),(.17,.17,rise*.95),WALNUT)
    box(m,(0,0,h-.12),(w,d,.12),DARK)
    if small:
        grain(m,0,y-.132,h-.043,1.39)
        for i in range(2):
            a=-2.46+i*.51
            pole(m,(a,y-.34,.01),(a,y-.34,.619),.278,OAK,8,.243)
            for z in (.073,.48):
                pole(m,(a,y-.34,z),(a,y-.34,z+.083),.287,DARK,8,caps=False)
        garland(m,-2.22,y-.36,.77,1.07,4)
        rod(m,(2.59,y,3.126),(2.59,y-.76,3.126),.104,OAK)
        lantern(m,2.59,y-.71,3.126,.845)
    roof(m,w+1.22,d+1.23,h-.022,rise,WILLOW if leaf else STRAW if small else CLAY,leaf,
         10 if mill else 8 if leaf else 6,mill or kind=='house')
    dw=1.5 if small else 1.84
    dx=-w*.122 if not hut else w*.073
    arch(m,dx,y-.013,.25,dw,min(3.03,h-.68),True)
    box(m,(dx,y-.177,.01),(dw+1,.68,.13),STONE[2])
    box(m,(dx,y-.11,.14),(dw+.65,.42,.13),STONE[1])
    if not small:
        rose(m,0,y,h+.79,.754 if mill else .67)
    if not hut and not small:
        chimney(m,w*.233,d*.28,h+.22,rise*.91)
    for i in (-1,1):
        if small and i==-1:continue
        wx=i*(w*.32 if i<0 else w*.295)
        wz=1.23 if not small else 1.01
        ww=.99 if small else 1.2
        if abs(wx-dx)<(ww+dw)*.5+.24:continue
        arch(m,wx,y-.018,wz,ww,1.74 if not small else 1.32)
        if mill or i==1:
            box(m,(wx,y-.19,wz-.34),(ww+.17,.48,.27),WALNUT)
            garland(m,wx,y-.32,wz-.062,ww+.16,5)
    if hut:
        garland(m,-w*.202,y-.56,h+.58,w*.36,7,True)
        # Glass tinctures at the service window.
        box(m,(-1.95,y-.41,1), (1.72,.58,.12), OAK)
        for i,c in enumerate(('5bd3d3','ff8f27','e8b4ed','88bd85')):
            a=-2.55+i*.39
            ico(m,V(a,y-.45,1.34),.186,c,scale=(1,1,1.2))
            pole(m,(a,y-.45,1.47),(a,y-.45,1.65),.071,BRASS)
    # Small tapering vines and gilt leaves break up the window sill.
    for side in (-1,1):
        if hut and side>0:continue
        x=side*(w*.29 if not small else w*.271)
        z=h-.25 if hut or small else h-2.24
        for j in range(2):
            px=x+j*.21
            for i in range(6):
                a=.71**(i*.25)
                p=V(px+.052*sin(i*1.4),y-.298,z-.12*i)
                q=p+V(.16*(-1)**i,-.02,-.224)*a
                m.add([p,p+X*(q.x-p.x)*.963-Z*.049,q,p-Z*.151],
                      [(0,1,2,3) if q.x<p.x else (3,2,1,0)],rng.choice(LEAF),orient=False)
    if mill:
        for i in (-3,1,2,3):
            for j in range(2):
                box(m,(i*1.04+.25*j,y-.12,.02+j*.29),(.994,.25,.275),rng.choice(STONE))
        garland(m,0,y-.22,h-.093,2.1,8)
        for s in (-1,1):
            a=s*w*.351
            rod(m,(a,y,h-2.21),(a-s*1.55,y,h-.12),.182,OAK)
            if s==-1:
                f=MB()
                for t in (-1,1):
                    arch(f,t*d*.234,-.042,1.37,1.326,1.92)
                place(m,f,(s*w/2,0,0),s*pi/2)
            # On the mill the herb beds tumble out over its first-floor timbers.
            box(m,(s*w*.28,y-.2,h-2.266),(1.67,.43,.296),OAK)
            garland(m,s*w*.28,y-.291,h-2.127,1.511,6)
            for i in range(2):
                x=s*(w*.433-.7*i)
                pole(m,(x,y-.492,0),(x,y-.492,.84),.322,OAK,8,.351)
                for z in (.12,.72):
                    pole(m,(x,y-.492,z),(x,y-.492,z+.058),.36,DARK,8,caps=False)
    else:
        for side in (-1,1):
            f=MB()
            arch(f,0,-.01,1.16,1.24,1.65)
            place(m,f,(side*w/2,0,0),side*pi/2)
    if not small:
        a=w*.426
        rod(m,(a,y,h-.58),(a,y-.92,h-.58),.143,OAK)
        lantern(m,a,y-.81,h-.58,.88)
    if h>5:
        for x in (-w*.28,w*.28):
            arch(m,x,y-.014,h-2.13,1.1,1.47)
        box(m,(0,y,h-2.25),(w+.32,.33,.196),WALNUT)
        for side in (-1,1):
            rod(m,(side*w*.117,y,h-2.21),(side*w*.117,y,h-.125),.178,WALNUT)
            box(m,(side*w*.499,0,h-2.24),(.183,d,.18),WALNUT)
            box(m,(side*w*.499,0,h-2.24),(.176,.18,2.2),WALNUT)
            rod(m,(side*w*.499,0,h-2.21),(side*w*.499,1.637,h-.133),.178,WALNUT)
            rod(m,(side*w*.499,0,h-2.21),(side*w*.499,-1.637,h-.133),.178,WALNUT)
    return m


def mill():
    m=MB()
    place(m,cottage(7.89,7.92,6.65,3.84,'mill'),(-1.67,.015,0))
    x=3.603
    place(m,river.wheel_mb(),(x,-.285,3.3))
    # Exposed axle on a tapering dry-stone pier.
    pole(m,(2.24,-.285,3.3),(5.72,-.285,3.3),.36,OAK,12)
    for i in range(6):
        for j in (-1,1):
            w=1.25-i*.082
            box(m,(5.12,-.285+j*w*.5,-.39+i*.592),(1.21-i*.065,w-.023,.58),rng.choice(STONE),rz=.016*sin(j+i))
    pole(m,(5.5,-.285,3.3),(5.86,-.285,3.3),.395,BRASS,10,.32)
    # Flume over the wheel, glints broken up by the paddles.
    for s in (-1,1):
        box(m,(x+.90*s,2.58,6.91),(.15,5.19,.41),OAK)
    box(m,(x,2.58,6.89),(1.84,5.19,.15),WALNUT)
    box(m,(x,2.58,7.031),(1.69,5.18,.063),'5ca2ac')
    for h in (0,3.6,6.47):
        box(m,(x,4.36,h), (2, .26,.27),OAK)
    for s in (-1,1):
        box(m,(x+s*.71,4.36,-.25),(.31,.31,7.18),WALNUT)
        for h in (.25,3.78):
            rod(m,(x+s*.72,4.36,h),(x-s*.72,4.36,h+2.81),.15,OAK)
    for i in range(10):
        xx=x+(i-4.5)*.149
        end=6+rng.uniform(-.45,.46)
        pts=[V(xx,0,7.092),V(xx,-.38,7.034),V(xx,-.78,6.87),V(xx,-1.21,6.44),V(xx,-1.72,end-.53)]
        line(m,pts,[.115,.10,.103,.07,.027],rng.choice(['a7e3e5','4696ad','5ba9c7','e6ffff']),5)
    for i in range(25):
        p=V(rng.uniform(2.57,5.23),rng.uniform(-4.34,-3.73),-.062)
        river.blade(m,p,V(rng.uniform(-.51,.49),.03,1),rng.uniform(.35,1.1),.15,rng.choice(LEAF))
    for i in range(8):
        p=V(rng.uniform(2.42,5.48),rng.uniform(-4.22,-3.98),.015)
        ico(m,p,rng.uniform(.16,.43),rng.choice(STONE),scale=(1,1,.72))
    return m


def grain(m,x,y,z,r):
    rod(m,(x,y,z),(x,y,z+r*.89),.052*r,BRASS)
    for i in range(3):
        for s in (-1,1):
            a=V(x,y,z+r*(.15+.20*i))
            b=a+V(s*.134*r,0,.166*r)
            pole(m,a,b,.017*r,BRASS,5,.072*r,False)
            pole(m,b,b+V(s*.068*r,0,.121*r),.072*r,GILT,5,0,False)
    point(m,(x,y,z+.865*r),.071*r,.283*r,GILT)


def barn():
    m=MB()
    # The original collider covers the solid wall course below the vaulted hayloft.
    box(m,(-2.09,0,.06),(12.82,11.22,4.05),'a55b37')
    box(m,(-2.09,0,0),(13.04,11.41,.75),MORTAR)
    for side in (-1,1):
        y=side*5.61
        for i in range(18):
            x=-8.13+i*.706
            h=4.16+4.04*(1-(abs(x+2.09)/6.46)**1.52)
            box(m,(x,y,.59),(.693,.21,h-.58),rng.choice(['b96b3d','cc8249','a65635','b3633b']))
        box(m,(-2.09,y,4.48),(12.83,.56,.42),HONEY)
        for i in (-1,1):
            box(m,(-2.09+i*6.18,y*.99,.29),(.57,.62,4.5),WALNUT)
    for s in (-1,1):
        for j in range(8):
            def at(i,y):
                t=i/8
                return V(-2.09+s*t*7.18,y,8.76-4.48*t**1.51+.21*(y/6)**2)
            left,right=at(j,-6.29),at(j+1,-6.29)
            for i in range(19):
                p=at(j,-6.29+i*.66)
                q=at(j+1,-6.29+i*.66)
                m.add([p,q,q+Y*.68,p+Y*.68],[(0,1,2,3)],rng.choice(STRAW),orient='up')
            for y in (-6.29,6.29):
                beam(m,at(j,y),at(j+1,y),.35,.53,rng.choice(STRAW),up=Z)
            if j==7: pole(m,right,at(8,6.29),.26,'cf8027',8)
    pole(m,(-2.09,-6.49,8.87),(-2.09,6.37,8.87),.36,OAK,8)
    for i in range(6):
        p=V(-2.09,-5.94+i*2.27,8.87)
        pole(m,p,p+Y*.16,.394,STRAW[1],8)
    arch(m,-2.09,-5.74,.04,4.78,4.18,True,True)
    for i in (-1,0,1):
        grain(m,-2.09+i*1.12,-5.84,5.03,2.68-abs(i)*.72)
    for s in (-1,1):
        x=-2.09+s*4.43
        box(m,(x,-5.77,.44),(.28,.32,4.14),WALNUT)
        rod(m,(x,-5.77,4.28),(x,-6.4,4.28),.18,OAK)
        lantern(m,x,-6.34,4.28,1.52)
    # Open cart shed on the east side.
    for y in (-5.56,-1.91,1.91,5.56):
        box(m,(8.98,y,.02),(.31,.31,3.23),WALNUT)
        rod(m,(8.98,y,3.12),(3.88,y,4.42),.24,OAK)
        rod(m,(8.98,y,2),(7.64,y,3.48),.24,OAK)
    for i in range(23):
        y=-5.94+i*.532
        beam(m,(3.75,y,4.68),(9.84,y,3.15),.543,.33,rng.choice(STRAW),up=Z)
    for i in range(7):
        p=V(5.94+1.6*(i%2),-4.38+1.9*((i//2)%2),.06+1.27*(i//4))
        box(m,p,(1.52,1.78,1.22),rng.choice(STRAW))
        for offset in (-.48,.48):
            box(m,p+X*offset,(.046,1.82,1.24),OAK)
    return m


def silo():
    m=MB()
    pole(m,(0,0,0),(0,0,12.81),3.73,PLASTER,24)
    for row in range(8):
        for i in range(16):
            a=tau*(i+(row%2)*.5)/16
            p=V(cos(a),sin(a),0)
            box(m,p*3.647+Z*(row*1.1+.01),(.34,1.474,1.075),rng.choice(STONE),rz=a)
    for z in (0,8.71,11.13,12.54):
        pole(m,(0,0,z),(0,0,z+.24),3.916,OAK,24)
    for i in range(12):
        p=MB()
        grain(p,0,0,9.08,1.76)
        if i%2==0:
            arch(p,0,0,11.57,.62,.86)
        a=i*tau/12
        place(m,p,V(sin(a),-cos(a),0)*3.747,a)
    for i in range(6):
        t=i/6
        start=4.34*(1-t**1.51)
        end=4.34*(1-((i+1)/6)**1.51)
        z=12.81+3.58*t
        pole(m,(0,0,z),(0,0,z+.60),start,lambda c,n:rng.choice(STRAW),24,end,False)
    for i in range(12):
        a=i*tau/12
        line(m,[V(cos(a),sin(a),0)*4.36*(1-(j/6)**1.51)+Z*(12.82+j*.599) for j in range(7)],.059,HONEY,4)
    pole(m,(0,0,12.72),(0,0,12.86),4.34,STRAW[0],24)
    point(m,(0,0,16.44),.31,1,GILT)
    for j in range(4):
        a=tau*j/4
        s=MB()
        arch(s,0,-.01,.186,2.33,3.793,True)
        place(m,s,V(sin(a),-cos(a),0)*3.821,a)
    return m


def pavilion(m,z,r,h,n):
    """Scalloped, upswept canvas, tensioned with gold cord."""
    def p(a,t):
        cusp=(cos(a*n)*.5+.5)**2
        return V(cos(a)*r*t,sin(a)*r*t,z+h*((1-t)**1.62+.24*cusp*t**3))
    for i in range(n):
        for j in range(4):
            a,b=tau*(i+j/4)/n,tau*(i+(j+1)/4)/n
            for k in range(5):
                t,u=max(.018,k/5),(k+1)/5
                face=[p(a,t),p(a,u),p(b,u),p(b,t)]
                m.add(face,[(0,1,2,3)],SEA[(j+k+i)%5],orient='up')
                m.add([v-Z*.023 for v in face],[(3,2,1,0)],NAVY,orient=False)
        line(m,[p(i*tau/n,k/5) for k in range(6)],.031*r,BRASS,4)
        line(m,[p((i+j/4)*tau/n,1) for j in range(5)],.022*r,GILT,4)
    point(m,(0,0,z+h+.086*r),r*.114,r*.42,BRASS)


def telescope(m,p,s):
    p=Vector(p)
    for i in range(3):
        a=i*tau/3
        rod(m,p,p+V(cos(a)*.4,sin(a)*.4,-.9)*s,.067*s,OAK)
    u=V(.49,-.81,.32)*s
    for i in range(3):
        pole(m,p+u*(i*.44-.46),p+u*(i*.44),(.068+.028*i)*s,BRASS,8)
        pole(m,p+u*(i*.44-.055),p+u*(i*.44+.01),(.076+.029*i)*s,DARK,8)
    pole(m,p+u*.89,p+u*.912,.121*s,'78e3fc',8)


def lookout():
    m=MB()
    pine='416657'
    for sx in (-1,1):
        for sy in (-1,1):
            base=V(sx*1.31,sy*1.31,0)
            top=V(sx*1.04,sy*1.04,4.72)
            pole(m,base,base+Z*1.18,.566,lambda c,n:rng.choice(STONE),7,.422)
            pole(m,base+Z*1.125,base+Z*1.3,.464,WALNUT,7)
            rod(m,base,top,.304,pine)
            rod(m,top-Z*1.03,top+V(sx*.54,sy*.54,0),.225,OAK)
            rod(m,top,base-V(sx*2.62,0,-.87),.198,'7b9870')
            rod(m,top,base-V(0,sy*2.62,-.87),.181,pine)
            rod(m,top,top+Z*2.41,.145,WALNUT)
            for d in (X*sx,Y*sy):
                rod(m,top+Z*1.68,top+Z*2.22-d*.47,.122,OAK)
    for z,r,h,c in [(4.43,2.11,.22,WALNUT),(4.62,2.32,.21,HONEY),(4.67,2.34,.079,OAK)]:
        pole(m,(0,0,z),(0,0,z+h),r,c,16)
    for i in range(16):
        a,b=tau*i/16,tau*(i+1)/16
        u,v=V(cos(a),sin(a),0)*2.21,V(cos(b),sin(b),0)*2.21
        pole(m,u+Z*4.81,u+Z*5.55,.063,OAK)
        if i!=12: pole(m,u+Z*5.51,v+Z*5.51,.061,BRASS)
        if i%2==0:
            pole(m,u+Z*4.7,u+Z*4.1,.018,BRASS,4)
            point(m,u+Z*3.96,.15,.604,'72e4fd',True)
    pavilion(m,6.61,2.78,1.44,8)
    for i in range(8):
        a=i*tau/8
        p=V(cos(a),sin(a),0)*2.71+Z*6.93
        pole(m,p,p-Z*.54,.016,BRASS)
        point(m,p-Z*.69,.105,.42,'91fbff',True)
    for i in (-1,1):
        rod(m,(i*.346+.4,-2.48,.01),(i*.346+.4,-2.17,5.31),.099,HONEY)
    for i in range(14):
        z=.182+i*.358
        rod(m,(-.013,-2.48+.058*z,z),(.803,-2.48+.058*z,z),.075,BRASS)
    telescope(m,(1.11,-1.44,5.61),.9)
    lantern(m,-.62,-1.64,6.85,.88)
    banner(m,-1.17,-1.72,4.65,.89,1.64)
    return m


def banner(m,x,y,z,w,h):
    vertices=[V(x+a*w,y+b,z-c*h) for a,b,c in [(-.5,0,0),(.5,0,0),(.5,-.11,.74),(0,-.21,1),(-.5,-.11,.74)]]
    m.add(vertices,[(4,3,2,1,0)],TEAL,orient=False)
    m.add(vertices,[(0,1,2,3,4)],TEAL,orient=False)
    line(m,vertices,.027*w,BRASS,4)
    star(m,(x,y-.126,z-.424*h),w*.398)


def tent():
    m=MB()
    n=8
    # Drapes and tied-back entrance. Each panel has its own highlights.
    for i in range(n):
        a=tau*i/n-pi/2-pi/n
        def p(t,h):
            angle=a+t*tau/n
            d=.934+.066*cos(t*tau)+.064*(1-h)
            return V(cos(angle)*1.36*d,sin(angle)*.97*d,1.54*h+.24*cos(t*pi)**4*h)
        for j in range(4):
            if i!=0:
                t,u=j*.25,(j+1)*.25
                face=[p(t,0),p(u,0),p(u,1),p(t,1)]
                m.add(face,[(0,1,2,3)],['254b67',NAVY,'223f63','1c6279'][j],orient=False)
                m.add(face,[(3,2,1,0)],'47375b',orient=False)
        rod(m,p(0,0),p(0,1.02),.054,OAK)
        line(m,[p(k/4,1)-Z*.204*sin(pi*k/4) for k in range(5)],.009,GILT,4)
        if i!=0:
            for j in range(1,4):
                q=p(j/4,1)-Z*.204*sin(pi*j/4)
                pole(m,q,q-Z*.123,.009,BRASS,4)
                point(m,q-Z*.156,.044,.164,'56f3ec',True,n=4)
        line(m,[p(t*.25,1) for t in range(5)],.018,GILT,4)
        point(m,p(0,.828),.064,.274,'4dd6db',True)
    part=MB()
    pavilion(part,1.505,1.56,1.215,8)
    place(m,part,(0,0,0),pi/8,(.935,.693,1))
    # Opening lined with curtain folds and braid.
    cyl(m,(0,0,.016),(0,0,.049),1.32,1.32,8,'4f3227',squash=.738)
    box(m,(-.384,-.16,.052),(.508,.35,.30),OAK)
    for x in (-.536,-.232):
        box(m,(x,-.16,.061),(.048,.375,.311),BRASS)
    for s in (-1,1):
        pts=[V(a*s,y,z) for a,y,z in [(.007,-1.016,1.61),(.52,-.94,1.77),(.51,-1,.58),(.64,-1.07,.06),(.364,-1.095,.13),(.435,-1.045,.58)]]
        m.add(pts,[(0,1,2,5),(2,3,4,5)],'66b9a5',orient=False)
        m.add(pts,[(5,2,1,0),(5,4,3,2)],'66b9a5',orient=False)
        line(m,[pts[0],pts[5],pts[4]],.022,GILT,4)
        pole(m,pts[5],pts[2],.043,BRASS,5)
        pole(m,pts[1],pts[1]-Z*.285,.011,BRASS,4)
        point(m,pts[1]-Z*.317,.041,.194,WATER,True)
    box(m,(0,-.302,.025),(.925,1.57,.044),BRASS)
    box(m,(0,-.308,.066),(.854,1.487,.017),'277485')
    box(m,(.228,-.113,.115),(.646,.41,.35),OAK)
    for s in (-1,1):
        box(m,(.228+s*.209,-.113,.121),(.035,.432,.352),BRASS)
    lantern(m,.165,-.223,1.26,.622)
    telescope(m,(-.902,-.765,.62),.68)
    star(m,(0,-1.028,1.245),.176)
    pole(m,(0,-1.027,1.478),(0,-1.027,1.648),.012,BRASS)
    rod(m,(0,0,2.55),(0,0,3.206),.038,BRASS)
    pts=[]
    for i in range(7):
        a=i/6
        q=V(a*.91,.077*sin(tau*a),3.175+.087*sin(tau*a)-a*.102)
        pts.extend([q,q-Z*(.233*(1-a)+.012)])
    m.add(pts,[(i,i+1,i+3,i+2) for i in range(0,12,2)],WILLOW[2],orient=False)
    m.add(pts,[(i+2,i+3,i+1,i) for i in range(0,12,2)],WILLOW[2],orient=False)
    return m


def sluice():
    m=MB()
    for s in (-1,1):
        for y in (-.49,.49):
            box(m,(3.74*s,y,0),(.52,.41,3.24),WALNUT)
            box(m,(3.74*s,y,2.94),(.57,.47,.14),BRASS)
            point(m,(3.74*s,y,3.394),.208,.58,TEAL)
        for j in range(8):
            box(m,(1.88*s,0,j*.276), (3.61,.42,.261),rng.choice([WALNUT,OAK,HONEY]))
        rod(m,(s*.17,-.258,.06),(s*3.69,-.258,2.06),.24,DARK)
        rod(m,(s*.17,.258,.06),(s*3.69,.258,2.06),.24,DARK)
        banner(m,2.71*s,-.474,2.46,.82,1.48)
    box(m,(0,0,.024),(.52,.75,3.06),DARK)
    box(m,(0,0,2.49),(7.91,.84,.392),OAK)
    rose(m,0,-.421,2.69,.572)
    return m


def well():
    m=MB()
    pole(m,(0,0,0),(0,0,.82),1.02,MORTAR,12)
    pole(m,(0,0,.821),(0,0,.837),.926,'39878b',12)
    for s in (-1,1):
        box(m,(s,0,.61),(.18,.2,1.646),WALNUT)
        for k in (-1,1): rod(m,(s,0,1.872),(s,.53*k,2.246),.113,OAK)
    for k in range(3):
        for j in range(12):
            a=tau*(j+.5*(k%2))/12
            box(m,(cos(a),sin(a),k*.313),(.35,.523,.301),rng.choice(STONE),rz=a)
    pole(m,(-1.07,0,1.834),(1.29,0,1.834),.098,OAK,8)
    pole(m,(-.16,0,1.834),(.16,0,1.834),.171,HONEY,8)
    rod(m,(1.286,0,1.834),(1.286,.23,1.54),.081,WALNUT)
    pole(m,(1.28,.23,1.54),(1.48,.23,1.54),.061,OAK)
    rod(m,(0,-.16,1.85),(0,-.16,.75),.052,HONEY)
    small=MB()
    roof(small,4.44,3.98,.04,1.6,WILLOW,False,6)
    place(m,small,(0,0,2.176),0,(.67,.65,.62))
    for s in (-1,1):
        p=V(1.28*s,-1.18,2.42)
        pole(m,p,p-Z*.44,.015,BRASS,4)
        point(m,p-Z*.54,.09,.31,'62f7d7',True)
    return m


def farm_bridge():
    m=MB()
    for y in (-1.68,0,1.68):
        box(m,(0,y,.001),(8.84,.31,.34),WALNUT)
    for i in range(23):
        box(m,((i-11)*.384,0,.336),(.368,3.86+rng.uniform(-.034,.03),.115),rng.choice([OAK,'b87642','bd844a','ca904c']))
    for s in (-1,1):
        for i in range(7):
            x=(i-3)*1.375
            y=s*1.824
            pole(m,(x,y,.091),(x,y,.764),.156,WALNUT,7,.132)
            pole(m,(x,y,.672),(x,y,.73),.142,BRASS,7)
            if i in (0,3,6):
                point(m,(x,y,.871),.13,.421,'4bdeb7',True)
            if i>0:
                line(m,[(x-1.375,y,.59),(x-.686,y,.48),(x,y,.59)],.048,HONEY,4)
    return m


def rope_bridge():
    m=MB()
    def deck(x):
        return .02-3*(1-(x/25)**2)
    for i in range(135):
        x=(i-67)*.37
        a,b=x-.157,x+.157
        beam(m,(a,0,deck(a)-.038),(b,0,deck(b)-.038),rng.uniform(1.77,1.87),.076,
             rng.choice(['905735','865034','b77b40','a5683f']),up=Z)
    for side in (-1,1):
        y=side*.84
        for dz in (-.082,1.032):
            line(m,[(x,y,deck(x)+dz) for x in range(-25,26)],.046,HONEY if dz>0 else WALNUT,5)
        for x in range(-24,25,2):
            a=V(x,y,deck(x)-.114)
            pole(m,a,a+Z*1.22,.029,BRASS,4)
            pole(m,a+Z*1.09,a+Z*1.204,.072,OAK,5)
            if x%4==0:
                point(m,a+Z*1.32,.106,.463,'62e8e4',True)
                point(m,a-Z*.134,.151,.565,'76c7ed',True)
            if x%8==0:
                banner(m,x,y*1.026,a.z,.763,1.084)
        for k in (-1,1):
            x=k*25.095
            a=V(x,y,.012)
            pole(m,a-Z*.58,a+Z*1.78,.17,TEAL,7,.139)
            for h in (.27,1.16,1.66):
                pole(m,a+Z*h,a+Z*(h+.101),.179,BRASS,7)
            point(m,a+Z*2.01,.176,.663,'65efe0',True)
            q=V(k*27.3,y*1.33,.28)
            pole(m,q-Z*.77,q+Z*.147,.106,WALNUT)
            pole(m,a+Z*1.24,q,.047,HONEY)
    for k in (-1,1):
        for i in range(3):
            box(m,(k*(25.224+.317*i),0,-.032),(.304,2.04,.099),rng.choice([OAK,HONEY]))
    return m


def arch_bridge():
    m=MB()
    for side in (-1,1):
        for x in (-10,-5,0,5,10):
            y=side*2.129
            z=4.72-1.75*(x/11)**2
            pole(m,(x,y,z-.42),(x,y,z+.27),.251,WALNUT,8,.197)
            pole(m,(x,y,z+.23),(x,y,z+.36),.28,BRASS,8)
            point(m,(x,y,z+.77),.205,.78,'79eac7',True)
            if x!=10:
                line(m,[(x+i,side*2.293,4.62-1.75*((x+i)/11)**2-.427*sin(i*pi/5)) for i in range(6)],.044,HONEY,4)
        for x in (-6.8,6.8):
            banner(m,x,side*2.57,3.17,1.09,1.85)
    return river.build_bridge(),m


def dock():
    m=MB()
    for s in (-1,1):
        y=1.295*s
        for x in (-2.845,2.845):
            pole(m,(x,y,1.19),(x,y,1.44),.162,OAK,7)
            pole(m,(x,y,1.36),(x,y,1.445),.182,BRASS,7)
            point(m,(x,y,1.576),.112,.371,'55cdd8',True)
    for x in (-2.723,2.721):
        line(m,[(x,y,1.35-.33*(1-(y/1.26)**2)) for y in (-1.26,-.66,0,.66,1.26)],.042,HONEY)
    for i in range(3):
        x=-2.69+i*.477
        pole(m,(x,.895,.786),(x,.895,1.31),.239,OAK,8,.257)
        for h in (.894,1.232):
            pole(m,(x,.895,h),(x,.895,h+.061),.271,DARK,8)
    return river.build_dock(),m


BUILDERS={
    'river_mill':mill,
    'river_cottage':lambda:cottage(8.32,7.31,6.032,4.16,'cottage'),
    'river_house':lambda:cottage(10.11,8.14,6.034,4.162,'house'),
    'river_sprig_hut':lambda:cottage(6.22,5.28,3.483,3.043,'herbalist'),
    'river_shed':lambda:cottage(6.55,5.53,3.376,2.1,'shed'),
    'river_barn':barn,
    'river_silo':silo,
    'river_sluice':sluice,
    'mistwatch_tent':tent,
    'mistwatch_lookout':lookout,
    'river_well':well,
    'river_dock':dock,
    'river_bridge':arch_bridge,
    'river_farm_bridge':farm_bridge,
    'wf_rope_bridge':rope_bridge,
}
LANDMARKS={'river_mill','river_bridge','wf_rope_bridge','mistwatch_lookout','river_silo'}


def painted_object(parts, name):
    """Paint through the corners of the original faces before joining older river pieces."""
    obj=parts.to_object(name)
    mesh=obj.data
    colors=mesh.color_attributes['Col'].data
    shingles=set(CLAY+WILLOW+STRAW)
    for face,pigment,slot in zip(mesh.polygons,parts.fcol,parts.fmat):
        if slot!='kit' and pigment!=GLASS:
            continue
        pts=[mesh.vertices[i].co for i in face.vertices]
        base=min(p.z for p in pts)
        span=max(p.z for p in pts)-base
        roof=pigment in shingles and face.normal.z>.08
        # The green-blue reflected light of the falls catches the canvas and piers.
        canvas=pigment in SEA
        pier=pigment in STONE and name.startswith('mistwatch')
        for li,v in zip(face.loop_indices,pts):
            t=(v.z-base)/span if span>.001 else .5
            if pigment==GLASS:
                # A veil of reflected sky on the arched windows above warm glass.
                colors[li].color=(.45-.21*t,.236-.077*t,.085+.027*t,1)
                continue
            r,g,b,_=colors[li].color
            if pier:
                r,g,b=r*.65,g*.76,b*.95
            if canvas:
                r,g,b=r*(.82+.35*t),g*(.94+.2*t),b*(1.09+.08*t)
            if roof:
                # Brushed light at the raised tile lip, cooler shade at the lap.
                r,g,b=r*(1.20-.4*t),g*(1.16-.32*t),b*(1.09-.16*t)
            else:
                # Cool lower courses where the plaster and timber meet damp land.
                damp=max(0,1-max(0,v.z)/1.15)
                rise=(t-.5)*min(.21,.68*span)
                r,g,b=r*(1-.18*damp+rise),g*(1-.10*damp+.84*rise),b*(1+.48*rise)
            wash=1+.055*sin(v.x*1.39-v.y*.91+v.z*.66)
            colors[li].color=(*(min(1,k*wash) for k in (r,g,b)),1)
    return obj


def run():
    wanted=ek.only_args()
    for name,build in BUILDERS.items():
        if wanted and name not in wanted:
            continue
        ek.reset()
        rng.seed(name)
        parts=build()
        if isinstance(parts,tuple):
            existing,extra=parts
            obj=ek.join([existing,painted_object(extra,name+'_trim')],name)
        else:
            obj=painted_object(parts,name)
        unwrap(obj, name)
        ek.export_prop(obj,'enchanted',name,10000 if name in LANDMARKS else 4000)


if __name__=='__main__':
    run()
