"""Rowan and Alder, the orchard trail wardens. Design coordinates in Y-up space."""
from people import Person, CAST, CREAM, HIDE, GOLD, WOOD, INK
from forms import vec, linear, blend, cos, sin, pi, tau, Euler
from visage import sculpt
import warden_motion

BAY = 'ad5232'
SHADE = '773622'
TEAL = '247773'
WHITE = 'ffffff'


class Warden(Person):
    def finish(self,collection,**options):
        obj,rig = super().finish(collection,**options)
        warden_motion.animate(self,obj,rig)
        return [obj,rig]

    def make(self):
        self.alder = self.name == 'npc_alder'
        self.coat,self.trim,self.hair,self.skin,_,_ = CAST[self.name[4:]]
        self.metal = 'd4d3c9' if self.alder else 'eeb64e'
        self.bone('Hips',(0,2.36,0))
        self.leg_blends = []
        self.cuffs = []
        self.horse()
        self.part = 'Hips'
        self.tack()
        self.bone('Tail',(0,2.79,-1.45),'Hips')
        self.plume((0,2.79,-1.45),1.025)
        self.bone('TailMid',(-.075,2.128,-2.219),'Tail')
        self.bone('TailTip',(.095,1.395,-2.649),'TailMid')

        # Keep the centre of the four hooves at the game origin. The spine
        # grows out of the withers and carries the whole upper body.
        self.bone('Spine',(0,2.9,1.04),'Hips')
        self.outfit()
        self.bone('Head',(0,4.29,1.07),'Spine')
        first = len(self.points)
        sculpt(self)
        self.hairdo()
        turn = Euler((-.018,.074 if self.alder else -.052,.008)).to_matrix()
        # Apply the portrait fitting to the ear pivots as well as the mesh.
        ears = [self.bones[name][0] for name in ('LeftEar','RightEar')]
        for p in self.points[first:]+ears:
            q = p-vec((0,2.76,0))
            q.x *= .954 if self.alder else .905
            q.z *= .965
            p.xyz = vec((0,4.31,1.07))+turn@q
        self.part = 'Hips'
        if self.alder:
            # A draft horse's barrel, heavier legs, and a broader shoulder line.
            for p in self.points:
                if p.y < 3.15:
                    p.x *= 1+.094*max(0,min(1,(3.15-p.y)*2.4))
                elif p.y < 4.31 and abs(p.x)<.915:
                    p.x *= 1+.13*sin((p.y-3.15)*pi/1.16)
            self.bone('Spear',self.bones['LeftHand'][0]+vec((.097,0,.092)),'LeftHand')
            self.standard()
        else:
            self.part = 'Spine'
            self.archery()

    def horse(self):
        # Cross sections from rump to breast. A high croup, dipped back,
        # rounded barrel and raised withers meet the human waist.
        profile = [
            (-1.68,2.43,.05,.085),(-1.55,2.44,.46,.52),(-1.31,2.43,.622,.68),
            (-1.02,2.41,.67,.726),(-.66,2.375,.624,.665),(-.36,2.32,.61,.647),
            (.09,2.32,.645,.693),(.58,2.4,.676,.728),(.96,2.498,.64,.793),
            (1.25,2.531,.563,.786),(1.458,2.509,.43,.634),(1.58,2.49,.07,.115)]
        last = []
        for z,y,w,h in profile:
            row = []
            for j in range(14):
                a = j*tau/14
                v = cos(a)
                row.append(self.point((w*sin(a),y-v*h,z),WHITE))
                self.uvs[row[-1]] = ('apron',(z+1.68)/3.26,.5-.5*v)
            if last:
                self.join(last,row)
            else:
                self.faces.append(row[::-1])
            last = row
        # Fan the breast into the last strip of dappled coat. A flat cap
        # would pick up the centre of the atlas instead of the chest colour.
        tip = self.point((0,2.49,1.593),WHITE)
        self.uvs[tip] = ('apron',1,.5)
        for j in range(len(last)):
            self.faces.append((last[j-1],last[j],tip))
        bay,shade,light = ('494a55','282735','545663') if self.alder else (BAY,SHADE,'b85e39')
        for side in (-1,1):
            for rear in (True,False):
                # Back the hock away from the stifle. The near foreleg reaches
                # slightly forward, while the opposite hind leg rests.
                z = -1.07 if rear else 1.065
                offset = (-.207 if rear else .192)*side*(-1 if self.alder else 1)
                rows = [
                    (0,.151,.21,.115,INK),(.12,.143,.19,.088,'492d29'),
                    (.165,.12,.15,.034,'63382a'),(.245,.12,.12,-.012,CREAM),
                    (.32,.13,.13,-.044,CREAM),(.43,.097,.105,-.04,CREAM),
                    (.68 if rear else .61,.093,.109,-.038,CREAM),
                    (.73 if rear else .68,.101,.117,-.04,shade),
                    (1.002,.134,.15,-.122 if rear else .0,shade),
                    (1.149,.156,.176,-.16 if rear else .038,blend(bay,shade,.32)),
                    (1.394,.169,.213,.022 if rear else -.016,bay),
                    (1.725,.234,.308,.166 if rear else -.016,bay),
                    (1.983,.296,.423,.145 if rear else .016,light),
                    (2.301,.32,.46,0,light),(2.598,.242,.32,0,bay)]
                def bend(p,c,k,j,t):
                    p.z += rows[k][3]+offset*max(0,1-p.y/2)
                    p.x += side*(.03*cos(p.y*2.5)-.025)
                    if k<8:
                        p.y *= (1+.12*side) if not self.alder else (.81+.14*side)
                    if k==4:
                        p.y += .033*cos(3*t+.84)
                    if k==6:
                        p.y += .061*sin(3*t+.8*side)+.038*cos(t)
                    return p,c*(.915+.105*sin(t))
                # Constrain heel and toe during the lunge. Blend through the
                # upper leg so the armored knees follow the step.
                leg = ('Left' if side>0 else 'Right')+('Hind' if rear else 'Fore')
                joint = leg+('Hock' if rear else 'Knee')
                self.bone(joint,(side*.324,1.113,z+offset*.45+(-.148 if rear else .033)),'Hips')
                self.bone(leg,(side*.37,0,z+offset),'Hips')
                first = len(self.points)
                self.lathe((side*.37,0,z),[(y,w,d,c) for y,w,d,_,c in rows],8,style=bend)
                if self.alder and not rear:
                    # Silver-rimmed guards follow the offset of the forelegs.
                    def guard(p,c,k,j,t):
                        p.x += side*(.03*cos(p.y*2.5)-.025)
                        p.z += offset*(1-p.y/2)+.043*k/5
                        p.y += .062*cos(t)*k/5
                        return p,c
                    self.lathe((side*.37,0,z),[
                        (.737,.133,.156,'a6bac6'),(.798,.147,.174,'445571'),
                        (.951,.168,.19,'2f3d62'),(1.161,.196,.229,'44567b'),
                        (1.215,.187,.24,'dce1e9'),(1.263,.175,.22,'586d89')],8,style=guard)
                    at = vec((side*.332,1.025,z+.247+offset*.485))
                    self.box(at,(.075,.075,.026),self.metal,(.07,0,.785))
                    self.box(at+vec((0,0,.028)),(.041,.041,.013),'386a96',(.07,0,.785))
                self.leg_blends.append((leg,joint,first,len(self.points)))

    def tack(self):
        # Two open blanket halves meet over the spine. The free bottom
        # edges fall vertically, clear of both front and back legs.
        for side in (-1,1):
            last = []
            for i in range(10):
                u = i/9
                z = -.94+1.62*u
                rise = .119*cos(u*tau+.08)+.108*u
                if self.alder:
                    bottom = 1.646+.132*abs(2*u-1)**5
                else:
                    bottom = 1.802+.519*abs(u-.306)+.036*cos(2*tau*u)
                row = []
                for k,(x,y) in enumerate([(.699,bottom),(.698,bottom+.137),(.712,2.46),
                                    (.623,2.81+rise*.59),(.431,3.011+rise*.73),(0,3.12+rise*.8)]):
                    j = self.point((side*x,y,z),WHITE)
                    self.uvs[j] = ('coat',.05+.9*u,[0,.122,.44,.696,.884,1][k])
                    row.append(j)
                if last:
                    for a,b,c,d in zip(last,last[1:],row[1:],row):
                        self.faces.append((a,b,c,d) if side==1 else (d,c,b,a))
                last = row
            if self.alder:
                # A heraldic caparison with silver-shod leather straps at its edges.
                for z in (-.725,.339):
                    self.path([(side*.73,2.11,z),(side*.737,2.581,z),(side*.689,2.9,z),
                               (0,3.221,z)],[.018,.052,.056,.063],INK,5)
                    self.box((side*.743,2.212,z),(.024,.079,.079),self.metal,(.785,0,0))
                continue
            # A light saddle bag on either side leaves the pointed hem visible.
            for z in [-.298,.177]:
                self.path([(side*.733,2.598,z),(side*.676,2.87,z),(side*.426,3.073,z),
                           (0,3.15,z)],.054,HIDE,4,paint='leather')
            at = vec((.748*side,2.388,-.059))
            for delta,w,h,d,c in [(0,.119,.267,.32,'ba7949'),(.138,.146,.132,.322,'dc925c')]:
                self.box(at+vec((0,delta,0)),(w,h,d),c,paint='bag')
            self.box(at+vec((.15,0,0))*side,(.024,.194,.058),HIDE)
            self.box(at+vec((.172,0,0))*side,(.017,.073,.083),self.metal)
            self.box(at+vec((.189,0,0))*side,(.012,.043,.046),HIDE)

    def plume(self,base,size):
        # A full central lock and tapered outer waves, each with its own twist.
        pony = size < 1
        path = [(0,0,0),(.028,.144,-.295),(.06,.022,-.586),(.012,-.247,-.755),
                (-.076,-.598,-.739),(-.071,-.897,-.866),(.038,-1.135,-1.086),
                (.113,-1.43,-1.185),(.056,-1.691,-1.167),(-.031,-1.914,-1.342),
                (-.088,-1.963,-1.529),(-.113,-1.827,-1.688)]
        radii = [.093,.182,.291,.327,.313,.326,.292,.264,.2,.142,.085,.006]
        for i in range(4):
            pts,rs = [],[]
            for j,(x,y,z) in enumerate(path):
                if i and j==len(path)-1 and i!=1:
                    break
                r = radii[j]
                if i:
                    a = (i-1)*tau/3+.31*j+.34*sin(j)
                    x += r*.84*cos(a)
                    z += r*.84*sin(a)
                    y += .08*cos(2*i+.5*j)
                    r *= .46
                    if j==10 and i!=1:
                        r = .006
                if pony:
                    z *= .875
                    y += .098*sin(j*1.47)
                pts.append(vec(base)+vec((x,y,z))*size)
                rs.append(r*size)
            col = linear(self.hair)*[1.32,1.83,1.15,1.55][i]
            self.path(pts,rs,col,6 if not i else 4,paint='hair')

    def outfit(self):
        if self.alder:
            self.armour()
        else:
            # A close-cut embroidered tunic leaves both shoulders free to draw.
            self.lathe((0,0,1.04),[(3.12,.454,.375,WHITE),(3.345,.414,.355,WHITE),
                       (3.74,.545,.407,WHITE),(3.965,.594,.341,WHITE),
                       (4.126,.276,.253,WHITE),(4.16,.239,.235,WHITE)],14,paint='cape')
        self.path([(0,4,1.04),(0,4.57,1.063)],.218,self.skin,9)
        self.lathe((0,0,1.04),[(2.978,.612,.558,HIDE),(3.222,.542,.475,'995538')],
                   16,(0,0,.045),paint='belt')
        self.box((.032,3.142,1.524),(.139,.103,.04),self.metal)
        self.box((.032,3.142,1.571),(.097,.064,.018),HIDE)
        if self.alder:
            self.lathe((0,4.128,1),[(-.115,.437,.44,linear(self.coat)*.56),(.023,.546,.503,self.coat),
                       (.119,.506,.413,linear(self.coat)*1.61),(.166,.327,.311,self.coat)],15,rot=(.116,.024,-.081))
            for x in (-.348,.348):
                self.box((x,4.047,1.372),(.092,.094,.037),self.metal,(.12,.923*x,.785))
                self.box((x*1.046,4.054,1.409),(.062,.062,.019),'357694',(.12,.923*x,.785))
        else:
            self.sash()
            self.path([(-.307,3.36,1.326),(-.096,3.567,1.436),(.116,3.79,1.448),
                       (.308,3.984,1.324),(.352,4.078,1.093),(.306,3.965,.831)],.053,HIDE,6)
            self.oval((.268,3.946,1.365),(.087,.093,.049),self.metal,8,4)
            self.oval((.268,3.949,1.408),(.054,.059,.029),TEAL,7,3)
        for s in [-1,1]:
            arm = 'Left' if s>0 else 'Right'
            self.bone(arm+'Arm',(.467*s,3.91,1.023),'Spine')
            elbow = vec((s*.718,3.45,1.173))
            wrist = vec((.945,3.287,1.841) if self.alder else (.626,3.825,2.055))
            if s<0:
                wrist = vec((-.47,3.246,1.72) if self.alder else (-.865,3.298,1.776))
            sleeve = [.158,.214,.201,.153] if self.alder else [.16,.181,.164,.143]
            self.path([(.467*s,3.91,1.023),(.602*s,3.611,1.089),elbow,elbow+(wrist-elbow)*.215],
                      sleeve,WHITE if self.alder else CREAM,7,paint='sleeve')
            # Rolled shirt cuff, wrist guards and inset metallic piping.
            self.bone(arm+'Elbow',elbow,arm+'Arm')
            fore = wrist-elbow
            start = len(self.points)
            self.path([elbow+fore*k for k in (.18,.30,.46,.51,.81,.85,1)],
                      [.169,.149,.15,.149,.116,.115,.088],
                      ['364b74',INK,self.metal,'546583','657999',self.metal,INK] if self.alder else
                      [CREAM,self.skin,self.metal,HIDE,HIDE,self.metal,self.skin],6)
            self.cuffs.append((arm,start))
            self.bone(arm+'Hand',wrist,arm+'Elbow')
            self.oval(wrist,(.136,.157,.122),self.skin,6,3)
            for j in range(3):
                self.oval(wrist+vec((.013,.077-j*.072,.099)),(.114,.047,.066),self.skin,4,3)
            self.oval(wrist+vec((-.102*s,.055,.039)),(.066,.093,.078),self.skin,5,3)

    def sash(self):
        sash = 'efaa31'
        self.part = 'Hips'
        self.lathe((0,0,1.04),[(y,w,d,linear(sash)*lit) for y,w,d,lit in
                   [(3.194,.484,.439,.62),(3.248,.509,.45,1.22),(3.335,.493,.436,.8),
                    (3.417,.481,.427,1.18),(3.463,.456,.396,.66)]],10,ripple=.025)
        for j in range(2):
            self.path([(-.331,3.21,1.49),(-.574,3.128,1.562),(-.679+.087*j,2.842,1.55+.114*j),
                       (-.702+.127*j,2.415+.14*j,1.454+.194*j)],[.078,.095,.092,.061],sash,5)
        self.part = 'Spine'

    def armour(self):
        # Silver-bordered cuirass and layered pauldrons over the indigo gambeson.
        self.lathe((0,0,1.04),[(3.149,.527,.464,WHITE),(3.352,.473,.424,WHITE),
                   (3.788,.573,.488,WHITE),(3.969,.614,.405,WHITE),
                   (4.146,.297,.298,WHITE)],14,paint='hat')
        for s in [-1,1]:
            self.lathe((.61*s,3.816,1.048),[
                (-.243,.294,.365,'b4c6d5'),(-.205,.301,.369,'566489'),
                (-.103,.259,.319,'23365a'),(-.083,.349,.398,'e4eced'),
                (-.044,.351,.399,'53668b'),(.147,.292,.323,'8fa8c1'),
                (.248,.116,.155,'d5ddde')],9,rot=(.03,0,s*.364))
            self.box((s*.679,3.809,1.446),(.079,.085,.018),self.metal,(0,0,.785))
        # Two layers share the same draped outline and close at the neck.
        for side in (-1,1):
            last = []
            for i in range(17):
                u = i/16
                a = u*2-1
                wave = .068*cos(5*pi*a)
                row = []
                for v,x,y,z in [(0,.848,3.41-.145*a*a,-.56+.47*a*a),
                                (.15,.835,3.45-.122*a*a,-.412+.439*a*a),
                                (.41,.786,3.49-.075*a*a,.052+.231*a*a),
                                (.76,.756,3.789,.446+.206*a*a),
                                (1,.461,4.148,.862)]:
                    idx = self.point((a*x,y+wave*(1-v),z+wave+side*.014),WHITE)
                    self.uvs[idx] = ('cape',.177+.646*u,v)
                    row.append(idx)
                if last:
                    for a0,b,c,d in zip(last,last[1:],row[1:],row):
                        self.faces.append((a0,b,c,d) if side<0 else (d,c,b,a0))
                last = row

    def hairdo(self):
        hair = self.hair
        self.oval((0,3.419,-.147),(.54,.519,.473),hair,12,5,paint='hair')
        if self.alder:
            self.topknot()
        else:
            self.bone('Pony',(.02,5.273,.657),'Head')
            self.plume((.02,3.723,-.413),.748)
            self.part = 'Head'
        for s in (-1,1):
            for j in range(0 if self.alder else 3):
                # Tuck the string-side locks up and back above her bracer.
                d = j*(.034 if s<0 else .07)
                tuck = .137 if s<0 else 0
                self.path([(.092,3.682-d,.255),(.26*s,3.656-d,.32+d*.6),
                           (.443*s,3.52-d,.21+d),(.484*s,3.30-d,.127+d),
                           (.497*s,3.13-d,.079+d),(.394*s,2.956-d+tuck*.55,.22+d-tuck),
                           (.507*s,2.867-d+tuck,.219+d-tuck)],[.101,.13,.117,.108,.075,.063,.007],
                           linear(hair)*(1.42-.15*j),5,paint='hair')
            self.bone('LeftEar' if s>0 else 'RightEar',(.296*s,3.706,0),'Head')
            self.path([(.296*s,3.706,0),(.381*s,3.913,.047),(.431*s,4.181,.092)],
                      [.114,.139,.013],hair,7)
            self.path([(.313*s,3.755,.102),(.387*s,3.917,.146),(.427*s,4.12,.114)],
                      [.053,.071,.01],'ffbd83',6)
            self.part = 'Head'
        if self.alder:
            return
        self.lathe((0,3.556,-.04),[(-.047,.539,.52,HIDE),(.008,.547,.535,GOLD),
                   (.061,.54,.513,HIDE)],16,(-.089,0,0))
        for j in range(-2,3):
            t = j*.31
            self.oval((.553*sin(t),3.608-.044*abs(t),.544*cos(t)-.039),
                      (.082 if not j else .039,.101 if not j else .046,.054),'55c8bc',5,2)
        for j in range(3):
            self.oval((-.518-.066*j,3.441+.094*j,.166),(.055,.146,.061),'a4b74f',5,3,(0,0,.946-.44*j))

    def archery(self):
        # The bow lies in the local YZ plane, with its string behind the grip.
        grip = self.bones['LeftHand'][0]
        up = vec((0,1,0))
        draw = vec((0,0,-1))
        limb = [
            (.103,0,.052,HIDE),(.135,0,.057,GOLD),(.23,-.022,.064,GOLD),
            (.248,-.053,.074,TEAL),(.363,-.111,.067,TEAL),
            (.459,-.112,.069,GOLD),(.661,-.071,.057,WOOD),
            (.936,.063,.051,'b7733e'),(1.212,.319,.045,WOOD),
            (1.392,.428,.039,TEAL),(1.486,.415,.042,GOLD),(1.597,.311,.013,GOLD)]
        # Offset the riser above the grip to leave a window for the arrow.
        bow = []
        for s in (-1,1):
            for h,d,r,c in (limb[::-1] if s<0 else limb):
                shelf = .142 if s>0 and .12<h<.26 else 0
                bow.append((grip+up*(h*s)+draw*d+vec((shelf,0,0)),r,c))
        points,radii,colours = zip(*bow)
        self.bone('Bow',grip,'LeftHand')
        first = len(self.points)
        self.path(points,list(radii),list(colours),5)
        self.bow_blends = []
        for side in ('Lower','Upper'):
            self.bone(side+'Limb',grip,'Bow')
            for i in range(first,first+len(points)*5):
                h = (self.points[i]-grip).dot(up)
                if (side=='Upper') == (h>0):
                    self.bow_blends.append((side+'Limb',i,min(1,max(0,(abs(h)-.35)/.95))))
        self.bone('String',(points[1]+points[-2])*.5+.186*up,'Bow')
        start = len(self.points)
        self.path([points[1],self.bones['String'][0],points[-2]],.015,'f6d195',4)
        for j,part in enumerate(('LowerLimb','UpperLimb')):
            for k in range(4):
                idx = start+j*8+k
                self.groups['String'].remove(idx)
                self.groups.setdefault(part,[]).append(idx)
        self.part = 'Bow'
        for s in (-1,1):
            at = grip+up*(.323*s)-draw*.093
            self.oval(at,(.081,.11,.081),GOLD,5,3)
            self.oval(at+vec((0,0,.061)),(.047,.085,.044),'36a498',5,3)

        self.part = 'Spine'
        # Back quiver worn over her free shoulder. The crest faces outwards.
        base = vec((-.356,3.258,.432))
        rot = (-.118,-1.044,.502)
        mat = Euler(rot).to_matrix()
        self.lathe(base,[(0,.138,.142,WHITE),(.064,.149,.155,WHITE),
                   (.881,.183,.186,WHITE),(.998,.221,.213,WHITE),
                   (1.033,.22,.214,WHITE)],8,rot,paint='hat')
        self.path([base+mat@vec((0,h,0)) for h in (1.031,1.049)],[.201,.183],INK,8)
        self.path([base+mat@vec((0,.793,0)),(-.458,4.022,.639),
                   (-.185,4.063,.819)],.064,HIDE,5,paint='leather')
        self.path([base,(-.175,3.258,.598),(.271,3.278,.724)],.043,HIDE,4)
        for i in range(3):
            h = 1.927-.108*i
            def arrow(y):
                shaft = vec((.052*(1-abs(i-1))*y,y,.119*(1-i)*y))
                return base+mat@shaft
            self.part = 'Spine'
            if i==0:
                self.bone('Arrow',arrow(h),'Hips')
                self.arrow_axis = (arrow(0)-arrow(h)).normalized()
                self.path([arrow(.145),arrow(.36),arrow(.389)],[.003,.081,.029],
                          ['fffbda','b4d4d5',GOLD],5)
            self.path([arrow(.36 if i==0 else 1.006),arrow(h-.069),arrow(h)],[.03,.028,.021],
                      ['dfb878','f3ce91',GOLD],4)
            for j in range(3):
                # Three little tapered fins keep the fletching visible when
                # one edge is viewed head-on. Give each a shallow central rib.
                a = j*tau/3+.284
                vane = mat@vec((.09*cos(a),0,.09*sin(a)))
                ridge = mat@vec((-.017*sin(a),0,.017*cos(a)))
                tip = arrow(h-.384)
                end = arrow(h-.051)+vane*.894
                mid = arrow(h-.168)+vane*.542
                rim = [tip,arrow(h-.205)+vane,end,arrow(h-.128)]
                face = [self.point(p,c) for p,c in zip(rim,[TEAL,'33a590',GOLD,'fff4ce'])]
                for flip in (-1,1):
                    k = self.point(mid+flip*ridge,'e68037' if j==2 else '58dabc')
                    for t in range(4):
                        self.faces.append((face[t],face[(t+flip)%4],k))

    def topknot(self):
        c = self.hair
        self.oval((0,3.747,-.546),(.277,.243,.268),c,9,4,paint='hair')
        self.path([(0,3.618,-.328),(0,3.702,-.481)],[.19,.181],self.metal,8)
        self.path([(-.217,3.449,.431),(-.115,3.578,.431),(.037,3.674,.367),
                   (.115,3.797,.159),(.096,3.816,-.138),(0,3.713,-.416)],
                  [.012,.082,.122,.129,.121,.084],linear(c)*1.58,7,paint='hair')
        self.path([(.322,3.406,.333),(.223,3.54,.391),(.093,3.624,.398),
                   (-.07,3.719,.287),(-.133,3.755,.098)],
                  [.008,.055,.072,.088,.065],linear(c)*1.33,6,paint='hair')
        # Swept waves join the knot above the nape. Leave the eyebrows clear.
        for s in (-1,1):
            for j in range(3):
                d = j*.089
                self.path([(.034*s,3.491+d*.49,.385),(.182*s,3.562+d*.83,.385-d*.35),
                           ((.411-d*.44)*s,3.458+d*1.21,.20),((.433-d*.26)*s,3.391+d,-.106),
                           (.316*s,3.463+d,-.381),(0,3.667,-.538)],
                          [.071,.139,.133,.138,.112,.079],linear(c)*(1.25+.21*j),5,paint='hair')
            self.path([(.402*s,3.402,.124),(.476*s,3.267,.095),
                       (.413*s,3.125,.157),(.352*s,3.071,.238)],[.108,.096,.061,.034],c,5,paint='hair')
            self.path([(.401*s,3.403,-.156),(.467*s,3.237,-.239),
                       (.391*s,3.075,-.339),(.48*s,3.054,-.497)],[.144,.128,.088,.008],c,5,paint='hair')
            # A short jaw-hugging beard and parted moustache.
            self.path([(.405*s,3.15,.188),(.359*s,2.995,.254),
                       (.23*s,2.881,.362),(.052*s,2.836,.401),(0,2.8,.384)],
                      [.04,.082,.091,.113,.083],c,6,paint='hair')
            self.path([(.016*s,3.022,.457),(.091*s,3.018,.47),
                       (.169*s,2.996,.438),(.223*s,2.941,.394)],
                      [.016,.034,.034,.015],linear(c)*.74,5,paint='hair')
        self.oval((0,2.803,.254),(.254,.138,.194),c,8,3,paint='hair')

    def standard(self):
        # A leaf-shaped spear and a pennant with folded cloth and a silver border.
        x,grip,z = self.bones['Spear'][0]
        self.lathe((x,0,z),[(0,.066,.066,self.metal),(.135,.068,.068,HIDE),
                   (grip-.215,.061,.061,WOOD),(grip+.215,.067,.067,HIDE),
                   (grip+.257,.077,.077,self.metal),(4.88,.072,.072,WOOD),
                   (4.92,.096,.096,self.metal),(5.04,.069,.069,self.metal)],7)
        def ridge(p,c,k,j,a):
            return p,c*(.54 if j%3==0 else 1.19)
        self.lathe((x,0,z),[(4.985,.038,.043,'8891a1'),(5.206,.152,.079,'c5cdd9'),
                   (5.56,.063,.04,'f2f4ff'),(5.779,.003,.004,'ffffff')],6,style=ridge)
        for side in (-1,1):
            last = []
            for j in range(9):
                u = j/8
                row = []
                for v in [0,.24,1]:
                    idx = self.point((x+.038+1.042*u,4.819-.354*u-.112*sin(6*u)-.389*v*(1-.6*u),
                                      z+.163*sin(8*u+.4*v)+side*.008),WHITE)
                    self.uvs[idx] = ('cape',.21+.34*u,1-v)
                    row.append(idx)
                if last:
                    for a,b,c,d in zip(last,last[1:],row[1:],row):
                        self.faces.append((a,b,c,d) if side==1 else (d,c,b,a))
                last = row
