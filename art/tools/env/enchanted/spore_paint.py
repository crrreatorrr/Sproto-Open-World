"""Bake Drifting Spores' seamless enamel and carved relief. Python 3, numpy, Pillow."""
from pathlib import Path
import numpy as np
from PIL import Image

rng = np.random.default_rng(1931)
tau = np.pi * 2
sin, cos = np.sin, np.cos
canvas = np.empty((1024, 2048, 3), dtype=np.uint8)
PAD = 8


def rgb(hexcode):
    return np.array(list(bytes.fromhex(hexcode)), dtype=np.float32)


def ramp(t, *knots):
    x, colors = zip(*knots)
    return np.stack([np.interp(t, x, c) for c in zip(*map(rgb, colors))], -1).astype('f')


def tint(img, mask, color):
    return img + mask[..., None]*rgb(color)


def bell(t, width):
    return np.exp(-(t/width)**2)


def brush(x, y, nx, ny):
    # Periodic in azimuth. Stretch the noise along each form's grain.
    field = rng.uniform(-1, 1, (ny+1, nx)).astype('f')
    u, v = (x % 1)*nx, np.clip(y, 0, .99999)*ny
    i, j = u.astype('i') % nx, v.astype('i')
    s, t = u % 1, v % 1
    s, t = s*s*(3-2*s), t*t*(3-2*t)
    k = (i+1) % nx
    return (field[j,i]*(1-s)+field[j,k]*s)*(1-t)+(field[j+1,i]*(1-s)+field[j+1,k]*s)*t


def sparks(img, count, radius, lo=0, hi=1):
    # Paired soft halo and hard, asymmetric reflective brush mark.
    h,w = img.shape[:2]
    for _ in range(count):
        x,y = int(rng.random()*w), int(rng.uniform(lo,hi)*h)
        r = rng.uniform(.35,1)**2 * radius
        m = int(4*r)+2
        ix = np.arange(x-m,x+m+1)
        iy = np.arange(max(0,y-m),min(h,y+m+1))
        u,v = np.meshgrid((ix-x)/r,(iy-y)/r)
        d = np.hypot(u+.4*v, v*rng.uniform(.63,1.35))
        light = .29*bell(d,2.0)+.51*bell(d,.87)+.53*bell(d,.42)
        if r>3 and rng.random()<.28:
            light += .61*(bell(u,.095)*bell(v,2.15)+bell(v,.11)*bell(u,1.84))
        img[iy[:,None],ix%w] += light[...,None]*rgb(rng.choice(['46dfff','f797e9','afbdff','fff6db']))


def cap(x,y):
    # Rolled apricot lip, river of reflected blue, deep azurite dome.
    a = tau*x
    q = x+.012*sin(3*a+7*y)+.004*sin(11*a-6*y)
    ink = brush(q,y,80,13)
    veil = brush(q,y,26,6)+.44*ink
    z = y+.038*veil*np.minimum(y*4,1)+.014*sin(12*a+7*y)
    img = ramp(z,(0,'693481'),(.055,'bd66bc'),(.10,'ffb68d'),(.138,'fff4db'),
               (.165,'e697e4'),(.20,'8d55bd'),(.27,'582796'),(.34,'b07bf6'),
               (.405,'7043d1'),(.53,'3431ad'),(.67,'252c8f'),(.81,'4532ad'),
               (.92,'7846d7'),(.975,'ae76e5'),(1,'ead7ff'))
    img = tint(img,veil*.36,'5a4489')
    # Loose scalloped internal reflections beneath the glaze.
    w = cos(a*7+y*9+1.6*veil)
    img = tint(img,bell(w-.15,.39)*bell(y-.61,.29)*(.72+.53*ink),'2361ab')
    img = tint(img,bell(veil-.71,.39)*bell(y-.8,.28),'5c2383')
    img = tint(img,brush(q,y,293,38)*.33+brush(q,y,140,28)*.41,'44305c')
    img = tint(img,bell(z-.31-.02*ink,.014)*(.57+.63*ink),'fba6c6')
    img = tint(img,bell(z-.12-.009*ink,.012)*(.52+.57*ink),'ffd08c')
    img = tint(img,bell(z-.458-.05*w,.018)*bell(veil,.7),'4179ce')
    sparks(img,116,9,.22,.90)
    sparks(img,590,2.3,.10,.97)
    sparks(img,77,4,.07,.21)
    return img


def gills(x,y):
    # Each pair of knife edges has a vein that forks towards the margin.
    a = x*tau
    u = x*32 + .09*sin(8*a+y*7) + .05*brush(x,y,19,7)
    ridge = np.abs(sin(np.pi*u))
    img = ramp(y,(0,'fff2ff'),(.21,'9862ea'),(.5,'5536a1'),(.84,'35256d'),(1,'754b91'))
    img = tint(img, (1-ridge)**.8, '664bb6')
    img = tint(img,bell(ridge,.13),'decfff')
    img = tint(img,bell(sin(np.pi*(u+.31*y)),.14)*y,'735da4')
    img = tint(img,brush(u/32,y,191,4)*.41,'8564aa')
    return tint(img,bell(y-.987,.026),'ffb68a')


