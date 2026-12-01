"""Build both authored LODs. Blender -b -t 4 -P this.py -- output [preview] [preview-lods]."""
import pathlib,sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from mesh_pipeline import *
BAMBOO=[0x496445,0x657a4d,0x86a05f,0xa0a351]
FLOOR=[0x45413b,0x555945,0x7f773f,0x8c813f]
def blade(p,angle,L,w,dz,ink,detail=True):
 x,y,z=p;dx=cos(angle);dy=sin(angle)
 a=(x,y,z);b=(x+L*dx*.46-dy*w,y+L*dy*.46+dx*w,z+dz*.42)
 c=(x+L*dx,y+L*dy,z+dz);d=(x+L*dx*.45+dy*w,y+L*dy*.45-dx*w,z+dz*.46)
 m=(x+L*dx*.43,y+L*dy*.43,z+dz*.36+.023)
 if detail:
  face((a,b,m),ink);face((b,c,m),ink);face((c,d,m),ink);face((d,a,m),ink)
 else:quad(a,b,c,d,ink)
def ground(low,r,s,seed):
 loft([(0,0,.006,r,s),(.03,0,.062,r*.97,s*.91),(.02,.03,.104,r*.56,s*.57)],7 if low else 10,FLOOR,ragged=.25,seed=seed)
def bamboo(low):
 ground(low,.59,.43,17)
 rng=random.Random(57)
 # Broad long grass in small ground tufts, leaving a view between the bamboo stems.
 for i,(x,y) in enumerate([(-.25,0),(.17,-.16),(-.02,.18),(.34,.18)]):
  for j in range(7 if not low else 4):
   a=i*1.8+j*1.23
   blade((x,y,.098),a,.12+rng.random()*.28,.016+.013*rng.random(),.08+rng.random()*.22,BAMBOO[(j+i)%4],not low)
 for i,pts in enumerate([[(-.29,.05,.06),(-.22,.055,.47),(-.134,.054,.80),(.034,.065,1.14)],
  [(-.046,-.020,.071),(.04,-.015,.42),(.197,-.017,.67),(.411,-.002,.90)],
  [(.139,.13,.081),(.20,.13,.32),(.33,.142,.53),(.46,.153,.71)]]):
  for k,(a,b) in enumerate(zip(pts,pts[1:])):
   r=.030-.006*k-.003*i
   bough(a,b,r,r-.004,4 if low else 6,BAMBOO)
   if k>0 and not low:
    b2=tuple(a[j]+(b[j]-a[j])*.045 for j in range(3))
    bough(a,b2,r+.007,r+.005,6,[0xa5a057,0x7f8549])
  for j,P in enumerate(pts[1:]):
   if j==0 and low:continue
   read=(.75 if j==2 else -.43)+i*.71
   L=.27+.04*(j%2)
   Q=(P[0]+cos(read)*L,P[1]+sin(read)*L,P[2]-L*.30)
   bough(P,Q,.009,.0025,4,[0x6a773c,0x7d8c4b])
   n=4 if low else 7
   for k in range(n):
    a=read+(-1 if k%2 else 1)*(.71+(k%3)*.13);l=.11+.02*(k%3)
    q=tuple(P[m]+(Q[m]-P[m])*(k+.58)/n for m in range(3))
    blade(q,a,l,.022,-.043-.029*(k%3),BAMBOO[(k+j+i)%4],not low)
 for i,P in enumerate([(.31,-.097,.696),(.449,.076,.506)]):
  x,y,z=P
  bough(P,(x+.025,y,z-.065),.006,.004,4,[0x77743b])
  loft([(x+.019,y,z-.140,.032,.028),(x+.031,y,z-.123,.053,.045),(x+.031,y,z-.074,.025,.023)],5 if low else 7,[0x9e683c,0xcb963e,0xe6b957],seed=i)
