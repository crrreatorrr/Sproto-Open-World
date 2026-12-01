import math, json, struct, sys
from pathlib import Path
P=Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent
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

def bug(i):
 b=Mesh(); L=Mesh();R=Mesh();glow=Mesh()
 if i==0:
  c=0x344052;b.ball((0,.007,-.024),(.031,.024,.054),c,6,2,0x495468);b.ball((0,.01,.025),(.036,.028,.034),c);b.ball((0,.009,.062),(.026,.027,.022),0x424a5c,6,1)
  for s,w in [(-1,L),(1,R)]:
   w.wing(s,[(0,0,.011),(.039,.004,.086),(.106,.004,.142),(.177,0,.153),(.196,-.005,.112),(.169,-.006,.045),(.108,0,-.007),(.036,0,-.017)],0x8d341d,[0xf49a25,0xffb547,0xe4862a],.76,[(.153,.118,.012,0xffdfa0),(.165,.089,.006,0xffefc6)])
   w.wing(s,[(0,0,-.013),(.076,0,-.016),(.144,-.002,-.044),(.157,-.001,-.077),(.124,.004,-.102),(.070,.009,-.091),(.027,.013,-.06)],0xad492c,[0xffa42c,0xfb8527],.69)
   a=(.013*s,.024,.075);e=(.045*s,.044,.12);b.stalk(a,e,.0033,c);b.ball(e,(.006,.006,.009),c,4,1)
 elif i==1:
  c=0x226696;b.ball((0,0,.035),(.034,.024,.043),c,7,2,0x3676b5);b.ball((0,.001,.079),(.029,.025,.028),0x295a89,6,1)
  for j in range(6):
   r=.024-j*.0027;b.ball((0,.001-j*.0004,-.018-j*.026),(r,r*.75,.019),0x305594 if j%2==0 else 0x317fa3,5,1)
  for s,w in [(-1,L),(1,R)]:
   for z,slant in [(.024,.038),(-.012,-.042)]:
    w.wing(s,[(0,0,z+.004),(.060,.002,z+.020),(.166,.005,z+.031+slant*.4),(.218,.002,z+.013+slant),(.223,0,z-.009+slant),(.184,-.003,z-.026+slant),(.067,0,z-.019)],0x75d3cf,[0xb9efdc,0x99e1df,0xa8e5e5],.86,vein=((.015,.01,z),(.202,.01,z+slant),0x439f9d))
   b.ball((s*.022,.011,.088),(.019,.019,.024),0x28a8a5,5,1,0x51c7b8)
 elif i==2:
  c=0x35413f;b.ball((0,0,-.023),(.034,.026,.060),c,7,2,0x48554e);b.ball((0,0,.036),(.035,.026,.049),0x403f41,6,2);b.ball((0,.006,.074),(.026,.023,.021),0x393740,6,1)
  glow.ball((0,-.002,-.074),(.025,.021,.025),0xffbb37,8,2,0xffe88a)
  b.stalk((0,.022,-.063),(0,.009,-.097),.0021,0x796230)
  for s,w in [(-1,L),(1,R)]:
   w.wing(s,[(0,-.003,.024),(.066,0,.007),(.126,.005,-.022),(.124,.005,-.052),(.097,0,-.074),(.029,0,-.053)],0xc9b478,[0xffe5a9,0xefd09a],.84)
   # Shelled wing covers overlap only their root and lift with the flight wings.
   w.wing(s,[(.001,.014,.025),(.026,.029,.038),(.072,.026,.019),(.092,.014,-.006),(.079,.010,-.039),(.037,.012,-.035)],0x526943,[0x86a851,0x749946],.83)
   b.stalk((s*.013,.024,.084),(s*.032,.035,.101),.0031,c)
 else:
  c=0xffe7bd;b.ball((0,.003,-.030),(.034,.024,.055),c,6,2,0xcbb9a9);b.ball((0,.012,.024),(.041,.032,.030),0xf8deb5);b.ball((0,.008,.057),(.027,.027,.024),0xfdebcf,6,1)
  for s,w in [(-1,L),(1,R)]:
   w.wing(s,[(0,0,.017),(.047,.002,.058),(.112,.004,.075),(.164,.001,.062),(.198,-.006,.038),(.173,-.009,.006),(.140,-.006,-.019),(.081,-.001,-.022),(.024,0,-.007)],0x607cae,[0xbcdbf3,0x9ec4e8,0xd4e5f6],.80)
   w.wing(s,[(0,0,-.013),(.063,.001,-.025),(.124,.002,-.040),(.140,.001,-.071),(.114,.008,-.093),(.076,.009,-.095),(.037,.006,-.065)],0x7290be,[0xd1e4f5,0xacd0ec],.76)
   aa=(s*.011,.025,.072);ee=(s*.043,.046,.112);b.stalk(aa,ee,.0045,c)
   for j in range(3):
    t=mix(aa,ee,.43+j*.24)
    b.tri(t,(t[0]+s*.008,t[1]+.005,t[2]+.018),(t[0]+s*.014,t[1]+.006,t[2]+.006),0xffe9bf)
 for s in [-1,1]:
  for z in [.028,.001]:b.stalk((s*.021,-.009,z),(s*.044,-.031,z-.023),.0037,0x3f4752 if i!=3 else 0xc2aa92)
  if i!=1:
   b.ball((s*.018,.021,.069),(.009,.011,.011),0x252d42,4,1)
   b.ball((s*.020,.027,.076),(.003,.004,.003),0xfff1cd,4,1)
 return b,L,R,glow

