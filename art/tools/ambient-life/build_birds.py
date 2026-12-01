import math, json, struct, sys
from pathlib import Path
P=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent
P.mkdir(parents=True, exist_ok=True)
TAU=math.tau
def mix(a,b,k): return tuple(x+(y-x)*k for x,y in zip(a,b))
def unit(v):
 a=math.sqrt(sum(x*x for x in v));return [x/a for x in v] if a else [0,1,0]
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def rgb(h):
 def c(x):x/=255;return x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4
 return [c((h>>n)&255) for n in [16,8,0]]
class Mesh:
 def __init__(self):self.p=[];self.n=[];self.c=[]
 def tri(self,a,b,c,h):
  normal=unit(cross(sub(b,a),sub(c,a)))
  for v in [a,b,c]:self.p.append(v);self.n.append(normal);self.c.append(rgb(h))
 def quad(self,a,b,c,d,h):self.tri(a,b,c,h);self.tri(a,c,d,h)
 def ball(self,p,r,h,n=6,bands=2,shade=None):
  rings=[]
  for j in range(bands):
   ph=math.pi*(j+1)/(bands+1);rings.append([(p[0]+r[0]*math.cos(i*TAU/n)*math.sin(ph),p[1]+r[1]*math.cos(ph),p[2]+r[2]*math.sin(i*TAU/n)*math.sin(ph)) for i in range(n)])
  for i in range(n):
   k=(i+1)%n; paint=shade if shade is not None and i%3==0 else h
   self.tri((p[0],p[1]+r[1],p[2]),rings[0][k],rings[0][i],paint)
   for row in range(bands-1):self.quad(rings[row][i],rings[row][k],rings[row+1][k],rings[row+1][i],paint)
   self.tri(rings[-1][i],rings[-1][k],(p[0],p[1]-r[1],p[2]),paint)
 def stalk(self,a,b,w,h):
  u=unit(sub(b,a));v=unit(cross(u,(0,0,1) if abs(u[2])<.88 else (0,1,0)));q=cross(u,v)
  rings=[]
  for pos,r in [(a,w),(b,w*.53)]:
   rings.append([tuple(pos[k]+r*(v[k]*math.cos(TAU*j/3)+q[k]*math.sin(TAU*j/3)) for k in range(3)) for j in range(3)])
  for j in range(3):l=(j+1)%3;self.quad(rings[0][j],rings[0][l],rings[1][l],rings[1][j],h)
 def wing(self,s,pts,outer,inner,ratio=.73,dots=(),vein=None):
  pts=[(x*s,y,z) for x,y,z in pts]
  cx=sum(t[0] for t in pts)/len(pts);cz=sum(t[2] for t in pts)/len(pts)
  center=(cx,.005,cz)
  border=[mix(center,t,ratio) for t in pts]
  for i in range(len(pts)):
   j=(i+1)%len(pts)
   self.quad(pts[i],pts[j],border[j],border[i],outer);self.tri(center,border[i],border[j],inner[i%len(inner)])
  if vein:
   a,b,h=vein;x,y,z=a;X,Y,Z=b
   self.tri((x*s,y,z),((X-.007)*s,Y,Z),(X*s,Y,Z+.008),h)
  for x,z,r,tint in dots:
   x*=s;q=(x,.013,z)
   for j in range(5):
    a=j*TAU/5;b=(j+1)*TAU/5
    self.tri(q,(x+r*math.cos(a),.013,z+r*math.sin(a)),(x+r*math.cos(b),.013,z+r*math.sin(b)),tint)

def bill(b,p,r,l,colors):
 x,y,z=p;w,h=r
 a=(x-w,y,z);c=(x+w,y,z);t=(x,y+h,z);d=(x,y-h*.62,z);tip=(x,y-h*.18,z+l)
 b.tri(a,t,tip,colors[0]);b.tri(t,c,tip,colors[0]);b.tri(c,d,tip,colors[1]);b.tri(d,a,tip,colors[1]);b.quad(a,d,c,t,colors[1])
