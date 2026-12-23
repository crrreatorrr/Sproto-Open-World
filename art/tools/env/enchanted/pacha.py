"""Pacha and Rootdeep • run Blender -b --factory-startup -P pacha.py [-- prop_id ...].
Shapes here are in metres in game coordinates (+Y up, +Z forward). The two
detail levels share the contact points, key silhouettes and luminous inlays.
"""
from contextlib import contextmanager
from math import sin, cos, pi, tau
from pathlib import Path
import random
import sys
import bpy
from mathutils import Matrix, Vector as V
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from enchanted.gouache import unwrap
import envkit

# Painted shadow, main colour and sunlit trim.
GOLD, BRASS, LIGHT = 'dfaa53', 'a56839', 'ffdc88'
PALE, STONE, BASE, NIGHT = 'd9d6f0', 'b8b0c8', '8f86a8', '514a78'
INDIGO, VIOLET, IRIS, MAGENTA = '4a347c', '6b4fa0', 'bd76c3', 'ac4383'
WOOD, BARK, CUT = '674537', '86583e', 'c49563'
MINT, LAMP, AMETHYST = '+51cfda', '+ffbe69', '+b48cff'
LEAF, LIME = '6f8a4a', '9fc27a'
BOOKS = ('3463b4', 'b6563a', '346578', '6b4fa0', 'b46638', '54674b')

# Corner colours in linear light. Local washes follow each piece through its
# rotation so the roof scallops and glass retain the same strokes at both LODs.
def wash(a, b, t):
    return tuple(u+(v-u)*t for u,v in zip(a,b))

def glass(col, v):
    if col == LAMP:
        return wash((1.11,.58,.35), (.80,1.18,1.92), v)
    return wash((.72,.54,.92), (1.75,1.22,1.02), v)

@contextmanager
def local(x=0, y=0, z=0, yaw=0, tilt=0, roll=0):
    global frame
    old = frame
    frame = (frame @ Matrix.Translation((x,y,z)) @ Matrix.Rotation(yaw,4,'Y')
             @ Matrix.Rotation(tilt,4,'X') @ Matrix.Rotation(roll,4,'Z'))
    try:
        yield
    finally:
        frame = old

def face(points, color, tint=1, strokes=None):
    glowing = color.startswith('+')
    rgb = envkit.hex_rgb(color.lstrip('+'))
    start = len(vertices)
    for p in points:
        x,y,z = frame @ V(p)
        vertices.append((x,-z,y))
    faces.append(tuple(range(start,len(vertices))))
    if strokes is None:
        strokes = [(1,1,1)] * len(points)
    colors.append([tuple(min(1,c*tint*v) for c,v in zip(rgb,stroke)) for stroke in strokes])
    mats.append(int(glowing))

def skin(rows, c, cap=True, grain=0, bands=None, finish=None):
    """Stacked loops in ascending order, with optional lighter flutes."""
    n = len(rows[0])
    if cap:
        face(rows[0][::-1], c if isinstance(c,str) else c[0],.65)
    for k,(a,b) in enumerate(zip(rows,rows[1:])):
        col = c if isinstance(c,str) else c[k]
        for i in range(n):
            strokes = None
            if bands:
                bottom,top = bands[k]
                strokes = (bottom,bottom,top,top)
            face((a[i-1],a[i],b[i],b[i-1]),col,1+grain*(.83*sin(4.91*i)+.17*sin(5.25*k)),strokes)
    if cap:
        face(rows[-1], c if isinstance(c,str) else c[-1], strokes=finish)

def box(x,y,z,w,h,d,c):
    skin([[(x+u*w/2,Y,z+v*d/2) for u,v in ((-1,1),(1,1),(1,-1),(-1,-1))]
          for Y in (y,y+h)],c)

def revolve(x,z,profile,c,n=10,grain=.06,bands=None):
    n = min(n, max(4, round(n*.53))) if far else n
    skin([[(x+r*sin(i*tau/n), y, z+r*cos(i*tau/n)) for i in range(n)]
          for y,r in profile],c,grain=grain,bands=bands)

def post(x,y,z,r,h,c,n=8,top=None):
    revolve(x,z,[(y,r),(y+h,r if top is None else top)],c,n)