FROST=[0x91b7c9,0xb1cede,0xd9eaf4,0xeaf6fc]
WOOD=[0x5e4a44,0x725650,0x927267,0xae8e80]
RED=[0x952537,0xbe282f,0xe34d32,0xf06436,0xf4984a]
def glacier_blade(x,y,z,r,s,h,lean,az,low,seed):
 rng=random.Random(seed)
 rings=[]
 n=5 if low else 7;q=sec(n,az)
 phase=[.79+(.34*rng.random()) for _ in range(n)]
 stages=[(0,.88),(.19,1),(.43,.86),(.58,.72),(.66,.74),(.88,.39)] if not low else [(0,.86),(.23,.95),(.54,.74),(.79,.48)]
 for y0,rr in stages:
  rings.append([(x+y0*lean+r*rr*cos(t)*phase[i],y+s*rr*sin(t)*phase[i],z+h*y0+sin(t)*.04*h*y0) for i,t in enumerate(q)])
 blues=[0x49899c,0x60a7bc,0x7dbed0,0xa6deea,0x63afc3,0x4b9aaf,0x77c1cf]
 for j,(A,B) in enumerate(zip(rings,rings[1:])):
  for i in range(n):
   k=(i+1)%n
   if not low and j in [1,3,4]:
    span=.20 if j!=3 else .52
    H=lambda a,b,v:tuple(a[m]+(b[m]-a[m])*v for m in range(3))
    d,e=H(A[i],B[i],span),H(A[k],B[k],span)
    quad(A[i],A[k],e,d,FROST[1+(i%2)]);quad(d,e,B[k],B[i],blues[i])
   else:quad(A[i],A[k],B[k],B[i],FROST[1] if low and j==1 else blues[i])
 for i in range(n):face((rings[-1][i],rings[-1][(i+1)%n],(x+lean,y-.03,z+h)),blues[(i+2)%len(blues)])
def prism(low):
 loft([(0,0,.008,.84,.50),(.052,.015,.045,.85,.52),(-.045,.010,.18,.59,.38),(-.07,.01,.249,.37,.33)],7 if low else 11,[0x4b6a7b,0x7396ad,*FROST],ragged=.26,seed=417)
 for i,(x,y,r,s,h,lean,az) in enumerate([(-.19,.075,.226,.184,2.15,.85,.48),(-.46,-.014,.173,.129,1.34,.41,.69),(.22,-.094,.152,.113,1.43,.49,.41),(.47,.04,.11,.085,.79,.23,.92)]):
  glacier_blade(x,y,.076,r,s,h,lean,az,low,17+i)
 if not low:
  for i in range(5):
   a=i*2*pi/5+.31
   glacier_blade(.56*cos(a),.36*sin(a),.057,.078,.050,.27+.035*i,.08,.61,True,12+i)
def maple_leaf(x,y,z,a,L,ink,low):
 # Five lobes in a single folded palm, not bilboarded squares.
 q=[(-.07,0),(-.34,.18),(-.73,.15),(-.68,.45),(-1,.66),(-.52,.61),(-.49,.91),(0,1.22),(.46,.91),(.54,.59),(.95,.66),(.66,.43),(.74,.17),(.32,.20),(.06,0)]
 if low:q=[(-.1,0),(-.74,.19),(-.60,.53),(-.88,.68),(0,1.19),(.85,.68),(.64,.44),(.70,.19),(.12,0)]
 ca=cos(a);sa=sin(a)
 pts=[(x+L*(ca*d-sa*.57*c),y+L*(sa*d+ca*.57*c),z+L*(.13*sin(j*.82)-.41*d)) for j,(c,d) in enumerate(q)]
 mid=(x+L*.51*ca,y+L*.51*sa,z-L*.10)
 for j in range(len(pts)):face((mid,pts[j],pts[(j+1)%len(pts)]),ink)
def maple(low):
 ground(low,.78,.47,18);rng=random.Random(92)
 tips=[(-.56,-.095,.90),(-.34,.203,1.10),(.04,.11,1.46),(.38,-.075,1.26),(.58,.16,1.01),(-.14,-.28,1.18)]
 for i,(x,y,z) in enumerate(tips):
  m=(x*.52+(-.075 if i%2 else .075),y*.44,z*.54)
  bough((.02*i-.065,-.012,.097),m,.042,.028,3 if low else 5,WOOD)
  bough(m,(x,y,z),.029,.017,3 if low else 5,WOOD)
  loft([(x,y,z-.075,.154,.132),(x,y,z+.055,.246,.192),(x*.98,y,z+.14,.142,.104)],4 if low else 7,RED,phase=.55*i,ragged=.48,seed=i)
  for j in range(2 if low else 7):
   a=j*1.07+i*.79;u=.095+rng.random()*.075;l=.152+rng.random()*.123
   px=x+cos(a)*u;py=y+sin(a)*u
   maple_leaf(px,py,z+.052+(.025 if j%2 else -.07),a,l,RED[(j+i)%5],low)
 for i in range(2 if low else 12):
  a=i*2.4;u=.20+rng.random()*.34
  maple_leaf(cos(a)*u,sin(a)*u*.78,.094,a,.085+rng.random()*.06,RED[(i+1)%5],True)
