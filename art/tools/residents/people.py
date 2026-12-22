"""Costumes in concept sheet order. Main cloth, lining, hair, complexion and build."""
import json
from pathlib import Path
from forms import *

CREAM, GOLD, HIDE, INK, WOOD = 'fff0cf','f5b643','603324','271b26','905236'
CAST = json.loads(Path(__file__).with_name("palette.json").read_text())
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
        start = len(self.points)
        self.face()
        self.hats()
        end = len(self.points)
        pivot = self.bones['Head'][0]
        scale = .986 if self.child else .907 if self.elder else .885
        turn = Euler((-.068,.093*sin(i*3.7),.048*cos(i*2.2))).to_matrix()
        for j in range(start,len(self.points)):
            self.points[j] = pivot+turn@(self.points[j]-pivot)*scale
        if not crowd:
            self.equipment()
        # Tailor the shoulder and waist to the build. Keep carried props in the grip.
        girth = [1.06,1.19,1.16,1.07,1.15,1.13,1.03,1.02,1.09,1.21,
                 1.08,1.09,1.04,1.17,1.24,1.2,1.12,1.06][i]
        def build(p):
            # Crowd hand props are placed after assembly at the common wrist spacing.
            scale = 1 if self.small and abs(p.x)>.56 else girth
            return vec((p.x*scale,p.y,p.z*scale))
        self.points = [p if start<=j<end else build(p) for j,p in enumerate(self.points)]
        self.bones = {k:(build(p),parent) for k,(p,parent) in self.bones.items()}
        if self.child:
            def young(p):
                return vec((p.x*1.07,p.y-.46 if p.y>1.5 else p.y*.6933,p.z*1.07))
            self.points = [young(p) for p in self.points]
            self.bones = {k:(young(p),parent) for k,(p,parent) in self.bones.items()}

    def legs(self):
        for s,side in [(-1,'Right'),(1,'Left')]:
            x = .269*s
            trouser = '3e3443' if self.index in [2,6,7,13] else '654133'
            if not self.small:
                self.bone(side+'UpLeg',(x,1.48,0),'Hips')
            rows = [(.699,.176,.18,trouser),(.814,.204,.23,trouser),(.859,.247,.254,trouser),
                    (.943,.231,.255,trouser),(1.116,.269,.302,trouser),(1.59,.255,.262,trouser)]
            if self.long:
                rows[-1] = (1.534,.179,.196,trouser)
            self.lathe((x,0,0),rows[::2] if self.small else rows,5 if self.small else 9,ripple=.039)
            if not self.small:
                self.bone(side+'Leg',(x,.82,0),side+'UpLeg')
            self.lathe((x,0,0),[(.16,.159,.176,HIDE),(.52,.187,.178,HIDE),(.57,.206,.205,self.trim),
                              (.65,.215,.21,self.trim),(.83,.162,.174,trouser)],5 if self.small else 9,paint='leather')
            if not self.small:
                self.bone(side+'Foot',(x,.23,0),side+'Leg')
            self.lathe((x,0,.067),[(0,.188,.308,INK),(.074,.2,.33,'331f25'),(.14,.202,.32,'9a5433'),
                                   (.251,.163,.253,HIDE)],5 if self.small else 10,(0,s*.182,0),paint='leather')
            if not self.small:
                self.box((x,.376,.171),(.076,.046,.024),GOLD)
                self.box((x,.376,.196),(.047,.026,.012),HIDE)

    def tunic(self):
        i,c,t = self.index,self.coat,self.trim
        bottom = .42 if self.long else .98 if i not in [6,15,4,2] else 1.26
        hem = (.89 if i in [3,5,16,17] else .795) if self.long else .652
        waist = .408 if self.girl else .485 if i in [1,9,14] else .439
        chest = .55 if self.girl else .589
        def folds(p,col,k,j,a):
            bunch = .052*cos(a*9+k*.34)+.029*cos(4*a-.39*k)
            p.y += (.038*sin(a*5+.2)+.041*sin(a-.9))*(1 if k<=1 else .17)
            p.x *= 1+bunch
            p.z *= 1+bunch
            return p,col*(.91+2.1*bunch)
        first = len(self.points)
        white = 'ffffff'
        rows = [(bottom,hem,.562,white),(bottom+.184,hem-.033,.535,white),
                (1.55,waist+.102,.42,white),(1.774,waist,.341,white),
                (1.94,waist+.044,.375,white),(2.278,chest-.022,.401,white),
                (2.484,chest,.314,white),(2.612,.212,.21,white)]
        self.lathe((0,0,0),[(y,w,d,c) for y,w,d,_ in rows[::2]] if self.small else rows,
                   8 if self.small else 26,style=folds,paint='coat')
        if not self.small and i in [0,4,5,7,11,16,17]:
            # Open apron panel has no cloth buried in the back of the dress.
            last = []
            for y,w,d,v in [(bottom+.112,.512,.612,0),(bottom+.37,.495,.57,.23),
                            (1.512,.341,.452,.72),(1.745,.236,.37,1)]:
                if y<bottom or (last and y<=self.points[last[0]].y):
                    continue
                row = []
                for j in range(13):
                    u = j/12
                    a = (u-.5)*1.86
                    fold = sin(23*a+v)*.023
                    pt = (w*sin(a)*1.26,y+.025*sin(a*4.1-.56)*(1-v),d*(.39+.61*cos(a))+fold)
                    row.append(self.point(pt,linear(white)*(.9+4*fold)))
                    self.uvs[row[-1]] = ('apron',.25+.5*u,v)
                if last:
                    self.faces.extend((last[j],last[j+1],row[j+1],row[j]) for j in range(len(row)-1))
                last = row
        if self.long and not self.small:
            self.hem = range(first,len(self.points))
        belt = 'a03224' if i in [2,15] else 'c79563' if i==9 else '885035'
        self.lathe((0,0,0),[(1.682,waist+.099,.477,HIDE),(1.89,waist+.091,.454,belt)],
                   8 if self.small else 16,rot=(0,0,.06),paint='leather')
        self.box((.057,1.793,.469),(.132,.112,.03),GOLD,(0,0,.06))
        if self.small:
            self.path([(0,2.48,0),(0,2.94,0)],.219,self.skin,6)
            self.lathe((0,2.56,0),[(-.151,.537,.417,t),(.108,.349,.316,t)],7)
            self.oval((-.162,3.551,.314),(.279,.114,.139),self.hair,5,3,(0,0,.32))
            self.oval((0,3.074,.434),(.065,.059,.059),self.skin,5,3)
            self.path([(-.11,3,.392),(0,2.96,.419),(.11,3,.392)],.014,'863632',4)
            return
        self.box((.057,1.793,.502),(.09,.068,.012),HIDE,(0,0,.06))
        self.box((.134,1.798,.523),(.046,.015,.011),GOLD)
        self.path([(0,2.49,0),(0,2.95,0)],.218,self.skin,10)
        if i in [0,1,3,8,9,10,11,12,13,14,16,17]:
            edge = 1.81 if i in [1,11,12,16] else 1.995
            def drape(p,col,k,j,a):
                p.y += (.259*cos(a)-.129*abs(sin(a))+.128*sin(2*a))*(1 if k<2 else .5 if k==2 else .08)
                if i==12 and not k:
                    p.y -= .24*(j%2)
                p.z += .052*cos(2*a)*cos(a)
                return p,col
            self.lathe((0,0,0),[(edge,.917,.514,white),(edge+.181,.88,.509,white),
                       (2.387,.773,.459,white),(2.578,.626,.401,white),(2.73,.32,.306,white)],
                       28,style=drape,ripple=.037,paint='cape')
        scarf = 'ba4638' if i in [2,6,15] else t if self.winter else blend(c,INK,.17)
        self.lathe((0,2.62,0),[(-.119,.435,.386,scarf),(-.044,.51,.42,scarf),(.018,.462,.39,scarf),
                    (.087,.454,.386,scarf),(.164,.31,.296,scarf)],16,rot=(.165,0,.104),ripple=.017)
        self.oval((0,2.512,.531),(.097,.104,.062),GOLD if i not in [2,6] else scarf)
        if i not in [2,6]:
            self.oval((0,2.514,.584),(.06,.065,.025),blend(c,GOLD,.26),6,3)
        for s in [-1,1]:
            if i in [2,6,7,8,15]:
                self.path([(0,2.5,.445),(.122*s,2.31,.451),(.136*s,2.123,.414)],[.063,.078,.021],scarf,5)
            if (not self.long or i in [0,3,11]) and s==(-1 if i in [0,3,11,15,8] else 1):
                x = s*.443
                self.box((x,1.532,.252),(.155,.184,.104),HIDE,(.08,s*.38,-s*.13))
                self.box((x+s*.026,1.61,.342),(.152,.092,.038),'945535',(.08,s*.38,-s*.13))
                self.oval((x+s*.068,1.58,.375),(.038,.037,.025),GOLD,5,3)

    def arms(self):
        i = self.index
        for s,side in [(-1,'Right'),(1,'Left')]:
            holds = (s==1 and i in [0,1,3,8,10,11,12,13,14,15]) or (s==-1 and i in [8,9])
            if self.small:
                wrist = (.702*s,1.461,.318)
            elif i in [5,17]:
                wrist = (.404*s,1.916,.59)
            elif i in [0,3,4,16] and s<0:
                wrist = (.379 if i==0 else -.116,1.981 if i==16 else 2.136,.663)
            elif i==16:
                wrist = (.117,1.936,.646)
            elif i==6 and s>0:
                wrist = (.524,1.774,.356)
            elif holds:
                wrist = (.73*s,2.079,.526)
            else:
                wrist = (.697*s,1.459,.301) if self.small or i in [6,7] else (.684*s,1.493+.058*s,.276+.09*s)
            elbow = (.701*s,1.969,.096)
            if not self.small and abs(wrist[0])<.567:
                elbow = (.653*s,1.909,.277)
            if i==0 and s<0 and not self.small:
                elbow = (-.449,1.883,.409)
            if not self.small:
                self.bone(side+'Arm',(.43*s,2.414,0),'Spine')
            cloth = CREAM if i in [0,2,4,5,6,7,15] else self.coat
            self.path([(.411*s,2.397,0),(.582*s,2.279,0),elbow],[.19,.227,.186],cloth,6 if self.small else 9)
            cuff = vec(elbow).lerp(vec(wrist),.79)
            if self.small:
                self.path([elbow,cuff,vec(elbow).lerp(vec(wrist),.98)],[.186,.215,.187],[cloth,cloth,self.trim],6)
            if not self.small:
                self.oval(elbow,(.196,.19,.19),cloth,7,4)
                fore = vec(wrist)-vec(elbow)
                if i in [2,4,6,7,15]:
                    self.path([elbow,vec(elbow)+fore*.43,wrist],[.134,.127,.097],self.skin,8)
                    self.path([elbow,vec(elbow)+fore*.16,vec(elbow)+fore*.298],
                              [.186,.209,.187],[cloth,CREAM,cloth],9)
                else:
                    self.path([vec(elbow)+fore*k for k in [0,.29,.426,.563,.672,.871]],
                              [.168,.209,.185,.205,.239,.212],
                              [cloth,cloth,cloth,cloth,self.trim,self.trim],9)

            if not self.small and (i in [5,17] or (i==0 and s<0) or (i in [6,7] and s<0)):
                for j in range(3):
                    center = vec(wrist)+vec((-.038*s,.045-.056*j,.109))
                    if i in [5,17]:
                        center.z += .101
                    self.oval(center,(.092,.038,.053),self.skin,5,3,(0,-s*.44,.129*s))
            if not self.small and holds:
                # Three curled fingers wrap the tool shaft.
                for j in range(3):
                    self.oval(vec(wrist)+vec((.024*s,.084-j*.072,.101)),(.096,.046,.051),
                              self.skin if not self.winter else HIDE,6,3,(0,.26*s,.057*s))
            self.oval(wrist,(.128,.158,.128),self.skin if not self.winter else HIDE,6 if self.small else 8,3 if self.small else 4)
            if not self.small:
                self.oval(vec(wrist)+vec((-.106*s,.072,.049)),(.065,.091,.083),self.skin if not self.winter else HIDE,6,3)
        self.part='Spine'

    def face(self):
        i,skin,hair = self.index,self.skin,self.hair
        if self.small:
            self.lathe((0,3.244,0),[(-.48,.125,.209,skin),(-.393,.302,.36,skin),(-.195,.45,.429,skin),
                        (.052,.482,.453,skin),(.318,.444,.395,skin),(.48,.245,.237,skin)],8)
            self.oval((0,3.389,-.141),(.539,.543,.466),hair,8,4)
            for s in [-1,1]:
                self.oval((s*.466,3.116,.022),(.089,.139,.096),skin,6,3)
                self.oval((s*.176,3.19,.429),(.039,.055,.023),INK,6,3,(0,s*.32,0))
                self.path([(s*.102,3.303,.446),(s*.207,3.326,.415),(s*.276,3.289,.365)],
                          [.008,.021,.005],hair,3)
            if i in [1,9,10,13]:
                self.lathe((0,2.93,.209),[(-.267,.109,.159,hair),(-.083,.332,.219,hair),
                            (.096,.397,.206,hair)],5)
            return
        beard = i in [1,9,10,12,13,14]
        jaw = .382 if beard else .341 if self.child else .324
        def sculpt(p,col,k,j,a):
            if k<3:
                p.z += [.141,.079,.034][k]
            if k in [3,4] and abs(sin(a))>.33 and cos(a)>.36:
                col = blend(col,'df684b',.31 if k==3 else .121)
            if k==5 and cos(a)>.58:
                p.z -= .014
                col *= .88
            return p,col
        self.lathe((0,3.244,0),[(-.456,.129,.17,skin),(-.4,.248,.278,skin),
                   (-.313,jaw,.374,skin),(-.211,.414,.432,skin),(-.153,.447,.453,skin),
                   (-.055,.459,.452,skin),(.056,.464,.462,skin),(.241,.46,.419,skin),
                   (.39,.357,.344,skin),(.479,.188,.192,skin)],20,style=sculpt)
        self.oval((0,3.378,-.162),(.527,.537,.443),hair,11,5,paint='hair')
        nose = .073 if self.elder or beard else .056
        self.lathe((0,3.072,.436),[(-.043,.037,.035,blend(skin,'a22c25',.156)),
                   (-.016,nose,.076,skin),(.019,nose*.8,.082,blend(skin,'ffbc89',.14)),
                   (.081,.041,.036,skin),(.171,.042,.008,skin)],8,rot=(-.131,0,0))
        if not beard:
            smile = .041 if i in [0,2,5,6,7,15,17] else .023
            self.path([(s*.068,2.964+smile*(s*.5)**2+.002*s,.422-.004*s*s) for s in range(-2,3)],
                      [.004,.011,.013,.012,.005],'733834',5)
            self.oval((0,2.941,.418),(.071,.016,.012),blend(skin,'b0453e',.43),6,3)
        for s in [-1,1]:
            x = s*.173
            self.oval((s*.452,3.116,.021),(.083,.131,.089),skin,7,4)
            self.oval((s*.477,3.123,.09),(.047,.073,.025),blend(skin,'b23926',.33),6,3)
            # Almond eyelids follow the cheek and wrap around the iris at the temples.
            eye = .065 if self.child else .045 if self.elder else .056
            tilt = -.09 if self.elder else .081
            self.oval((x,3.187,.405),(.084,eye,.024),'ffe8cc',8,4,(0,s*.416,s*tilt))
            self.oval((x-.006*s,3.191,.421),(.046,eye,.019),'804124',8,4,(0,s*.371,0))
            self.oval((x-.005*s,3.198,.437),(.031,.79*eye,.013),'251923',7,3,(0,s*.371,0))
            self.oval((x-.017,3.216,.451),(.013,.013,.01),'fff9e5',5,3)
            self.path([(.094*s,3.178,.436),(.129*s,3.181+eye*.88,.437),(.182*s,3.184+eye,.422),
                       (.234*s,3.183+eye*.679,.392),(.269*s,3.19+.09*tilt,.362)],
                       [.004,.011,.014,.014,.004],INK,4)
            lift = .017*s if i in [2,4,6,8,15] else .005*s
            self.path([(s*.084,3.324+lift,.452),(s*.146,3.358+lift,.445),
                       (s*.229,3.339,.404),(s*.302,3.29,.351)],
                       [.012,.02 if self.girl else .028,.021,.005],hair,5)
            if self.elder:
                self.path([(.134*s,3.115,.434),(.194*s,3.104,.408),(.265*s,3.132,.366)],
                          [.002,.008,.002],blend(skin,'833b2c',.42),4)
            if i!=9:
                for j in range(3):
                    a = .23+j*.059
                    self.path([(.243*s,3.757,-.054+j*.095),(.408*s,3.552,a-.065),
                               ((.491-j*.03)*s,3.322,a-.123),(.409*s,3.08+j*.082,a-.104)],
                               [.097,.138,.083,.007],hair,6,paint='hair')
            if self.girl and i!=16:
                self.oval((s*.41,3.035,-.21),(.182,.294,.239),hair,7,4,paint='hair')
                self.oval((s*.49,2.964,.109),(.041,.07,.044),GOLD,6,3)
            if i in [0,7,11]:
                for j in range(6):
                    self.oval((s*(.48+.052*(j%2)),3.087-.136*j,.118+.079*j),
                              (.119-j*.006,.153,.116),hair,6,3,(0,0,s*(.59 if j%2 else -.59)),paint='hair')
                self.oval((s*.514,2.356,.541),(.071,.068,.082),GOLD,5,3)
            if beard or i==8:
                self.path([(0,3.015,.474),(.103*s,3.004,.476),(.223*s,3.021,.439),(.299*s,3.102,.379)],
                          [.037,.078,.051,.009],hair,7,paint='hair')
            if i==3:
                self.loop((x,3.17,.483),.14,.125,.011,GOLD,16,(0,s*.26,0),4)
                self.path([(.312*s,3.2,.451),(.472*s,3.201,.105)],.011,GOLD,4)
            if i==16:
                self.oval((s*.31,3.652,-.242),(.25,.258,.24),hair,8,4,paint='hair')
        if i!=9:
            # Side-swept forelock follows the brow line.
            self.path([(.163,3.631,.328),(.071,3.577,.408),(-.044,3.502,.446),
                       (-.191,3.459,.42),(-.316,3.386,.377)],
                      [.083,.104,.078,.052,.004],hair,6,paint='hair')
            for j in range(5):
                s = 1 if j<2 else -1
                a = .12*(j%3)
                self.path([(.063,3.699,.134),(.118*s,3.649,.377),
                           ((.197+a*.56)*s,3.54,.421-a*.31),
                           ((.254+a*.41)*s,3.438-a*.199,.354),
                           ((.277+a*.485)*s,3.386-.26*a,.405-.25*a)],
                           [.076,.117,.108,.063,.004],blend(hair,'ffa352',.018*(j%3)),6,paint='hair')
        if beard:
            long = i in [10,12]
            for j in range(-4,5):
                self.path([(j*.094,3.074,.375-abs(j)*.052),(j*.094,2.912,.421-abs(j)*.052),
                           (j*.077,2.771,.432-abs(j)*.044),
                           (j*.068,(2.254 if long else 2.591)+abs(j)*.072,.57-abs(j)*.049)],
                          [.081,.11,.093,.009],hair,6,paint='hair')
        if i==3:
            self.path([(-.055,3.187,.49),(0,3.21,.506),(.055,3.187,.49)],.014,GOLD,5)
            self.oval((0,3.714,-.396),(.384,.339,.339),hair,11,5,paint='hair')

    def hats(self):
        i,c,t = self.index,self.coat,self.trim
        straw = 'e6ad55'
        if i in [0,1,2,10,17]:
            mat = straw if i in [0,2,10] else 'c43824' if i==17 else c
            rim = 1.053 if i in [10,17] else .982 if i in [0,1] else .884
            if i in [10,17]:
                rows = [(0,.48,.44,t),(.022,rim,rim,CREAM),(.14,rim*.96,rim*.96,mat),
                        (.45,.51,.51,mat),(.576,.11,.11,mat)]
            else:
                rows = [(0,.51,.47,mat),(.045,rim,rim,mat),(.088,rim,rim,mat),(.115,.532,.529,mat),
                        (.205,.536,.526,'b93c24' if i==2 else HIDE),(.351,.47,.45,mat),(.381,.28,.28,mat)]
            if not self.small:
                rows = [(y,w,d,'ffffff' if j!=4 or i in [10,17] else color)
                        for j,(y,w,d,color) in enumerate(rows)]
            def brim(p,col,k,j,a):
                p.y += (.049*sin(3*a+.42)+.021*sin(6*a))*max(0,p.length-.42)*2
                return p,col
            self.lathe((0,3.55,0),rows,9 if self.small else 24,(-.166,0,.123),style=brim,paint='hat')
            if self.small:
                return
            if i==0:
                for j in range(7):
                    a = tau*j/7
                    self.oval((-.387+cos(a)*.106,3.836+sin(a)*.102,.452),(.057,.07,.034),CREAM,5,3)
                self.oval((-.387,3.836,.471),(.08,.08,.046),GOLD,7,3)
            if i==17:
                for j in range(11):
                    a = j*2.4
                    d = .79 if j%2 else .506
                    self.oval((d*sin(a),3.817+.13*cos(a)+(.184 if j%2==0 else 0),d*cos(a)),
                              (.11,.029,.099),CREAM,7,3,(-.736,a,0))
        elif i in [4,6,7,8,14,15]:
            self.oval((-.039,3.697,-.088),(.62,.3,.587),c,8 if self.small else 13,4,(0,0,.16))
            band = c if self.small else 'ffffff'
            self.lathe((0,3.535,0),[(0,.549,.534,band),(.051,.561,.547,band),(.167,.568,.546,band)],8 if self.small else 18,(-.113,0,.073),paint='hat')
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
            self.path([(-.398,2.605,.196),(-.303,2.386,.554),(-.042,2.048,.52),(.257,1.776,.402)],
                      [.058,.059,.06,.054],HIDE,5)
            self.box((-.138,2.166,.562),(.064,.046,.018),GOLD,(0,0,-.84))
        if i in [1,3,4,8,9,10,11,12,14,15,16]:
            x = -.428
            self.box((x,1.511,.34),(.184,.197,.098),'754333',(.11,-.38,-.122))
            self.box((x-.039,1.581,.435),(.179,.104,.048),'985e3c',(.14,-.38,-.122))
            self.box((x-.076,1.528,.485),(.041,.049,.021),GOLD,(.09,-.38,-.127))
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
                self.path([(.84,3.448,.58),(.897,3.613,.594),(.988,3.741,.61),(1.162,3.848,.628),(1.37,3.904,.61),(1.548,3.88,.57)],[.037,.034,.031,.024,.016,.008],WOOD)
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
        if i in [1,9,10,11,12,13,14]:
            x = -.767 if i==9 else .767
            self.path([(x,1.838,.611),(x,1.89,.611),(x,2.26,.611),(x,2.307,.611)],
                      [.077,.071,.081,.068],[GOLD,HIDE,HIDE,GOLD],7,paint='leather')
        if i in [6,7]:
            self.part='RightArm'
            self.loop((-.746,1.186,.361),.253,.267,.018,'8b8486',12)
            self.lathe((-.746,.687,.361),[(0,.204,.204,'554c53'),(.463,.27,.27,'a19a97'),(.505,.281,.281,'cdc7b4'),(.51,.241,.241,'53453d')],12)
            for y,r in [(.746,.217),(1.136,.273)]:
                self.loop((-.746,y,.361),r,r,.021,HIDE,12,(pi/2,0,0),4)
            if i in [6,7]:
                for j in [-1,1]:
                    self.oval((-.746+.08*j,1.22,.359),(.101,.235,.113),'85aebf',8,4,(0,0,-j*.45))
                    self.oval((-.746+.131*j,1.317,.455),(.027,.028,.017),INK,5,3)
        if i==3:
            self.part='LeftArm'
            for z,c in [(.437,GOLD),(.499,CREAM),(.57,'843820')]:
                self.box((.477,2.114,z),(.213,.279,.033),c,(0,-.23,-.21))
            self.box((.46,2.12,.625),(.08,.083,.017),GOLD,(0,-.23,.58))
            for j in [-1,1]:
                self.box((.46+j*.041,2.12-j*.21,.626),(.166,.012,.012),GOLD,(0,-.23,-.21))
            for j in range(5):
                self.path([(.746+j*.046,2.476+j*.07,.58),(.697+j*.057,2.589+j*.059,.583)],
                          [.03,.002],CREAM,4)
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
            self.loop((.638,2.442,.712),.186,.192,.017,HIDE,12,(pi/2,0,0),4)
            self.box((.639,2.221,.905),(.082,.059,.018),CREAM)
            self.oval((.639,2.221,.926),(.04,.039,.01),GOLD,6,3)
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
