"""Finished population topology. +Z is forward, Y up. Coordinates are in body lengths."""
from forms import *
from pelt import PaintedAnimal

DARK,CREAM,PINK,GOLD,WOOD = '281e21','fff0d2','e38772','ecac3c','865236'


class Fauna(PaintedAnimal):
    def keep(self,start,weight=.19):
        self.details = getattr(self,'details',[])
        self.details.append((list(range(start,len(self.points))),weight))

    def dot(self,p,r,c,yaw=0):
        start = len(self.points)
        self.inset(p,r,r*.82,c,yaw,5,r*.31)
        self.keep(start,.82)

    def ear(self,base,axis,width,depth,skin,lining):
        # The inner and outer leaves have independent colours and a common rim.
        start = len(self.points)
        b,u = vec(base),vec(axis)
        side = vec((-u.y,u.x,0)).normalized()
        if side.cross(u).z>0:
            side.negate()
        outline = [b+u*t+side*width*w for t,w in [(0,0),(.24,-.73),(.59,-1),(.83,-.68),(1,0),(.81,.66),(.56,.96),(.24,.72)]]
        rim = [self.point(p,skin) for p in outline]
        inside = [self.point(p*.691+(b+.498*u)*.309+vec((0,0,depth*.464)),lining) for p in outline]
        self.join(rim,inside)
        for edge,offset,col in [(inside,-.094,blend(lining,'74362a',.65)),(rim[::-1],-1,skin)]:
            k = self.point(b+.498*u+vec((0,0,depth*offset)),col)
            for i in range(len(edge)):
                self.faces.append((edge[i-1],edge[i],k))

        self.keep(start,.31)

    def herd(self):
        cow,deer,goat,lamb = [self.name==n for n in ['cow','deer','goat','lost_lamb']]
        wool = lamb or self.name=='sheep'
        h = .695 if deer else .545 if wool else .61
        width = .254 if cow else .173 if deer else .219 if goat else .225 if lamb else .299
        depth = .266 if cow else .191 if deer else .244 if goat or lamb else .317
        coat = 'c07235' if deer else 'f5e3c4' if goat or wool else 'fff2df'
        mask = '553e37' if self.name=='sheep' else coat
        def pelt(v,col,k,j,a):
            if cow:
                v.x *= 1+.04*sin(5*a+k)
            if wool:
                v *= 1+.07*cos(5*a+k*2.91)
            if deer:
                col = linear('fff9ef')
            return v,col*(.955-.155*cos(a))
        profiles = [(-.497,.17,.012),(-.438,.789,.029),(-.307,1,.023),(-.147,.972,-.013),
                    (.063,.913,-.031),(.221,1,.004),(.342,.861,.018),(.437,.412,.055)]
        self.loft([((0,h+dy,z),width*r,depth*r,coat) for z,r,dy in profiles],
                  10 if cow or wool else 8,(pi/2,0,0),pelt)
        self.barrel(10 if cow or wool else 8)
        self.keep(0,.105)
        self.patches = {}
        fleece_start = len(self.points)
        if wool:
            # Rounded, interleaved tufts on the flanks and ridge of the back.
            for j in range(4):
                z = -.278+j*.183
                r = .91 if j in (0,3) else 1
                for k in range(3):
                    a = (k-1)*1.302+.294*sin(j*3.914)
                    pos = (.695*width*r*sin(a),h+.68*depth*r*cos(a),z+.037*sin(k*3.8))
                    self.bulb(pos,(.159,.155,.163),'fff2d5' if (j+k)%3 else 'ffe5c0',5,2,(0,0,-a))
            self.panel(fleece_start)
        for s in [-1,1]:
            for f in [-1,1]:
                shift = s*(.059 if deer else .034)
                z = f*.296+shift
                x = s*width*.543
                factor = .673 if deer else .813 if goat or lamb else 1
                leg = mask if wool else coat
                def legshape(v,col,k,j,a):
                    if k==2:
                        v.z -= .019
                    if k==5:
                        # Bury the shoulder ring inside the flank.
                        v.x -= .044*s
                        v.z -= .049*f
                    return v,col
                start = len(self.points)
                foot_start = len(self.faces)
                self.loft([((x,y,z+dz),w*factor,d*factor,c) for y,w,d,dz,c in [
                    (0,.077,.106,.027,'ba987d'),(.086,.064,.08,.015,leg),
                    (.107,.051,.063,.008,leg),(h*.49,.058,.071,-.089 if f<0 else .025,leg),
                    (h*.723,.096,.124 if f<0 else .097,.065 if f<0 else -.028,leg),
                    (h*1.015,.079,.092,-shift,coat)]],4,shape=legshape,phase=.52)
                if cow:
                    self.flank(start,-.498,.442,h,depth)
                for idx in range(foot_start,foot_start+5):
                    self.patches[idx] = '463230' if self.name!='sheep' else 'a0938b'
                self.keep(start,.111)
                self.details.append((list(range(start,start+12)),.237))
            if goat:
                tufts = len(self.points)
                for j in range(5):
                    z = .256-.139*j
                    self.sweep([(.139*s,h+.104,z),(.193*s,h-.047,z-.034),
                                (.174*s,h-.295+.049*cos(j*3.8),z-.183)],
                               [.077,.087,0],[coat,'eac897','c4905e'],4)
                self.panel(tufts)
        if cow:
            self.sweep([(0,h+.107,-.382),(0,h+.062,-.52),(.074,h-.201,-.567),(.114,h-.301,-.574),(.147,h-.395,-.61)],
                       [.034,.024,.027,.054,0],['fff4dc','ad794f',WOOD,'5a3025',DARK],5)
            self.bulb((0,h-.219,-.215),(.142,.11,.154),'dc9376',7)
        else:
            self.bulb((0,h+.018,-.463),(.087,.144,.075),CREAM,6,2,(-.64,0,0))
        y = h+(.449 if deer else .289 if goat else .247)
        self.sweep([(0,h,.217),(0,h+.102,.332),(0,y-.089,.424),(0,y,.475)],
                   [.193,.17,.121,.114],[coat,coat,mask,mask],7)
        if cow:
            collar = len(self.points)
            self.loft([((0,h+.094,.362),.185,.183,WOOD),((0,h+.149,.406),.174,.176,'6d3622')],
                      10,(.715,0,0),closed=False)
            self.keep(collar,.168)
            bell = len(self.points)
            self.lathe((0,h-.117,.528),[(0,.098,.097,'6b330f'),(.019,.104,.105,'ffcf51'),
                        (.037,.081,.081,'974314'),(.112,.056,.057,'fbb632'),(.138,.038,.039,'9a551b')],8)
            self.keep(bell,.484)
            self.bulb((0,h-.127,.528),(.029,.031,.029),'bf7a21',5,1)
            self.bare(collar)
            # Mirror the leather grain at the back and front of the collar.
            for i in range(20):
                self.samples[collar+i] = (234+17*(i//10),149+77*abs((i%10)/5-1))
            for i in range(40):
                self.samples[bell+i] = (234+17*(i//8)/4,149+77*abs((i%8)/4-1))
        if deer or goat:
            self.sweep([(0,y-.103,.538),(0,y-.191,.547),(0,y-(.374 if goat else .406),.612 if goat else .445)],
                       [.083,.071,0],[CREAM,'ffdeae',coat],6)
        r = .138 if deer else .159 if goat else .181
        muzzle = 'ef9d85' if cow else 'ebbf8d' if deer else mask
        def face(v,col,k,j,a):
            if cow and k<5:
                col = linear('fff7eb')
            if deer and cos(a)>.38:
                col = linear('ffdea2')
            return v,col*(.947-.173*cos(a))
        start = len(self.points)
        self.loft([((0,y+dy,z),w*r,d*r,col) for z,dy,w,d,col in [
            (.337,0,.39,.54,mask),(.432,.012,.961,1.057,mask),(.533,0,1,1,mask),
            (.614,-.014,.759,.776,mask),(.66,-.046,.638,.54,mask),
            (.714,-.071,.774 if cow else .537,.511,muzzle),
            (.78 if cow or goat else .758,-.076,.562 if cow else .351,.347,muzzle)]],9,(pi/2,0,0),face)
        self.panel(start,detail=True,front=True)
        self.keep(start,.155)
        if not cow:
            start = len(self.points)
            self.bulb((0,y-.052,.785 if goat else .762),(.049,.032,.034),PINK if lamb else DARK,5)
            self.bare(start)
            self.keep(start,.223)
        for s in [-1,1]:
            self.gaze((s*r*.727,y+.027,.614),.034 if deer else .042,s*.82,1.04)
            self.ear((s*.051,y+.06,.531),(s*.312,-.112 if wool else .139 if deer else .084,-.018),.076,.068,mask,'d38565')
            if cow:
                self.dot((s*.054,y-.062,.785),.026,'833c30',s*.204)
            if cow or goat:
                start = len(self.points)
                self.sweep([(.102*s,y+.109,.483),(.142*s,y+(.221 if goat else .186),.437),
                            (.198*s,y+(.335 if goat else .203),.35 if goat else .442),
                            (.238*s,y+(.366 if goat else .241),.21 if goat else .461),
                            (.244*s,y+(.239 if goat else .313),.094 if goat else .484)],
                           [.06,.049,.038,.023,0],[DARK,WOOD,'aa7958',WOOD,DARK],5)
                self.bare(start)
                self.keep(start,.223)
            if deer:
                self.sweep([(.061*s,y+.067,.455),(.121*s,y+.215,.422),(.274*s,y+.268,.391),
                            (.395*s,y+.284,.362),(.485*s,y+.363,.382),(.501*s,y+.476,.414)],
                           [.037,.04,.034,.028,.019,0],[WOOD,'774025',WOOD,WOOD,'ae7447','f5ce91'],4)
                for j in range(2):
                    x = .146+.146*j
                    self.sweep([(x*s,y+.224+.041*j,.412-.029*j),((x+.026)*s,y+.332,.424),((x-.012)*s,y+.445+.053*j,.487)],
                               [.029,.019,0],[WOOD,'a56338','f4c788'],4)
        if cow or goat:
            for j in [-1,0,1]:
                self.sweep([(.044*j,y+.114,.423),(.056*j,y+.178,.506),
                            (.059*j+.023,y+.108+.021*j,.656)],
                           [.057,.061,0],[CREAM,'fff6de','ebc087'],5)
        if wool:
            start = len(self.points)
            for j in [-1,0,1]:
                self.bulb((j*.097,y+.152-.024*abs(j),.54+.029*(1-abs(j))),
                          (.096,.084,.109),CREAM,6,2)
            self.panel(start,front=True,scale=.6)
            self.keep(start,.125)


    def foot(self,x,z,c,back=False):
        start = len(self.points)
        size = 1.27 if back else 1
        self.loft([((x,.002,z),.057,.075*size,blend(c,DARK,.224)),
                   ((x,.032,z+.012),.077,.113*size,c),
                   ((x,.071,z+.004),.071,.103*size,c),
                   ((x,.105,z-.041),.036,.051,c)],7)
        self.keep(start,.206)

    def whiskers(self,s,chin):
        start = len(self.points)
        for k in range(3):
            self.sweep([(.067*s,chin-.016*k,.529),
                        (s*(.215+k*.026),chin+.044-.052*k,.58+.022*k)],
                       [.0047,0],'eaccab' if k!=1 else 'ad7e57',3)
        self.keep(start,.62)

    def runner(self):
        name = self.name
        rabbit = name in ('snow_hare','rabbit')
        cat = name=='cat'
        squirrel = name=='squirrel'
        otter = name=='otter'
        c = {'rabbit':'ad7048','snow_hare':'f1eff3','cat':'ec8a33','marmot':'8c5e42',
             'otter':'794532','squirrel':'c45729'}[name]
        bib = 'dea860' if name=='marmot' else 'efc79f' if otter else CREAM
        neck = .647 if squirrel else .607 if cat else .543 if rabbit else .455 if otter else .498
        h = .387 if cat else .254 if otter else .294
        height = .173 if cat else .156 if otter else .231
        length = 1.163 if otter else .807 if squirrel else 1
        def pelt(v,col,k,j,a):
            col = linear('fff9ef')
            return v,col
        profile = [(-.439,0),(-.367,.756),(-.262,1),(-.137,1.009),(-.009,.968),
                   (.122,.846),(.233,.874),(.298,.719),(.358,0)]
        self.loft([((0,h+.03*cos(z*9+2.36),z*length),r*.196,r*height,c) for z,r in profile],
                  10,(pi/2,0,0),pelt)
        self.panel()
        self.loft([((0,h-.146,.234),.077,.089,bib),((0,h-.065,.251),.146,.135,bib),
                   ((0,neck-.103,.279),.158,.144,bib),((0,neck+.01,.319),.118,.102,c)],7)
        r = .181 if otter else .202
        def face(v,col,k,j,a):
            if k==1:
                col = blend(col,bib,.634)
            if cat:
                col = linear('ffeed5')
            return v,col
        start = len(self.points)
        self.loft([((0,neck+y,z),r*w,d,c) for y,z,w,d in [
            (-.163,.384,0,0),(-.123,.354,.754,.146),(-.053,.339,1,.19),
            (.033,.318,.972,.195),(.118,.294,.717,.151),(.168,.278,.454,.086),(.181,.272,0,0)]],10,shape=face)
        self.panel(start,front=True,detail=True)
        self.keep(start,.14)
        for s in [-1,1]:
            self.gaze((.121*s if not otter else .11*s,neck+.048,.467),.049 if cat else .042,.723*s,1.058)
            self.whiskers(s,neck-.037)
            start = len(self.points)
            self.bulb((.048*s,neck-.058,.49),(.072,.058,.064),bib,7)
            self.keep(start,.183)
            if rabbit or cat or squirrel:
                tip = DARK if name=='snow_hare' else c
                self.ear((s*.071,neck+.083,.316),
                         (s*((.244 if s<0 else .121) if rabbit else .127),.427 if rabbit else .211,-.139 if rabbit else -.053),
                         .104 if rabbit else .097,.111,tip,'ffae91' if name!='snow_hare' else 'edc7ca')
            else:
                start = len(self.points)
                self.bulb((.146*s,neck+.115,.286),(.069,.073,.058),c,6)
                self.keep(start,.12)
                self.inset((.158*s,neck+.137,.327),.035,.039,WOOD,s*.241,6)
            foot = '5b3728' if otter or name=='marmot' else 'ffd398' if squirrel or name=='rabbit' else CREAM
            start = len(self.points)
            if cat or otter:
                self.sweep([(.125*s,h+.042,-.245),(.146*s,.235,-.194),(.144*s,.137,-.267),(.144*s,.041,-.197)],
                           [.092,.089,.058,.047],[c,c,c,foot],6)
            else:
                self.bulb((.151*s,.233,-.147),(.137,.209,.213),c,8,3,(-.378,0,0))
            if cat or otter:
                self.flank(start,-.439*length,.358*length,h,height)
            else:
                self.panel(start,scale=.81)
                for i in range(start,len(self.points)):
                    self.colours[i] = linear('fff5ec')
            self.keep(start,.08)
            self.foot(.147*s,-.173 if cat or otter else -.061,foot,back=rabbit or squirrel)
            if squirrel:
                start = len(self.points)
                self.sweep([(.126*s,.43,.258),(.158*s,.335,.399),(.081*s,.411,.49)],
                           [.081,.059,.041],c,6)
                self.bulb((.073*s,.416,.497),(.048,.046,.065),foot,5)
                self.keep(start,.104)
            else:
                start = len(self.points)
                z = .269+.046*s
                self.sweep([(.091*s,h-.008,.174),(.153*s,.223,.162),(.148*s,.131,z-.032),(.151*s,.041,z)],
                           [.08,.066,.048,.041],[c,c,c,foot],6)
                if cat or otter:
                    self.flank(start,-.439*length,.358*length,h,height)
                self.keep(start,.109)
                self.foot(.151*s,z+.031,foot)
        start = len(self.points)
        self.bulb((0,neck-.021,.547),(.039,.028,.027),PINK if cat or rabbit else DARK,5)
        self.keep(start,.321)
        if rabbit:
            self.bulb((0,h+.032,-.401),(.13,.129,.136),CREAM,8,3)
        elif cat or squirrel:
            if squirrel:
                start = len(self.points)
                self.bulb((0,.427,.52),(.078,.096,.076),WOOD,6)
                self.bulb((0,.491,.52),(.086,.033,.089),DARK,6,1)
                self.keep(start,.116)
                z = [-.22,-.389,-.525,-.565,-.554,-.479,-.337,-.201,-.112,-.084,-.063]
                y = [.199,.226,.339,.503,.694,.806,.875,.878,.83,.747,.665]
                radii = [.068,.117,.141,.173,.203,.2,.193,.158,.113,.069,0]
            else:
                z = [-.257,-.417,-.554,-.586,-.586,-.584,-.538,-.456,-.385,-.343,-.339]
                y = [.394,.359,.425,.553,.704,.809,.908,.954,.931,.876,.832]
                radii = [.06,.063,.065,.061,.062,.062,.066,.067,.062,.053,0]
            start = len(self.points)
            self.sweep([(.084*sin(j*.561),y[j],z[j]) for j in range(len(z))],radii,
                       [CREAM if k>=9 else '963824' if cat and k%2 else c for k in range(len(z))],7)
            if squirrel:
                self.panel(start)
                for i in range(start,len(self.points)):
                    self.colours[i] = linear('fffafa')
            self.keep(start,.104)
        else:
            start = len(self.points)
            self.sweep([(0,h,-.34),(0,.172,-.509),(.026,.09,-.703),(.124,.057,-.881),
                        (.248,.043,-.944),(.355,.054,-.919)],[.132,.113,.083,.05,.029,0],c,7)
            self.panel(start,scale=.62)
            for i in range(start,len(self.points)):
                self.colours[i] = linear('ffede5')


    def feather(self,a,b,w,c,axis):
        """Folded vane, tapering to a tip. Tint the ridge separately from the barbs."""
        u,v = vec(a),vec(b)
        n = (v-u).normalized()
        normal = vec(axis)
        across = n.cross(normal).normalized()*w
        ridge = across.cross(n).normalized()*w*.381
        prev = None
        for f,r in [(0,.171),(.433,1),(.731,.862)]:
            center = u.lerp(v,f)+normal*(.072 if abs(normal.x)>.6 and self.name in ('crow','egret','duck','pigeon','gull','hen') else .008)*sin(pi*f)
            ring = [self.point(center+p*r,linear(c)*value) for p,value in
                    [(ridge,1.26),(across,.72),(-ridge,.621),(-across,.802)]]
            if prev:
                self.join(prev,ring)
            prev = ring
        tip = self.point(v,linear(c)*.824)
        for j in range(4):
            self.faces.append((prev[j-1],prev[j],tip))

    def bird(self):
        name = self.name
        hen,tall,duck,eagle = [name==key for key in ('hen','egret','duck','eagle')]
        body,head,wing,tip = {
            'hen':('c9692b','ed994b','b34c24','88401f'),
            'egret':('fff5eb','fff9f0','f1eae7','ead8c9'),
            'pigeon':('b6aeb4','455e70','c5c3db','3a3a53'),
            'crow':('2e253d','292332','796f9d','241c35'),
            'gull':('fff4de','fffbef','9da2b2','403843'),
            'duck':('bb875c','165f4a','fff0dc','514439'),
            'eagle':('5c3830','fff4df','644232','302433')}[name]
        h = .682 if tall else .343
        y = h+(.559 if tall else .161 if eagle else .341 if hen else .269)
        def breast(v,col,k,j,a):
            if cos(a)>.598:
                col = blend(body,CREAM,.71 if duck or name=='pigeon' else .117)
            if duck and k>4:
                col = linear('713721')
            return v,col
        self.loft([((0,h+dy,z),r*.211,r*(.226 if hen else .179),body) for z,dy,r in [
            (-.441,.124,0),(-.31,.064,.569),(-.161,.026,.886),(.019,0,1),
            (.195,.028,.923),(.306,.085,.738),(.382,.128,.388),(.391,.176,0)]],
            9,(pi/2,0,0),breast)
        self.panel(detail=True)
        if tall:
            self.sweep([(0,h,.214),(0,h+.113,.298),(0,h+.211,.364),(0,h+.357,.23),
                        (0,h+.452,.223),(0,y,.339)],[.126,.111,.075,.063,.069,.079],head,7)
            for s in [-1,1]:
                self.sweep([(.033*s,y+.074,.308),(.047*s,y+.103,.168),(.073*s,y+.064,.026)],
                           [.029,.023,0],CREAM,4)
        elif not eagle:
            throat = '7e628b' if name=='pigeon' else CREAM if duck else body
            self.loft([((0,h+.059,.214),.136,.142,body),((0,y-.142,.269),.134,.126,body),
                       ((0,y-.103,.313),.123,.131,throat),((0,y-.075,.327),.119,.125,'357370' if name=='pigeon' else head),
                       ((0,y,.349),.109,.115,head)],9,closed=False)
        else:
            self.sweep([(0,h,.183),(0,y,.342)],[.161,.127],head,7)
        self.bulb((0,y,.361),(.141,.131,.161),head,12,5)
        bill = DARK if name in ('crow','pigeon') else GOLD
        reach = .846 if tall else .619 if name=='pigeon' else .726 if duck else .681 if name in ('crow','gull') else .644
        beak = len(self.points)
        self.loft([((0,y+dy,z),w,d,c) for z,dy,w,d,c in [
            (.473,-.004,.074,.058,bill),(.543,-.006,.067 if duck else .048,.034,bill),
            (reach-.04,-.027,.084 if duck else .024,.026,bill),
            (reach,-.062 if eagle else -.039,.045 if duck else .005,.012,'b43e21' if name=='gull' else bill)]],
            7,(pi/2,0,0))
        self.bare(beak)
        for s in [-1,1]:
            self.gaze((s*.107,y+.021,.447),.031 if not eagle else .036,1.018*s)
            feet = GOLD if duck or hen or eagle else DARK if tall or name=='crow' else 'd97365'
            if eagle:
                wing_start = len(self.points)
                self.sweep([(.146*s,h,.042),(.479*s,h+.133,.043),(.841*s,h+.347,.063)],
                           [.123,.143,.068],wing,6)
                for j in range(9):
                    a = .234+j*.078
                    self.feather((s*a,h+.039*j,.124),(s*(a+.141+j*j*.004),h+.038*j+j*j*.006,-.426+.034*j),
                                 .12,blend(wing,tip,j*.119),(0,1,0))
                self.panel(wing_start,top=True)
                self.sweep([(.113*s,h-.037,.061),(.152*s,h-.168,.113),(.158*s,h-.183,.176)],
                           [.052,.039,.018],feet,4,True)
            else:
                feet_start = len(self.points)
                self.sweep([(.084*s,h-.114,.011),(.092*s,h*.454,-.061),(.096*s,.037,-.012),
                            (.096*s,.019,.131)],[.042,.024,.017,.004],feet,5)
                for j in [-1,1]:
                    self.sweep([(.096*s,.035,-.018),(.093*s+j*.069,.015,.092)],[.02,0],feet,4)
                if duck or name=='gull':
                    self.bulb((.096*s,.021,.049),(.084,.019,.103),feet,6)
                self.bare(feet_start)
                self.keep(feet_start,.201)
                wing_start = len(self.points)
                self.bulb((s*.152,h+.049,.022),(.093,.127,.216),wing,8,3,(-.171,0,0))
                for j in range(5):
                    shade = blend(wing,tip,.069+j*.108)
                    self.feather((s*.152,h-.047+j*.031,.109),
                                 (s*(.161-j*.012),h-.044+j*.046,-.231-.054*j),.076,shade,(s,0,0))
                self.panel(wing_start)
        for j in range(-2,3):
            self.feather((.023*j,h+.036,-.207),(.062*j,h+(.39-.034*abs(j) if hen else .068),-.432 if hen else -.583+.019*abs(j)),
                         .079,CREAM if eagle else tip,(0,1,0))
        if hen:
            for j in range(4):
                self.bulb((0,y+.131,.246+j*.066),(.039,.091-.011*j,.069),'de3429',5)
            self.bulb((0,y-.099,.478),(.049,.089,.043),'bd2424',6)


    def fish(self):
        name = self.name
        trout = name=='jump_fish'
        salmon = name=='salmon'
        flank,back,fin = {
            'koi':('fff7df','efd7ad','f89c64'),'canal_fish':('cfccbb','526285','786c72'),
            'jump_fish':('dca775','675a39','ba7041'),'salmon':('dd593e','862838','794039')}[name]
        def sheen(v,col,k,j,a):
            col = blend(flank,back,max(0,-cos(a)))
            if k>7 and salmon:
                col = blend(col,'716252',.74)
            if cos(a)>.3:
                col = blend(col,CREAM,.618*cos(a))
            if k in (3,4,5,6,7):
                v.y += .012*(j%2)
            return v,col
        profile = [(-.334,.038),(-.274,.048),(-.196,.084),(-.134,.116),(-.062,.144),(.017,.159),
                   (.094,.156),(.178,.142),(.219,.134),(.278,.12),(.376,.089),(.463,.036)]
        self.loft([((0,.016*sin(9*z),z),r*.662,r*(.892 if salmon or trout else 1.041),flank)
                   for z,r in profile],12,(pi/2,0,0),sheen)
        self.barrel(12)
        # Pleated, double-sided tail lobes, swept dorsal and pectoral fins.
        for s in [-1,1]:
            fin_start = len(self.points)
            for j in range(4):
                end = -.49+.026*abs(j-2)
                self.feather((0,.014*s,-.274),(0,s*(.068+.031*j),end),.032,
                             blend(fin,CREAM,.131*j),(1,0,0))
            self.panel(fin_start,detail=True)
            fin_start = len(self.points)
            self.feather((.069*s,-.034,.199),(.156*s,-.127,.023),.039,fin,(s,0,0))
            self.panel(fin_start,detail=True)
            fin_start = len(self.points)
            self.feather((.041*s,-.071,-.024),(.087*s,-.162,-.194),.045,fin,(s,0,0))
            self.panel(fin_start,detail=True)
            self.gaze((.071*s,.043,.318),.032,1.211*s)
            lip = len(self.points)
            self.sweep([(.047*s,.098,.261),(.091*s,.032,.232),(.083*s,-.048,.244),(.052*s,-.09,.286)],
                       [.006,.009,.006,0],blend(fin,DARK,.51),4)
            self.sweep([(.046*s,-.014,.397),(.038*s,-.026,.435),(0,-.03,.472)],
                       [.003,.009,.006],DARK,4)
            self.bare(lip)
        fin_start = len(self.points)
        self.feather((0,.119,.11),(0,.223,-.156),.066,fin,(1,0,0))
        self.panel(fin_start,detail=True)

    def odd(self):
        if self.name=='glow_snail':
            self.loft([((0,y,z),w,d,c) for y,w,d,z,c in [
                (0,.119,.427,-.04,'bc7440'),(.046,.162,.51,-.046,'e69149'),
                (.103,.143,.449,-.019,'ffd57a'),(.173,.093,.168,.278,'ffcd89'),
                (.291,.106,.114,.349,'efad57'),(.343,.064,.071,.368,'ffe4a2')]],10)
            shell = len(self.points)
            self.bulb((0,.327,-.103),(.237,.296,.316),'a9ffdf',10,4)
            self.panel(shell)
            for s in [-1,1]:
                pts,colors,radii = [],[],[]
                for j in range(20):
                    angle = j*.574
                    r = .015+j*.0121
                    pts.append((s*(.251-.092*(j/19)**2),.337+r*cos(angle),-.11+r*sin(angle)))
                    colors.append('a4ffcf' if j%3 else 'ebf9ac')
                    radii.append(.022+j*.00068)
                self.sweep(pts,radii,colors,4)
                self.sweep([(.052*s,.253,.383),(.096*s,.398,.428),(.132*s,.531,.449)],
                           [.031,.019,.023],'e8a04f',5)
                self.bulb((.132*s,.531,.449),(.052,.057,.052),'ffc469',6)
                self.gaze((.146*s,.543,.49),.027,s*.468)
        elif self.name=='frog':
            self.bulb((0,.147,-.043),(.197,.141,.251),'73a432',10,4)
            self.bulb((0,.163,.107),(.194,.137,.195),'f5d67e',9,3)
            self.bulb((0,.236,.101),(.239,.107,.209),'a7c934',10,4)
            self.panel()
            for s in [-1,1]:
                self.bulb((.188*s,.12,-.117),(.137,.116,.177),'739c31',8,3,(.139,s*.268,0))
                self.sweep([(.136*s,.169,.096),(.205*s,.071,.115),(.212*s,.029,.237)],
                           [.053,.036,.026],'719536',6)
                self.sweep([(.156*s,.09,-.186),(.256*s,.045,-.091),(.253*s,.028,.099)],
                           [.079,.049,.034],'b8c844',6)
                self.bulb((.136*s,.314,.152),(.091,.093,.088),'8eb431',7,3)
                self.gaze((.147*s,.329,.231),.059,s*.457)
                self.sweep([(0,.209,.311),(.123*s,.213,.283),(.191*s,.236,.204)],
                           [.005,.006,0],'553628',4)
                for j in [-1,0,1]:
                    self.sweep([(.211*s,.028,.218),(.212*s+.054*j,.018,.317-.026*abs(j))],
                               [.021,.012],'dbab39',4,True)
        elif self.name=='bee':
            self.loft([((0,.044*sin(i*.426),z),r,r,c) for i,(z,r,c) in enumerate([
                (-.372,0,DARK),(-.279,.087,DARK),(-.212,.108,GOLD),(-.156,.123,GOLD),
                (-.116,.133,DARK),(-.053,.124,DARK),(-.009,.102,GOLD),(.047,0,DARK)])],8,(pi/2,0,0))
            self.bulb((0,.093,.089),(.138,.147,.147),'bd742c',7,3)
            self.bulb((0,.079,.242),(.129,.121,.108),'452d29',7,2)
            for s in [-1,1]:
                self.gaze((.089*s,.104,.312),.052,s*.788,1.289)
                self.sweep([(.043*s,.131,.267),(.089*s,.254,.312),(.123*s,.267,.398)],
                           [.011,.009,0],DARK,4)
                for j in [0,1]:
                    wing_start = len(self.points)
                    self.feather((.061*s,.176,.123),((.542-.163*j)*s,.376-.099*j,.159-.329*j),.122,
                                 'e0f3ef' if j==0 else 'adcbd3',(0,1,0))
                    self.panel(wing_start,top=True)
                for j in range(3):
                    self.sweep([(.079*s,.041,.174-.104*j),(.173*s,-.059,.158-.126*j),
                                (.189*s,-.156,.19-.177*j)],[.024,.018,0],GOLD if j==2 else DARK,4)
        else:
            self.bulb((0,0,-.036),(.154,.174,.265),'683e35',7,2)
            self.bulb((0,.078,.169),(.147,.136,.142),'7c4b42',8,3)
            self.bulb((0,.041,.282),(.069,.047,.034),'d78474',6)
            for s in [-1,1]:
                self.gaze((s*.077,.105,.284),.029,s*.437)
                self.ear((.071*s,.111,.197),(.091*s,.212,-.051),.078,.073,'6c3831','c17668')
                wing_start = len(self.points)
                # Cambered membrane spans the fingers with a scalloped trailing edge.
                last = None
                for j in range(10):
                    f = j/9
                    d = .213*sin(f*2.875)
                    length = (.306+.166*(1-f))*(1-f**4)
                    x = s*(.072+.799*f)
                    row = []
                    for k in range(3):
                        row.append(self.point((x,d+.04*(k%2)-.064*k,.144-.5*length*k+.073*sin(pi*j/3)**2*k),
                                              '503040' if j%3==0 else '8d5147'))
                    if last:
                        for k in range(2):
                            face = (last[k],row[k],row[k+1],last[k+1])
                            self.faces.append(face if s>0 else face[::-1])
                            self.faces.append(tuple(self.point(self.points[q]-vec((0,.009,0)),self.colours[q])
                                                    for q in (face[::-1] if s>0 else face)))
                    last = row
                self.panel(wing_start,top=True)
                self.sweep([(.076*s,0,.138),(.341*s,.173,.147),(.527*s,.217,.154),
                            (.707*s,.176,.141),(.884*s,.053,.141)],[.044,.033,.026,.018,0],'572c2b',4)