def root_tube(path,n,ink):
 rng=random.Random(117);jitter=[.85+.29*rng.random() for _ in range(n)]
 rings=[]
 for i,(x,y,z,h,w) in enumerate(path):
  P=path[max(0,i-1)];Q=path[min(len(path)-1,i+1)]
  tx=Q[0]-P[0];tz=Q[2]-P[2];d=math.hypot(tx,tz)
  ux,uz=-tz/d,tx/d
  rings.append([(x+ux*cos(a)*h*jitter[j],y+sin(a)*w*jitter[j],max(.015,z+uz*cos(a)*h*jitter[j])) for j,a in enumerate(sec(n,.14))])
 for k,(a,b) in enumerate(zip(rings,rings[1:])):
  for i in range(n):
   j=(i+1)%n
   quad(a[i],a[j],b[j],b[i],ink[(i+(k%3==2))%len(ink)])
def rootarch(low):
 path=[(-1.404,.009,.115,.192,.268),(-1.183,.018,.372,.167,.207),(-1.028,.021,.769,.149,.173),(-.748,.012,1.145,.171,.147),
  (-.296,.032,1.424,.154,.132),(.217,.067,1.577,.163,.151),(.686,.071,1.410,.181,.189),(1.036,.074,1.061,.171,.212),
  (1.233,.043,.644,.191,.232),(1.242,.036,.295,.194,.245),(1.415,.012,.098,.202,.264)]
 root_tube(path[::2] if low else path,6 if low else 10,WOOD)
 # Continuous irregular snow puff patches only on the weather-facing top.
 for i,(x,y,z,h,w) in enumerate(path[2:9] if not low else path[2:9:2]):
  wx=.26 if low else (.275+.075*(i%3==1))
  loft([(x,y,z+.079,wx,w*.92),(x+.036,y,z+.16,wx*.94,w*.95),(x+.045,y,z+.228,wx*.64,w*.68)],6 if low else 8,FROST,seed=i+92,ragged=.43)
 # Frost tongues hang just under the wood line, with daylight through the arch.
 for i,(x,y,z,h,w) in enumerate(path[3:8] if not low else path[3:8:2]):
  off=.043*sin(i*2)
  for k in range(2 if not low else 1):
   loft([(x+off+k*.11,y-.077,z-.285-(k%2)*.040,.007,.008),(x-.04+k*.11,y-.068,z-.176,.065,.041),(x+.03+k*.11,y-.08,z-.104,.074,.050)],
       4 if low else 5,[0x608fa5,0xa5d9ed,0xd5f0f7],seed=i+k)
 for i,(xx,sg) in enumerate([(-1.33,-1),(1.34,1)]):
  loft([(xx,0,.005,.386,.459),(xx,0,.058,.371,.447),(xx-.019,.01,.118,.267,.268)],6 if low else 9,FROST,ragged=.32,seed=46+i)
  for j,y in enumerate([-.29,.241] if low else [-.42,-.18,.23,.34]):
   bough((xx-sg*.045,0,.235),(xx+sg*(.27 if j%2 else .21),y,.049),.088,.033,4 if low else 6,WOOD)
 if not low:
  for i,(a,b) in enumerate([((-.998,.03,.925),(-1.123,-.076,1.29)),((1.095,.021,.871),(1.427,.021,1.044)),
  ((.77,-.016,1.446),(.942,-.064,1.63)),((1.23,-.11,.333),(1.56,-.32,.476)),((-1.10,.064,.666),(-1.29,.195,.742))]):
   bough(a,b,.067,.018,6,WOOD)
   tip=(b[0]+.018,b[1],b[2]+(.12 if i%2==0 else .075))
   bough(b,tip,.021,.005,5,FROST)
assets={'alpine_hoarfrost_root':rootarch,'alpine_prism_spire':prism,'maple_autumn_thicket':maple,'maple_bamboo_leaf_cluster':bamboo}
for key,fn in assets.items():
 for islow in (False,True):export(key,fn,islow)
