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

    def mammal_body(self,h):
        self.bone('Hips',(0,h,-.18))
        self.bone('Chest',(0,h,-.048),'Hips')
        self.weights = {}
        self.part = 'Hips'

    def chest_weights(self,start):
        # Fade out the breathing motion towards the pelvis.
        for i in range(start,len(self.points)):
            w = min(1,max(0,(self.points[i].z+.18)*2.5))
            if w:
                self.weights[i] = {'Hips':1-w,'Chest':w}

    def limb(self,start,side,hind,pivots,rings,n):
        key = ('Left' if side>0 else 'Right')+('Hind' if hind else 'Fore')
        names = [key+label for label in ('Thigh','Shin','Paw')]
        for j,p in enumerate(pivots):
            self.bone(names[j],p,'Hips' if not j else names[j-1])
        # Each loft ring bends as a unit at the ankle and knee. The final
        # ring stays buried inside the flank as the upper leg swings.
        for j,(a,b,c) in enumerate(rings):
            for i in range(start+j*n,start+(j+1)*n):
                self.weights[i] = {k:w for k,w in zip(names+['Hips'],(a,b,c,1-a-b-c)) if w>1e-6}
        self.part = 'Hips'

    def herd(self):
        cow,deer,goat,lamb = [self.name==n for n in ['cow','deer','goat','lost_lamb']]
        wool = lamb or self.name=='sheep'
        h = .671 if deer else .509 if wool else .573
        self.mammal_body(h)
        width = .254 if cow else .173 if deer else .219 if goat else .225 if lamb else .299
        depth = .266 if cow else .191 if deer else .244 if goat or lamb else .317
        coat = 'c07235' if deer else 'f5e3c4' if goat or wool else 'fff2df'
        mask = '553e37' if self.name=='sheep' else coat
        def pelt(v,col,k,j,a):
            if cow:
                v.x *= 1+.04*sin(5*a+k)
            if wool:
                v *= 1+.035*cos(5*a+k*2.91)
            if deer:
                col = linear('fff9ef')
            return v,col*(.955-.155*cos(a))
        profiles = [(-.507,.241,.035),(-.45,.778,.021),(-.318,1,.02),(-.151,.984,.004),
                    (.048,.946,-.011),(.203,1,.001),(.343,.878,.021),(.438,.448,.059)]
        self.loft([((0,h+dy,z),width*r,depth*r,coat) for z,r,dy in profiles],
                  10 if cow or wool else 8,(pi/2,0,0),pelt)
        self.barrel(10 if cow or wool else 8)
        self.keep(0,.105)
        self.patches = {}
        fleece_start = len(self.points)
        if wool:
            # Rounded, interleaved tufts on the flanks and ridge of the back.
            for j in range(3):
                z = -.24+j*.235
                r = .951 if j in (0,2) else 1
                for k in range(3):
                    a = (k-1)*1.302+.294*sin(j*3.914)
                    pos = (.601*width*r*sin(a),h+.538*depth*r*cos(a),z+.035*sin(k*3.8))
                    self.bulb(pos,(.146,.159,.186),'fff2d5' if (j+k)%3 else 'ffe5c0',5,2,(0,0,-a))
            self.panel(fleece_start)
        self.chest_weights(0)
        for s in [-1,1]:
            for f in [-1,1]:
                # A diagonal pair of hooves advanced, the opposite pair braced.
                hind = f<0
                shift = s*f*(.057 if deer else .037)
                z = f*.283
                x = s*width*(.517 if wool else .548)
                factor = .674 if deer else .864 if goat or lamb else 1
                leg = mask if wool else coat
                start = len(self.points)
                foot_start = len(self.faces)
                n = 5
                # The fetlock sits behind the toe. The hock bends back from the
                # thigh, while the front cannon bone rises to a forward knee.
                profile = [
                    (0,.088,.116,shift+.033,.008,'c29d78'),
                    (.072,.077,.092,shift+.014,.008,leg),
                    (.104,.063,.071,shift-.011,.004,leg),
                    (h*.46,.062,.076,shift*.63+(-.069 if hind else .024),.003,leg),
                    (h*.719,.116,.151 if hind else .131,.04 if hind else -.022,.003,leg),
                    (h*1.052,.089,.109,-.042*f,-.048,coat)]
                self.loft([((x+dx*s,y,z+dz),w*factor,d*factor,c)
                           for y,w,d,dz,dx,c in profile],n,phase=pi/n)
                self.limb(start,s,hind,
                          [(x,h*.94,z-.016*f),(x,h*.46,z+profile[3][3]),(x,.089,z+shift)],
                          [(0,0,1),(0,0,1),(0,.75,.25),(.48,.52,0),(1,0,0),(.32,0,0)],n)
                if cow:
                    self.flank(start,-.498,.442,h,depth)
                for idx in range(foot_start,foot_start+n+1):
                    self.patches[idx] = '483534' if self.name!='sheep' else '493a38'
                self.keep(start,.133)
                self.details.append((list(range(start,start+2*n)),.248))
            if goat:
                tufts = len(self.points)
                for j in range(5):
                    z = .256-.139*j
                    self.sweep([(.139*s,h+.104,z),(.193*s,h-.047,z-.034),
                                (.174*s,h-.295+.049*cos(j*3.8),z-.183)],
                               [.077,.087,0],[coat,'eac897','c4905e'],4)
                self.panel(tufts)
                self.chest_weights(tufts)
        self.bone('Tail',(0,h+.079,-.422),'Hips')
        if cow:
            self.sweep([(0,h+.107,-.382),(0,h+.062,-.52),(.074,h-.201,-.567),(.114,h-.301,-.574),(.147,h-.395,-.61)],
                       [.034,.024,.027,.054,0],['fff4dc','ad794f',WOOD,'5a3025',DARK],5)
            self.part = 'Hips'
            self.bulb((0,h-.219,-.215),(.142,.11,.154),'dc9376',7)
        else:
            self.bulb((0,h+.018,-.463),(.087,.144,.075),CREAM,6,2,(-.64,0,0))
        y = h+(.457 if deer else .302 if goat else .269)
        self.bone('Neck',(0,h,.258),'Chest')
        self.sweep([(0,h,.217),(0,h+.102,.332),(0,y-.089,.424),(0,y,.475)],
                   [.199,.184,.144,.127],[coat,coat,mask,mask],7)
        if cow:
            collar = len(self.points)
            self.loft([((0,h+.094,.362),.185,.183,WOOD),((0,h+.149,.406),.174,.176,'6d3622')],
                      10,(.715,0,0),closed=False)
            self.keep(collar,.168)
            self.bone('Bell',(0,h+.019,.528),'Neck')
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
        self.bone('Head',(0,y-.048,.437),'Neck')
        if deer or goat:
            self.sweep([(0,y-.103,.538),(0,y-.191,.547),(0,y-(.374 if goat else .406),.612 if goat else .445)],
                       [.083,.071,0],[CREAM,'ffdeae',coat],6)
        r = .143 if deer else .163 if goat else .186
        muzzle = 'ef9d85' if cow else 'ebbf8d' if deer else mask
        def face(v,col,k,j,a):
            if cow and k<5:
                col = linear('fff7eb')
            if deer and cos(a)>.38:
                col = linear('ffdea2')
            return v,col*(.947-.173*cos(a))
        start = len(self.points)
        self.loft([((0,y+dy,z),w*r,d*r,col) for z,dy,w,d,col in [
            (.337,0,.44,.611,mask),(.438,.013,.958,1.045,mask),(.533,.002,1,1,mask),
            (.603,-.009,.852,.856,mask),(.653,-.03,.676,.649,mask),
            (.707,-.062,.819 if cow else .579,.559,muzzle),
            (.761 if cow or goat else .738,-.069,.771 if cow else .506,.464,muzzle),
            (.795 if cow or goat else .774,-.069,.513 if cow else .303,.312,muzzle)]],10,(pi/2,0,0),face)
        self.panel(start,detail=True,front=True)
        self.keep(start,.247)
        if not cow:
            start = len(self.points)
            self.bulb((0,y-.044,.793 if goat else .771),(.049,.032,.034),PINK if lamb else DARK,5)
            self.bare(start)
            self.keep(start,.223)
        for s in [-1,1]:
            self.gaze((s*r*.767,y+.026,.612),.035 if deer else .041,s*.861,1.055)
            self.bone('LeftEar' if s>0 else 'RightEar',(s*.102,y+.06,.531),'Head')
            self.ear((s*.051,y+.06,.531),(s*.312,-.112 if wool else .139 if deer else .084,-.018),.076,.068,mask,'d38565')
            self.part = 'Head'
            if cow:
                self.dot((s*.057,y-.057,.802),.029,'823d34',s*.264)
            if lamb or cow or goat:
                smile = len(self.points)
                z = .795 if cow or goat else .774
                self.sweep([(0,y-.107,z+.001),(.041*s,y-.108,z-.003),(.075*s,y-.089,z-.036)],
                           [.004,.006,0],'754033',3)
                self.keep(smile,.313)
            if cow or goat:
                start = len(self.points)
                self.sweep([(.102*s,y+.109,.483),(.139*s,y+(.221 if goat else .179),.437),
                            (.198*s,y+(.335 if goat else .203),.35 if goat else .442),
                            (.241*s,y+(.341 if goat else .243),.208 if goat else .461),
                            (.24*s,y+(.217 if goat else .29),.106 if goat else .484)],
                           [.06,.049,.038,.023,0],[DARK,WOOD,'aa7958',WOOD,DARK],5)
                self.bare(start)
                self.keep(start,.259)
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
                          (.108,.083,.118),CREAM,6,2)
            self.panel(start,front=True,scale=.6)
            self.keep(start,.155)


    def paw(self,s,z,foot,coat,h,*,hind=False):
        # A single contour from toes to shoulder avoids a ball joint above
        # the foot and leaves a broad sole even after reduction.
        cat = self.name=='cat'
        sit = hind and self.name not in ('cat','otter')
        x = s*(.153 if hind else .135)
        toe = .156 if sit else .115
        start = len(self.points)
        rows = [((x,.002,z),.069,.84*toe,blend(foot,DARK,.181)),
                ((x,.039,z+.03),.089,toe*1.13,foot),
                ((x,.082,z+.016),.074,.84*toe,foot)]
        if sit:
            rows.append(((x,.124,z-.06),.072,.086,coat))
        elif hind:
            rows.extend([((x,.126,z-.064),.059,.076,coat),
                         ((x,.189 if cat else .159,z-.098),.081,.087,coat),
                         ((x*.947,h*.757,z-.01),.104,.147,coat),
                         ((x*.756,h+.056,z-.039),.089,.125,coat)])
        else:
            rows.extend([((x,.143,z-.05),.061,.074,coat),
                         ((.129*s,h*.709,.202),.083,.097,coat),
                         ((.086*s,h+.077,.169),.091,.106,coat)])
        self.loft(rows,6,phase=.09)
        if sit:
            # The folded hind leg has a separate, overlapping haunch.
            self.limb(start,s,True,[(x,h,-.182),(x,.158,-.133),(x,.066,z)],
                      [(0,0,1),(0,0,1),(0,.22,.78),(.18,.82,0)],6)
        else:
            if hind:
                pivots = [(x,h+.019,-.195),rows[4][0],(x,.072,z)]
                weights = [(0,0,1),(0,0,1),(0,.5,.5),(0,1,0),(.42,.58,0),(1,0,0),(.33,0,0)]
            else:
                pivots = [(x,h+.044,.217),(x,.156,z-.05),(x,.072,z)]
                weights = [(0,0,1),(0,0,1),(0,.62,.38),(.52,.48,0),(1,0,0),(.33,0,0)]
            self.limb(start,s,hind,pivots,weights,6)
        # No atlas seam across a knee. A continuous fur patch keeps the paws
        # free of bands stretched from the flank into the underside of the foot.
        self.keep(start,.167)
        self.details.append((list(range(start,start+18)),.34))

    def whiskers(self,s,chin):
        start = len(self.points)
        for k in range(3):
            self.sweep([(.067*s,chin-.016*k,.529),
                        (s*(.215+k*.026),chin+.044-.052*k,.58+.022*k)],
                       [.0047,0],'eaccab' if k!=1 else 'ad7e57',3)
        self.keep(start,.41)

    def runner(self):
        name = self.name
        rabbit = name in ('snow_hare','rabbit')
        cat = name=='cat'
        squirrel = name=='squirrel'
        otter = name=='otter'
        c = {'rabbit':'ad7048','snow_hare':'f1eff3','cat':'ec8a33','marmot':'8c5e42',
             'otter':'794532','squirrel':'c45729'}[name]
        bib = 'dea860' if name=='marmot' else 'efc79f' if otter else CREAM
        neck = .664 if squirrel else .611 if cat else .527 if rabbit else .446 if otter else .484
        h = .359 if cat else .274 if otter else .291
        self.mammal_body(h)
        height = .18 if cat else .164 if otter else .236
        length = 1.163 if otter else .807 if squirrel else 1
        # The shoulder slopes into the nape. Seated animals carry their
        # weight over the haunches and stretch upward to the front paws.
        profile = [(-.439,0,0),(-.369,.717,.021),(-.248,1,.047),(-.123,1.031,.017),
                   (.027,.978,-.005),(.136,.919,.021),(.232,.842,.061),(.319,.677,.086),(.39,0,.109)]
        self.loft([((0,h+rise+(max(0,z)*.4 if squirrel else 0),z*length),
                    r*(.193 if cat else .208),r*height,'fff9ef') for z,r,rise in profile],
                  10,(pi/2,0,0))
        self.panel()
        self.keep(0,.084)
        self.chest_weights(0)
        self.bone('Neck',(0,h+.016,.21),'Chest')
        self.loft([((0,h-.133,.207),.113,.128,bib),((0,h-.036,.229),.174,.168,bib),
                   ((0,neck-.122,.256),.169,.166,bib),((0,neck+.032,.281),.126,.124,c)],8)
        self.bone('Head',(0,neck-.05,.288),'Neck')
        r = .19 if otter else .207
        def face(v,col,k,j,a):
            if k==1:
                col = blend(col,bib,.634)
            if cat:
                col = linear('ffeed5')
            return v,col
        start = len(self.points)
        self.loft([((0,neck+y,z),r*w,d,c) for y,z,w,d in [
            (-.163,.366,0,0),(-.123,.351,.769,.149),(-.047,.337,1,.191),
            (.031,.317,.987,.201),(.096,.299,.856,.181),(.157,.287,.561,.118),(.184,.28,0,0)]],12,shape=face)
        self.panel(start,front=True,detail=True)
        self.keep(start,.193)
        for s in [-1,1]:
            self.gaze((.119*s if not otter else .108*s,neck+.034,.464),.048 if cat else .043,.692*s,1.068)
            self.whiskers(s,neck-.037)
            start = len(self.points)
            self.bulb((.047*s,neck-.058,.49),(.072,.055,.067),bib,7)
            self.keep(start,.183)
            self.bone('LeftEar' if s>0 else 'RightEar',(s*.112,neck+.118,.307),'Head')
            if rabbit or cat or squirrel:
                ear = len(self.points)
                self.ear((s*.071,neck+.083,.316),
                         (s*((.232 if s<0 else .123) if rabbit else .134),
                          .437 if rabbit else .226 if squirrel else .194,
                          -.161 if rabbit else -.048),
                         .099 if rabbit else .089,.105,c,'ffae91' if name!='snow_hare' else 'eabac0')
                if name=='snow_hare':
                    for i in range(ear,len(self.points)):
                        if self.points[i].y>neck+.405:
                            self.colours[i] = linear('463842')
            else:
                start = len(self.points)
                self.bulb((.146*s,neck+.115,.286),(.069,.073,.058),c,6)
                self.keep(start,.12)
                self.inset((.158*s,neck+.137,.327),.035,.039,WOOD,s*.241,6)
            foot = '5b3728' if otter or name=='marmot' else 'ffd398' if squirrel or name=='rabbit' else CREAM
            self.part = 'Hips'
            if not cat and not otter:
                self.part = ('Left' if s>0 else 'Right')+'HindThigh'
                start = len(self.points)
                self.bulb((.142*s,.223,-.134),(.14,.214,.233),'fff5ec',8,3,(-.39,0,0))
                self.panel(start,scale=.819)
                self.keep(start,.093)
            self.part = 'Hips'
            self.paw(s,-.174+s*.047 if cat or otter else -.04,foot,c,h,hind=True)
            if squirrel:
                self.part = 'Chest'
                start = len(self.points)
                self.sweep([(.126*s,.463,.223),(.166*s,.346,.336),(.125*s,.372,.455),(.058*s,.422,.529)],
                           [.083,.071,.057,.048],c,6)
                self.bulb((.066*s,.415,.528),(.058,.053,.067),foot,5)
                self.keep(start,.29)
            else:
                self.paw(s,.287+s*(.067 if cat or otter else .017),foot,c,h)
            self.part = 'Head'
        start = len(self.points)
        self.loft([((0,neck-.054,.548),.009,.014,DARK),
                   ((0,neck-.012,.548),.043,.031,PINK if cat or rabbit else DARK),
                   ((0,neck+.003,.536),.031,.024,PINK if cat or rabbit else DARK)],6)
        self.bare(start)
        self.keep(start,.326)
        if rabbit:
            self.bone('Tail',(0,h+.02,-.339),'Hips')
            self.bulb((0,h+.032,-.401),(.13,.129,.136),CREAM,8,3)
        elif cat or squirrel:
            if squirrel:
                start = len(self.points)
                self.part = 'Chest'
                self.bulb((0,.431,.541),(.079,.096,.082),WOOD,6)
                self.bulb((0,.489,.541),(.084,.039,.092),'5b301a',6,1)
                self.keep(start,.28)
                z = [-.22,-.389,-.525,-.565,-.554,-.479,-.337,-.201,-.112,-.084,-.063]
                y = [.199,.226,.339,.503,.694,.806,.875,.878,.83,.747,.665]
                radii = [.088,.126,.159,.183,.201,.213,.194,.148,.116,.076,0]
            else:
                z = [-.257,-.417,-.554,-.586,-.586,-.584,-.538,-.456,-.385,-.343,-.339]
                y = [.378,.357,.419,.542,.666,.767,.852,.898,.901,.863,.812]
                radii = [.06,.063,.065,.061,.062,.062,.066,.067,.062,.053,0]
            start = len(self.points)
            self.bone('Tail',(0,y[0],z[0]),'Hips')
            self.sweep([(.084*sin(j*.561),y[j],z[j]) for j in range(len(z))],radii,
                       [CREAM if k>=9 else '963824' if cat and k%2 else c for k in range(len(z))],7)
            if squirrel:
                self.panel(start)
                for i in range(start,len(self.points)):
                    self.colours[i] = linear('fffafa')
            self.keep(start,.148)
            self.tail_tip(start,(.084*sin(4*.561),y[4],z[4]),4)
        elif name=='marmot':
            self.bone('Tail',(0,.191,-.353),'Hips')
            self.bulb((0,.16,-.411),(.103,.086,.154),'594034',7)
            self.part = 'Head'
            for s in (-1,1):
                self.box((.018*s,neck-.117,.509),(.017,.033,.017),CREAM)
        else:
            start = len(self.points)
            self.bone('Tail',(0,h,-.34),'Hips')
            self.sweep([(0,h,-.34),(0,.172,-.509),(.026,.09,-.703),(.124,.057,-.881),
                        (.248,.043,-.944),(.355,.054,-.919)],[.132,.113,.083,.05,.029,0],c,7)
            self.panel(start,scale=.62)
            for i in range(start,len(self.points)):
                self.colours[i] = linear('ffede5')
            self.tail_tip(start,(.026,.09,-.703),2)

    def tail_tip(self,start,pivot,ring):
        self.bone('TailTip',pivot,'Tail')
        for i in range(start,len(self.points)):
            w = min(1,max(0,((i-start)//7-ring+1)*.5))
            if w:
                self.weights[i] = {'Tail':1-w,'TailTip':w}


    def feather(self,a,b,w,c,axis):
        """Folded vane, tapering to a tip. Tint the ridge separately from the barbs."""
        u,v = vec(a),vec(b)
        n = (v-u).normalized()
        normal = vec(axis)
        across = n.cross(normal).normalized()*w
        ridge = across.cross(n).normalized()*w*.381
        prev = None
        # Rounded coverts, narrow flight primaries, soft tips on insect wings.
        rounded = self.name in ('hen','duck','gull','pigeon','bee')
        for f,r in [(0,.31),(.466,1),(.844 if rounded else .739,.745 if rounded else .662)]:
            center = u.lerp(v,f)+normal*(.058 if abs(normal.x)>.6 and self.name in ('crow','egret','duck','pigeon','gull','hen') else .008)*sin(pi*f)
            ring = [self.point(center+p*r,linear(c)*value) for p,value in
                    [(ridge,1.26),(across,.72),(-ridge,.621),(-across,.802)]]
            if prev:
                self.join(prev,ring)
            prev = ring
        tip = self.point(v,linear(c)*.824)
        for j in range(4):
            self.faces.append((prev[j-1],prev[j],tip))

    def blend_joint(self,start,coord,a,b,lo,hi):
        # Smooth skinning across a hinge without splitting connected strips.
        for i in range(start,len(self.points)):
            t = (coord(self.points[i])-lo)/(hi-lo)
            if t > 0:
                self.weights[i] = {a:1-t,b:t} if t < 1 else {b:1}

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
        h = .713 if tall else .317 if duck else .377 if hen else .343
        y = h+(.559 if tall else .139 if eagle else .357 if hen else .305 if name=='pigeon' else .251)
        self.weights = {}
        self.bone('Hips',(0,h,0))
        def breast(v,col,k,j,a):
            if cos(a)>.598:
                col = blend(body,CREAM,.71 if duck or name=='pigeon' else .117)
            if duck and k>4:
                col = linear('713721')
            return v,col
        self.loft([((0,h+dy,z),r*(.228 if hen or duck else .193),r*(.239 if hen else .201 if name=="pigeon" else .167),body) for z,dy,r in [
            (-.441,.124,0),(-.31,.064,.569),(-.161,.026,.886),(.019,0,1),
            (.195,.028,.923),(.306,.085,.738),(.382,.128,.388),(.391,.176,0)]],
            9,(pi/2,0,0),breast)
        self.panel(detail=True)
        self.bone('Neck',(0,h+.047,.214),'Hips')
        throat_start = len(self.points)
        if tall:
            self.sweep([(0,h,.214),(0,h+.113,.298),(0,h+.211,.364),(0,h+.357,.23),
                        (0,h+.452,.223),(0,y,.339)],[.126,.111,.075,.063,.069,.079],head,7)
            self.bone('Head',(0,y-.063,.298),'Neck')
            for s in [-1,1]:
                self.sweep([(.033*s,y+.074,.308),(.047*s,y+.103,.168),(.073*s,y+.064,.026)],
                           [.029,.023,0],CREAM,4)
        elif not eagle:
            throat = '7e628b' if name=='pigeon' else CREAM if duck else body
            self.loft([((0,h+.059,.214),.136,.142,body),((0,y-.142,.269),.134,.126,body),
                       ((0,y-.103,.313),.13,.133,throat),((0,y-.075,.327),.119,.125,'357370' if name=='pigeon' else head),
                       ((0,y,.349),.109,.115,head)],9,closed=False)
        else:
            self.sweep([(0,h,.183),(0,y,.342)],[.161,.127],head,7)
        if not tall:
            self.bone('Head',(0,y-.063,.298),'Neck')
        self.blend_joint(throat_start,lambda p:p.y,'Neck','Head',y-.12,y)
        radius = .126 if tall else .147 if duck else .137
        self.bulb((0,y,.361),(radius,.114 if eagle else .128,.165),head,11,4)
        bill = DARK if name in ('crow','pigeon') else GOLD
        reach = .846 if tall else .619 if name=='pigeon' else .726 if duck else .681 if name in ('crow','gull') else .644
        beak = len(self.points)
        # Curved culmen and a shaded lower mandible. The eagle's upper
        # bill curls past the jaw. The mallard has a broad, slightly upturned nail.
        def mandible(v,col,k,j,a):
            if cos(a)>.22:
                col = blend(col,'351622',.49 if duck else .68)
            return v,col
        self.loft([((0,y+dy,z),w,d,c) for z,dy,w,d,c in [
            (.463,-.005,.078,.059,bill),(.537,-.002,.064 if duck else .052,.044,bill),
            (reach-.048,-.018,.083 if duck else .029,.019 if duck else .029,bill),
            (reach,-.025 if duck else -.051 if eagle or name=='gull' else -.031,
             .061 if duck else .013,.014,'b43e21' if name=='gull' else bill),
            (reach-.012 if eagle else reach+.009,-.094 if eagle else -.038,0,0,bill)]],
            8,(pi/2,0,0),mandible)
        self.bare(beak)
        self.keep(beak,.18)
        for s in [-1,1]:
            side = 'Left' if s>0 else 'Right'
            self.part = 'Head'
            self.gaze((s*(radius*.761),y+.023,.451),.033 if not eagle else .034,1.018*s)
            if eagle or name=='crow':
                self.sweep([(.133*s,y+.045,.397),(.111*s,y+.06,.446),(.063*s,y+.04,.505)],
                           [.012,.024,.009],head,4)
            feet = GOLD if duck or hen or eagle else DARK if tall or name=='crow' else 'd97365'
            if eagle:
                self.bone(side+'Wing',(.146*s,h,.042),'Hips')
                self.bone(side+'Hand',(.585*s,h+.201,.049),side+'Wing')
                self.part = side+'Wing'
                wing_start = len(self.points)
                self.sweep([(.146*s,h,.042),(.479*s,h+.133,.043),(.841*s,h+.347,.063)],
                           [.123,.143,.068],wing,6)
                for j in range(9):
                    a = .234+j*.078
                    self.feather((s*a,h+.039*j,.124),(s*(a+.222+j*j*.006),h+.038*j+j*j*.005,-.481+.046*j),
                                 .114-j*.004,blend(wing,tip,j*.119),(0,1,0))
                self.panel(wing_start,top=True)
                self.blend_joint(wing_start,lambda p:abs(p.x),side+'Wing',side+'Hand',.481,.73)
                self.bone(side+'Talon',(.101*s,h-.037,.018),'Hips')
                talon = len(self.points)
                self.sweep([(.101*s,h-.037,.018),(.14*s,h-.159,.063),(.136*s,h-.226,.169)],
                           [.061,.043,.034],feet,5)
                for j in [-1,1]:
                    x = .136*s+.037*j
                    self.sweep([(.136*s,h-.218,.156),(x,h-.24,.197),(x,h-.301,.16)],
                               [.023,.019,0],[GOLD,WOOD,DARK],4)
                self.bare(talon)
                self.keep(talon,.32)
            else:
                feet_start = len(self.points)
                stride = s*(.068 if tall else .04)
                self.bone(side+'Thigh',(.084*s,h-.114,.011),'Hips')
                self.bone(side+'Shin',(.092*s,h*.454,-.061+stride*.4),side+'Thigh')
                self.bone(side+'Foot',(.096*s,.037,-.012+stride),side+'Shin')
                self.part = side+'Thigh'
                self.sweep([(.084*s,h-.114,.011),(.092*s,h*.454,-.061+stride*.4),(.096*s,.037,-.012+stride),
                            (.096*s,.019,.143+stride)],[.042,.024,.019,.009],feet,5)
                # Each ring follows the joint nearest its centre. Toes stay flat on contact.
                for i in range(feet_start+5,feet_start+10):
                    self.weights[i] = {side+'Thigh':.5,side+'Shin':.5}
                for i in range(feet_start+10,feet_start+20):
                    self.weights[i] = {side+'Foot':1}
                self.part = side+'Foot'
                for j in [-1,1]:
                    self.sweep([(.096*s,.035,-.018+stride),(.093*s+j*.069,.015,.105+stride)],[.02,0],feet,4)
                if duck or name=='gull':
                    self.bulb((.096*s,.021,.053+stride),(.086,.019,.109),feet,6)
                self.bare(feet_start)
                self.keep(feet_start,.29)
                self.bone(side+'Wing',(.152*s,h+.069,.112),'Hips')
                wing_start = len(self.points)
                self.bulb((s*.157,h+.061,.012),(.087,.128,.227),wing,8,3,(-.163,0,0))
                # Staggered fan follows the back, with long trailing egret plumes.
                for j in range(5):
                    shade = blend(wing,tip,.038+j*.121)
                    end = -.265-.064*j if not hen else -.209-.036*j
                    drop = -.211+.055*j if tall else -.067+.041*j
                    self.feather((s*.163,h-.038+j*.034,.109),
                                 (s*(.152-j*.013),h+drop,end),.077,shade,(s,0,0))
                self.panel(wing_start)
        self.bone('Tail',(0,h+.036,-.207),'Hips')
        for j in range(-2,3):
            lift = .411-.055*abs(j) if hen else -.094 if tall else .092 if duck else .018
            end = -.468 if hen else -.746 if name=='crow' or eagle else -.626
            self.feather((.023*j,h+.036,-.207),(.069*j,h+lift,end+.026*abs(j)),
                         .083,CREAM if eagle else tip,(0,1,0))
        if hen:
            self.part = 'Head'
            for j in range(4):
                self.bulb((0,y+.126,.246+j*.066),(.035,.087-.011*j,.06),'de3429',6,2,(-.37,0,0))
            self.bulb((0,y-.099,.478),(.049,.089,.043),'bd2424',6)


    def fish(self):
        name = self.name
        self.weights = {}
        self.bone('Hips',(0,0,.083))
        self.bone('Spine',(0,0,.074),'Hips')
        self.bone('Peduncle',(0,0,-.128),'Spine')
        self.bone('Caudal',(0,0,-.293),'Peduncle')
        self.part = 'Hips'
        trout = name=='jump_fish'
        salmon = name=='salmon'
        flank,back,fin = {
            'koi':('fff7df','efd7ad','f89c64'),'canal_fish':('cfccbb','526285','786c72'),
            'jump_fish':('dca775','675a39','ba7041'),'salmon':('dd593e','862838','794039')}[name]
        koi = name=='koi'
        def sheen(v,col,k,j,a):
            col = blend(flank,back,max(0,-cos(a)))
            if k>7 and salmon:
                col = blend(col,'716252',.74)
            if cos(a)>.3:
                col = blend(col,CREAM,.618*cos(a))
            if salmon and k in (5,6,7) and cos(a)<0:
                v.z *= 1.183
            return v,col
        profile = [(-.334,.038),(-.274,.048),(-.196,.084),(-.134,.116),(-.062,.144),(.017,.159),
                   (.094,.156),(.178,.142),(.219,.134),(.278,.12),(.376,.089),(.463,.036)]
        self.loft([((0,.011*sin(9*z),z),r*(.718 if koi else .624),r*(.834 if salmon or trout else 1.081),flank)
                   for z,r in profile],12,(pi/2,0,0),sheen)
        self.barrel(12)
        # A continuous forked caudal fin with radial struts shared between
        # the lobes. The streaming koi tail sweeps further than the trout's.
        fin_start = len(self.points)
        last = None
        for j in range(11):
            t = (j-5)/5
            edge = abs(t)
            reach = (.409 if trout else .432)+(.194 if koi else .123)*edge**1.61
            rise = (.215 if koi else .151)*t*(1.11 if t<0 and koi else 1)
            row = []
            for f in [0,.41,.77,1]:
                z = -.291-f*(reach-.291)
                y = .039*t*(1-f)+f*rise
                x = (.009*(j%2)+.014)*sin(pi*f)
                hue = blend(fin,CREAM,f*(.65 if koi else .18))
                for side in [-1,1]:
                    row.append(self.point((x+.005*side,y,z),hue*(1 if j%2 else .81)))
            if last:
                for k in [0,2,4]:
                    for side in [0,1]:
                        a = k+side
                        q = (last[a],last[a+2],row[a+2],row[a])
                        self.faces.append(q if side else q[::-1])
            last = row
        self.panel(fin_start,detail=True)
        self.keep(fin_start,.21)
        for s in [-1,1]:
            self.bone(('Left' if s>0 else 'Right')+'Fin',(.067*s,-.038,.167),'Hips')
            fin_start = len(self.points)
            self.feather((.067*s,-.038,.167),(.171*s,-.182 if koi else -.121,.008),.055,fin,(s,0,0))
            self.panel(fin_start,detail=True)
            self.part = 'Hips'
            fin_start = len(self.points)
            self.feather((.037*s,-.073,-.024),(.083*s,-.193,-.199),.045,fin,(s,0,0))
            self.panel(fin_start,detail=True)
            self.gaze(((.074 if koi else .066)*s,.039,.318),.033,1.211*s)
            lip = len(self.points)
            self.sweep([(.047*s,.098,.261),(.091*s,.032,.232),(.083*s,-.048,.244),(.052*s,-.09,.286)],
                       [.006,.009,.006,0],blend(fin,DARK,.51),4)
            self.sweep([(.046*s,-.014,.397),(.038*s,-.026,.435),(0,-.03,.472)],
                       [.003,.009,.006],DARK,4)
            if koi:
                self.sweep([(.037*s,-.016,.426),(.059*s,-.068,.419),(.068*s,-.125,.378)],
                           [.009,.007,0],'c87441',4)
            self.bare(lip)
        fin_start = len(self.points)
        self.feather((0,.095,.124),(0,.264 if koi else .239,-.156),.077,fin,(1,0,0))
        if salmon or trout:
            self.feather((0,.053,-.155),(0,.113,-.254),.033,fin,(1,0,0))
        self.panel(fin_start,detail=True)
        # Bend the spine through the tail after unwrapping, keeping the eyes
        # and the gill covers rigid around the skull.
        # Keep all the flexible pivots on the original curved centreline.
        self.curvature = .39 if koi else -.32 if salmon else .24
        for p,_ in self.bones.values():
            p.x += self.curvature*max(0,.17-p.z)**2
        for p in self.points:
            p.x += self.curvature*max(0,.17-p.z)**2
        # Leave each pectoral fin free to scull independently of the spine.
        for i in self.groups['Hips']:
            z = self.points[i].z
            for a,b,start,end in [('Peduncle','Caudal',-.236,-.368),
                                  ('Spine','Peduncle',-.058,-.212),
                                  ('Hips','Spine',.128,-.031)]:
                if z<start:
                    t = min(1,(z-start)/(end-start))
                    self.weights[i] = {a:1-t,b:t} if t<1 else {b:1}
                    break

    def odd(self):
        self.weights = {}
        if self.name=='glow_snail':
            self.bone('Hips',(0,.05,-.03))
            self.bone('Head',(0,.116,.263),'Hips')
            self.part = 'Hips'
            self.loft([((0,y,z),w,d,c) for y,w,d,z,c in [
                (0,.119,.427,-.04,'bc7440'),(.046,.162,.51,-.046,'e69149'),
                (.103,.143,.449,-.019,'ffd57a'),(.173,.093,.168,.278,'ffcd89'),
                (.291,.106,.114,.349,'efad57'),(.343,.064,.071,.368,'ffe4a2')]],10)
            self.blend_joint(0,lambda p:p.y,'Hips','Head',.105,.243)
            self.bone('Shell',(0,.102,-.103),'Hips')
            shell = len(self.points)
            # The spiral is painted continuously across this domed surface.
            self.bulb((0,.331,-.103),(.267,.318,.343),'e3ffce',15,6)
            for i in range(shell,len(self.points)):
                x,y,z = self.points[i]
                self.samples[i] = (128+351*(z+.103),72-211*(y-.331))
            for s in [-1,1]:
                side = 'Left' if s>0 else 'Right'
                self.bone(side+'Feeler',(.055*s,.225,.394),'Head')
                self.sweep([(.055*s,.225,.394),(.117*s,.238,.498),(.143*s,.256,.536)],
                           [.028,.016,0],'f0b25d',5)
                self.bone(side+'Eye',(.052*s,.253,.383),'Head')
                self.sweep([(.052*s,.253,.383),(.096*s,.398,.428),(.132*s,.531,.449)],
                           [.031,.019,.023],'e8a04f',5)
                self.bulb((.132*s,.531,.449),(.046,.057,.052),'ffc469',6)
                self.gaze((.146*s,.543,.49),.027,s*.468)
        elif self.name=='frog':
            self.bone('Hips',(0,.147,-.043))
            self.bulb((0,.147,-.043),(.197,.141,.251),'73a432',10,4)
            self.bone('Throat',(0,.172,.023),'Hips')
            self.bulb((0,.163,.107),(.194,.137,.195),'f5d67e',9,3)
            self.bone('Head',(0,.213,.041),'Hips')
            self.bulb((0,.236,.101),(.239,.107,.209),'a7c934',10,4)
            self.panel()
            for s in [-1,1]:
                side = 'Left' if s>0 else 'Right'
                self.bone(side+'Thigh',(.138*s,.145,-.086),'Hips')
                self.bulb((.188*s,.12,-.117),(.137,.116,.177),'739c31',8,3,(.139,s*.268,0))
                self.bone(side+'Arm',(.136*s,.169,.096),'Hips')
                self.sweep([(.136*s,.169,.096),(.205*s,.071,.115),(.212*s,.029,.237)],
                           [.053,.036,.026],'719536',6)
                self.bone(side+'Hock',(.156*s,.09,-.186),side+'Thigh')
                self.sweep([(.156*s,.09,-.186),(.256*s,.045,-.091),(.253*s,.028,.099)],
                           [.079,.049,.034],'b8c844',6)
                self.part = 'Head'
                self.bulb((.136*s,.314,.152),(.091,.093,.088),'8eb431',7,3)
                self.inset((.147*s,.329,.23),.072,.071,'efb938',s*.457,10,.009)
                self.gaze((.147*s,.329,.234),.055,s*.457)
                self.inset((.058*s,.274,.294),.011,.007,'422f1d',s*.39,5)
                self.sweep([(0,.209,.311),(.123*s,.213,.283),(.191*s,.236,.204)],
                           [.005,.006,0],'553628',4)
                self.part = side+'Arm'
                for j in [-1,0,1]:
                    self.sweep([(.211*s,.028,.218),(.212*s+.054*j,.018,.317-.026*abs(j))],
                               [.018,.014],'dbab39',4)
                    self.bulb((.212*s+.054*j,.016,.317-.026*abs(j)),(.022,.014,.025),'ecac43',5,1)
        elif self.name=='bee':
            self.bone('Hips',(0,.093,.089))
            self.bone('Abdomen',(0,.049,.012),'Hips')
            self.loft([((0,.044*sin(i*.426),z),r,r,c) for i,(z,r,c) in enumerate([
                (-.372,0,DARK),(-.279,.087,DARK),(-.212,.108,GOLD),(-.156,.123,GOLD),
                (-.116,.133,DARK),(-.053,.124,DARK),(-.009,.102,GOLD),(.047,0,DARK)])],8,(pi/2,0,0))
            self.part = 'Hips'
            self.bulb((0,.093,.089),(.138,.147,.147),'bd742c',7,3)
            self.bone('Head',(0,.079,.201),'Hips')
            self.bulb((0,.079,.242),(.129,.121,.108),'452d29',7,2)
            for s in [-1,1]:
                side = 'Left' if s>0 else 'Right'
                self.part = 'Head'
                self.gaze((.089*s,.104,.312),.045,s*.788,1.29)
                self.bone(side+'Antenna',(.043*s,.131,.267),'Head')
                self.sweep([(.043*s,.131,.267),(.083*s,.237,.315),(.111*s,.242,.398)],
                           [.011,.009,0],DARK,4)
                for j in [0,1]:
                    self.bone(side+('Hindwing' if j else 'Wing'),(.061*s,.176,.123),'Hips')
                    wing_start = len(self.points)
                    self.feather((.061*s,.176,.123),((.542-.163*j)*s,.376-.099*j,.159-.329*j),.122,
                                 'e0f3ef' if j==0 else 'adcbd3',(0,1,0))
                    self.panel(wing_start,top=True)
                self.bone(side+'Legs',(.079*s,.041,.07),'Hips')
                self.bulb((.169*s,-.047,-.103),(.045,.062,.04),'ffb72c',6,2)
                for j in range(3):
                    self.sweep([(.079*s,.041,.174-.104*j),(.173*s,-.059,.158-.126*j),
                                (.163*s,-.141,.172-.186*j),(.189*s,-.156,.19-.177*j)],[.019,.016,.012,0],GOLD if j==2 else DARK,4)
        else:
            self.bone('Hips',(0,0,-.036))
            self.bulb((0,0,-.036),(.154,.174,.265),'683e35',7,2)
            self.bone('Head',(0,.048,.13),'Hips')
            self.bulb((0,.078,.169),(.147,.136,.142),'7c4b42',8,3)
            self.bulb((0,.041,.282),(.069,.047,.034),'d78474',6)
            for s in [-1,1]:
                side = 'Left' if s>0 else 'Right'
                self.part = 'Head'
                self.gaze((s*.077,.105,.284),.029,s*.437)
                self.bone(side+'Ear',(.071*s,.111,.197),'Head')
                self.ear((.071*s,.111,.197),(.091*s,.212,-.051),.078,.073,'6c3831','c17668')
                self.bone(side+'Wing',(.076*s,0,.138),'Hips')
                self.bone(side+'Hand',(.527*s,.217,.154),side+'Wing')
                self.part = side+'Wing'
                wing_start = len(self.points)
                # Cambered membrane spans the fingers with a scalloped trailing edge.
                last = None
                for j in range(10):
                    f = j/9
                    d = .213*sin(f*2.875)
                    length = .009+(.303+.159*(1-f))*(1-f**4)
                    x = s*(.072+.799*f)
                    row = []
                    for k in range(3):
                        # The wrist and the tips of the four elongated fingers
                        # support a double-sided membrane, tapered at the tip.
                        y = d+(.037*(k%2)-.064*k)*(1-.95*f**3)
                        z = .144-.5*(length-.131*sin(pi*j/3)**2)*k
                        for layer in [0,1]:
                            row.append(self.point((x,y-.009*layer,z),'65343b' if j%3==0 else 'a76154'))
                    if last:
                        for k in [0,2]:
                            for layer in [0,1]:
                                a=k+layer
                                face = (last[a],row[a],row[a+2],last[a+2])
                                self.faces.append(face if (s>0)!=(layer==1) else face[::-1])
                    last = row
                self.panel(wing_start,top=True)
                self.sweep([(.076*s,0,.138),(.341*s,.173,.147),(.527*s,.217,.154),
                            (.707*s,.176,.141),(.884*s,.053,.141)],[.044,.033,.026,.018,0],'572c2b',4)
                self.blend_joint(wing_start,lambda p:abs(p.x),side+'Wing',side+'Hand',.378,.668)