def feather(m,p,e,half,col,lift=.008,roundTip=False):
 dv=unit(sub(e,p));nv=(-dv[2],0,dv[0]);k=mix(p,e,.61)
 a=tuple(k[j]+nv[j]*half for j in range(3));b=tuple(k[j]-nv[j]*half for j in range(3))
 q=(k[0], k[1]+lift,k[2])
 m.tri(p,a,q,col[0])
 if roundTip:
  c0=mix(k,e,.94); x=tuple(c0[j]+nv[j]*half*.32 for j in range(3)); y=tuple(c0[j]-nv[j]*half*.32 for j in range(3))
  m.tri(a,x,q,col[1]);m.tri(x,e,q,col[1]);m.tri(e,y,q,col[0]);m.tri(y,b,q,col[0])
 else:m.tri(a,e,q,col[1]);m.tri(e,b,q,col[0])
 m.tri(b,p,q,col[1])

# x fraction, leading-edge z, trailing z, camber at each wing station.
profiles=[
 [(0,.09,-.12,0),(.23,.12,-.16,.025),(.47,.089,-.17,.045),(.72,.05,-.14,.052),(.90,-.011,-.09,.043),(1,-.056,-.059,.032)],
 [(0,.088,-.081,0),(.23,.106,-.128,.010),(.51,.087,-.128,.022),(.74,.038,-.105,.025),(.91,-.015,-.086,.016),(1,-.061,-.063,.009)],
 [(0,.17,-.15,0),(.22,.211,-.27,.045),(.44,.185,-.31,.071),(.66,.131,-.31,.084),(.86,.056,-.25,.060),(1,-.075,-.176,.043)],
 [(0,.126,-.096,0),(.20,.178,-.205,.036),(.46,.17,-.247,.053),(.69,.117,-.225,.066),(.87,.056,-.179,.051),(1,-.031,-.081,.027)],
 [(0,.10,-.12,0),(.24,.13,-.15,.023),(.51,.088,-.179,.040),(.72,.015,-.224,.035),(.91,-.154,-.252,.009),(1,-.271,-.274,-.025)],
]
palettes=[
 [0xfff4df,0xdce7f7,0xaebddb,0xfaf4e8],
 [0x17a5d0,0x337bce,0x245ab7,0x244d8e],
 [0xbbc9dc,0x94aace,0x4e628b,0x5e7496],
 [0xad6444,0xc58a5e,0xe7c39a,0x6d4238],
 [0x4c5063,0x383c51,0x292f43,0x343949],
]
wingLength=[.308,.316,.788,.682,.365]
pivotX=[.072,.054,.081,.081,.067]
wingY=[.021,.027,.024,.036,.018]
flaps=[(.44,.91),(.34,.90),(1.2,.69),(.94,.83),(.49,.49)]
def bird(i):
 b,l,r,tail=Mesh(),Mesh(),Mesh(),Mesh()
 dark=0x202133
 def eye(x,y,z,radius):
  for s in [-1,1]:
   b.ball((s*x,y,z),(radius*.74,radius,radius),dark,7,2)
   b.ball((s*(x+radius*.39),y+radius*.30,z+radius*.42),(radius*.20,)*3,0xfff8d7,5,1)
 if i==0:
  b.ball((0,-.033,-.019),(.112,.104,.175),0xd9e5f2,9,3,0xb2c7df)
  b.ball((0,-.017,.052),(.091,.066,.121),0xffedd9,8,2)
  b.ball((0,.038,.123),(.074,.073,.078),0xfaf3e4,9,3,0xd6e0f3);bill(b,(0,.02,.18),(.028,.022),.052,(0x45495a,0x303647))
  eye(.056,.060,.154,.017)
  for s in [-1,1]:
   b.stalk((s*.062,.084,.125),(s*.057,.086,.170),.0095,0xd44d47)
   b.stalk((s*.064,.055,.115),(s*.062,.045,.145),.009,0x404c62)
   b.stalk((s*.049,-.084,-.015),(s*.061,-.112,-.056),.014,0x6c7483)
 elif i==1:
  b.ball((0,-.022,-.018),(.076,.071,.134),0xba582c,9,3,0xe07937)
  b.ball((0,.018,-.027),(.077,.050,.124),0x158ead,9,2,0x2468b4)
  b.ball((0,.042,.089),(.065,.059,.075),0x1779c3,9,3,0x22abcc)
  b.ball((0,-.002,.101),(.049,.031,.048),0xffe2b2,8,2)
  bill(b,(0,.035,.144),(.023,.016),.136,(0x2a4359,0x182f46));eye(.050,.065,.116,.016)
  for s in [-1,1]:b.stalk((s*.029,-.071,-.020),(s*.034,-.079,-.046),.008,0xc06443)
 elif i==2:
  b.ball((0,-.025,-.040),(.105,.089,.232),0x90a6c7,9,3,0xaabed3)
  # Coherent curved neck loft, rather than disconnected spheres.
  neck=[(0,-.021,.126,.069),(0,.023,.215,.063),(0,.095,.284,.055),(0,.158,.268,.049),(0,.221,.239,.040),(0,.262,.281,.035),(0,.261,.344,.028)]
  rings=[[(x+r*math.cos(a*TAU/8),y+r*.80*math.sin(a*TAU/8),z) for a in range(8)]for x,y,z,r in neck]
  for x in range(len(rings)-1):
   for a in range(8):j=(a+1)%8;b.quad(rings[x][a],rings[x][j],rings[x+1][j],rings[x+1][a],0xcdd9dc if a%3==0 else 0xf3e7ce)
  b.ball((0,.264,.329),(.041,.041,.070),0xece3d3,8,2,0x617bab);bill(b,(0,.252,.380),(.020,.015),.204,(0xdab358,0x946939));eye(.035,.278,.353,.0117)
  for s in [-1,1]:
   b.stalk((s*.058,-.058,-.078),(s*.074,-.087,-.405),.014,0x3b4358)
   b.stalk((s*.074,-.087,-.405),(s*.081,-.096,-.570),.009,0x465270)
   b.stalk((s*.081,-.096,-.552),(s*.098,-.100,-.619),.004,0x242a3a)
   feather(b,(s*.027,.277,.315),(s*.044,.247,.183),.016,(0x526785,0x354c71))
 elif i==3:
  b.ball((0,-.023,-.025),(.114,.114,.175),0x7d4b3b,9,3,0xad6c47)
  b.ball((0,-.067,.030),(.100,.080,.140),0xc8915d,9,2,0xdcb884)
  b.ball((0,.086,.072),(.126,.110,.102),0xa66346,10,3,0x844638)
  for s in [-1,1]:
   b.ball((s*.047,.085,.146),(.067,.081,.043),0xf3dcb5,9,2,0xe8bc8d)
   b.stalk((s*.055,-.096,-.008),(s*.067,-.122,-.055),.013,0x624533)
  bill(b,(0,.044,.170),(.020,.017),.047,(0x362e35,0x292730));eye(.057,.096,.178,.024)
 else:
  b.ball((0,-.008,-.043),(.058,.051,.152),0x3b414f,8,3,0x485167)
  b.ball((0,.016,.068),(.055,.050,.065),0x515468,8,2,0x3b4358)
  b.ball((0,-.026,.074),(.040,.030,.055),0xf2d8ae,8,2,0xc0ad99)
  bill(b,(0,.007,.111),(.023,.009),.057,(0x303442,0x212738));eye(.043,.034,.093,.009)
 for s,m in [(-1,l),(1,r)]:
  p=[]
  for u,front,back,y in profiles[i]:
   # Shape loft all the way through the elbow with top camber.
   p.append([(s*u*wingLength[i],y+(math.sin(k*math.pi)*(.028 if i in [2,3] else .018)),front+(back-front)*k) for k in [0,.24,.56,1]])
  for j in range(len(p)-1):
   for k in range(3):
    col=palettes[i][k]
    if i==3 and ((k==1 and j in [1,4]) or k==0 and j==2):col=0xdabb92
    m.quad(p[j][k],p[j+1][k],p[j+1][k+1],p[j][k+1],col)
  if i!=4:
   lengths=[.055,.087,.115,.119,.045];n=8 if i in [2,3] else 7
   for f in range(n):
    u=.26+f*.68/n
    for j in range(len(profiles[i])-1):
     aa,bb=profiles[i][j],profiles[i][j+1]
     if aa[0]<=u<=bb[0]:break
    pp=mix(aa,bb,(u-aa[0])/(bb[0]-aa[0]))
    repeat=(.80+.20*math.sin(f*.43+.5))*lengths[i]
    r0=(s*u*wingLength[i],pp[3]+.009,pp[2]+.052)
    tip=(s*min(1.012,u+.102)*wingLength[i],pp[3]-.026,pp[2]-repeat)
    feather(m,r0,tip,max(.016,wingLength[i]*.111),[palettes[i][2 if i in [1,2,3] else 3],palettes[i][3 if i in [1,2,3] else 1]],.004,True)
 tailLen=[.110,.156,.214,.207,.221][i];tailWidth=[.064,.051,.078,.081,.086][i]
 for j in range(7 if i==3 else 5):
  n=7 if i==3 else 5;k=j/(n-1)*2-1
  tiplen=tailLen*(.47+.53*abs(k)**1.8) if i==4 else tailLen*(.83+.17*(1-abs(k)))
  feather(tail,(k*tailWidth*.22,0,.031),(k*tailWidth,-.030,-tiplen),tailWidth*.28,[palettes[i][1],palettes[i][3]],.009)
 return b,l,r,tail

