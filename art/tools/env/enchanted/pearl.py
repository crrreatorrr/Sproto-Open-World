"""Pearl Tide, Bellmere market. Front is Blender -Y. Metres before prop scale.
The production LOD, the distant fountain and the high-resolution sculpt share profiles.
"""
from math import pi, tau, sin, cos, sqrt
from mathutils import Vector as V
from enchanted.springs import Spring

IVORY, BISQUE, RIM, SHADE = 'fff2d6', 'ebc999', 'fff9ee', 'bc9272'
GOLD, HONEY, EDGE, COPPER, PALE = 'd77710','ee9820','ffbf43','93450a','ffea96'
BLUE, SKY, INK = '154592', '5494c6', '122e71'
PEARL = ['e39af7','8bcbfc','fff2cc','fffafe','f5c4d5','90ccdf','9785b9']
SEA = .714


def point(a,r,z):
    return V((r*sin(a),-r*cos(a),z))


def curve(knots, samples):
    """Interpolate position and transverse radii together on each swept ornament."""
    for i in range(len(knots)-1):
        a,b,c,d=knots[max(0,i-1)],knots[i],knots[i+1],knots[min(len(knots)-1,i+2)]
        for j in range(samples):
            t=j/samples
            yield tuple(b0+.5*t*((c0-a0)+t*((2*a0-5*b0+4*c0-d0)+t*(-a0+3*b0-3*c0+d0)))
                        for a0,b0,c0,d0 in zip(a,b,c,d))
    yield knots[-1]