def stem(x,y):
    u = x + .009*sin(6*tau*x+7*y)+.003*brush(x,y,21,7)
    p = (5*u)%1
    img = ramp(p,(0,'301948'),(.095,'56357d'),(.18,'9254bb'),(.22,'e9b0ce'),
               (.246,'ffdfa4'),(.272,'c980c4'),(.36,'7142a7'),(.50,'b18be8'),
               (.54,'e19ce3'),(.574,'fff5ee'),(.63,'bc90f3'),(.76,'8160c0'),
               (.875,'533389'),(1,'301948'))
    ink = brush(u,y,90,6)+.51*brush(u,y,242,11)
    img = tint(img,ink*.54+brush(u,y,31,5)*.4,'8569a6')
    img = tint(img,bell(p-.82,.017)*(.49+.44*sin(6*y+tau*x*3)),'6dc9ff')
    img = tint(img,bell(p-.41,.029)*(.75+ink*.52),'9c6afe')
    img = tint(img,bell(p-.13,.015)*bell(y-.38,.22),'f1946c')
    img *= (.67+.38*np.minimum(1,y*4.3))[...,None]
    img = tint(img, .55+.37*ink,'472750')
    sparks(img,159,3.4)
    return img


def button(x,y):
    img = ramp(y,(0,'803191'),(.12,'e895fb'),(.27,'ffb961'),(.33,'fff1ad'),
               (.44,'b53677'),(.54,'ffd2c5'),(.58,'fff2fb'),(.62,'ae5add'),
               (.70,'7940c9'),(.81,'53bded'),(.95,'e89afa'),(1,'fff6ef'))
    img = tint(img,bell(sin(tau*x*9),.31)*bell(y-.376,.11),'ffbb77')
    img = tint(img,brush(x,y,32,9)*.44,'7970ab')
    sparks(img,60,4,.6,.94)
    return img


def pearl(x,y):
    img = ramp(y,(0,'fff5ff'),(.2,'97dafe'),(.4,'71b7ff'),(.65,'6859de'),(.83,'94bfff'),(1,'ffebf9'))
    img = tint(img,brush(x,y,12,6)*.31,'a47ed2')
    for s in [.17,.68]:
        img = tint(img,bell(x-s,.034)*bell(y-.68,.07),'fffff8')
        img = tint(img,bell(x-s-.046,.012)*bell(y-.75,.029),'fffffa')
    sparks(img,41,3)
    return img


def shard(x,y):
    q = (x*5)%1
    img = ramp(y,(0,'f9f1ff'),(.19,'ff91ff'),(.52,'8521dc'),(.76,'ad5bea'),(1,'fffaff'))
    img *= (.62+.4*q)[...,None]
    img = tint(img,bell(q,.035)+bell(1-q,.041)+bell(y-.53-.15*q,.012),'ffbbfa')
    return tint(img,brush(x,y,22,16)*.43,'7e58ac')


def leaf(x,y):
    p = y+.055*sin(9*x+3*y)+.014*brush(x,y,14,11)
    img = ramp(p,(0,'0d0d21'),(.12,'2f2b49'),(.18,'ac74a2'),(.20,'483758'),
               (.31,'121832'),(.47,'242042'),(.58,'463763'),(.64,'75689b'),
               (.674,'f7c895'),(.689,'c7badd'),(.72,'614c78'),(.78,'2b2142'),
               (.87,'47314a'),(.91,'a294bc'),(1,'1f1930'))
    img = tint(img,brush(x,p,5,70)*.36+brush(x,p,11,21)*.31,'8a72ab')
    return tint(img,bell(p-.54,.018)*bell(x-.68,.19),'cde5ff')


def stone(x,y):
    h = y-.13*sin(tau*x*2+.7)+.041*brush(x,y,10,5)
    img = ramp(y,(0,'211829'),(.09,'554575'),(.145,'926e65'),(.17,'1f1224'),
               (.29,'17152a'),(.46,'261933'),(.51,'403868'),(.62,'16142d'),
               (.7,'3f3c65'),(.78,'534c6c'),(.81,'baadcc'),(.85,'3f365a'),
               (.91,'282141'),(.95,'8668ac'),(1,'0d1837'))
    img = tint(img,brush(x,h,15,17)*.37+brush(x,h,49,70)*.19,'6761a3')
    img = tint(img,bell(h-.33,.014)+bell(h-.51,.012),'9274ac')
    return tint(img,bell(h-.28,.012)*bell(x-.26,.17),'f7a348')


# Pixel rectangles correspond to the parametric surfaces in spores.py.
for fn,l,t,r,b in [(cap,0,0,2048,416),(gills,0,416,2048,608),
                    (stem,0,608,896,1024),(button,896,608,1408,816),
                    (pearl,1408,608,1792,816),(shard,1792,608,2048,816),
                    (leaf,896,816,1472,1024),(stone,1472,816,2048,1024)]:
    w,h = r-l-2*PAD,b-t-2*PAD
    x,y = np.meshgrid((np.arange(w,dtype='f')+.5)/w,(np.arange(h,dtype='f')+.5)/h)
    img = fn(x,y) + rng.normal(0,2.6,(h,w,1))
    img = np.pad(np.clip(img,0,255).astype('uint8'),((0,0),(PAD,PAD),(0,0)),mode='wrap')
    canvas[t:b,l:r] = np.pad(img,((PAD,PAD),(0,0),(0,0)),mode='edge')
Image.fromarray(canvas).save(Path(__file__).with_name('spore_glaze.jpg'),quality=88,subsampling=1)
