"""Species-specific silhouettes, built for one vertex-painted draw per species."""
from forms import *

DARK, IVORY, PINK, GOLD, BROWN = '29212c','fff1cf','e78068','eca336','8a4c2e'
KINDS = {
    'herd':'cow sheep goat deer lost_lamb npc_nobu',
    'runner':'rabbit snow_hare cat squirrel marmot otter',
    'bird':'hen pigeon crow gull duck egret eagle',
    'fish':'koi canal_fish jump_fish salmon',
    'odd':'frog glow_snail bee bat npc_talking_mushrooms',
}

class Animal(Model):
    def preserve(self,start,weight):
        self.details = getattr(self,'details',[])
        self.details.append((list(range(start,len(self.points))),weight))

    def paw(self,x,z,c):
        start = len(self.points)
        self.lathe((x,0,z),[(.003,.067,.098,blend(c,DARK,.3)),(.059,.074,.112,c),
                            (.096,.046,.061,c)],5)
        self.preserve(start,.087)

    def eye(self,p,r):
        start = len(self.points)
        s = 1 if p[0]>=0 else -1
        # A domed iris set inside a dark socket, with a tiny catchlight.
        yaw = .91 if self.name in ('cow','deer','egret','crow','gull','duck','pigeon','hen','eagle') else .54
        if self.bones:
            yaw = .22
        q = vec(p)
        r *= .91
        m = Euler((0,s*yaw,0)).to_matrix()
        self.lathe(p,[(-.416*r,.93*r,.99*r,'352329'),(.078*r,r,1.06*r,'713e24'),
                      (.37*r,.62*r,.69*r,'211723')],6,(pi/2,s*yaw,0))
        center = q+m@vec((-.19*r,.306*r,.392*r))
        self.faces.append([self.point(center+m@vec((r*.227*cos(a),r*.227*sin(a),0)),'ffffff')
                           for a in [0,pi/2,pi,3*pi/2]])
        self.eyes = getattr(self,'eyes',[]) + list(range(start,len(self.points)))

    def fleece(self,h,lamb):
        # Rows of staggered locks with a darker root. Raised crowns share edge vertices.
        n = 10
        def fleece_point(j,k):
            a = tau*(j+.5*(k%2))/n
            b = (k/7-.5)*2.84
            r = (.855 if lamb else 1)*(1+.051*sin(5*a+k))
            return self.point((r*.319*cos(b)*sin(a),h+r*.321*sin(b),r*.48*cos(b)*cos(a)),
                              linear('e8c396')*(.94+.148*sin(b)+.065*sin(j*4+k)))
        rows = [[fleece_point(j,k) for j in range(n)] for k in range(8)]
        self.faces.extend((rows[0][::-1],rows[-1]))
        for k in range(7):
            for j in range(n):
                ring = (rows[k][j],rows[k][(j+1)%n],rows[k+1][(j+1)%n],rows[k+1][j])
                p = sum((self.points[v] for v in ring),vec((0,0,0)))/4
                p += (p-vec((0,h,0))).normalized()*(.042+.011*cos(j*3.45+k))
                tip = self.point(p,linear('fff8dc')*(1+.089*sin(j*3+k)))
                for a,b in zip(ring,ring[1:]+ring[:1]):
                    self.faces.append((a,b,tip))

    def herd(self):
        name = self.name
        hound = name=='npc_nobu'
        lamb = name=='lost_lamb'
        wool = name=='sheep' or lamb
        goat = name=='goat'
        deer = name=='deer'
        cow = name=='cow'
        silver,steel,brass = 'b7cbdf','304157','dd8e33'
        body = silver if hound else 'cd7736' if deer else IVORY
        face = '775548' if name=='sheep' else steel if hound else body
        hooves = steel if hound else '462d28'
        h = .71 if deer else .53 if wool else .607
        if hound:
            self.bone('Hips',(0,h,0))
        def patches(p,c,k,i,t):
            # Longitudinal sections shape the chest, loin and haunch as one surface.
            if cow and (sin(4*t+.42*k)+cos(2.19*k-t*.48)>.11 or (k==5 and cos(t)<.1)):
                c = linear('5e2d21')
            if deer:
                c = blend('b95d25','ffc379',max(0,.65*cos(t)+.11))
            if goat:
                c = blend('cba672',IVORY,.55-.4*cos(t))
            if hound:
                c = linear(steel if k in [1,3,4,5,7] else silver)
            p.z += .042*cos(4.2*k/9-.6)
            return p,c*(1-.18*cos(t))
        if wool:
            self.fleece(h,lamb)
        else:
            rx = .269 if cow else .182 if deer else .204
            ry = .286 if cow else .193 if deer else .218
            profile = [(-.497,.37),(-.437,.78),(-.324,1),(-.199,.943),(-.042,.916),
                       (.094,1.01),(.243,1.052),(.354,.872),(.439,.485)]
            self.lathe((0,h,0),[(z,r*rx,r*ry,body) for z,r in profile],11,(pi/2,0,0),style=patches)
        if not hound:
            self.coat_count = len(self.points)
        for s in [-1,1]:
            for end in [-1,1]:
                a = (.112 if deer else .155)*s
                z = end*(.328 if deer else .295)+s*.031
                knee = z-.099 if end<0 else z+.023
                r = .707 if deer else .87 if goat or lamb else 1
                skin = face if wool else body
                fetlock = '573422' if deer else skin
                # A single profile through the pastern and hoof keeps the feet attached
                # when decimation simplifies the narrowest part of a leg.
                def bend(p,col,k,j,t):
                    p.z += [.019,.017,0,-.027,knee-z,.064 if end<0 else -.024,0,-.019][k]
                    return p,col
                start = len(self.points)
                self.lathe((a,0,z),[(y,r*width,r*depth,tint) for y,width,depth,tint in [
                    (0,.071,.101,hooves),(.058,.069,.092,hooves),(.089,.054,.069,hooves),
                    (.137,.044,.05,fetlock),(h*.51,.061,.065,skin),
                    (h*.767,.097,.125 if end<0 else .091,body),(h,.127,.137,body),(h*1.159,.066,.067,body)]],
                    6,style=bend)
                self.preserve(start,.078)
                self.details.append((list(range(start,start+18)),.15))
                if hound:
                    for y,b,r in [(h,z,.141),(h*.512,knee,.069),(.15,z,.05)]:
                        self.oval((a,y,b),(r,r*1.22,r),steel)
                        self.path([(a,y,b),(a+s*r,y,b),(a+s*r*1.16,y,b)],[r*.77,r*.72,r*.49],[silver,brass,brass],9)
                if deer:
                    for j in range(4):
                        self.oval(((.176-.012*(j%2))*s,h+.062+j%2*.029,end*(.046+j*.072)),(.013,.022,.028),IVORY,4,3)
            if goat:
                for j in range(6):
                    self.path([(.138*s,h+.121,.31-j*.114),(.199*s,h-.027,.252-j*.104),
                               (.183*s,h-.195-.059*cos(j*2.4),.08-j*.113)],[.096,.084,.003],['ffedcb','f3d7a4','c09363'],5)
        if cow:
            self.oval((0,h-.228,-.197),(.123,.099,.148),'da846c',7,4)
            for s in [-1,1]:
                self.path([(.177*s,h+.263,.229),(.206*s,h+.098,.393),(.124*s,h-.052,.487),(0,h-.078,.496)],
                          [.032,.038,.031,.026],'673828',5)
                self.path([(.063*s,h-.278,-.196),(.065*s,h-.356,-.165)],[.036,.019],PINK,5)
        if hound:
            self.bone('Tail',(0,h,-.351),'Hips')
        if hound or cow:
            self.path([(0,h+.08,-.35),(0,h+.078,-.54),(.1,h+(.12 if hound else -.12),-.688),
                       (.175,h+(.286 if hound else -.302),-.73)],[.05,.037,.058,.007],
                      [steel,brass,silver,IVORY] if hound else [IVORY,BROWN,BROWN,DARK],7)
        else:
            self.oval((0,h,-.443),(.066,.126,.071),IVORY,7,4,(-.68,0,0))
        # The neck, bandana and leg fittings stay with the chassis during the tail wag.
        if hound:
            self.part = 'Hips'
        head = h+(.411 if deer or hound else .324 if goat else .246)
        self.path([(0,h,.211),(0,h+.121,.351),(0,head-.082,.416),(0,head,.477)],
                  [.191,.163,.121,.104],[body,body,face,face],9)
        if deer:
            self.path([(0,head-.068,.512),(0,head-.196,.487),(0,h-.104,.409)],
                      [.074,.078,.019],['fff3c7','efaa63','c07433'],6)
        if hound:
            self.lathe((0,h+.179,.393),[(-.124,.127,.18,'9e231d'),(.02,.212,.2,'dc3123'),(.065,.196,.187,'fd5730')],12,(.51,0,0))
            self.lathe((0,h,.548),[(-.175,.012,.014,'992116'),(-.134,.034,.027,'f3ad43'),
                       (.039,.157,.059,'bd251a'),(.133,.185,.063,'e23e24'),(.156,.164,.053,'a01f13')],10)
            self.bone('Head',(0,head,.464),'Hips')
        size = .142 if deer else .156 if goat else .176
        def blaze(p,col,k,j,a):
            if cow and .44<abs(sin(a)) and k>=2:
                col = linear('895339')
            if deer and k<=1:
                col = linear('ffdba0')
            return p,col
        start = len(self.points)
        self.oval((0,head,.502),(size,size*1.038,.196),face,12,6,style=blaze)
        if wool:
            self.oval((0,head-.071,.621),(.121,.091,.114),face,9,5)
        else:
            muzzle = 'efa186' if cow else 'f2bf82' if deer else steel if hound else face
            if cow:
                snout = len(self.points)
                self.lathe((0,head-.063,.661),[(-.059,.082,.064,muzzle),(.046,.145,.096,muzzle),
                          (.102,.134,.081,muzzle),(.132,.095,.062,'ec9171')],8,(pi/2,0,0))
            else:
                self.oval((0,head-.062,.661),(.092,.081,.142),muzzle,10,5,(.127,0,0))
        if cow:
            self.lathe((0,h-.119,.474),[(0,.098,.092,BROWN),(.024,.106,.095,GOLD),(.061,.077,.075,'b86521'),(.146,.052,.057,GOLD)],8)
        else:
            self.oval((0,head-.052,.724 if wool else .782),(.045,.03,.029) if wool else (.061,.041,.034),PINK if lamb else DARK,7,3)
        self.preserve(start,.073)
        if cow:
            self.preserve(snout,.16)
        for s in [-1,1]:
            if cow:
                start = len(self.points)
                self.oval((s*.061,head-.047,.788),(.024,.019,.017),BROWN,5,3)
                self.preserve(start,.26)
            if hound:
                self.oval((.128*s,head+.033,.633),(.076,.066,.059),'152133',10,4)
                start = len(self.points)
                self.oval((.128*s,head+.033,.672),(.049,.028,.033),'3cfff6',9,4,(0,s*.291,s*.19))
                self.oval((.113*s,head+.039,.696),(.014,.014,.013),'ddffff',6,3)
                self.lights = getattr(self,'lights',set()) | set(range(start,len(self.points)))
                self.path([(.092*s,head+.054,.464),(.121*s,head+.204,.449),(.158*s,head+.371,.403)],
                          [.075,.067,.002],[steel,brass,silver])
                self.oval((.128*s,head+.095,.581),(.073,.033,.111),silver)
                self.path([(.152*s,head,.485),(.201*s,head,.485),(.219*s,head,.485)],
                          [.086,.09,.059],[steel,brass,silver],10)
                self.path([(.146*s,head+.191,.521),(.161*s,head+.325,.44)],[.031,.004],'c9812a')
                self.path([(.087*s,head-.096,.706),(.072*s,head-.108,.757),(0,head-.115,.78)],.009,'11192a')
                self.part = 'Hips'
                self.path([(.166*s,h+.124,.573),(.109*s,h+.044,.589),(.025*s,h-.096,.574),(0,h-.126,.572)],
                          [.012,.011,.007,.006],GOLD,5)
                for end in [-1,1]:
                    z = .295*end+s*.031
                    a = .155*s
                    for k in [-1,0,1]:
                        self.oval((a+k*.046,.034,z+.08),(.031,.041,.054),silver,7,4)
                    self.path([(a+s*.152,h,z),(a+s*.179,h,z),(a+s*.184,h,z)],
                              [.075,.061,.043],[brass,steel,silver],10)
                self.part = 'Head'
            else:
                self.eye((size*.739*s,head+.013,.623),.042 if wool else .032)
                tilt = -.387 if wool else .397 if deer else .129
                def ear(p,col,k,j,a):
                    p.y += s*p.x*tilt
                    if k in [1,2,3] and cos(a)>.46:
                        col = linear('ae5741' if not wool else 'd99475')
                        p.z -= .017
                    return p,col
                start = len(self.points)
                self.oval((.23*s,head+.075,.51),(.159,.072,.064),face,7,4,style=ear)
                self.preserve(start,.086)
            if deer:
                start = len(self.points)
                self.path([(.084*s,head+.132,.446),(.171*s,head+.268,.408),(.316*s,head+.306,.368),(.429*s,head+.359,.37),(.453*s,head+.492,.422)],
                          [.041,.034,.029,.021,.003],['703c23','794024','874727','ae7242','f1c78f'],5)
                for j in [0,1]:
                    self.path([((.171+.145*j)*s,head+.268+.038*j,.408-.04*j),((.175+.131*j)*s,head+.468+.034*j,.51)],
                              [.029,.002],['703724','efc493'],5)
                self.preserve(start,.137)
            if goat or cow:
                start = len(self.points)
                self.path([(.103*s,head+.11,.487),(.147*s,head+.237,.442),
                           (.192*s,head+(.341 if goat else .26),.36 if goat else .445),
                           (.228*s,head+(.346 if goat else .283),.211 if goat else .46),
                           (.24*s,head+(.242 if goat else .338),.102 if goat else .493)],
                          [.065,.057,.049,.034,.004],[BROWN,'a17a5c','82593b','6e493d',DARK])
                self.preserve(start,.096)
        if goat:
            self.path([(0,head-.105,.641),(0,head-.212,.68),(0,head-.381,.642)],[.088,.062,.004],IVORY)
        if wool:
            start = len(self.points)
            for j in range(4):
                self.oval((.091*cos(j*2.4),head+.146+j*.006,.513+.092*sin(j*2.4)),(.093,.091,.092),IVORY,6,3)
            self.preserve(start,.058)

    def runner(self):
        name = self.name
        rabbit = name in ['snow_hare','rabbit']
        cat,squirrel,otter = name=='cat',name=='squirrel',name=='otter'
        c = dict(snow_hare='f5f7ff',rabbit='b37649',cat='e88628',squirrel='c85323',marmot='936543',otter='76402a')[name]
        h = .41 if cat else .287 if otter else .302
        neck = .48 if otter else .639 if squirrel else .564
        def stripes(p,col,k,i,t):
            if cat and k in [1,3,6,8] and cos(t)<.14:
                col = linear('853518')
            if cos(t)>.52:
                col = blend(col,IVORY,.53)
            p.z += .046*sin(.616*k+.11)
            return p,col*(1-.11*cos(t)+.085*sin(2*i+k))
        depth = .157 if otter else .162 if cat else .236
        length = 1.21 if otter else 1 if cat else .929
        profile = [(-.418,.31),(-.374,.734),(-.277,.967),(-.183,1.05),(-.074,1.025),
                   (.018,.91),(.128,.85),(.226,.901),(.308,.72),(.355,.36)]
        self.lathe((0,h,0),[(z*length,r*.194,r*depth,c) for z,r in profile],10,(pi/2,0,0),style=stripes)
        self.coat_count = len(self.points)
        bib = 'dca259' if name=='marmot' else 'e5c18d' if otter else IVORY
        self.oval((0,neck-.165,.266),(.156,.22,.142),bib,10,5,(-.196,0,0))
        def mask(p,col,k,i,t):
            if k<2 or (cat and k<=3 and cos(t)>.939):
                col = linear(bib)
            if k==2 and abs(sin(t))>.46 and cos(t)>.08:
                col = blend(col,bib,.491)
            if cat and k>=3 and sin(7*t)>.278:
                col = linear('9e411a')
            p.z += .029*max(0,3-k)
            return p,col
        self.oval((0,neck,.318),(.202,.186,.209),c,12,7,style=mask)
        for s in [-1,1]:
            start = len(self.points)
            self.eye((.133*s,neck+.019,.473),.047 if cat else .041)
            self.oval((.056*s,neck-.061,.506),(.077,.051,.059),bib,7,4)
            self.preserve(start,.047)
            start = len(self.points)
            if cat or otter:
                self.path([(.126*s,h,-.258),(.138*s,.244,-.17),(.136*s,.142,-.237),(.144*s,.049,-.201)],
                          [.105,.088,.054,.045],[c,c,BROWN if cat else c,c],7)
            else:
                self.oval((.123*s,.265,-.176),(.123,.224,.212),c,9,5,(-.32,0,0))
            self.preserve(start,.053)
            toes = IVORY if cat else DARK if otter or name=='marmot' else blend(c,bib,.287)
            self.paw(.144*s,-.149 if cat or otter else -.108,toes)
            if squirrel:
                self.path([(.12*s,.438,.226),(.134*s,.329,.392),(.078*s,.416,.502)],[.074,.059,.048],c)
            else:
                start = len(self.points)
                z = .276+s*.039
                self.path([(.117*s,h+.034,.197),(.132*s,h*.683,.181),(.127*s,.129,z),(.127*s,.047,z)],
                          [.087,.076,.049,.046],[c,c,BROWN if cat else c,toes],7)
                self.preserve(start,.08)
                self.paw(.127*s,z+.026,toes)
            if rabbit or cat or squirrel:
                # Cupped ear, including a recessed pink inner surface and dark hare tip.
                height = .466 if rabbit else .219
                def ear(p,col,k,j,a):
                    if cos(a)>.62 and k in [1,2,3,4]:
                        col = linear('ee9881')
                        p.z -= .005
                    p.x += s*p.y*(.446 if s<0 else .187)
                    p.z -= p.y*(.414 if s<0 else .144)
                    return p,col
                tip = DARK if name=='snow_hare' else blend(c,DARK,.344)
                start = len(self.points)
                self.lathe((.091*s,neck+.104,.305),
                           [(0,.067,.061,c),(.31*height,.102,.067,c),(.594*height,.096,.055,c),
                            (.782*height,.067,.039,c),(.93*height,.041,.026,tip),(height,.012,.008,tip)],8,style=ear)
                self.preserve(start,.121)
            else:
                self.oval((.153*s,neck+.121,.264),(.059,.056,.056),c)
        self.oval((0,neck-.032,.549),(.037,.026,.026),PINK if cat or rabbit else DARK,6,3)
        if rabbit:
            self.oval((0,h,-.387),(.112,.113,.11),IVORY)
        elif squirrel or cat:
            points,radii,colors = [],[],[]
            for j in range(14):
                f = j/13
                a = f*pi*1.381-1.119
                y = h-.057+.359*(1+sin(a))
                z = -.413-.246*cos(a)
                if j==0:
                    y,z = h,-.284
                elif j<4:
                    y -= .022
                points.append((.121*f,y,z))
                radii.append((.074+.123*sin(pi*f)**1.4 if squirrel else .067)*(1-.88*f**11))
                colors.append(BROWN if cat and j%3==1 else IVORY if j==13 else c)
            start = len(self.points)
            self.path(points,radii,colors,8)
            self.preserve(start,.057)
            if squirrel:
                self.oval((0,.423,.521),(.065,.078,.063),'925331',7,3)
                self.oval((0,.478,.52),(.074,.044,.076),'59302a',7,3)
        else:
            self.path([(0,h,-.334),(0,.166,-.536),(.041,.081,-.757),(.183,.047,-.928),(.292,.041,-.956)],
                      [.117,.103,.076,.047,.008],c,8)

    def bird(self):
        name = self.name
        tall,hen,duck,eagle = name=='egret',name=='hen',name=='duck',name=='eagle'
        c,wing,head = {
            'hen':('c66624','aa4520','ef9942'),'crow':('272237','403854','292339'),
            'duck':('ad6937','82614c','17654b'),'pigeon':('9ca7bc','697693','48646c'),
            'gull':(IVORY,'9aa4b3',IVORY),'egret':('fff8ee','fff5e7','fffafa'),
            'eagle':('52332a','493333','fff3d9')}[name]
        h = .706 if tall else .352
        def mantle(p,col,k,i,t):
            if k<2:
                col = blend(c,IVORY,.78 if duck or name=='gull' else .086)
            return p,col
        self.oval((0,h,0),(.216,.217 if hen else .172,.401),c,12,6,(-.231,0,0),style=mantle)
        y = h+(.532 if tall else .107 if eagle else .314 if hen else .245)
        if tall:
            self.path([(0,h,.219),(0,h+.153,.314),(0,h+.221,.344),(0,h+.364,.226),
                       (0,h+.459,.228),(0,y,.339)],[.118,.092,.076,.06,.061,.075],head,8)
            self.path([(0,y+.083,.314),(0,y+.092,.209),(0,y+.044,.043)],[.039,.021,.002],head)
        elif not eagle:
            self.path([(0,h,.163),(0,h+.099,.222),(0,y-.092,.29),(0,y-.066,.315),(0,y,.353)],
                      [.175,.158,.125,.123,.093],[c,c,IVORY if duck else head,head,head],9)
        else:
            self.path([(0,h,.171),(0,y,.33)],[.165,.145],head,9)
        self.oval((0,y,.366),(.139,.128,.159),head,10,5)
        beak = DARK if name in ['crow','pigeon'] else GOLD
        if duck:
            self.oval((0,y-.028,.592),(.079,.031,.128),GOLD,9,4,(.056,0,0))
        else:
            tip = .852 if tall else .582 if name=='pigeon' else .667 if name in ['crow','gull'] else .616
            self.path([(0,y-.01,.473),(0,y-.004,.54),(0,y-.017,tip-.027),(0,y-(.079 if eagle else .042),tip)],
                      [.046 if tall else .059,.042,.027 if not tall else .009,.004],
                      [beak,beak,beak,'a83820' if name=='gull' else beak],7)
        for s in [-1,1]:
            self.eye((.114*s,y+.018,.45),.026)
            if name=='pigeon':
                self.oval((.093*s,y-.104,.301),(.057,.071,.091),'735380',7,3)
            foot = DARK if tall or name=='crow' else GOLD if hen or duck else PINK
            if eagle:
                self.path([(.117*s,h,.019),(.46*s,h+.117,0),(.796*s,h+.389,-.06),(.972*s,h+.537,-.121)],
                          [.13,.153,.099,.019],wing,8)
                for j in range(10):
                    self.oval((s*(.24+.087*j),h+.017*j+.0037*j*j,-.178),(.089,.036,.337),
                              blend(wing,DARK,.079*j),7,4,(.126,-s*(.24+j*.073),s*.48))
                self.path([(.096*s,h-.085,.11),(.136*s,h-.206,.16),(.152*s,h-.233,.216)],
                          [.042,.026,.012],GOLD)
            else:
                self.path([(.089*s,h-.076,.008),(.096*s,h*.461,-.077),(.098*s,.037,-.039),(.102*s,.023,.09)],
                          [.038,.02,.014,.013],foot,6)
                for j in [-1,1]:
                    self.path([(.098*s,.036,-.038),(.1*s+.052*j,.019,.078)],[.016,.006],foot,4)
                if duck or name=='gull':
                    self.oval((.102*s,.019,.046),(.061,.016,.091),foot,6,3)
                def bars(p,col,k,i,t):
                    if duck and k==2:
                        col = linear('355da7')
                    if name=='pigeon' and k%2==0:
                        col = linear('515276')
                    return p,col*(.86+.15*cos(t*4))
                self.oval((.154*s,h+.024,-.094),(.092,.133,.334),wing,9,6,(-.28,0,0),style=bars)
                for j in range(5):
                    tint = '3052a3' if duck and j==1 else blend(wing,c,.145*j)
                    self.oval(((.232-.008*abs(2-j))*s,h+.038*j-.064,-.147-j*.027),(.027,.045,.205),
                              tint,6,3,(-.309-.038*j,0,0))
        for j in range(-2,3):
            self.oval((.044*j,h+(.175 if hen else .084),-.354),(.065,.049,.224),
                      wing if hen or tall else IVORY if eagle else DARK,6,3,(.821 if hen else .238,.117*j,0))
        if hen:
            for j in range(4):
                self.oval((0,y+.128,.249+j*.055),(.035,.085-.008*j,.058),'dd2424',6,3)
            self.oval((0,y-.083,.479),(.046,.081,.039),'c22223',6,3)

    def fish(self):
        c,top,fin = {
            'koi':('fff7e6','e64514','ff9755'),'salmon':('d45637','923431','7a433e'),
            'canal_fish':('a8b9ca','566680','727381'),'jump_fish':('b7a779','616b42','ad6348')}[self.name]
        def scales(p,col,k,i,t):
            if self.name=='koi':
                if sin(3*t+k*1.02)+cos(k*4.2)>.119:
                    col = linear(top)
            else:
                col = blend(c,top,max(0,-cos(t)))
            return p,col
        self.lathe((0,0,0),[(z,r*.625,r,c) for z,r in [(-.317,.033),(-.241,.059),(-.136,.124),
                    (-.051,.143),(.067,.151),(.19,.139),(.27,.121),(.381,.093),(.462,.03)]],
                   12,(pi/2,0,0),style=scales)
        self.oval((0,.141,-.057),(.021,.072,.134),fin,7,3,(-.421,0,0))
        for s in [-1,1]:
            start = len(self.points)
            self.path([(.047*s,.099,.257),(.081*s,.031,.227),(.083*s,-.037,.239),(.047*s,-.095,.274)],
                      [.005,.009,.007,.002],blend(fin,DARK,.32),4)
            self.path([(.054*s,-.015,.39),(.043*s,-.019,.436),(0,-.012,.463)],
                      [.004,.006,.005],DARK,4)
            self.preserve(start,.22)
        if self.name in ['jump_fish','salmon']:
            for s in [-1,1]:
                for j in range(10):
                    self.oval((s*(.091-.003*abs(j-5)),.034+.02*(j%2),-.13+j*.041),(.009,.011,.013),BROWN,5,3)
        for s in [-1,1]:
            self.oval((0,.062*s,-.392),(.013,.048,.142),fin,8,4,(s*.569,0,0))
            self.oval((0,.083*s,-.402),(.011,.027,.134),blend(fin,IVORY,.39),6,3,(s*.681,0,0))
            self.oval((s*.103,-.064,.125),(.029,.029,.113),fin,7,4,(-.364,-s*.47,0))
            self.eye((s*.068,.031,.326),.024)

    def odd(self):
        if self.name=='frog':
            self.oval((0,.128,0),(.197,.116,.202),'86bd34')
            self.oval((0,.198,.124),(.222,.122,.173),'80ad2f')
            self.oval((0,.137,.144),(.201,.071,.158),'f4db76')
            for s in [-1,1]:
                self.oval((.217*s,.111,-.047),(.137,.092,.168),'6a9f22')
                self.path([(.118*s,.167,.091),(.201*s,.039,.176),(.246*s,.017,.265)],[.062,.031,.018],'558c39')
                self.oval((.129*s,.307,.148),(.087,)*3,'a7c732')
                self.eye((.132*s,.322,.21),.057)
                self.path([(.199*s,.114,-.051),(.277*s,.029,.035),(.318*s,.017,.128)],
                          [.073,.034,.011],'b6c941',6)
        elif self.name=='glow_snail':
            self.oval((0,.082,0),(.146,.075,.473),'d9a052')
            self.path([(0,.071,.216),(0,.139,.309),(0,.271,.376)],[.131,.099,.088],'efb673')
            self.oval((0,.288,-.105),(.235,.26,.275),'4bbfad',12,7,
                      style=lambda p,c,k,i,t:(p,blend(c,'a3ffe2',.28+.22*cos(11*t+k*.67))))
            for s in [-1,1]:
                self.path([(.05*s,.239,.383),(.108*s,.418,.416)],[.029,.016],GOLD)
                self.eye((.108*s,.418,.416),.033)
                self.path([(s*(.235-.0014*j*j/10),.291+.009*j*cos(.49*j),-.102+.009*j*sin(.49*j))
                           for j in range(26)],.027,'a2ffe5',5)
        elif self.name in ['bee','bat']:
            bee = self.name=='bee'
            self.lathe((0,0,0),[(i*.065-.234,.155*sin(i*.36),.156*sin(i*.36),
                        GOLD if i%2 and bee else DARK) for i in range(1,9)],9,(pi/2,0,0))
            self.oval((0,.018,.231),(.151,.148,.132),DARK if bee else BROWN)
            if bee:
                self.preserve(0,.786)
            for s in [-1,1]:
                self.eye((.085*s,.042,.327),.054 if bee else .035)
                if bee:
                    self.path([(.046*s,.133,.253),(.096*s,.244,.368)],[.017,.009],DARK)
                    for j in [-1,1]:
                        self.oval((s*.245,.243,j*.075),(.271,.019,.106),'e0f3fd',8,4,(0,-s*j*.189,s*.54))
                    for j in range(3):
                        self.path([(.068*s,0,.135-.112*j),(.159*s,-.153,.117-.122*j),
                                   (.188*s,-.216,.086-.135*j)],[.027,.02,.006],DARK,4)
                else:
                    self.path([(.074*s,.061,.231),(.097*s,.189,.214),(.156*s,.32,.187)],[.077,.061,.003],BROWN)
                    for j in range(8):
                        self.oval((s*(.136+.082*j),.222*sin(.41*j),-.078+.02*j),(.093,.04,.301-.019*j),
                                  '563547',6,3,(.124,-.36*s,s*.714*cos(.41*j)))
                    self.path([(.112*s,.05,.173),(.447*s,.255,.205),(.867*s,.069,.153)],[.041,.034,.002],BROWN)
        else:
            self.bone('Hips',(0,0,0))
            for j,(x,z,h) in enumerate([(0,-.56,1.1),(-.722,-.139,.794),(.765,-.032,.72),(-.387,.57,.546),(.34,.58,.437)]):
                self.bone('Cap'+str(j),(x,.069,z),'Hips')
                self.lathe((x,0,z),[(0,.19*h,.198*h,IVORY),(.184*h,.291*h,.26*h,IVORY),(.55*h,.176*h,.177*h,'ffc089'),
                                      (.701*h,.18*h,.18*h,'b36c6a')],12)
                start = len(self.points)
                self.lathe((x,0,z),[(.64*h,.146*h,.149*h,'fff9df'),(.6*h,.49*h,.49*h,'ff9bf5'),
                                      (.65*h,.511*h,.511*h,'783598'),(.872*h,.369*h,.369*h,'9b44da'),
                                      (h,.109*h,.109*h,'d077ff')],16,ripple=.016)
                self.lights = getattr(self,'lights',set()) | set(range(start,start+32))
                start = len(self.points)
                for k in range(10):
                    a = 2.4*k
                    d = .251 if k%3==0 else .392
                    height = .914 if k%3==0 else .797
                    self.oval((x+d*h*sin(a),h*height,z+d*h*cos(a)),(.05*h,.029*h,.057*h),'ffdeff',6,3,(-.852,a,0))
                self.lights.update(range(start,len(self.points)))
                for s in [-1,1]:
                    self.eye((x+.107*s*h,.459*h,z+.167*h),.046*h)
                    self.oval((x+.161*s*h,.411*h,z+.154*h),(.037*h,.021*h,.023*h),'f89581',5,3)
                    self.oval((x+.118*s*h,.059*h,z+.168*h),(.087*h,.064*h,.106*h),IVORY,6,3)
                    self.oval((x+s*.247*h,.313*h,z+.039*h),(.067*h,.112*h,.081*h),IVORY,7,3,(0,0,s*.517))
                self.path([(x+h*.051*k,.394*h+.023*h*abs(k),z+.221*h) for k in [-1,0,1]],.009*h,DARK,4)