class Pearl(Spring):
    studio = False

    def finish_porcelain(self,mesh):
        # Continuous brushwork across scroll seams, kept within the limewash
        # swatch. Preserve hard silhouette edges but soften lathed profiles.
        uv = mesh.uv_layers.active.data
        groups = {}
        for f in mesh.polygons:
            for i in f.loop_indices:
                x,y,z = mesh.vertices[mesh.loops[i].vertex_index].co
                if f.material_index == 0 and z > .82:
                    uv[i].uv = (.75+.227*sin(x*1.17+y*.56),.75+.215*sin(z*1.35-y*.72))
                groups.setdefault((x,y,z),[]).append((i,f.normal.copy()))
        if self.studio:
            return
        normals = [None]*len(mesh.loops)
        for group in groups.values():
            for i,n in group:
                normals[i] = sum((v for _,v in group if v.dot(n)>.705),V()).normalized()
        mesh.normals_split_custom_set(normals)

    def res(self, far, game, sculpt):
        return far if self.far else sculpt if self.studio else game

    def face(self, pts, c):
        # Gilt, iridescent nacre and the moving water use the shared spring shader.
        if not self.far:
            if c in (GOLD,HONEY,EDGE,COPPER,PALE):
                self.flow[len(self.faces)]=[(.791,.5)]*len(pts)
            elif c in PEARL:
                self.flow[len(self.faces)]=[(.771,.12+.115*PEARL.index(c))]*len(pts)
        super().face(pts,c)

    def sweep(self, knots, colors, n=8, sub=1, tilt=0):
        """An elliptical loft in the xz plane. Each tuple is x,y,z,radius,depth."""
        pts=list(curve(knots,sub))
        for j,(x,y,z,w,h) in enumerate(pts):
            lo=pts[max(0,j-1)]
            hi=pts[min(len(pts)-1,j+1)]
            delta=V((hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])).normalized()
            u=V((delta.z,0,-delta.x)).normalized()
            v=delta.cross(u)
            row=[V((x,y,z))+u*(max(.003,w)*cos(i*tau/n+tilt))+v*(max(.003,h)*sin(i*tau/n+tilt)) for i in range(n)]
            if not j:
                self.face(row[::-1],colors[0])
            else:
                for i in range(n):
                    self.face([last[i-1],last[i],row[i],row[i-1]],colors[int(((i-.5)%n)*len(colors)/n)])
            last=row
        self.face(last,colors[0])

    def sphere(self,x,y,z,r,pearl=False):
        n=self.res(8,14,52) if pearl else self.res(4,5,12)
        steps=self.res(5,8,26) if pearl else self.res(3,4,7)
        center=V((x,y,z))
        for j in range(steps+1):
            a=pi*(j/steps-.5)
            row=[center+point(tau*i/n,max(.001,r*cos(a)),r*sin(a)) for i in range(n)]
            if j:
                for i in range(n):
                    k=round((j-.5)/steps*6)
                    if pearl:
                        k=min(6,max(0,k+round(.75*sin(i*tau/n*2+3*a))))
                    self.face([last[i-1],last[i],row[i],row[i-1]],PEARL[6-k] if pearl else '3c2016')
            last=row

    def base(self):
        n=self.res(24,40,112)
        rows=[(3.49,-.07,SHADE),(3.49,.146,BISQUE),(3.46,.186,IVORY),
              (3.345,.186,BISQUE),(3.34,.222,HONEY),(3.34,.652,BLUE),
              (3.37,.685,GOLD),(3.39,.773,BISQUE),(3.367,.815,IVORY),
              (3.097,.815,RIM),(3.075,.767,BISQUE),(3.075,.64,SHADE)]
        if self.far: rows=[rows[k] for k in (0,1,4,5,8,10,11)]
        for j,(r,z,c) in enumerate(rows):
            row=[point(tau*i/n,r,z) for i in range(n)]
            if j: self.skin(last,row,c)
            else: self.face(row[::-1],SHADE)
            last=row
        self.pool_at(0,0,3.095,SEA,n)
        for j in range(4):
            self.frame(angle=pi*j/2)
            if not self.far:
                self.disk(0,-3.448,.471,.44,.156,GOLD,16)
                self.disk(0,-3.466,.471,.389,.04,INK,16)
            self.star(0,-3.474,.471,.352,EDGE)
            if self.far:continue
            for sign in (-1,1):
                def scroll(knots,color):
                    row=[]
                    for x,z,w in curve(knots, self.res(1,1,4)):
                        a=sign*x/3.35
                        row.append((point(a,3.368,z-w),point(a,3.398,z+w)))
                    for a,b in zip(row,row[1:]):
                        self.face([a[0],b[0],b[1],a[1]][::sign],color)
                    if self.studio:
                        line=[]
                        for x,z,w in curve(knots,5):
                            q=point(sign*x/3.35,3.406,z)
                            line.append((*q,w,w*.71))
                        self.sweep(line,[GOLD,HONEY,PALE,EDGE,HONEY,GOLD],8)
                scroll([(.39,.24,.025),(.57,.37,.042),(.78,.48,.052),(1.0,.49,.046),
                        (1.22,.4,.033),(1.43,.374,.017),(1.52,.51,.006)],EDGE)
                scroll([(.53,.3,.007),(.81,.415,.022),(.986,.363,.042),(.96,.295,.038),(.864,.319,.003)],HONEY)
                scroll([(1.05,.455,.006),(1.18,.545,.035),(1.26,.585,.022),(1.28,.53,.002)],HONEY)
            for side in (-1,1):
                self.frame(angle=pi*j/2+.53*side)
                self.sweep([(-.03,-3.366,.08,.095,.09),(.08,-3.4,.159,.124,.116),
                            (0,-3.39,.43,.106,.114),(-.064,-3.393,.717,.13,.13),
                            (.014,-3.28,.827,.106,.103)], [EDGE,IVORY,IVORY,HONEY,BISQUE,IVORY],6,self.res(1,1,3))
                if self.studio:
                    for sign in (-1,1):
                        edge=[(x+sign*d,y-.092,z,.029,.032) for x,y,z,d in [
                            (-.058,-3.462,.197,.052),(.028,-3.478,.116,.069),
                            (.116,-3.454,.207,.081),(.031,-3.421,.411,.092),
                            (-.069,-3.428,.71,.104),(.014,-3.297,.829,.087)]]
                        self.sweep(edge,[GOLD,EDGE,HONEY],8,4)
        if not self.far:
            for j in range(n):
                self.frame(angle=tau*j/n)
                for z,r,d in [(.815,3.363,.264),(.186,3.456,.11)]:
                    self.face([(-.008,-r,z+.002),(.008,-r,z+.002),(.008,-r+d,z+.002),(-.008,-r+d,z+.002)],SHADE)
        self.frame()

    def pool_at(self,x,y,r,z,n):
        pts=[V((x,y,z))+point(i*tau/n,r,0) for i in range(n)]
        self.wet(pts,'1ca4ac',[(.243+.004*(q.x-x)/r,.5+.5*(q.y-y)/r) for q in pts])

    def shell(self,x,y,z,r,flutes):
        n=flutes*self.res(1,4,8)
        def rim(a):
            return .5+.5*cos(flutes*a)
        rows=[(.2,-.36,0,HONEY),(.384,-.34,.024,BISQUE),
              (.67,-.249,.046,IVORY),(.88,-.092,.071,IVORY),
              (.978,-.009,.08,BISQUE),(1,.016,.086,HONEY),
              (.984,.039,.085,EDGE),(.945,.045,.081,RIM),(.886,-.047,.064,IVORY),
              (.862,-.101,0,BISQUE)]
        if self.far: rows=[rows[k] for k in (0,2,5,8)]
        for j,(size,h,ridge,c) in enumerate(rows):
            row=[]
            for i in range(n):
                a=tau*i/n
                t=rim(a)
                row.append(V((x,y,z))+point(a,r*(size+ridge*(t-.5)*1.04),r*(h+ridge*t)*(1.24 if h<0 else 1.07)))
            if not j:self.face(row[::-1],SHADE)
            else:
                for i in range(n):
                    c2=c
                    if j in (2,3,4) and not self.far and i%(n//flutes)==1: c2='ead1b5'
                    self.face([last[i-1],last[i],row[i],row[i-1]],c2)
            last=row
        self.pool_at(x,y,r*.928,z+.024*r,self.res(16,32,64))


    def porcelain(self):
        # Continuous folded porcelain scroll. The lower turn carries the large
        # shell. Its return carries the small one. The wave curls over the pearl.
        spine=[
            (.16,.45,.64,.64,.56),(.16,.48,1.05,.54,.53),
            (-.3,.53,1.47,.64,.54),(-1.14,.5,1.92,.52,.46),
            (-1.65,.39,2.49,.47,.41),(-1.73,.34,3.04,.47,.39),
            (-1.43,.34,3.58,.54,.45),(-.84,.32,3.99,.47,.47),
            (.1,.34,4.26,.42,.48),(.79,.34,4.72,.399,.45),
            (1.07,.36,5.23,.404,.41),(.97,.36,5.71,.385,.425),
            (.43,.36,6.12,.394,.43),(-.26,.36,6.42,.414,.39),
            (-.49,.34,6.93,.461,.35),(-.26,.26,7.41,.376,.32),
            (.23,.18,7.68,.263,.28),(.66,.1,7.62,.19,.207),
            (.81,.075,7.43,.122,.131),(.74,.068,7.283,.039,.05)]
        palette=[HONEY,IVORY,'fff7ed','ebf1ed',SKY,IVORY,RIM,BISQUE,GOLD,IVORY,
                 'fffbec','e2efec','8bb6ce',IVORY,'fff5de',BISQUE]
        self.sweep(spine,palette,self.res(8,16,48),self.res(1,2,6))
        # Gilt cradle round the lowest leaping figure's tail.
        self.sweep([(-2.23,-.68,.68,.27,.226),(-2.22,-.68,.771,.23,.192),
                    (-2.235,-.68,.825,.169,.142),(-2.25,-.68,.938,.079,.129)],
                   [HONEY,IVORY,GOLD,HONEY],self.res(4,8,16),self.res(1,1,3))
        # Carved console supporting the outer dolphin and the shallow upper conch.
        self.sweep([(1.14,0,.69,.26,.22),(1.60,.02,1.18,.245,.25),
                    (1.796,-.02,1.91,.17,.16),(2,-.1,2.36,.187,.213),
                    (2.126,-.18,2.606,.216,.204),(2.003,-.199,2.794,.151,.128)],
                   [HONEY,IVORY,IVORY,HONEY,BISQUE,IVORY],self.res(5,8,16),self.res(1,1,3))
        self.sweep([(-.1,.27,4.121,.31,.305),(-.32,.197,4.422,.196,.227),
                    (-.404,-.035,4.735,.21,.25),(-.405,-.04,4.825,.375,.34)],
                   [GOLD,BISQUE,RIM,IVORY],self.res(5,8,16),self.res(1,1,3))
        if not self.far:
            # Gilded lip curling up both sides of the S.
            rows=list(curve(spine,self.res(1,2,6)))
            for f in (-1,1):
                for side in (-1,1):
                    rails=[[],[]]
                    for i,(x,y,z,r,h) in enumerate(rows):
                        a,b=rows[max(i-1,0)],rows[min(len(rows)-1,i+1)]
                        norm=V((b[2]-a[2],0,a[0]-b[0])).normalized()*side
                        ctr=V((x,y,z))
                        pair=[ctr+norm*(r*w)+V((0,h*d*f,0)) for w,d in ((.966,.382),(.739,.785))]
                        if i:
                            self.face([prev[0],pair[0],pair[1],prev[1]][::side*f],HONEY if side==1 else GOLD)
                        prev=pair
                        if self.studio:
                            for k,q in enumerate(pair):
                                d=min(.032,r*.124)*(1 if k==0 else .68)
                                rails[k].append((*q,d,d))
                    if self.studio:
                        for rail in rails:
                            self.sweep(rail,[EDGE,HONEY,EDGE,PALE,GOLD],8)
            # Underglaze cobalt sprigs and raised gilt rolls on both faces.
            def tendril(points,paint):
                self.sweep([(x,y,z,w,w) for x,y,z,w in points],paint,
                           self.res(3,3,10),self.res(1,1,3))
            for s in (-1,1):
                def flourish(x,y,z,r,rot,flip=1):
                    path=[]
                    for j in range(self.res(5,8,16)):
                        t=j/self.res(4,7,15)
                        a=t*5.88+rot
                        d=r*(1-.81*t)
                        path.append((x+d*cos(a),y+s*(.025*sin(a)-.085*(1-t)**4),z+d*flip*sin(a),r*(.285-.205*t)))
                    tendril(path,[HONEY,EDGE,IVORY,GOLD,COPPER])
                for x,y,z,r,a,b in [
                        (-.425,.43,1.088,.375,1.25,1),(1.198,.05,1.098,.522,-.08,1),
                        (1.45,.02,1.485,.326,.18,1),(-1.976,.35,3.39,.265,-.43,1),
                        (.085,.341,5.96,.34,1.38,1),(1.299,.31,5.87,.257,-1.64,1),
                        (-.435,.295,6.271,.29,1.54,1),(-.515,.23,7.634,.272,-1.85,1),
                        (.715,.13,7.978,.187,-1.56,1),
                        (.676,.051,7.493,.194,2.81,-1),(-1.424,.29,2.069,.302,1.23,1)]:
                    depth = .335 if z>7 else .435 if z>1.7 else .41
                    if x>1 and z<2:
                        depth=.29
                    flourish(x,y+s*depth,z,r,a,b)
                if self.studio:
                    # Pierced acanthus terminals wrap the brackets at the flukes.
                    for x,y,z,r,a,b in [
                            (-1.50,-.01,4.332,.284,1.31,1),(2.01,-.2,2.561,.26,1.3,-1),
                            (-2.23,-.68,.819,.158,1.64,-1),(.64,.31,4.245,.243,2.65,1),
                            (-1.64,.35,2.343,.268,2.11,-1),(-.176,.31,6.122,.222,1.88,1)]:
                        flourish(x,y+s*.214,z,r,a,b)
                    # Spun cobalt lines on the inside face of the wave.
                    for segment in (rows[12:46],rows[46:79],rows[79:104]):
                        for sign in (-1,1):
                            path=[]
                            for j,(x,y,z,r,h) in enumerate(segment):
                                t=j/(len(segment)-1)
                                a,b=segment[max(0,j-1)],segment[min(len(segment)-1,j+1)]
                                normal=V((b[2]-a[2],0,a[0]-b[0])).normalized()
                                k=sign*(.38+.117*sin(2*pi*t))
                                q=V((x,y+s*h*sqrt(1-k*k),z))+normal*(r*k)
                                path.append((*q,.018*sin(pi*t)**.65,.014))
                            self.sweep(path,[BLUE,SKY,BLUE],6)
                for k in (5,10,14):
                    x,y,z,w,h=spine[k]
                    x1,_,z1,_,_=spine[k+1]
                    t=V((x1-x,0,z1-z)).normalized()
                    u=V((t.z,0,-t.x))
                    base=V((x,y+s*(h+.017),z))
                    for j in (-1,0,1):
                        root=base+t*(j*.149)
                        for f in (-1,1):
                            self.blade(root,root+u*(f*(.145-.027*j))+t*.136,
                                       (t-u*f)*.033,BLUE,SKY)
                # Scroll rises from water beside the lower bowl.
                tendril([(1.07,.03+s*.22,.687,.125),(1.43,.08+s*.22,.83,.174),
                          (1.72,.055+s*.22,1.232,.16),(1.85,.08+s*.22,1.721,.111),
                          (2.08,.03+s*.22,1.91,.025)], [GOLD,IVORY,HONEY,BISQUE,EDGE])
            for sign in (-1,1):
                self.sweep([(.09,.08,7.73,.04,.081),(.309,.096,7.76,.094,.154),
                            (.63,.06,7.85,.077,.088),(.77,.02,8.094,.024,.034)]
                           if sign>0 else [(-.65,.2,7.359,.151,.113),(-.51,.19,7.66,.178,.169),
                            (-.247,.12,7.789,.108,.18),(.17,.1,7.813,.04,.115)],
                           [EDGE,HONEY,GOLD,COPPER,EDGE],8,self.res(1,2,4))
        self.sphere(.245,.084,8.106,.293,True)

    def dolphin(self,x,y,z,size,direction):
        # The local origin is the fluke. Mirror in depth as well as X so all
        # three retain the winding of the body, flippers and the open beak.
        def p(u,v,t):
            return V((x+direction*size*u,y+direction*size*v,z+size*t))
        def body(rows,colors,n,detail=1):
            self.sweep([(*p(u,v,t),w*size,h*size) for u,v,t,w,h in rows],
                       colors,n,detail)
        body([(0,0,0,.069,.08),(-.1,0,.218,.073,.096),(-.241,0,.469,.115,.118),
              (-.268,0,.741,.177,.157),(-.163,0,1.007,.237,.216),
              (.071,0,1.199,.275,.243),(.35,0,1.291,.262,.242),(.561,0,1.295,.224,.194),
              (.713,0,1.25,.146,.145),(.76,0,1.222,.089,.092)],
             [COPPER,GOLD,HONEY,HONEY,EDGE,GOLD,GOLD,EDGE,HONEY,GOLD,HONEY,COPPER],
             self.res(6,10,28),self.res(1,1,4))
        body([(.59,0,1.25,.108,.124),(.75,0,1.24,.066,.102),
              (.89,0,1.246,.053,.081),(1.009,0,1.231,.037,.054),(1.04,0,1.205,.013,.027)],
             [GOLD,EDGE,HONEY],self.res(4,6,12),self.res(1,1,2))
        body([(.521,0,1.219,.081,.113),(.679,0,1.142,.041,.088),
              (.82,0,1.057,.037,.057),(.924,0,1.034,.017,.025)],
             [EDGE,HONEY,GOLD],self.res(4,6,12),self.res(1,1,2))
        # A swept dorsal fin, paired sickle-shaped pectorals and divided fluke.
        body([(-.055,0,1.303,.181,.068),(-.218,0,1.398,.112,.06),
              (-.391,0,1.394,.05,.029),(-.497,0,1.354,.007,.007)],
             [GOLD,HONEY,EDGE],self.res(4,4,12),self.res(1,1,3))
        for s in (-1,1):
            body([(.297,s*.155,1.215,.102,.086),(.147,s*.276,1.053,.11,.053),
                  (.036,s*.36,.918,.068,.029),(-.043,s*.42,.839,.004,.005)],
                 [GOLD,HONEY,EDGE],self.res(4,4,12),self.res(1,1,3))
            body([(0,0,.11,.078,.089),(.05,s*.095,.025,.135,.128),
                  (.13,s*.189,-.079,.116,.104),(.127,s*.28,-.183,.022,.03)],
                 [GOLD,HONEY,EDGE],self.res(4,4,12),self.res(1,1,3))
            if not self.far:
                eye=p(.566,s*.195,1.296)
                self.sphere(*eye,.047*size)
                self.jewel(*p(.58,s*.235,1.31),.0135*size,RIM)
        return p(.84,0,1.17)


    def jet_to(self,start,impact,width):
        # Constant horizontal speed and a shallow launch at the beak.
        end=V(impact)
        d=end-start
        axis=V((d.x,d.y,0)).normalized()
        x=V((axis.y,-axis.x,0))
        n=self.res(3,5,12)
        steps=self.res(5,8,22)
        for j in range(steps+1):
            t=j/steps
            q=start+d*t+V((0,0,(-d.z+.14)*t*(1-t)))
            vel=d+V((0,0,(-d.z+.14)*(1-2*t)))
            y=vel.normalized().cross(x)
            row=[q+(x*cos(tau*k/n)+y*sin(tau*k/n))*width*(1-.37*t) for k in range(n)]
            if j:
                for i in range(n):
                    a,b=.29+.17*i/n,.29+.17*(i+1)/n
                    self.wet([last[i-1],last[i],row[i],row[i-1]],['8fdfe9','d1f8ff','5bc1db'][i%3],
                             [(a,(j-1)/steps),(b,(j-1)/steps),(b,t),(a,t)])
            last=row
        self.splash(*end,width*4.5,small=True)

    def fall(self,r,water,lower,width,offset):
        x,y,z=water
        rim=V((x,y,z))+point(offset,r,0)
        forward=point(offset,1,0)
        tangent=point(offset+pi/2,1,0)
        n=self.res(1,4,16)
        steps=self.res(4,6,16)
        for j in range(steps+1):
            t=j/steps
            q=rim+forward*(.435*(1-(1-t)**2.6)-.097)+V((0,0,(lower-z)*t*t+.097*(1-t)))
            row=[]
            for k in range(n+1):
                f=k/n
                row.append(q+tangent*((f-.5)*width*(1-.17*t))+
                           forward*(.026*sin(5*pi*f)-.046*(2*f-1)**2))
            if j:
                for k in range(n):
                    a,b=.255+.024*k/n,.255+.024*(k+1)/n
                    self.wet([last[k],row[k],row[k+1],last[k+1]],
                             ['c5f8ff','55b4cd','8bd7e4','4ab0c3','9ee6eb','69bacd'][k%6],
                             [(a,(j-1)/steps),(a,t),(b,t),(b,(j-1)/steps)])
            last=row
        self.splash(*q,width*.61,small=False)

    def runoff(self):
        n=self.res(1,4,14)
        turns=[(-.145,-.908,5.21,.318),(-.135,-1.132,5.189,.306),
               (-.142,-1.217,5.085,.294),(-.194,-1.244,4.677,.275),
               (-.216,-1.228,4.526,.282),(-.303,-1.169,4.453,.361),
               (-.555,-1.165,4.376,.383),(-.796,-1.18,4.289,.377),
               (-.88,-1.173,4.122,.457),(-.951,-1.162,3.815,.522),
               (-.97,-1.133,3.34,.48),(-.97,-1.103,2.776,.469)]
        rows=list(curve(turns,self.res(1,1,4)))
        for j,(x,y,z,w) in enumerate(rows):
            v=j/(len(rows)-1)
            # Twist the ribbon over the sideways-facing lip.
            twist=sin(pi*v)**8
            row=[(x+w*(k/n-.5)*(1-.77*twist),
                  y+w*(k/n-.5)*twist+.021*sin(k*5*pi/n),z) for k in range(n+1)]
            if j:
                for k in range(n):
                    a,b=.255+.024*k/n,.255+.024*(k+1)/n
                    self.wet([last[k],row[k],row[k+1],last[k+1]],'78c8d7' if k%2 else 'acdcea',
                             [(a,old),(a,v),(b,v),(b,old)])
            last,old=row,v
        self.splash(-.97,-1.103,2.774,.224,True)

    def splash(self,x,y,z,radius,small=False):
        super().splash(x,y,z,radius,small)
        if self.far:return
        n=self.res(0,12,32)
        # A low broken lip of whitewater around each landing.
        for j in range(n):
            a,b=tau*j/n,tau*(j+1)/n
            def surf(t,r,h):
                return V((x,y,z+h))+point(t,r*radius,0)
            h=.042+.042*sin(a*5.0)**2
            self.wet([surf(a,.44,.022),surf(b,.44,.022),surf((a+b)/2,.31,h)],
                     'ddffff',[(.815+j*.17/n,.024)]*3)

    def fountain(self):
        self.base()
        self.porcelain()
        self.shell(.20,-.21,2.73,1.76,12)
        self.shell(-.41,-.04,5.12,1.043,10)
        self.fall(1.76,(.2,-.21,2.772),SEA,.86,.125)
        self.fall(1.76,(.2,-.21,2.772),SEA,.21,.693)
        # A tongue of porcelain receives the short upper fall, then turns it
        # along the descending edge of the S into a longer waterfall.
        self.sweep([(.59,.0,4.62,.207,.204),(.245,-.357,4.434,.139,.25),
                    (-.285,-.811,4.314,.111,.388),(-.59,-1.003,4.218,.098,.292),
                    (-.858,-1.083,4.192,.071,.257),(-1.151,-.98,4.029,.037,.178)],
                   [GOLD,IVORY,EDGE,IVORY,BISQUE,HONEY],self.res(4,8,16),self.res(1,1,3))
        self.runoff()
        # One leaping figure each feeds the cistern, conch and upper shell.
        for info,impact,w in [
            ((-2.228,-.68,.839,1.009,1),(-.906,-1.865,SEA),.059),
            ((2.005,-.21,2.746,1.044,-1),(.733,-.525,2.772),.056),
            ((-1.535,-.01,4.49,1.097,1),(-.226,-.392,5.145),.052)]:
            self.jet_to(self.dolphin(*info),impact,w)