def vine(points, radii, c, n=5,grain=.15):
    path = list(map(V,points))
    if far: n = max(3,n//2)
    rows = []
    for k,p in enumerate(path):
        axis = (path[min(k+1,len(path)-1)]-path[max(k-1,0)]).normalized()
        if not k:
            right = V((0,0,1)) if abs(axis.z)<.9 else V((1,0,0))
        side = axis.cross(right).normalized()
        right = side.cross(axis)
        radius = radii if isinstance(radii,(float,int)) else radii[k]
        rows.append([p+radius*(right*cos(i*tau/n)+side*sin(i*tau/n)) for i in range(n)])
    skin(rows,c,grain=grain)

def polygon(points,z,d,c,finish=None):
    # CCW profile in XY. Local loft axis along +Z.
    skin([[(a,b,Z) for a,b in points] for Z in (z,z+d)],c,finish=finish)

def arc(x,y,z,r,w,d,c,a=-pi,b=pi,n=24):
    n = max(4,n//2) if far else n
    # Angular strip with square cross section, in the XY plane.
    sections = []
    for i in range(n+1):
        t = a+(b-a)*i/n
        sections.append([(x+u*sin(t),y+u*cos(t),z+v)
                         for u,v in ((r-w/2,d/2),(r+w/2,d/2),(r+w/2,-d/2),(r-w/2,-d/2))])
    skin([r[::-1] for r in sections],c,cap=b-a<tau-.001,grain=.07)

def gem(x,y,z,r,h,c):
    revolve(x,z,[(y,r*.12),(y+h*.37,r),(y+h*.61,r*.87),(y+h,r*.035)],
            [c,c,c],6,grain=.39,bands=[
                ((.50,.35,.71),(.81,.77,1.12)),
                ((.85,.87,1.18),(1.07,1.16,1.21)),
                ((.85,.90,1.08),(1.53,1.61,1.38))])

def star(x,y,z,r,c=GOLD,n=8):
    v = (x,y,z+.27*r)
    points = []
    for j in range(2*n):
        a = pi*j/n
        length = r*(.23 if j%2 else .64 if j%4 and n==8 else 1)
        points.append((x+sin(a)*length, y+cos(a)*length,z))
    for i,p in enumerate(points):
        face([v,p,points[i-1]],c,.68 if i%2 else 1.18)
        face([(x,y,z-.12*r),points[i-1],p],c)

def crescent(x,y,z,r):
    a = 1.78
    path = [(x-r*cos(i*a/6),y+r*sin(i*a/6),z) for i in range(-6,7)]
    vine(path,[r*(.016+.165*cos(i*pi/12)) for i in range(-6,7)],GOLD,5)

def ivy(x,y,z,scale=1):
    if far: return
    for j in range(5):
        a = 1.8*j
        p = V((x+.16*scale*cos(a), y-j*.17*scale,z))
        d = V((.29*sin(a),-.33,.14))*scale
        side = V((-d.y,d.x,0))*.33
        t = p+d*.44
        for u in (1,-1):
            face([p,t+side*u,p+d,t+V((0,0,.09))*scale][::-u], LEAF if j%3 else LIME)
        if j == 1: star(*p+V((0,0,.15)),.15*scale,'ffefc6',5)

def banner(x,y,z,w,h):
    for j,c in enumerate((GOLD, VIOLET)):
        a = w*(.5-.05*j)
        polygon([(x-a,y-h*.78),(x,y-h+j*w*.08),(x+a,y-h*.78),(x+a,y),(x-a,y)],z+j*.035,.035,c)
    star(x,y-h*.47,z+.08,w*.43,LIGHT)
    if not far: box(x-w*.58,y-.04,z,w*1.16,.1,.1,GOLD)

def lancet(x,y,z,w,h,c,door=False):
    for j,(r,col) in enumerate(((.61,NIGHT),(.545,GOLD),(.48,c))):
        if far and j == 1: continue
        a=w*r
        H=h-j*w*.09
        points=[(x-a,y),(x+a,y),(x+a,y+H-w*.61),(x+a*.72,y+H-w*.33),
                (x,y+H),(x-a*.72,y+H-w*.33),(x-a,y+H-w*.61)]
        # Copper at the sill, warm parchment at the crown. The library uses
        # a cooler sea-glass wash.
        finish=[glass(col,(Y-y)/H) for _,Y in points] if col.startswith('+') else None
        polygon(points,z+.045*j-(w*.21 if j==0 else 0),.05+(w*.21 if j==0 else 0),col,finish)
    if not far:
        box(x,y,z+.155,w*.038,h-w*.23,.035,BRASS)
        if door:
            star(x,y+h*.46,z+.2,w*.39,LIGHT)
        else:
            for side in (-1,1):
                vine([(x,y+h*.42,z+.16),(x+side*w*.39,y+h*.62,z+.16),
                      (x,y+h*.79,z+.16)],w*.032,BRASS,4)
        box(x,y-.1,z+.1,w*1.31,.16,.32,PALE)

def cap(x,y,z,r,h,flip=1):
    """Overlapping scalloped courses running into a curled witch-hat finial."""
    n = 12 if far else 24
    with local(x,y,z):
        profile = [(0,1),(.055,.98),(.22,.63),(.214,.68),(.4,.386),(.385,.42),(.56,.245)]
        rows=[]
        for f,width in profile:
            row=[]
            for k in range(n):
                a=tau*k/n
                row.append((flip*r*.47*f*f+r*width*sin(a),
                            h*(f+.06*width*sin(2*a+.6)+.036*(k%2)),r*width*cos(a)))
            rows.append(row)
        # Petal-like laps. Brush a pink edge on each eave, then glaze the
        # portion tucked under the next course a cooler violet.
        edge,shade = (1.51,1.31,1.08),(.56,.58,.89)
        skin(rows,[GOLD,VIOLET,INDIGO,'9556b0',VIOLET,IRIS],grain=.22,
             bands=[((.81,.65,.69),(1.27,1.37,1.22)), (edge,shade),
                    (shade,edge),(edge,shade),(shade,edge),(edge,shade)])
        path=[(.145,.477),(.22,.672),(.35,.803),(.56,.917),(.79,.948),(.97,.89),
              (1.04,.789),(.997,.708),(.88,.672),(.799,.69),(.777,.738),(.812,.763)]
        vine([(flip*r*u,h*v,0) for u,v in path],
             [r*t for t in (.23,.18,.14,.119,.093,.075,.064,.052,.046,.038,.022,.009)],
             ['9955b4','ae68b8',IRIS,'ac60ad','a859a8','9752ac',
              '9153ac','8450a8','7f4fad',VIOLET,INDIGO],10,.23)
        if not far:
            post(flip*.88*r,.505*h,0,.023*r,.168*h,GOLD,5)
            star(flip*.88*r,.476*h,0,.16*r,LIGHT)

def tower():
    revolve(0,0,[(0,6.35),(.7,6.35),(1.2,5.95),(11,5.57),(21,5),(24,5.8),
                  (24.4,6),(24.8,5.6),(30.6,5.6)],
            [BASE,PALE,STONE,'ada3c5',STONE,GOLD,BASE,'a298be'],18,.12)
    for y,r in [(1.2,6),(11,5.63),(21,5.1),(23.85,6.05),(30,5.88)]:
        revolve(0,0,[(y-.2,r-.12),(y,r+.09),(y+.28,r+.09),(y+.43,r-.15)],[BASE,PALE,BRASS],18)
    for i in range(8):
        with local(yaw=tau*i/8):
            lancet(0,25.1,5.59,1.8,4.45,LAMP)
            if not far:
                for s in (-1,1): post(1.51*s,24.4,5.42,.16,5.81,PALE,5)
                gem(0,22.64,5.68,.49,1.65,GOLD)
            if i%2==0:
                lancet(0,13.6,5.39,2.46,6.65,LAMP)
                if not far and i==4: lancet(0,5.53,5.83,1.83,3.56,LAMP)
            elif i%4==1 and not far: banner(0,21.61,5.19,2.54,5.8)
    # Raised staircase; the inner ends of the treads disappear into the tower.
    count=26 if far else 83
    for k in range(count):
        f=k/count
        a=-.36-1.55*tau*f
        with local(yaw=a):
            box(0,max(0,19.6*f-.55),6.07,76/count,min(.69,19.6*f+.14),2.93,STONE if k%2 else PALE)
            if k%3==0:
                post(0,19.6*f,7.32,.115,1.55,GOLD,5)
            if not far and k%10==0 and k: ivy(0,19.6*f,7.53,1.31)
    vine([(7.32*sin(-.36-1.55*tau*k/count),19.6*k/count+1.46,7.32*cos(-.36-1.55*tau*k/count)) for k in range(count+1)],.15,GOLD,5)
    lancet(0,.5,5.98,3.44,6.55,'602452',True)
    for j in range(3):
        box(0,j*.19,7.05-j*.35,4.62-j*.3,.2,1.63,PALE)
    for s in (-1,1):
        gem(s*2.17,3.45,5.95,.5,1.44,MINT)
        post(s*2.17,2.96,5.95,.4,.5,GOLD)
    for i,(a,y,r) in enumerate([(-1.08,17.1,2.1),(1.66,13.3,1.81),(2.25,21,1.73),(-1.88,21.8,1.61)]):
        with local(yaw=a):
            if not far:
                vine([(0,y-.94,4.49),(0,y+.47,6.24),(0,y+3.25,6.47)], [.85,.78,.76], BASE,7)
            revolve(0,6.34,[(y,.41),(y+2,r),(y+6.81,r),(y+7,r*1.11)], [BASE,STONE,GOLD],10)
            lancet(0,y+3.05,6.34+r,1.18,2.65,LAMP)
            if not far:
                with local(z=6.34,yaw=1.26 if a<0 else -1.26):
                    lancet(0,y+3.05,r,1.18,2.65,LAMP)
                post(0,y+2.67,6.34,r*1.08,.26,GOLD,9)
            revolve(0,6.34,[(y+7,r*1.47),(y+7.35,r*1.46),(y+8.68,r*.78),(y+10,r*.41),(y+13,.11)], [GOLD,VIOLET,'8e4ca9',IRIS],12,.21)
            if far: continue
            crescent(0,y+13.6,6.34,.64)
            star(.05,y+13.6,6.34,.33)
    cap(0,30.2,0,7.6,11.4)

def shelf(x,y,z,w,h,thin=False):
    box(x,y,z,w,h,.43,WOOD)
    for row in range(4):
        base=y+h*row/4
        box(x,base,z+.29,w,.09,.51,CUT)
        n=(1 if thin else 2) if far else 5 if thin else 11
        for i in range(n):
            t=.66+.26*rng.random()
            X=x-w*.5+(i+.5)*w/n
            box(X,base+.09,z+.31,w/n*.94,h*.25*t-.07,.35,rng.choice(BOOKS))
            if not thin and not far and i%3==2:
                box(X,base+h*.25*t-.17,z+.49,w/n*.97,.047,.02,LIGHT)
    box(x,y+h,z+.19,w+.12,.12,.83,CUT)

def tome(x,y,z,w,c):
    box(x,y,z,w,.16,w*.74,c)
    box(x,y+.028,z,w*.96,.106,w*.758,'f7dbac')
    if not far:
        box(x,y+.16,z,w*.58,.014,w*.48,GOLD)

def stall():
    box(0,0,0,6,.18,3.82,WOOD)
    shelf(0,.22,-1.57,4.88,2.62)
    box(0,.16,1.33,4.84,.98,.88,BARK)
    if not far:
        for i in range(13):
            box((i-6)*.37,.17,1.777,.347,.935,.027, CUT if i%4 else BARK)
        for s in (-1,1):
            box(s*2.29,.16,1.76,.17,.986,.16,WOOD)
            post(s*2.71,2.86,1.95,.034,.42,BRASS,5)
    box(0,1.11,1.33,5.06,.19,1.02,STONE)
    banner(0,1.38,1.83,1,1.22)
    for x in [-2.71,2.71]:
        for z in [-1.58,1.58]:
            post(x,.16,z,.13,3.22,WOOD)
            revolve(x,z,[(.15,.31),(.64,.28),(.78,.18)], [BASE,GOLD],6)
            gem(x,3.3,z,.166,.73,GOLD)
        gem(x,2.09,1.95,.25,.87,MINT)
        for j in range(0 if far else 4):
            tome(x*.64+.09*sin(j*7),1.29+.16*j,1.33,.74,BOOKS[j])
    # A saddle canopy: each hem sags between its corner posts.
    for side in range(4):
        with local(yaw=side*pi/2):
            w,d=(3.08,2.1) if side%2==0 else (2.1,3.08)
            n=6 if far else 18
            def point(i,f):
                u=2*i/n-1
                return (u*w*f, 4.56-2.68*f+f*f*(1.12+.46*u*u),d*f)
            for j in range(1,4):
                for i in range(n):
                    a,b,c,d1=point(i,(j-1)/3),point(i+1,(j-1)/3),point(i+1,j/3),point(i,j/3)
                    cloth=[a,d1,c,b] if j>1 else [a,d1,c]
                    face(cloth,MAGENTA if i%4 else 'bc3b91',
                         strokes=[wash((.77,.63,.9),(1.34,1.46,1.09),(v[1]-2.95)/1.61) for v in cloth])
            hem=[]
            for i in range(n+1):
                x,y,z=point(i,1)
                yy=y-.06-.31*abs(sin(i*pi*3/n))
                hem.append((x,yy,z))
                if i:
                    face([prev,hem[-1],(x,y,z),point(i-1,1)],MAGENTA)
                prev=hem[-1]
                if i%(n//3)==0 and not far:
                    post(x,yy-.31,z,.074,.33,GOLD,5,.027)
            if not far: vine(hem,.04,GOLD,4)
            vine([point(n,j/5) for j in range(6)],.044,GOLD,4)
    banner(0,3.23,2.21,.87,1.13)
    post(0,4.45,0,.13,.53,GOLD)
    crescent(0,5.25,0,.524)
    star(.08,5.25,0,.34,LIGHT)
    if far: return
    for s in (-1,1):
        with local(.26*s,1.41,1.4,tilt=.48,roll=s*.18):
            tome(0,0,0,.54,'fed287')


def mushroom(x,y,z,r,blue=False):
    with local(x,y,z,roll=-.13 if x>0 else .15):
        revolve(0,0,[(-.42*r,.25*r),(.04*r,.31*r),(.36*r,r),(.48*r,.96*r),(.69*r,.56*r),(.74*r,.12*r)],
                ['ae74d9','+ce76ed','357ac0','67a2f2','9bdcfd'] if blue else
                ['995698','+ffad70','763887','a355a7','c86ac1'],9,.26)

def workshop():
    revolve(0,0,[(0,5.04),(1.1,4.66),(4,3.96),(6.62,3.73),(7.52,4.47),(7.68,4.58)],
            [WOOD,BARK,BARK,WOOD,CUT],18,.29)
    # Buttress roots weave around the door and emerge at the eaves.
    for j in range(1,10):
        a=tau*j/10
        with local(yaw=a):
            vine([(.4,7.6,3.82),(-.39,5.12,3.61),(-.35,2.24,4.1),
                  (.32,1.07,4.7),(.37,.56,5.51),(-.16,.035,6.54)],
                 [.68,.47,.67,.83,.47,.08], '9e6048' if j%2 else '724044',6,.3)
            if not far:
                vine([(-.32,5.6,3.57),(-.77,3.18,3.97),(-.84,1.38,4.39),
                      (-1.29,.13,5.99)], [.37,.25,.43,.07], BARK,5,.21)
                ivy(.39,7.76,4.31,1.27)
            if j in (3,5,8) and not far:
                lancet(0,2.07,4.55,1.28,2.43,LAMP)
            elif j in (2,7,9) and not far:
                mushroom(.26,4.66,4.05,1.36)
    # Apothecary window and paired entrance lanterns.
    box(0,0,4.88,3.46,.32,1.53,STONE)
    lancet(0,.32,4.77,2.85,3.84,WOOD,True)
    lancet(0,4.46,4.04,1.84,2.29,MINT)
    for s in [-1,1]:
        vine([(s*1.94,.08,4.97),(s*1.82,2.57,4.82),(s*1.54,3.85,4.48),
              (s*1.23,5.62,4.12),(0,7.06,4.12)],
             [.32,.24,.21,.24,.14],CUT,6)
        gem(s*1.88,2.65,5.05,.33,1.08,MINT)
        post(s*1.88,3.44,5.05,.38,.32,GOLD,6,.06)
    with local(0,7,0,roll=.105):
        # The underside is the luminous gills of an enormous mushroom.
        revolve(0,0,[(-.51,2.56),(.39,3.82),(1.1,6.44)], [WOOD,'+f0a771'],18,.38,
                bands=[((.86,.75,.83),(1.52,1.38,1.17)),((.48,.28,.31),(1.12,1.14,1.11))])
        cap(0,1.06,0,6.49,6.9,-1)
    post(3.59,7.9,-.61,.62,3.52,BASE,7)
    post(3.59,11.27,-.61,.77,.36,GOLD,7)
    # A handful of tinted phials and sprays of dried herbs on a side bench.
    with local(yaw=-.85):
        box(0,1.14,5.07,3.44,.24,1.22,CUT)
        for s in (-1,1):
            box(s*1.4,0,5.36,.24,1.15,.38,BARK)
        banner(.57,1.43,5.75,.97,1.21)
        if not far:
            for j,c in enumerate([MINT,AMETHYST,'+a7ce56',LAMP]):
                x=j*.56-1.08
                revolve(x,5.31,[(1.37,.18),(1.68,.21),(1.84,.086),(1.95,.09),(2.01,.12)],
                        [c,c,c,GOLD],5)
                vine([(x,3.69,5.2),(x,2.89,5.22),(x-.12,2.36,5.2)],
                     [.025,.15,.045],LEAF if j%2 else IRIS,5)
        with local(y=3.85,z=4.67,tilt=.29):
            box(0,0,0,3.69,.16,2.05,VIOLET)
            box(0,0,1.05,3.77,.14,.12,GOLD)

def moon_gate():
    # A continuous opening with splayed feet, mirrored gold phases.
    for r,w,d,c in [(3.37,1.35,1.08,STONE),(3.42,.96,1.15,BASE),(3.42,.82,1.22,NIGHT),
                   (2.81,.19,1.27,PALE),(3.98,.15,1.27,PALE)]:
        if not far or c in (STONE,NIGHT): arc(0,4,0,r,w,d,c,-2.72,2.72,36)
    arc(0,4,0,3.86,.063,1.31,GOLD,-2.72,2.72,42)
    if not far:
        arc(0,4,0,2.97,.078,1.29,GOLD,-2.72,2.72,36)
        for i in range(2):
            with local(y=4,tilt=.41 if i else -.41):
                arc(0,0,0,4.34,.06,.06,GOLD,-1.68,1.68,24)
    for s in (-1,1):
        box(s*2.29,0,0,2.05,.36,2.13,BASE)
        box(s*2.29,.34,0,1.62,.28,1.78,PALE)
        box(s*2.29,.62,0,1.52,.68,1.23,STONE)
        for f in ([1] if far else [-1,1]):
            gem(s*2.72,1.18,f*.91,.49,1.59,AMETHYST)
            revolve(s*2.72,f*.91,[(0,.74),(.21,.74),(.56,.55),(1.2,.44),(1.42,.62)],
                    [BASE,STONE,BASE,GOLD],7)
            if not far: ivy(2.89*s,6.72,f*.81,1.42)
    for i in range(-3,4):
        a=i*.238
        with local(3.38*sin(a),4+3.38*cos(a),0):
            with local(tilt=pi/2):
                post(0,-.675,0,.31 if not i else .26,1.35,GOLD,10)
                if not far and i: post((.31-.08*abs(i))*(1 if i>0 else -1),-.7,0,.26,1.4,NIGHT,10)
    post(0,7.92,0,.091,.74,GOLD)
    star(0,8.76,0,.73,LIGHT)

def library():
    # Quatrefoil lancet above a rune-lit open grimoire, recessed shelves either side.
    box(0,0,0,12,.63,1.24,BASE)
    box(0,.59,0,11.96,.24,1.32,PALE)
    box(0,.82,0,11.9,6.31,.65,BASE)
    for x in (-5.51,5.51,-2.6,2.6):
        h = 8.98 if x < -5 else 8.16 if x > 5 else 6.61
        box(x,.64,0,.82,h-.64,1.29,STONE)
        for y in ([.7,h-.31] if far else [.7,4.77,h-.31]):
            box(x,y,0,1.03,.32,1.52,PALE)
            if not far: box(x,y+.31,0,.94,.096,1.41,GOLD)
    for j in (0,pi):
        with local(yaw=j):
            # Slender books remain individually readable even in distant rows.
            for x in (-4.04,4.04):
                lancet(x,4.33,.39,1.74,2.91,NIGHT)
                shelf(x,.82,.38,1.96,3.81,True)
            lancet(0,.84,.43,4.02,8.76,MINT)
            star(0,5.2,.91,1.29,LIGHT)
            if not far:
                arc(0,5.2,.78,1.36,.082,.063,GOLD,n=16)
                for s in (-1,1):
                    vine([(s*1.4,1,.71),(s*1.28,3.43,.71),(s*.37,4.96,.71),
                          (s*1.87,6.67,.71)],.072,BRASS,5)
                    post(s*2.41,.84,.72,.181,5.62,PALE,7)
                    post(s*2.41,6.37,.72,.29,.29,GOLD,7,.37)
                    post(s*2.41,1.35,.94,.173,.65,LAMP,5,.086)
            for s in (-1,1):
                vine([(s*2.53,6.49,.65),(s*1.97,7.83,.65),(0,9.65,.65)],.21,STONE,5)
                ivy(s*2.24,7.77,.89,1.9)
                if not far: banner(s*4.8,7.03,.62,.76,1.72)
            if not far:
                post(0,.83,1.07,.12,1.38,GOLD)
                for s in (-1,1):
                    with local(s*.34,2.22,1.09,tilt=.46,roll=s*.18):
                        tome(0,0,0,.71,WOOD)

def library_shelf():
    shelf(0,.16,-.13,3.87,3.41)
    box(0,0,0,4.1,.19,1.09,BARK)
    for x in [-1.93,1.93]:
        post(x,.16,.18,.14,3.46,CUT)
        gem(x,3.65,.18,.14,.46,AMETHYST)
    if not far: ivy(1.41,3.7,.37,.83)
    banner(-.83,3.83,.49,.7,.93)

def tomes():
    for i in range(5):
        a=i*tau/5
        with local(1.18*sin(a),.26+(i*1.12)%2.63,1.18*cos(a),a,.66,.24*sin(a)):
            for s in (-1,1):
                with local(s*.26,.01,0,roll=s*.33):
                    tome(0,0,0,.56,BOOKS[i])
                    box(0,.161,0,.47,.032,.382,'f5e5bb')
                    if not far:
                        for k in range(4):
                            box(0,.193,k*.07-.101,.31,.009,.028,BRASS)
            star(0,.57,0,.17,MINT,4)


def inlay(y,r,w,c,n):
    # Flush mosaic bands, lit from above, no underside.
    if far: n//=2
    def v(i,d):
        return ((r+d)*sin(tau*i/n),y,(r+d)*cos(tau*i/n))
    for i in range(n):
        face([v(i,-w*.5),v(i,w*.5),v(i+1,w*.5),v(i+1,-w*.5)],c)

def court(element=None):
    # Inlays stay close to the terrain, below the player's step height.
    ruby,blue,topaz,purple = '+ff5338','+47cafe','+ffdd42',AMETHYST
    crystals=(ruby,blue,topaz,purple)
    hues={'ember':(ruby,'723446','b7563d'),'frost':(blue,'5a77a1','d2e7ee'),
          'storm':(topaz,'483263','9f77be'),'ink':(purple,'322650','806099')}
    glow,base,stone=hues.get(element,(MINT,BASE,STONE))
    r=13.72 if element else 16.97
    # Interlocked courses of moonstone, fitted to the flat arenas.
    # Stormthistle retains its terrain through the open center on the hill.
    if element!='storm':
        rings=12 if far else 24
        for j in range(rings):
            a,b=tau*j/rings,tau*(j+1)/rings
            def stone_point(t,q):
                return (q*sin(t),.021,q*cos(t))
            # Low contrast mineral banding keeps the combat cues legible.
            rim=(1.12,1.11,1.05)
            cool=(.75,.79,.96)
            face([(0,.021,0),stone_point(a,r*.53),stone_point(b,r*.53)],base,1 if j%2 else .9,
                 (cool,rim,rim))
            face([stone_point(a,r*.53),stone_point(a,r+1.76),stone_point(b,r+1.76),stone_point(b,r*.53)],
                 stone,.91 if j%2 else .77,(rim,cool,cool,rim))
        if not far:
            inlay(.035,r+1.67,.15,base,48)
            inlay(.036,r*.83,.14,PALE,48)
    inlay(.065,r,.71,base,48)
    inlay(.095,r,.17,glow,48)
    inlay(.06,r*.52,.39,base,36)
    inlay(.091,r*.52,.18,GOLD,36)
    inlay(.078,r*.19,.16,GOLD,24)
    with local(y=.04,tilt=-pi/2):
        # A compass rose in low relief.
        for j in range(8):
            a=j*tau/8
            q=r*(.66 if j%2==0 else .39)
            h=(0,0,.09)
            v=(sin(a)*q,cos(a)*q,0)
            p=(r*.09*sin(a+pi/8),r*.09*cos(a+pi/8),.012)
            b=(r*.09*sin(a-pi/8),r*.09*cos(a-pi/8),.012)
            face([h,v,b],LIGHT)
            face([h,p,v],GOLD)
    for j in range(12):
        with local(yaw=j*tau/12):
            # Fragments of a stone balustrade interrupted by approaches to the ring.
            if j%3:
                box(0,0,r+1.28,3.41,.34,1.1,base)
                if not far:
                    for x in (-1.43,-.49,.49,1.43):
                        post(x,.33,r+1.28,.119,.96,stone,5)
                    box(0,1.23,r+1.28,3.43,.15,.39,GOLD)
                continue
            c=glow if element else crystals[j//3]
            with local(z=r+1.28):
                box(0,.02,0,2.04,.41,1.81,stone)
                box(0,.42,0,1.69,1.61,1.42,base)
                box(0,1.96,0,1.91,.22,1.6,GOLD)
                if element=='ember':
                    revolve(0,0,[(2.18,.71),(2.93,1.12),(3.07,1.19)],[stone,BRASS],7)
                    gem(0,2.85,0,.72,1.62,c)
                elif element=='frost':
                    gem(0,2.12,0,1,2.81,c)
                    for s in (-1,1):
                        with local(s*.52,2.09,0,roll=-s*.28):
                            gem(0,0,0,.43,1.79,stone)
                else:
                    box(0,2.1,0,1.47,1.91,.98,stone)
                    for s in (-1,1):
                        vine([(s*.79,3.71,0),(s*.43,4.33,0),(0,4.76,0)],.26,stone,5)
                    gem(0,2.18,.52,.63,2.14,c)
                    if not far: gem(0,2.18,-.52,.63,2.14,c)
                    if element=='ink': crescent(0,4.97,0,.53)
                    if element=='storm': star(0,4.97,0,.57,c)
                if not far:
                    for a in (0,pi):
                        with local(yaw=a): banner(0,1.97,.87,.87,1.44)
    if not far:
        for i in range(24):
            with local(yaw=tau*i/24):
                box(0,.082,r-.27,.57,.04,.09,GOLD)
                if i%2==0:
                    with local(y=.09,z=r-.86,tilt=-pi/2): star(0,0,0,.41,glow,4)

def target():
    post(0,0,0,.22,2.09,BARK,7,.15)
    for y in (.13,1.31): post(0,y,0,.25,.13,GOLD)
    with local(y=1.84,z=.29,tilt=pi/2):
        for i,c in enumerate([WOOD,'d7a15a',NIGHT,GOLD,VIOLET]):
            post(0,i*.05,0,.74-i*.13,.09,c,12)
    star(0,1.84,.614,.24,LIGHT)

def bridge(root=False):
    # Keep the existing clear path and the continuous deck surface at y=.30 m.
    box(0,0,0,5.99,.24,30,WOOD if root else BASE)
    n=12 if far else 27
    for i in range(n):
        y=i%3
        c = [BARK,'a76b4d','965940'][y] if root else [STONE,'a493bb','bca9c6'][y]
        box(0,.231,(i+.5)*30/n-15,5.97,.069,30/n-.033,c)
    for s in (-1,1):
        x=s*2.78
        if root:
            for j in range(2):
                k=13 if far else 28
                points=[(x+.17*cos(i*8*pi/k+j*pi),1.1+.18*sin(i*8*pi/k+j*pi),30*i/k-15)
                        for i in range(k+1)]
                vine(points,.195,WOOD if j else CUT,6)
            path=[(x-.23,.23-.9*abs(sin(j*.25*pi)),j*1.5-15) for j in range(21)]
            vine(path,.49,BARK,6)
        else:
            box(x,.22,0,.3,.31,30,BASE)
            box(x,1.22,0,.31,.21,30,PALE)
            box(x,1.41,0,.33,.07,30,GOLD)
            if not far:
                for j in range(4):
                    with local(x,-3.49,7.36*j-11.04,yaw=pi/2):
                        arc(0,0,0,3.71,.48,.56,STONE,-pi/2,pi/2,13)
        for j in range(7):
            z=4.88*j-14.64
            if root:
                post(x,.19,z,.23,1.17,BARK,6,.17)
                if not far and j%2==1: ivy(x,1.29,z,.87)
            else:
                box(x,.19,z,.53,1.35,.57,STONE)
                box(x,1.52,z,.72,.14,.72,BASE)
            if j%3==0:
                gem(x,1.41 if root else 1.66,z,.26,.8,MINT)
            if not far and j<6:
                if root:
                    gem(x,1.31,z+2.39,.2,.51,AMETHYST)
                else:
                    for i in range(1,4):
                        post(x,.49,z+i*1.22,.12,.76,BASE,6)

def dreamgate():
    # Twisted roots enclosing a completely open passage. Avoid straight
    # mirrored sides with different growth angles and mushroom clusters.
    for s in (-1,1):
        with local(yaw=pi if s<0 else 0):
            for i in range(3):
                n=7 if far else 12
                path=[]
                for k in range(n+1):
                    f=k/n
                    a=f*2.64*pi+i*tau/3
                    x=1.59+.22*sin(a)-1.72*f**4
                    y=.07+5.23*f
                    path.append((x,y,.21*cos(a)))
                vine(path,[.33-k/n*.12 for k in range(n+1)],WOOD if i==0 else CUT if i==1 else BARK,7,.29)
            vine([(1.53,3.45,.12),(1.11,4.23,.06),(.84,4.76,-.11),(.42,5.36,-.04),(-.12,5.37,0)],
                 [.13,.17,.23,.17,.061],LEAF,6)
            for j in [-1,1]:
                vine([(1.57,1.75,0),(1.58,.97,.37*j),(1.41,.44,.53*j),(1.07,.06,.82*j)],
                     [.26,.29,.23,.052],BARK,6)
                gem(1.53,.28,.49*j,.36,1.04,MINT)
                gem(1.86,.09,.33*j,.21,.68,'+7ebeff')
                if not far: ivy(1.37,4.89,.32*j,.72)
            if not far:
                gem(1.11,4.25,.26,.22,.63,MINT)
                vine([(1.82,.22,-.09),(1.41,.99,.31),(1.29,1.55,.24),(1.7,2.54,.16),
                      (1.6,3.41,.25),(.92,4.06,.36),(.44,4.86,.21)],
                     [.03,.106,.084,.097,.095,.136,.072],CUT,5)
                gem(1.17,.14,.38,.15,.54,'+9b8ef6')
                gem(1.42,.08,.63,.11,.44,MINT)
                for i in range(4):
                    ivy(1.19-.24*i,4.12+.37*i,.23,.56)
    for x,y,z,r in [(-1.94,2.64,.12,.73),(-1.71,3.85,.07,.39),(-.79,4.84,.14,.72),
                     (-1.87,.43,.41,.54),(1.34,.39,-.33,.58),(1.89,2.83,-.15,.47)]:
        mushroom(x,y,z,r,True)
    post(0,4.26,0,.035,.99,GOLD,5)
    arc(0,3.91,0,.64,.049,.06,GOLD,n=22)
    star(0,3.91,0,.68,GOLD)
    gem(0,2.83,0,.118,.44,MINT)
    for s in (-1,1):
        post(.77*s,3.72,0,.021,1.21,BRASS)
        gem(.77*s,3.37,0,.096,.37,AMETHYST)
    for j in range(3):
        box(0,0,.84-j*.39,2.21,.08+j*.06,.39,STONE if j%2 else PALE)

def bookshop():
    """Ten bays. The door and glowing lancets sit on the flat faces between posts."""
    with local(yaw=pi/10):
        skin([[(r*sin(i*tau/10),y,r*cos(i*tau/10)) for i in range(10)]
              for y,r in [(-.35,3.53),(.35,3.53),(.39,3.42),(.96,3.42),
                          (1.03,3.45),(1.12,3.45),(1.14,3.36),(3.58,3.36),
                          (3.61,3.55),(3.8,3.55)]],
             [BASE,STONE,BASE,WOOD,CUT,WOOD,'e3cddf',BARK,WOOD],grain=.1)
    for i in range(10):
        with local(yaw=i*tau/10):
            if not i:
                lancet(0,.34,3.32,1.54,3.03,WOOD,True)
                for j in range(3):
                    box(0,-.15,4.06-.32*j,2.18,.26+.12*j,.36,STONE if j==0 else PALE)
                if not far:
                    arc(.42,1.24,3.57,.135,.052,.055,LIGHT,n=12)
                    gem(.42,1.3,3.58,.07,.2,GOLD)
                    for s in (-1,1):
                        box(s*.82,.34,3.47,.17,2.03,.17,GOLD)
                        box(s*.82,.34,3.48,.25,.22,.23,LIGHT)
                        box(s*.82,2.32,3.48,.25,.14,.23,LIGHT)
            else:
                # Flat leaded panes sit flush against the plaster.
                for r,z,col in [(.61,3.21,WOOD),(.53,3.24,GOLD),(.47,3.27,LAMP)]:
                    if far and col==GOLD: continue
                    face([(-r,1.43,z),(r,1.43,z),(r,2.52,z),(.68*r,2.52+.56*r,z),
                          (0,2.52+r,z),(-.68*r,2.52+.56*r,z),(-r,2.52,z)],col)
                box(0,1.09,3.39,1.29,.34,.44,BARK)
                if not far:
                    box(0,1.38,3.42,1.36,.09,.48,CUT)
                    box(0,2.42,3.29,1,.063,.045,BRASS)
                    box(0,1.42,3.29,.055,1.57,.045,BRASS)
                    for k in range(5):
                        x=(k-2)*.235
                        y=1.55+rng.uniform(-.09,.08)
                        face([(x-.19,y,3.65),(x,y-.34,3.7),(x+.19,y,3.65),(x,y+.15,3.58)],
                             LEAF if k%2 else LIME)
                        face([(x+.14*cos(j*tau/6),y+.13*sin(j*tau/6),3.68) for j in range(6)],
                             ('ff84ae','fff4d6','e84a84')[k%3])
            if not far:
                box(-1.04,.99,3.19,.17,2.69,.17,BARK)
                for s in (-1,1):
                    vine([(s*.99,2.75,3.22),(s*.75,3.2,3.22),(s*.29,3.61,3.22)],.079,BARK,4)
    # Three scalloped slate courses, each lip jutting past the previous course.
    n=20 if far else 40
    profile=[(3.68,4.0),(3.86,4.03),(3.93,3.98),(4.71,2.14),
             (4.67,2.42),(4.79,2.39),(5.46,1.22),(5.39,1.39),(5.51,1.37),(6.2,.38)]
    rows=[]
    for h,r in profile:
        rows.append([(r*sin(i*tau/n),h+.027*r*cos(10*i*tau/n),r*cos(i*tau/n)) for i in range(n)])
    skin(rows,[GOLD,LIGHT,'963eac',INDIGO,VIOLET,'b153b4',INDIGO,VIOLET,'c05bba'],grain=.19)
    revolve(0,0,[(6.18,.45),(6.29,.43),(6.5,.14),(6.96,.07)], [GOLD,LIGHT,GOLD],10)
    for a in (0,pi/2):
        with local(yaw=a):
            star(0,7,0,.52,LIGHT)


def moonlamp():
    """A forged violet stem supports a crescent with a curled tip and a captive jewel."""
    if far:
        revolve(0,0,[(-.14,.47),(.25,.47),(1.08,.21),(3.13,.106)],[GOLD,INDIGO,VIOLET],12)
    else:
        revolve(0,0,[(-.16,.51),(.13,.5),(.2,.44),(.32,.43),(.36,.39),(.95,.245),
                     (1,.29),(1.08,.29),(1.17,.19),(1.29,.207),(1.33,.165),
                     (2.78,.106),(2.81,.149),(2.89,.15),(2.97,.13),(3.11,.13)],
                [GOLD,LIGHT,BRASS,GOLD,INDIGO,LIGHT,GOLD,NIGHT,GOLD,LIGHT,
                 VIOLET,LIGHT,GOLD,BRASS,INDIGO],12,grain=.29)
        for i in range(8):
            a=i*tau/8
            vine([(r*sin(a),y,r*cos(a)) for y,r in ((.35,.38),(.97,.24))],.022,NIGHT,4)
        vine([(.1,3.41,0),(-.13,3.32,0),(-.29,3.37,0),(-.33,3.51,0),
              (-.24,3.58,0),(-.18,3.54,0)],[.1,.077,.064,.058,.044,.014],GOLD,7)
    # The brass ferrule reaches the belly of the moon on both detail levels.
    revolve(0,0,[(3.04,.136),(3.17,.15),(3.27,.092),(3.51,.075)],
            [GOLD,LIGHT,BRASS],8)
    path=[(.61,2.98),(.37,3.14),(.21,3.36),(.155,3.61),(.19,3.85),(.32,4.07),
          (.56,4.24),(.81,4.3),(1.02,4.28),(1.16,4.2),(1.2,4.08),(1.16,3.99),
          (1.07,3.98),(1.02,4.03),(1.04,4.1),(1.09,4.1)]
    radii=[.012,.089,.15,.183,.173,.148,.121,.094,.079,.069,.061,.049,.045,.036,.028,.014]
    vine([(x,y,0) for x,y in path],radii,GOLD,9,.22)
    post(1.085,3.73,0,.024,.27,BRASS)
    revolve(1.085,0,[(3.66,.232),(3.71,.232),(3.83,.093),(3.9,.02)],[LIGHT,GOLD,LIGHT],8)
    gem(1.085,3.08,0,.262,.62,'+64eeff')
    if not far:
        post(1.085,3.02,0,.019,.14,GOLD,6,.084)
        for i in range(6):
            a=i*tau/6
            vine([(1.085+r*sin(a),y,r*cos(a)) for r,y in
                  ((.025,3.09),(.265,3.31),(.232,3.46),(.065,3.66))],.011,'+ebffff',4)


def mosaic():
    """The outer annulus frames the 3.72 m spring. Mortar under the paving hides terrain."""
    def point(a,r,h):
        return (r*sin(a),h,r*cos(a))

    def tile(a,b,r,s,h,c):
        face([point(a,r,h),point(a,s,h),point(b,s,h),point(b,r,h)],c)

    def band(r,s,h,c,n=64):
        for i in range(n):
            tile(i*tau/n,(i+1)*tau/n,r,s,h,c)

    if far:
        band(2.8,7.06,.05,'ebbb94',32)
        band(5.74,6.68,.065,VIOLET,32)
    else:
        band(2.8,7.06,.023,'915e52')
        for i in range(8):
            lo=3.04+.45*i
            n=40+i*6
            for j in range(n):
                a=(j+.5*(i%2))*tau/n
                tile(a+.002,a+tau/n-.002,lo+.014,lo+.437,.056,
                     rng.choice(('e0ac86','efc598','d69573','efb892','ffdebe')))
        for i in range(80):
            a=i*tau/80
            tile(a+.002,a+tau/80-.002,6.69,7.06,.056,'f3c29c')
            tile(a+.002,a+tau/80-.002,5.78,6.65,.063,INDIGO if i%2 else '57308a')
            b=a+tau/80
            face([point(a,7.06,-.13),point(b,7.06,-.13),point(b,7.06,.056),point(a,7.06,.056)],'d09976')
        band(5.73,5.82,.078,LIGHT)
        band(6.59,6.67,.078,GOLD)
    for i in range(24):
        with local(yaw=tau*i/24):
            if i%6==0:
                post(0,.069,6.21,.88,.026,GOLD,24)
                post(0,.095,6.21,.805,.011,INDIGO,24)
                with local(y=.112,z=6.21,tilt=-pi/2):
                    star(0,0,0,.735,LIGHT)
            else:
                face([(-.29,.09,6.2),(0,.09,6.49),(.29,.09,6.2)],GOLD)
                face([(-.29,.09,6.2),(.29,.09,6.2),(0,.09,5.91)],LIGHT)


ASSETS = {
    'pacha_bookshop':bookshop,
    'pacha_moonlamp':moonlamp,
    'pacha_mosaic':mosaic,
    'pacha_wizards_spire':tower,
    'pacha_spellbook_stall':stall,
    'pacha_fennel_workshop':workshop,
    'pacha_library_wall':library,
    'pacha_library_shelf':library_shelf,
    'pacha_floating_tomes':tomes,
    'pacha_moon_gate':moon_gate,
    'pacha_target_post':target,
    'pacha_spellcourt':court,
    'pacha_mist_bridge':bridge,
    'pacha_root_bridge':lambda: bridge(True),
    'rootdeep_dreamgate':dreamgate,
    **{'pacha_arena_'+e:lambda e=e: court(e) for e in ['ember','ink','storm','frost']}
}

def shade(mesh, layer):
    """Paint contact shadows into vertices to separate layered surfaces without extra draws."""
    tree = BVHTree.FromPolygons(vertices,faces)
    radius = min(1.65,max(.22,max(v[2] for v in vertices)*.082))
    for f,c,m in zip(mesh.polygons,colors,mats,strict=True):
        f.material_index = m
        axis = f.normal
        x = axis.orthogonal().normalized()
        z = axis.cross(x)
        rays = [(axis+x*.9).normalized(),(axis-x*.9).normalized(),
                (axis+z*.9).normalized(),(axis-z*.9).normalized(),axis]
        center = f.center
        for i,rgb in zip(f.loop_indices,c,strict=True):
            if m:
                factor=.49
            else:
                p=V(vertices[mesh.loops[i].vertex_index]).lerp(center,.18)
                p+=axis*.006
                ao=0
                for ray in rays:
                    dist=tree.ray_cast(p,ray,radius)[3]
                    if dist is not None: ao+=1-dist/radius
                # Cool reflected light in the recesses of the bark and
                # moonstone, with worn honey highlights along exposed edges.
                factor=(1-.098*ao)*(.77+.23*min(1,max(0,p.z/radius)))
                exposed = max(0,1-ao*.24)
                pigment = wash((.88,.91,1.21),(1.13,1.07,1.02),exposed)
                rgb = tuple(v*g for v,g in zip(rgb,pigment))
            layer.data[i].color=(*[min(1,v*factor) for v in rgb],1)

def build(name, make, lod):
    global frame, vertices, colors, mats, faces, far, rng
    far = lod
    rng = random.Random(12)
    frame = Matrix.Identity(4)
    vertices, colors, mats, faces = [],[],[],[]
    make()
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(envkit.mat_kit())
    if 1 in mats: mesh.materials.append(envkit.mat_glow())
    layer = mesh.color_attributes.new('Col','FLOAT_COLOR','CORNER')
    shade(mesh,layer)
    tris=envkit.triangles(obj)
    print('PACHA',name,'far' if lod else 'near',tris,flush=True)
    cap_tris=10000 if make==tower else 4000
    if tris<=cap_tris:
        if not lod:
            unwrap(obj, name)
        envkit.export_prop(obj,'enchanted/lod1' if lod else 'enchanted',name,cap_tris)
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.meshes.remove(mesh)
    return tris<=cap_tris

if __name__ == '__main__':
    envkit.reset()
    wanted = envkit.only_args()
    for name,make in ASSETS.items():
        if not wanted or name in wanted:
            for lod in (False,True):
                if not build(name,make,lod):
                    raise ValueError(name+' exceeds triangle budget')
