"""Rowan and Alder, the orchard trail wardens. Design coordinates in Y-up space."""
from people import Person, CAST, CREAM, HIDE, GOLD, WOOD, INK
from forms import vec, linear, blend, cos, sin, pi, tau, Euler
from visage import sculpt

BAY = 'ad5232'
SHADE = '773622'
TEAL = '247773'
WHITE = 'ffffff'


class Warden(Person):
    def make(self):
        self.alder = self.name == 'npc_alder'
        self.coat,self.trim,self.hair,self.skin,_,_ = CAST[self.name[4:]]
        self.metal = 'd4d3c9' if self.alder else 'eeb64e'
        self.sash = '45679c' if self.alder else 'efaa31'
        self.bone('Hips',(0,2.36,0))
        self.horse()
        self.tack()
        self.bone('Tail',(0,2.79,-1.45),'Hips')
        self.plume((0,2.79,-1.45),1.025)

        # Keep the centre of the four hooves at the game origin. The spine
        # grows out of the withers and carries the whole upper body.
        self.bone('Spine',(0,2.9,1.04),'Hips')
        self.outfit()
        self.bone('Head',(0,4.29,1.07),'Spine')
        first = len(self.points)
        sculpt(self)
        self.hairdo()
        turn = Euler((-.018,.074 if self.alder else -.052,.008)).to_matrix()
        for p in self.points[first:]:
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
            self.standard()
        else:
            self.lantern()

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
                self.lathe((side*.37,0,z),[(y,w,d,c) for y,w,d,_,c in rows],8,style=bend)

    def tack(self):
        # Two open blanket halves meet over the spine. The free bottom
        # edges fall vertically, clear of both front and back legs.
        for side in (-1,1):
            last = []
            for i in range(10):
                u = i/9
                z = -.94+1.62*u
                rise = .119*cos(u*tau+.08)+.108*u
                bottom = 1.847+rise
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
            # Buckled leather panniers, with straps that rise over the back.
            for z in [-.35,.207]:
                self.path([(side*.733,2.598,z),(side*.676,2.87,z),(side*.426,3.073,z),
                           (0,3.15,z)],.054,HIDE,5,paint='leather')
            for z,size in [(-.126,1),(.46,.618)]:
                at = vec((.748*side,2.388,z))
                for delta,w,h,d,c in [(0,.119,.267,.32,'ba7949'),(.138,.146,.132,.322,'dc925c')]:
                    self.box(at+vec((0,delta,0)),vec((w,h,d))*size,c,paint='bag')
                self.box(at+vec((.15,0,0))*side*size,vec((.024,.194,.058))*size,HIDE)
                self.box(at+vec((.172,0,0))*side*size,vec((.017,.073,.083))*size,self.metal)
                self.box(at+vec((.189,0,0))*side*size,vec((.012,.043,.046))*size,HIDE)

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
            self.path(pts,rs,col,7 if not i else 4,paint='hair')

    def outfit(self):
        cloth = '925434' if self.alder else CREAM
        self.lathe((0,0,1.04),[(3.12,.454,.375,cloth),(3.34,.412,.353,'e2aa67'),
                   (3.74,.545,.414,cloth),(3.965,.594,.341,cloth),(4.16,.228,.226,cloth)],12,paint='leather' if self.alder else 'plain')
        self.path([(0,4,1.04),(0,4.57,1.063)],.218,self.skin,9)
        self.lathe((0,0,1.04),[(2.978,.612,.558,HIDE),(3.222,.542,.475,'995538')],
                   16,(0,0,.045),paint='belt')
        self.box((.032,3.142,1.524),(.139,.103,.04),self.metal)
        self.box((.032,3.142,1.571),(.097,.064,.018),HIDE)
        self.lathe((0,0,1.04),[(y,w,d,linear(self.sash)*lit) for y,w,d,lit in
                   [(3.194,.484,.439,.62),(3.248,.509,.45,1.22),(3.335,.493,.436,.8),
                    (3.417,.481,.427,1.18),(3.463,.456,.396,.66)]],12,ripple=.025)
        for j in range(2):
            self.path([(-.314,3.192,1.481),(-.52,3.072,1.457),(-.636+.052*j,2.796,1.377+.15*j),
                       (-.677+.09*j,2.366+.162*j,1.426+.204*j)],[.098,.119,.108,.076],self.sash,5)
        def cut(p,c,k,j,a):
            p.y += (1-k/4)*(.387*cos(a)+.045*cos(2*a)+.05*sin(a))
            return p,c
        self.lathe((0,0,1.024),[(3.534,.982,.661,WHITE),(3.665,.958,.644,WHITE),
            (3.891,.844,.575,WHITE),(4.088,.614,.423,WHITE),(4.191,.31,.314,WHITE)],
            22,ripple=.024,style=cut,paint='cape')
        self.lathe((0,4.128,1),[(-.115,.437,.44,linear(self.coat)*.56),(.023,.546,.503,self.coat),
                   (.119,.506,.413,linear(self.coat)*1.61),(.166,.327,.311,self.coat)],15,rot=(.116,.024,-.081))
        self.oval((0,4.034,1.571),(.126,.134,.081),self.metal,7,3)
        self.oval((0,4.036,1.649),(.079,.09,.048),'517a9a' if self.alder else TEAL,6,3)
        self.path([(-.307,3.36,1.361),(-.096,3.567,1.483),(.32,4.008,1.335)],.066,HIDE,5)
        for s in [-1,1]:
            if s<0:
                self.bone('RightArm',(-.462,3.904,1.063),'Spine')
            else:
                self.part = 'Spine'
            elbow = vec((s*.718,3.45,1.173))
            wrist = vec((.934,3.877,1.721) if s>0 else (-.35,3.131,1.552))
            self.path([(.467*s,3.91,1.023),(.602*s,3.611,1.089),elbow,elbow+(wrist-elbow)*.215],
                      [.158,.214,.201,.153],CREAM,8,paint='sleeve')
            # Rolled shirt cuff, wrist guards and inset metallic piping.
            fore = wrist-elbow
            self.path([elbow+fore*k for k in (.18,.30,.46,.51,.81,.85,1)],
                      [.169,.149,.15,.149,.116,.115,.088],
                      [CREAM,self.skin,self.metal,HIDE,HIDE,self.metal,self.skin],7)
            self.oval(wrist,(.136,.157,.122),self.skin,6,3)
            for j in range(3):
                self.oval(wrist+vec((.013,.077-j*.072,.099)),(.114,.047,.066),self.skin,4,3)
            self.oval(wrist+vec((-.102*s,.055,.039)),(.066,.093,.078),self.skin,5,3)

    def hairdo(self):
        hair = self.hair
        self.oval((0,3.419,-.147),(.54,.519,.473),hair,12,5,paint='hair')
        if self.alder:
            self.topknot()
        else:
            self.plume((.02,3.723,-.413),.748)
        for s in (-1,1):
            for j in range(0 if self.alder else 3):
                d = j*.07
                self.path([(.092,3.682-d,.255),(.26*s,3.656-d,.32+d*.6),
                           (.443*s,3.52-d,.21+d),(.484*s,3.30-d,.127+d),
                           (.497*s,3.13-d,.079+d),(.394*s,2.956-d,.22+d),
                           (.507*s,2.867-d,.219+d)],[.101,.13,.117,.108,.075,.063,.007],
                           linear(hair)*(1.42-.15*j),5,paint='hair')
            self.path([(.296*s,3.706,0),(.381*s,3.913,.047),(.431*s,4.181,.092)],
                      [.114,.139,.013],hair,7)
            self.path([(.313*s,3.755,.102),(.387*s,3.917,.146),(.427*s,4.12,.114)],
                      [.053,.071,.01],'ffbd83',6)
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

    def lantern(self):
        self.path([(.897,0,1.725),(.943,2.063,1.717),(.951,3.881,1.714),
                   (.916,4.406,1.701),(1.05,4.766,1.686),(1.316,4.893,1.681),
                   (1.534,4.782,1.69),(1.601,4.554,1.694),(1.522,4.46,1.695),
                   (1.416,4.549,1.687)],[.048,.064,.056,.079,.095,.087,.078,.069,.062,.026],WOOD,7,paint='leather')
        self.loop((1.508,4.365,1.695),.067,.126,.024,GOLD,7,sides=4)
        self.lathe((1.508,0,1.695),[(3.77,.06,.06,HIDE),(3.83,.208,.208,GOLD),
                   (3.881,.169,.169,'ff9b16'),(4.12,.169,.169,'ffeda0'),(4.15,.207,.207,GOLD),
                   (4.237,.13,.13,'935026'),(4.271,.059,.059,GOLD)],8)
        for a in range(4):
            x,z = 1.508+.167*sin(a*pi/2),1.695+.167*cos(a*pi/2)
            self.path([(x,3.84,z),(x,4.14,z)],.019,HIDE,4)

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
        x,z = .945,1.719
        self.lathe((x,0,z),[(0,.066,.066,self.metal),(.135,.068,.068,HIDE),
                   (3.762,.061,.061,WOOD),(4.288,.067,.067,HIDE),
                   (4.334,.077,.077,self.metal),(4.88,.072,.072,WOOD),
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