def write(name,i):
 meshes=bug(i);data=bytearray()
 materials=[{'name':'Insect pigmented shell','doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[1]*4,'metallicFactor':.02,'roughnessFactor':.69}}]
 if i==2:materials.append({'name':'Amber lantern','doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[1]*4,'metallicFactor':0,'roughnessFactor':.61},'emissiveFactor':[.93,.46,.08],'extensions':{'KHR_materials_emissive_strength':{'emissiveStrength':1.0}}})
 doc={'asset':{'version':'2.0','generator':'Sproto procedural creature asset workshop'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':name,'children':[]}], 'materials':materials,'meshes':[],'bufferViews':[],'accessors':[],'animations':[]}
 def buffer(arr,kind):
  width={'VEC3':3,'VEC4':4,'SCALAR':1}[kind];arr=[(x,) for x in arr] if width==1 else arr
  offset=len(data);data.extend(struct.pack('<'+'f'*(len(arr)*width),*(x for v in arr for x in v)))
  doc['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(data)-offset})
  doc['accessors'].append({'bufferView':len(doc['bufferViews'])-1,'componentType':5126,'count':len(arr),'type':kind,'min':[min(v[j] for v in arr) for j in range(width)],'max':[max(v[j] for v in arr) for j in range(width)]})
  return len(doc['accessors'])-1
 if i==2:doc['extensionsUsed']=['KHR_materials_emissive_strength']
 for j,(m,label) in enumerate(zip(meshes,['Body','Wing_L','Wing_R','Lantern'])):
  if not m.p:continue
  attrs={k:buffer(a,'VEC3') for k,a in [('POSITION',m.p),('NORMAL',m.n),('COLOR_0',m.c)]}
  doc['meshes'].append({'name':label,'primitives':[{'attributes':attrs,'material':int(j==3)}]})
  node={'name':label,'mesh':len(doc['meshes'])-1}
  if j in [1,2]:node['translation']=[(-1 if j==1 else 1)*(.020 if i!=1 else .022),.006,.014]
  doc['nodes'][0]['children'].append(len(doc['nodes']));doc['nodes'].append(node)
 duration=[.52,.21,.30,.66][i];amp=[.83,.39,.66,.92][i]
 t=buffer([0,duration*.25,duration*.50,duration*.75,duration],'SCALAR')
 samples=[];channels=[]
 for s in [-1,1]:
  angles=[-.08,amp,-amp*.63,amp*.71,-.08]
  out=buffer([(0,0,math.sin(x*s*.5),math.cos(x*s*.5)) for x in angles],'VEC4')
  channels.append({'sampler':len(samples),'target':{'node':2 if s==-1 else 3,'path':'rotation'}})
  samples.append({'input':t,'output':out,'interpolation':'LINEAR'})
 doc['animations']=[{'name':'Flutter','samplers':samples,'channels':channels}]
 doc['buffers']=[{'byteLength':len(data)}]
 js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*((-len(js))%4)
 out=struct.pack('<4sII',b'glTF',2,28+len(js)+len(data))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data
 (P/(name+'.glb')).write_bytes(out)
 vertices=[p for m in meshes for p in m.p];tris=len(vertices)//3
 return {'filename':name+'.glb','triangles':tris,'approxSpan':round(max(p[0] for p in vertices)-min(p[0] for p in vertices)+.044,3),'duration':duration,'bytes':len(out),'collision':'decorative; no colliders or queries'}
names=['orchard-butterfly','veilfall-dragonfly','rootdeep-firefly','frostspine-moth']
if __name__=='__main__':
 out=[write(name,i) for i,name in enumerate(names)]
 (P/'asset-report.json').write_text(json.dumps(out,indent=2));print(json.dumps(out,indent=2))