def write(name,i):
 meshes=bird(i);data=bytearray()
 materials=[{'name':'Bird plumage','doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[1]*4,'metallicFactor':.02,'roughnessFactor':.69}}]

 doc={'asset':{'version':'2.0','generator':'Sproto procedural creature asset workshop'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':name,'children':[]}], 'materials':materials,'meshes':[],'bufferViews':[],'accessors':[],'animations':[]}
 def buffer(arr,kind):
  width={'VEC3':3,'VEC4':4,'SCALAR':1}[kind];arr=[(x,) for x in arr] if width==1 else arr
  offset=len(data);data.extend(struct.pack('<'+'f'*(len(arr)*width),*(x for v in arr for x in v)))
  doc['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(data)-offset})
  doc['accessors'].append({'bufferView':len(doc['bufferViews'])-1,'componentType':5126,'count':len(arr),'type':kind,'min':[min(v[j] for v in arr) for j in range(width)],'max':[max(v[j] for v in arr) for j in range(width)]})
  return len(doc['accessors'])-1
 for j,(m,label) in enumerate(zip(meshes,['Body','Wing_L','Wing_R','Tail'])):
  if not m.p:continue
  attrs={k:buffer(a,'VEC3') for k,a in [('POSITION',m.p),('NORMAL',m.n),('COLOR_0',m.c)]}
  doc['meshes'].append({'name':label,'primitives':[{'attributes':attrs,'material':0}]})
  node={'name':label,'mesh':len(doc['meshes'])-1}
  if j in [1,2]:node['translation']=[(-1 if j==1 else 1)*pivotX[i],wingY[i],0]
  if j==3:node['translation']=[0,-.006,[-.132,-.108,-.196,-.139,-.142][i]]
  doc['nodes'][0]['children'].append(len(doc['nodes']));doc['nodes'].append(node)
 duration,amp=flaps[i]
 t=buffer([0,duration*.25,duration*.50,duration*.75,duration],'SCALAR')
 samples=[];channels=[]
 for s in [-1,1]:
  angles=[-.065,amp,amp*.08,-amp*.57,-.065]
  out=buffer([(0,0,math.sin(x*s*.5),math.cos(x*s*.5)) for x in angles],'VEC4')
  channels.append({'sampler':len(samples),'target':{'node':2 if s==-1 else 3,'path':'rotation'}})
  samples.append({'input':t,'output':out,'interpolation':'LINEAR'})
 out=buffer([(math.sin(x/2),0,0,math.cos(x/2)) for x in [0,-.09,-.035,.095,0]],'VEC4')
 channels.append({'sampler':len(samples),'target':{'node':4,'path':'rotation'}})
 samples.append({'input':t,'output':out,'interpolation':'LINEAR'})
 doc['animations']=[{'name':'Flutter','samplers':samples,'channels':channels}]
 doc['buffers']=[{'byteLength':len(data)}]
 js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*((-len(js))%4)
 out=struct.pack('<4sII',b'glTF',2,28+len(js)+len(data))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data
 (P/(name+'.glb')).write_bytes(out)
 vertices=[p for m in meshes for p in m.p];tris=len(vertices)//3
 return {'filename':name+'.glb','triangles':tris,'approxSpan':round((wingLength[i]+pivotX[i])*2,3),'duration':duration,'bytes':len(out),'collision':'decorative; no colliders or queries'}
names=['frostspine-ptarmigan','willowrun-kingfisher','veilfalls-heron','thornwood-owl','bellmere-swift']
if __name__=='__main__':
 out=[write(name,i) for i,name in enumerate(names)]
 (P/'asset-report.json').write_text(json.dumps(out,indent=2));print(json.dumps(out,indent=2))
