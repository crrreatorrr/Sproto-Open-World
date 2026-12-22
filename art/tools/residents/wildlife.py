"""Wildlife inventory and the two rigged companions."""
from forms import *

DARK, IVORY, PINK, GOLD, BROWN = '29212c','fff1cf','e78068','eca336','8a4c2e'
KINDS = {
    'herd':'cow sheep goat deer lost_lamb npc_nobu',
    'runner':'rabbit snow_hare cat squirrel marmot otter',
    'bird':'hen pigeon crow gull duck egret eagle',
    'fish':'koi canal_fish jump_fish salmon',
    'odd':'frog glow_snail bee bat npc_talking_mushrooms',
}

class Companion(Model):
    def coat_uv(self,me):
        """Unwrap once for both coat and glow. Pixel bounds match companions.mjs."""
        panels = {
            'hull': (0,0,256,100), 'scarf': (0,100,256,48),
            'plate': (0,148,128,64), 'mask': (128,148,128,64),
            'joint': (48,212,80,44), 'bib': (128,212,80,44),
            'stem': (0,184,208,72), 'veil': (0,0,256,184),
        }
        layer = me.uv_layers.new(name='Enamel' if self.name=='npc_nobu' else 'Veil')
        for face in me.polygons:
            coords = [self.uvs.get(i) for i in face.vertices]
            wraps = coords[0] and max(c[1] for c in coords)-min(c[1] for c in coords)>.5
            for loop,coord in zip(face.loop_indices,coords):
                # The two swatches at bottom right preserve painted details and light lenses.
                x,y = 220,234
                if coord:
                    part,u,v = coord
                    if part=='lamp':
                        x = 244
                    elif len(coords)>4:
                        if part=='joint' and v==1:
                            # Round engraved bolt face, inset into the cylindrical rim.
                            x,y = 24+18*sin(u*tau),234+18*cos(u*tau)
                    else:
                        l,t,w,h = panels[part]
                        if wraps and u<.5:
                            u += 1
                        x,y = l+3+(w-6)*u,t+3+(h-6)*(1-v)
                layer.data[loop].uv = (x/256,1-y/256)
        self.uvs.clear() # skip the human costume unwrap in Model.finish

    def eye(self,p,r):
        q = vec(p)
        r *= .91
        s = 1 if p[0]>=0 else -1
        yaw = .22
        m = Euler((0,s*yaw,0)).to_matrix()
        self.lathe(p,[(-.416*r,.93*r,.99*r,'352329'),(.078*r,r,1.06*r,'713e24'),
                      (.37*r,.62*r,.69*r,'211723')],6,(pi/2,s*yaw,0))
        center = q+m@vec((-.19*r,.306*r,.392*r))
        self.faces.append([self.point(center+m@vec((r*.227*cos(a),r*.227*sin(a),0)),'ffffff')
                           for a in [0,pi/2,pi,3*pi/2]])

    def herd(self):
        silver,steel,brass = 'b7cbdf','304157','dd8e33'
        body,face,hooves = silver,steel,steel
        h = .607
        self.bone('Hips',(0,h,0))
        def patches(p,c,k,i,t):
            c = linear(steel if k in [1,3,4,5,7] else silver)
            p.z += .042*cos(4.2*k/9-.6)
            return p,c*(1-.18*cos(t))
        rx,ry = .204,.218
        profile = [(-.497,.37),(-.437,.78),(-.324,1),(-.199,.943),(-.042,.916),
                   (.094,1.01),(.243,1.052),(.354,.872),(.439,.485)]
        self.lathe((0,h,0),[(z,r*rx,r*ry,body) for z,r in profile],11,(pi/2,0,0),style=patches,paint='hull')

        for s in [-1,1]:
            for end in [-1,1]:
                a,z = .155*s,end*.295+s*.031
                knee = z-.099 if end<0 else z+.023
                r,skin,fetlock = 1,body,body
                def bend(p,col,k,j,t):
                    p.z += [.019,.017,0,-.027,knee-z,.064 if end<0 else -.024,0,-.019][k]
                    return p,col
                self.lathe((a,0,z),[(y,r*width,r*depth,tint) for y,width,depth,tint in [
                    (0,.071,.101,hooves),(.058,.069,.092,hooves),(.089,.054,.069,hooves),
                    (.137,.044,.05,fetlock),(h*.51,.061,.065,skin),
                    (h*.767,.097,.125 if end<0 else .091,body),(h,.127,.137,body),(h*1.159,.066,.067,body)]],
                    6,style=bend,paint='plate')
                for y,b,r in [(h,z,.141),(h*.512,knee,.069),(.15,z,.05)]:
                    self.oval((a,y,b),(r,r*1.22,r),steel,paint='mask')
                    self.path([(a,y,b),(a+s*r,y,b),(a+s*r*1.16,y,b)],[r*.77,r*.72,r*.49],[silver,brass,brass],9,paint='joint')

        self.bone('Tail',(0,h,-.351),'Hips')
        self.path([(0,h+.08,-.35),(0,h+.078,-.54),(.1,h+.12,-.688),
                   (.175,h+.286,-.73)],[.05,.037,.058,.007],[steel,brass,silver,IVORY],7,paint='plate')
        self.part = 'Hips'
        head = h+.411
        self.path([(0,h,.211),(0,h+.121,.351),(0,head-.082,.416),(0,head,.477)],
                  [.191,.163,.121,.104],[body,body,face,face],9,paint='plate')
        self.lathe((0,h+.179,.393),[(-.124,.127,.18,'9e231d'),(.02,.212,.2,'dc3123'),(.065,.196,.187,'fd5730')],12,(.51,0,0),paint='scarf')
        self.lathe((0,h,.548),[(-.175,.012,.014,'992116'),(-.134,.034,.027,'f3ad43'),
                   (.039,.157,.059,'bd251a'),(.133,.185,.063,'e23e24'),(.156,.164,.053,'a01f13')],10,paint='bib')
        self.bone('Head',(0,head,.464),'Hips')

        self.oval((0,head,.502),(.176,.176*1.038,.196),face,12,6,paint='mask')
        self.oval((0,head-.062,.661),(.092,.081,.142),steel,10,5,(.127,0,0),paint='mask')
        self.oval((0,head-.052,.782),(.061,.041,.034),DARK,7,3)
        for s in [-1,1]:
            self.oval((.128*s,head+.033,.633),(.076,.066,.059),'152133',10,4)
            self.oval((.128*s,head+.033,.672),(.049,.028,.033),'3cfff6',9,4,(0,s*.291,s*.19),paint='lamp')
            self.oval((.113*s,head+.039,.696),(.014,.014,.013),'ddffff',6,3,paint='lamp')
            self.path([(.092*s,head+.054,.464),(.121*s,head+.204,.449),(.158*s,head+.371,.403)],
                      [.075,.067,.002],[steel,brass,silver],paint='plate')
            self.oval((.128*s,head+.095,.581),(.073,.033,.111),silver,paint='mask')
            self.path([(.152*s,head,.485),(.201*s,head,.485),(.219*s,head,.485)],
                      [.086,.09,.059],[steel,brass,silver],10,paint='joint')
            self.path([(.146*s,head+.191,.521),(.161*s,head+.325,.44)],[.031,.004],'c9812a')
            self.path([(.087*s,head-.096,.706),(.072*s,head-.108,.757),(0,head-.115,.78)],.009,'11192a')
            self.part = 'Hips'
            self.path([(.166*s,h+.124,.573),(.109*s,h+.044,.589),(.025*s,h-.096,.574),(0,h-.126,.572)],
                      [.012,.011,.007,.006],GOLD,5)
            for end in [-1,1]:
                z = .295*end+s*.031
                a = .155*s
                for k in [-1,0,1]:
                    self.oval((a+k*.046,.034,z+.08),(.031,.041,.054),silver,7,4,paint='mask')
                self.path([(a+s*.152,h,z),(a+s*.179,h,z),(a+s*.184,h,z)],
                          [.075,.061,.043],[brass,steel,silver],10,paint='joint')
            self.part = 'Head'

    def odd(self):
        self.bone('Hips',(0,0,0))
        for j,(x,z,h) in enumerate([(0,-.56,1.1),(-.722,-.139,.794),(.765,-.032,.72),(-.387,.57,.546),(.34,.58,.437)]):
            self.bone('Cap'+str(j),(x,.069,z),'Hips')
            self.lathe((x,0,z),[(0,.19*h,.198*h,IVORY),(.184*h,.291*h,.26*h,IVORY),(.55*h,.176*h,.177*h,'ffc089'),
                                  (.701*h,.18*h,.18*h,'b36c6a')],12,paint='stem')
            start = len(self.points)
            self.lathe((x,0,z),[(.64*h,.146*h,.149*h,'fff9df'),(.6*h,.49*h,.49*h,'ff9bf5'),
                                  (.65*h,.511*h,.511*h,'783598'),(.872*h,.369*h,.369*h,'9b44da'),
                                  (h,.109*h,.109*h,'d077ff')],16,ripple=.016)
            # The cap doubles back under its lip. Give the gills the bottom of the
            # same strip so their glow ends precisely at the rim, clear of the face.
            for row,v in enumerate([0,.27,.38,.76,1]):
                for i in range(16):
                    self.uvs[start+row*16+i] = ('veil',((i+8)%16)/16,v)
            for k in range(10):
                a = 2.4*k
                d = .251 if k%3==0 else .392
                height = .914 if k%3==0 else .797
                self.oval((x+d*h*sin(a),h*height,z+d*h*cos(a)),(.05*h,.029*h,.057*h),'ffdeff',6,3,(-.852,a,0),paint='lamp')
            for s in [-1,1]:
                self.eye((x+.107*s*h,.459*h,z+.167*h),.046*h)
                self.oval((x+.161*s*h,.411*h,z+.154*h),(.037*h,.021*h,.023*h),'f89581',5,3)
                self.oval((x+.118*s*h,.059*h,z+.168*h),(.087*h,.064*h,.106*h),IVORY,6,3,paint='stem')
                self.oval((x+s*.247*h,.313*h,z+.039*h),(.067*h,.112*h,.081*h),IVORY,7,3,(0,0,s*.517),paint='stem')
            self.path([(x+h*.051*k,.394*h+.023*h*abs(k),z+.221*h) for k in [-1,0,1]],.009*h,DARK,4)
