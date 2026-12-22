"""Costumes in concept sheet order. Main cloth, lining, hair, complexion and build."""
from forms import *
CREAM, GOLD, HIDE, INK, WOOD = 'fff0cf','f5b643','603324','271b26','905236'
CAST = {
'honey_pepe':('ed9e20','ffebbc','e69a43','ffbd88',1.8,.96),
'fisher_reed':('485534','a1a265','51332c','cd845b',1.8,1),
'ferro_boatman':('365081','fff1ce','261d27','87472e',1.8,.96),
'miss_quill':('72234a','b75768','371f31','ffb788',1.8,.92),
'tuck':('916044','ead3a6','603222','f4a16b',1.4,.93),
'suds':('445e92','f6e4c8','40252a','c67b52',1.8,1.08),
'dock_kid_a':('bd3831','fff0cd','532f20','e6975c',1.1,1.04),
'dock_kid_b':('236782','ffdb98','45202b','f6a875',1.1,1.04),
'brushwell':('285260','ffc060','f2dace','e89867',1.8,1),
'brother_rake':('66514f','d0a16c','412b29','bb714d',1.8,1.12),
'pilgrim_sage':('f8e8cd','af6345','fff6df','cd8658',1.8,.97),
'herder_brindle':('ae3829','f4c982','943920','f3aa78',1.8,1),
'old_rook':('524747','a78f6d','f2dfc3','d48b5e',1.6,.96),
'ice_fisher_a':('294678','f9dfb1','2e2024','ab6546',1.8,1),
'ice_fisher_b':('aa292f','fbd394','d6c5ac','f7a772',1.8,1.19),
'knotwell':('6a4232','efca98','301d29','a75939',1.8,1.05),
'old_murmur':('8961a0','f5d9bb','d3c5ce','df9263',1.5,1.04),
'truffle':('657231','ffdfa4','633024','ffc396',1.3,1.14),
}
CROWD = {'villager':(0,1.55),'farmhand':(4,1.65),'shopper':(11,1.55),'child':(6,1.05),
         'guard':(13,1.8),'monk':(9,1.6),'pilgrim':(10,1.6),'porter':(15,1.5),'traveller':(8,1.55),
         'lanternSpirit':(None,.7)}

class Person(Model):
    def make(self,id,crowd=False):
        self.index = i = list(CAST).index(id)
        self.coat,self.trim,self.hair,self.skin,_,_ = CAST[id]
        self.girl = i in [0,3,5,7,11,16,17]
        self.child = i in [6,7,17]
        self.elder = i in [8,10,12,14,16]
        self.winter = i in [13,14]
        self.long = self.girl or i in [9,10,12]
        self.bone('Hips',(0,1.49,0))
        self.legs()
        self.bone('Spine',(0,1.58,0),'Hips')
        self.tunic()
        self.arms()
        self.bone('Head',(0,2.76,0),'Spine')
        self.face()
        self.hats()
        if not crowd:
            self.equipment()
        if self.child:
            def young(p):
                return vec((p.x*1.07,p.y-.46 if p.y>1.5 else p.y*.6933,p.z*1.07))
            self.points = [young(p) for p in self.points]
            self.bones = {k:(young(p),parent) for k,(p,parent) in self.bones.items()}

    def legs(self):
        for s,side in [(-1,'Right'),(1,'Left')]:
            x = .245*s
            trouser = '3e3443' if self.index in [2,6,7,13] else '654133'
            if not self.small:
                self.bone(side+'UpLeg',(x,1.48,0),'Hips')
            self.lathe((x,0,0),[(.71,.17,.171,trouser),(.98,.23,.25,trouser),(1.59,.226,.246,trouser)],5 if self.small else 9)
            if not self.small:
                self.bone(side+'Leg',(x,.82,0),side+'UpLeg')
            self.lathe((x,0,0),[(.16,.162,.17,HIDE),(.52,.19,.18,HIDE),(.57,.206,.205,self.trim),
                              (.65,.215,.21,self.trim),(.83,.162,.174,trouser)],5 if self.small else 9)
            if not self.small:
                self.bone(side+'Foot',(x,.23,0),side+'Leg')
            self.lathe((x,0,.067),[(0,.188,.308,INK),(.074,.2,.33,'331f25'),(.14,.202,.32,'9a5433'),
                                   (.24,.153,.23,HIDE)],5 if self.small else 10)
            if not self.small:
                self.box((x,.376,.166),(.076,.046,.024),GOLD)
                self.box((x,.376,.186),(.047,.026,.012),HIDE)

    def tunic(self):
        i,c,t = self.index,self.coat,self.trim
        bottom = .43 if self.long else 1.1 if i not in [6,15,4] else 1.37
        hem = .765 if self.long else .615
        fabric = t if i==2 else c
        lines = [(bottom,hem,.49,fabric),(bottom+.078,hem,.491,t),(bottom+.114,hem,.49,fabric),
                 (1.75,.429,.313,fabric),(2.29,.496,.353,fabric),(2.51,.456,.29,fabric),(2.62,.208,.19,c)]
        def stripe(p,col,k,j,a):
            if i==2 and k>=3 and j%3:
                col = linear(c)
            return p,col
        first = len(self.points)
        self.lathe((0,0,0),[lines[j] for j in (0,3,4,6)] if self.small else lines,8 if self.small else 24,
                   ripple=.039,style=stripe)
        if not self.small and i in [0,4,5,7,17]:
            self.lathe((0,0,.045),[(bottom+.16,.389,.495,CREAM),(bottom+.233,.39,.49,c),
                    (bottom+.27,.386,.485,CREAM),(1.79,.276,.292,CREAM)],14)
        if not self.small:
            # Twin rows of piping and repeated wheat sprigs sewn onto the skirt.
            for y in [.048,.118]:
                self.lathe((0,0,0),[(bottom+y,hem-.002,.503,t),(bottom+y+.024,hem-.009,.502,t)],
                           24,ripple=.039)
            if i in [0,5,7,17]:
                for side in [-1,1]:
                    self.path([(0,bottom+.331,.532),(.081*side,bottom+.394,.528),
                               (.133*side,bottom+.539,.491)],.011,c,4)
                    for j in range(3):
                        self.oval(((.033+.046*j)*side,bottom+.401+.058*j,.528-j*.014),
                                  (.025,.052,.018),c,5,3,(0,0,side*(.4 if j%2 else -.56)))
        if self.long and not self.small:
            self.hem = range(first,len(self.points))
        self.lathe((0,0,0),[(1.704,.487,.349,HIDE),(1.875,.467,.344,'885035')],8 if self.small else 16)
        self.box((0,1.793,.355),(.133,.106,.029),GOLD)
        if self.small:
            self.path([(0,2.48,0),(0,2.94,0)],.219,self.skin,6)
            self.lathe((0,2.56,0),[(-.11,.429,.364,t),(.06,.34,.325,t)],7)
            self.oval((-.162,3.551,.314),(.279,.114,.139),self.hair,5,3,(0,0,.32))
            self.oval((0,3.074,.434),(.065,.059,.059),self.skin,5,3)
            self.path([(-.11,3,.392),(0,2.96,.419),(.11,3,.392)],.014,'863632',4)
            return
        self.box((0,1.793,.389),(.088,.065,.012),HIDE)
        self.path([(0,2.49,0),(0,2.95,0)],.218,self.skin,10)
        if i in [0,1,3,8,9,10,11,12,13,14,16,17]:
            edge = 1.92 if i in [1,11,12,16] else 2.062
            def drape(p,col,k,j,a):
                p.y += (.24*cos(a)-.084*abs(sin(a)))*(1 if k<3 else .16)
                return p,col
            self.lathe((0,0,0),[(edge,.829,.481,t),(edge+.044,.812,.49,t),(edge+.063,.802,.49,c),
                                   (2.52,.617,.39,c),(2.73,.32,.306,c)],24,style=drape,ripple=.019)
            for j in range(-6,7):
                a = j*pi/13
                y = edge+.133+.215*cos(a)-.074*abs(sin(a))
                self.oval((.776*sin(a),y,.488*cos(a)),(.034,.059,.017),t,5,3,(0,a,.58 if j%2 else -.58))
        scarf = 'bc3825' if i in [2,6,15] else t if self.winter else blend(c,INK,.22)
        self.lathe((0,2.62,0),[(-.106,.397,.36,scarf),(.014,.484,.401,scarf),(.156,.303,.29,scarf)],16,rot=(.07,0,.084))
        self.oval((0,2.55,.412),(.108,.102,.059),GOLD if i not in [2,6] else scarf)
        for s in [-1,1]:
            if i in [2,6,7,8,15]:
                self.path([(0,2.5,.382),(.125*s,2.31,.415),(.136*s,2.123,.378)],[.063,.078,.021],scarf,5)
            if not self.long or i in [3,11]:
                self.box((s*.462,1.556,.16),(.137,.164,.101),HIDE,(.08,s*.38,-s*.13))
                self.oval((s*.49,1.61,.272),(.039,.035,.023),GOLD,5,3)
        # Gold lozenges set into the pleated hem.
        start = len(self.points)
        for k in range(-5,6):
            a = .263*k
            self.oval((sin(a)*(hem-.037),bottom+.176,cos(a)*.474),(.043,.061,.018),
                      t if i!=2 else c,4,3,(0,a,.45))

        if self.long:
            self.hem = [*self.hem,*range(start,len(self.points))]

    def arms(self):
        i = self.index
        for s,side in [(-1,'Right'),(1,'Left')]:
            holds = (s==1 and i in [0,1,3,8,10,11,12,13,14,15]) or (s==-1 and i in [8,9])
            if i in [5,17]:
                wrist = (.404*s,1.916,.59)
            elif holds:
                wrist = (.73*s,2.079,.526)
            else:
                wrist = (.697*s,1.459,.301)
            elbow = (.68*s,1.98,.063)
            if not self.small:
                self.bone(side+'Arm',(.43*s,2.414,0),'Spine')
            cloth = CREAM if i in [0,2,4,5,6,7,15] else self.coat
            self.path([(.411*s,2.397,0),(.582*s,2.279,0),elbow],[.175,.219,.178],cloth,6 if self.small else 9)
            cuff = vec(elbow).lerp(vec(wrist),.79)
            self.path([elbow,cuff,vec(elbow).lerp(vec(wrist),.98)],[.186,.215,.187],[cloth,cloth,self.trim],6 if self.small else 9)
            if not self.small:
                self.oval(elbow,(.194,.179,.189),cloth,8,4)
                a = vec(elbow).lerp(vec(wrist),.59)
                self.path([a,cuff],[.223,.223],self.trim,9)
            self.oval(wrist,(.142,.17,.152),self.skin if not self.winter else HIDE,6 if self.small else 8,3 if self.small else 4)
            if not self.small:
                self.oval(vec(wrist)+vec((-.106*s,.072,.049)),(.065,.091,.083),self.skin if not self.winter else HIDE,6,3)
        self.part='Spine'

    def face(self):
        i,skin,hair = self.index,self.skin,self.hair
        self.lathe((0,3.244,0),[(-.48,.125,.209,skin),(-.393,.302,.36,skin),(-.195,.45,.429,skin),
                    (.052,.482,.453,skin),(.318,.444,.395,skin),(.48,.245,.237,skin)],8 if self.small else 16)
        self.oval((0,3.389,-.141),(.539,.543,.466),hair,8 if self.small else 12,4 if self.small else 6)
        if not self.small:
            self.oval((0,3.062,.438),(.057,.056,.056),blend(skin,'ffc89c',.22),7,4)
            self.path([(-.131,2.997,.388),(-.064,2.96,.404),(0,2.956,.41),(.062,2.96,.408),(.13,3.004,.39)],
                      [.006,.014,.014,.014,.006],'813636',4)
        for s in [-1,1]:
            x = s*.181
            self.oval((s*.466,3.116,.022),(.089,.139,.096),skin,6,3)
            if not self.small:
                self.oval((x,3.183,.409),(.102,.102,.036),'ffeece',8,4,(0,s*.38,0))
                self.oval((x,3.177,.439),(.074,.092,.027),'5b3023',8,4,(0,s*.32,0))
                self.oval((x-.018,3.218,.47),(.019,.019,.011),'ffffff',5,3)
                self.path([(s*.079,3.333,.443),(s*.19,3.37,.412),(s*.301,3.338,.353)],
                          [.018,.031,.009],hair,5)
                self.oval((s*.298,3.059,.315),(.071,.04,.025),blend(skin,'ec5636',.42),7,3,(0,s*.72,0))
            self.oval((x,3.19,.454),(.046,.066,.024),INK,6,3,(0,s*.32,0))
            if self.small:
                continue
            for j in range(3):
                self.oval((s*(.31+.071*j),3.584-.111*j,.23-.105*j),(.17,.254,.159),hair,7,4,(.23,0,s*.44))
            if self.girl and i!=16:
                self.oval((s*.41,3.035,-.21),(.182,.294,.239),hair)
                self.oval((s*.506,2.94,.096),(.044,.077,.049),GOLD,6,3)
            if i in [0,7,11]:
                for j in range(6):
                    self.oval((s*(.49+.034*(j%2)),3.055-.125*j,.13+.061*j),
                              (.111-j*.007,.135,.109),hair,6,3,(0,0,s*(.4 if j%2 else -.4)))
            if i in [1,8,9,10,12,13,14]:
                self.path([(0,3.035,.455),(.102*s,3.005,.46),(.195*s,3.018,.448),(.287*s,3.085,.396)],
                          [.028,.063,.043,.012],hair,6)
            if i==3:
                self.loop((x,3.172,.485),.143,.145,.014,GOLD,14,(0,s*.23,0),4)
            if i==16:
                self.oval((s*.307,3.674,-.212),(.249,.229,.214),hair)
        if self.small:
            return
        if i!=9:
            self.oval((-.115,3.589,.32),(.316,.136,.176),hair,10,4,(0,.09,.316))
        if i in [1,9,10,12,13,14]:
            long = i in [10,12]
            for j in range(-3,4):
                self.path([(j*.119,3.053,.33-abs(j)*.046),(j*.101,2.88,.39-abs(j)*.048),
                           (j*.066,(2.34 if long else 2.67)+abs(j)*.07,.512-abs(j)*.05)],
                          [.087,.119,.019],hair,7)
        if i==3:
            self.path([(-.055,3.187,.49),(0,3.21,.506),(.055,3.187,.49)],.014,GOLD,5)
            self.oval((0,3.79,-.33),(.348,.324,.298),hair,10,5)

    def hats(self):
        i,c,t = self.index,self.coat,self.trim
        straw = 'e6ad55'
        if i in [0,1,2,10,17]:
            mat = straw if i in [0,2,10] else 'c43824' if i==17 else c
            rim = .94 if i in [10,17] else .835
            if i in [10,17]:
                rows = [(0,.48,.44,t),(.022,rim,rim,CREAM),(.14,rim*.96,rim*.96,mat),
                        (.45,.51,.51,mat),(.576,.11,.11,mat)]
            else:
                rows = [(0,.51,.47,mat),(.045,rim,rim,mat),(.088,rim,rim,mat),(.115,.532,.529,mat),
                        (.205,.536,.526,'b93c24' if i==2 else HIDE),(.351,.47,.45,mat),(.381,.28,.28,mat)]
            self.lathe((0,3.55,0),rows,9 if self.small else 20,(-.156,0,.069))
            if self.small:
                return
            if i==0:
                for j in range(7):
                    a = tau*j/7
                    self.oval((-.387+cos(a)*.106,3.836+sin(a)*.102,.452),(.057,.07,.034),CREAM,6,3)
                self.oval((-.387,3.836,.471),(.08,.08,.046),GOLD)
            if i==17:
                for j in range(11):
                    a = j*2.4
                    d = .79 if j%2 else .506
                    self.oval((d*sin(a),3.817+.13*cos(a)+(.184 if j%2==0 else 0),d*cos(a)),
                              (.11,.029,.099),CREAM,7,3,(-.736,a,0))
        elif i in [4,6,7,8,14,15]:
            self.oval((-.039,3.697,-.088),(.62,.3,.587),c,8 if self.small else 13,4,(0,0,.16))
            self.lathe((0,3.535,0),[(0,.549,.534,c),(.051,.561,.547,t),(.167,.568,.546,c)],8 if self.small else 14,(-.113,0,.073))
            if i in [7,14]:
                self.oval((-.117,4,-.148),(.18,.18,.18),t,8,4)
            if i==4:
                self.oval((0,3.618,.409),(.514,.066,.313),c)
            if i==8 and not self.small:
                self.path([(-.39,3.714,.071),(-.56,4.06,.06),(-.836,4.09,.024)],[.03,.101,.006],'c63230')
        elif i in [5,11,12,13]:
            self.oval((0,3.432,-.222),(.645,.622,.531),c if i!=5 else t,9 if self.small else 13,5)
            self.loop((0,3.31,.047),.578,.592,.083 if i!=13 else .147,t if i!=12 else c,
                      10 if self.small else 17,(-.58,0,0))
            if i==13 and not self.small:
                for j in range(19):
                    a = j*pi/18
                    self.oval((.592*cos(a),3.327+.506*sin(a),.11+.36*sin(a)),(.126,.159,.151),t,6,3)

    def equipment(self):
        i = self.index
        self.part = 'Spine'
        if i in [1,2,3,4,8,12,13,14,15]:
            self.path([(-.398,2.605,.196),(-.303,2.386,.463),(-.042,2.048,.375),(.257,1.776,.287)],
                      [.058,.059,.06,.054],HIDE,5)
            self.box((-.138,2.166,.475),(.064,.046,.018),GOLD,(0,0,-.84))
        if i in [10,12]:
            self.path([(-.312,2.577,.29),(-.09,1.981,.354),(.134,1.617,.404)],.031,HIDE)
        if i in [12,11]:
            self.loop((-.485,1.697,.358),.089,.147,.017,GOLD)
            self.lathe((-.485,1.269,.358),[(0,.149,.14,HIDE),(.045,.152,.146,GOLD),
                       (.261,.1,.1,'ffe768'),(.299,.131,.131,GOLD),(.366,.04,.04,HIDE)],8)
        if i in [2,15]:
            # Shift the rope against the raised hand.

            for j in range(3):
                self.loop(((.51 if i==15 else -.558)+.042*j,1.953,.254+j*.074),.24,.582,.045,
                          ['c78b44','f3c47d','d29048'][j],18,(0,-.43,-.226))
        if i==4:
            self.oval((0,2.14,-.534),(.625,.649,.488),'e7bb82',12,6)
            self.path([(0,2.523,-.61),(0,2.795,-.58),(.11,2.996,-.693)],[.34,.093,.204],CREAM,10)
        if i in [1,9,10,11,12,13,14]:
            side = -1 if i==9 else 1
            self.part = 'RightArm' if side<0 else 'LeftArm'
            rod = i in [1,13,14]
            x = side*.767
            self.path([(x,.079,.61),(x,2,.604),(x*1.092,3.69 if i==9 else 3.448,.58)],[.047,.054,.037] if rod else [.061,.055,.077],WOOD)
            if rod:
                self.path([(.84,3.448,.58),(.93,3.762,.611),(1.24,3.909,.63),(1.548,3.88,.57)],[.037,.033,.02,.008],WOOD)
                self.path([(1.548,3.88,.57),(1.55,2.683,.57)],.008,HIDE,4)
                self.lathe((1.55,3.1,.57),[(-.164,.02,.02,CREAM),(0,.09,.09,CREAM),(.017,.09,.09,'e6312a'),(.144,.018,.018,'d52627')],7)
            elif i==9:
                self.path([(-1.426,3.69,.6),(-.419,3.69,.6)],.055,WOOD)
                for k in range(7):
                    x = -.463-k*.15
                    self.path([(x,3.69,.6),(x,3.88,.679)],[.035,.021],WOOD,5)
            else:
                self.path([(.84+.201*(1-cos(a*.53)),3.44+.23*sin(a*.53),.59) for a in range(10)],
                          [.066]*9+[.036],WOOD)
                self.path([(1.16,3.268,.59),(1.16,3.03,.59)],[.033,.124],GOLD)
        if i in [6,7]:
            self.part='RightArm'
            self.loop((-.746,1.186,.361),.253,.267,.018,'8b8486',12)
            self.lathe((-.746,.687,.361),[(0,.204,.204,'554c53'),(.463,.27,.27,'a19a97'),(.505,.281,.281,'cdc7b4'),(.51,.241,.241,'53453d')],12)
            if i==6:
                for j in [-1,1]:
                    self.oval((-.746+.08*j,1.22,.359),(.101,.235,.113),'85aebf',8,4,(0,0,-j*.45))
                    self.oval((-.746+.131*j,1.317,.455),(.027,.028,.017),INK,5,3)
        if i==3:
            self.part='LeftArm'
            for z,c in [(.437,GOLD),(.499,CREAM),(.57,'843820')]:
                self.box((.477,2.114,z),(.213,.279,.033),c,(0,-.23,-.21))
            self.box((.46,2.12,.625),(.08,.083,.017),GOLD,(0,-.23,.58))
            self.path([(.636,2.235,.628),(.823,2.625,.52),(1.049,2.853,.507)],[.013,.068,.008],CREAM)
        if i==8:
            self.part='RightArm'
            self.path([(-.73,1.86,.622),(-.868,2.819,.637),(-.89,3.01,.642)],[.047,.042,.072],[WOOD,GOLD,'e53135'])
            self.part='LeftArm'
            self.oval((.828,2.122,.659),(.399,.286,.049),'c38752',12,4,(-.42,0,.23))
            for j,col in enumerate(['c33d29','faa421','467fc6','82a23e','f5deba']):
                a = j*1.21
                self.oval((.83+.26*cos(a),2.13+.19*sin(a),.708-.077*sin(a)),(.081,.061,.034),col,6,3)
        if i==0:
            self.part='LeftArm'
            self.lathe((.638,2.047,.712),[(0,.14,.14,HIDE),(.063,.21,.21,'e57c12'),(.326,.194,.194,'ffb520'),
                     (.388,.135,.135,GOLD),(.446,.192,.192,CREAM),(.492,.17,.17,HIDE)],12)
            self.oval((.589,2.276,.901),(.038,.081,.016),'fff797',6,3)
        if i in [5,17]:
            self.part='Spine'
            self.lathe((0,1.543,.713),[(j*.073,.337+j*.021,.244+j*.012,
                         '995022' if j%2==0 else 'd39451') for j in range(7)],16,ripple=.044)
            if i==5:
                self.oval((0,1.994,.708),(.431,.147,.264),CREAM)
                self.box((.127,1.819,1),(.127,.24,.032),CREAM)
            else:
                for j in [-1,0,1]:
                    y = 2.123+.109*(1-abs(j))
                    self.path([(.22*j,1.894,.721),(.24*j,y,.722)],.061,CREAM)
                    self.oval((.24*j,y,.722),(.165,.114,.153),'b43e22')
