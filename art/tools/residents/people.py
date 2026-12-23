"""Costumes in concept sheet order. Main cloth, lining, hair, complexion and build."""
import json
from pathlib import Path
from forms import *

CREAM, GOLD, HIDE, INK, WOOD = 'fff0cf','f5b643','603324','271b26','905236'
CAST = json.loads(Path(__file__).with_name("palette.json").read_text())

class Person(Model):
    def make(self,id):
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
        turn = Euler((-.132,.093*sin(i*3.7),.048*cos(i*2.2))).to_matrix()
        for j in range(start,len(self.points)):
            self.points[j] = pivot+turn@(self.points[j]-pivot)*scale
        self.equipment()
        # Tailor the shoulder and waist to the build. Keep carried props in the grip.
        girth = [1.06,1.19,1.16,1.07,1.15,1.13,1.03,1.02,1.09,1.21,
                 1.08,1.09,1.04,1.17,1.24,1.2,1.12,1.06][i]
        def build(p):
            return vec((p.x*girth,p.y,p.z*girth))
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
            self.bone(side+'UpLeg',(x,1.48,0),'Hips')
            rows = [(.699,.176,.18,trouser),(.814,.204,.23,trouser),(.859,.247,.254,trouser),
                    (.943,.231,.255,trouser),(1.116,.269,.302,trouser),(1.59,.255,.262,trouser)]
            if self.long:
                rows[-1] = (1.534,.179,.196,trouser)
            self.lathe((x,0,0),rows,9,ripple=.039,paint='plain')
            self.bone(side+'Leg',(x,.82,0),side+'UpLeg')
            self.lathe((x,0,0),[(.16,.159,.176,HIDE),(.52,.187,.178,HIDE),(.57,.206,.205,self.trim),
                              (.65,.215,.21,self.trim),(.83,.162,.174,trouser)],9,paint='leather')
            self.bone(side+'Foot',(x,.23,0),side+'Leg')
            self.lathe((x,0,.067),[(0,.188,.308,INK),(.074,.2,.33,'331f25'),(.14,.202,.32,'9a5433'),
                                   (.251,.163,.253,HIDE)],10,(0,s*.182,0),paint='leather')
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
        self.lathe((0,0,0),rows,
                   26,style=folds,paint='coat')
        if i in [0,4,5,7,11,16,17]:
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
                    self.uvs[row[-1]] = ('apron',u,v)
                if last:
                    self.faces.extend((last[j],last[j+1],row[j+1],row[j]) for j in range(len(row)-1))
                last = row
        if self.long:
            self.hem = range(first,len(self.points))
        belt = 'a03224' if i in [2,15] else 'c79563' if i==9 else '885035'
        self.lathe((0,0,0),[(1.682,waist+.099,.477,HIDE),(1.89,waist+.091,.454,belt)],
                   16,rot=(0,0,.06),paint='belt')
        self.box((.057,1.793,.469),(.132,.112,.03),GOLD,(0,0,.06))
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
                    (.087,.454,.386,scarf),(.164,.31,.296,scarf)],16,rot=(.165,0,.104),ripple=.017,paint='plain')
        self.oval((0,2.512,.531),(.097,.104,.062),GOLD if i not in [2,6] else scarf)
        if i not in [2,6]:
            self.oval((0,2.514,.584),(.06,.065,.025),blend(c,GOLD,.26),6,3)
        for s in [-1,1]:
            if i in [2,6,7,8,15]:
                self.path([(0,2.5,.445),(.122*s,2.31,.451),(.136*s,2.123,.414)],[.063,.078,.021],scarf,5)
            if (not self.long or i in [0,3,11]) and s==(-1 if i in [0,3,11,15,8] else 1):
                x = s*.443
                self.box((x,1.532,.252),(.155,.184,.104),HIDE,(.08,s*.38,-s*.13),paint='bag')
                self.box((x+s*.026,1.61,.342),(.152,.092,.038),'945535',(.08,s*.38,-s*.13),paint='bag')
                self.oval((x+s*.068,1.58,.375),(.038,.037,.025),GOLD,5,3)

    def arms(self):
        i = self.index
        for s,side in [(-1,'Right'),(1,'Left')]:
            holds = (s==1 and i in [0,1,3,8,10,11,12,13,14,15]) or (s==-1 and i in [8,9])
            if i in [5,17]:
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
                wrist = (.697*s,1.459,.301) if i in [6,7] else (.684*s,1.493+.058*s,.276+.09*s)
            elbow = (.701*s,1.969,.096)
            if abs(wrist[0])<.567:
                elbow = (.653*s,1.909,.277)
            if i==0 and s<0:
                elbow = (-.449,1.883,.409)
            self.bone(side+'Arm',(.43*s,2.414,0),'Spine')
            cloth = CREAM if i in [0,2,4,5,6,7,15] else self.coat
            self.path([(.411*s,2.397,0),(.582*s,2.279,0),elbow],[.19,.227,.186],cloth,9,paint='plain')
            self.oval(elbow,(.196,.19,.19),cloth,7,4,paint='plain')
            fore = vec(wrist)-vec(elbow)
            if i in [2,4,6,7,15]:
                self.path([elbow,vec(elbow)+fore*.43,wrist],[.134,.127,.097],self.skin,8)
                self.path([elbow,vec(elbow)+fore*.16,vec(elbow)+fore*.298],
                          [.186,.209,.187],[cloth,CREAM,cloth],9,paint='plain')
            else:
                self.path([vec(elbow)+fore*k for k in [0,.29,.426,.563,.672,.871]],
                          [.168,.209,.185,.205,.239,.212],
                          [cloth,cloth,cloth,cloth,self.trim,self.trim],9,paint='sleeve')

            if (i in [5,17] or (i==0 and s<0) or (i in [6,7] and s<0)):
                for j in range(3):
                    center = vec(wrist)+vec((-.038*s,.045-.056*j,.109))
                    if i in [5,17]:
                        center.z += .101
                    self.oval(center,(.092,.038,.053),self.skin,5,3,(0,-s*.44,.129*s))
            if holds:
                # Three curled fingers wrap the tool shaft.
                for j in range(3):
                    self.oval(vec(wrist)+vec((.024*s,.084-j*.072,.101)),(.096,.046,.051),
                              self.skin if not self.winter else HIDE,6,3,(0,.26*s,.057*s))
            self.oval(wrist,(.128,.158,.128),self.skin if not self.winter else HIDE,8,4)
            self.oval(vec(wrist)+vec((-.106*s,.072,.049)),(.065,.091,.083),self.skin if not self.winter else HIDE,6,3)
        self.part='Spine'

    def face(self):
        from visage import sculpt
        sculpt(self)
        self.locks()

    def locks(self):
        i = self.index
        colour = linear(self.hair)*1.36 if i not in (0,8,10,12,14,16) else linear(self.hair)
        # For every curved lock, the length follows the painted comb lines. A dark
        # root and taper frame a lighter midtone on the arch of each wave.
        def lock(rows,light=1,n=6):
            tone = [colour*light*(.74+.58*sin(pi*j/(len(rows)-1))) for j in range(len(rows))]
            self.path([r[:3] for r in rows],[r[3] for r in rows],tone,n,paint='hair')

        def crown(p,c,k,j,a):
            p.y += (.604,.405,.19,.063,0,0)[k]*max(0,cos(a-.03))**.68
            p.z -= .075
            if i==9:
                p.z -= .256*max(0,cos(a))
            return p,c*(.97+.117*cos(9*a+.78*k))
        self.lathe((0,0,0),[(2.91,.315,.321,colour*.64),(3.111,.487,.482,colour*.72),
                   (3.356,.518,.516,colour),(3.574,.471,.445,colour),(3.709,.326,.337,colour),
                   (3.78,.149,.161,colour)],16,style=crown,paint='hair')
        if i==9:
            # Receding hair at the temples with a narrow band around the tonsure.
            for p in self.points[-48:]:
                p.y -= max(0,p.y-3.48)*.39
            for s in [-1,1]:
                for j in range(3):
                    x = .365-.038*j
                    lock([(x*s,3.524+.04*j,-.008,.064),(.435*s,3.429,.067-.053*j,.092),
                          (.468*s,3.279,.096-.044*j,.082),(.451*s,3.165,.15,.01)],1.28,5)

        # Loose curls behind the ears and layered over the nape.
        for j in ([] if i in [11,12,13] else [-3,-2,0,2,3] if i in [0,7] else range(-3,4)):
            a = j*.508
            swing = (.09 if i in [2,4,6,8,15,17] else .04)*cos(4*j+i)
            drop = .13 if i in [0,5,8,10,11,17] else 0
            lock([(.365*sin(a),3.53,-.38*cos(a)-.061,.097),
                  (.415*sin(a),3.278,-.429*cos(a)-.098,.154),
                  (.455*sin(a+.135),3.062,-.454*cos(a+.135)-.081,.131),
                  (.411*sin(a+.046),2.923-drop,-.385*cos(a+.046)-.11,.092),
                  ((.469+swing)*sin(a-.139),2.873+swing-drop,-.479*cos(a-.139)-.11,.007)],
                 .94+.15*sin(3*j),5)

        # A side part, a tousled fringe, or a high forehead, depending on the sitter.
        part = -.113 if i in [1,4,7,11] else .138
        part = {3:.057,5:.173,6:.243,8:.206,10:-.062,12:.016,14:-.097,16:-.048,17:.022}.get(i,part)
        loose = i in [2,4,6,15]
        if i!=9:
            for s in [-1,1]:
                for j in range(2 if i==13 else 3):
                    t = j*.047
                    x = part*(.45 if loose else 1)
                    wide = s*x<0
                    last = .366-.078*j if loose else .403-.031*j
                    y = 3.324 + (.077 if i in [8,10,12,14] else 0) - (.019*j-.033 if loose else .046*j)
                    lock([(x,3.626+t,.169,.054),
                          (.71*x+s*(.084-t),(3.621 if i in [3,16] else 3.569)-t*.7,.336+.73*t,.098),
                          (s*(.255-t)+x*.61,3.563-1.53*t,.389+.97*t,.114-t*.27),
                          (s*(.371-1.57*t)+x*.36,3.507-1.75*t,.333+1.4*t,.083),
                          (s*last,y+.032,.327+(.076 if loose else .025)*j,.055-t*.19),
                          (s*(last+(.084 if wide else .039)),y-.081,
                           .252+(.087 if loose else .024)*j,.008)],1.08+.14*sin(4*j+i+s),6)
                # Tuck the temple curl inside the ice fisher's fleece.
                if i==13:
                    continue
                # Temple and flyaway with a return curl.
                flip = .094 if i in [0,2,3,5,8,11,15,16] else .015
                length = .115 if self.girl or i in [8,10,12] else .018
                lock([(.336*s,3.515,.167,.128),(.437*s,3.381,.171,.114),
                      (.436*s,3.207,.184,.078),((.467+flip)*s,3.143,.201,.046),
                      ((.49+flip)*s,3.06-length,.199,.029),(.441*s,3.048-length,.215,.005)],1.16)
                lock([(.26*s,3.566,.335,.041),(.397*s,3.414,.352,.041),
                      ((.405+flip)*s,3.26,.303,.028),((.36+flip)*s,3.146,.332,.006)],1.29,5)
                if self.girl:
                    self.oval((s*.484,2.996,.106),(.04,.047,.042),GOLD,6,3)
                    self.oval((s*.489,2.923,.11),(.045,.068,.042),CREAM if i in [3,16] else GOLD,6,3)

        if i in [3,16]:
            # Soft crown waves carry the forehead part back to the coiled bun.
            for s in [-1,1]:
                for k in range(3):
                    x = part + s*.101*k
                    lock([(x,3.622,.276,.066),(x+.104*s,3.724,.221,.089),
                          (x+.137*s,3.759,.041,.116),(x+.095*s,3.711,-.228,.084),
                          (x*.53,3.621,-.426,.022)],1.13-.112*k)

        if loose:
            # Smaller opposing wisps break the outline of a cropped fringe.
            for j in range(-2,3):
                x = .116*j + .024*sin(i*j)
                z = .501-.023*j*j
                t = .059*sin(j*4.1+i) + (.043 if i==4 else .0)
                lock([(x-.044,3.592,z-.162,.07),(x+.053,3.556,z-.03,.084),
                      (x+.079,3.457,z,.062),(x+.043,3.369+t,z+.037,.033),
                      (x-.018,3.323+t,z+.024,.004)],1.22 if j%2 else .94)

        if i in [2,4,6,8,16,17]:
            # Rolled ear curls at the open edges of the caps and down behind the neck.
            for s in [-1,1]:
                for k in range(3):
                    y = 3.198-.112*k
                    z = .076-.106*k
                    lock([(.404*s,y+.156,z-.032,.091),(.519*s,y+.096,z,.109),
                          (.565*s,y,z+.053,.082),(.547*s,y-.092,z+.091,.066),
                          (.478*s,y-.139,z+.119,.042),(.451*s,y-.081,z+.136,.005)],1.2-.1*k,6)
        if i in [0,7,11]:
            # Interlocking teardrops start behind the ears. The dock girl's plaits
            # kick out sideways while the beekeeper's single braid lies on her shawl.
            for s in ([-1] if i==0 else [-1,1]):
                count = 7 if i in [0,7] else 5
                step = .134 if i==0 else .107
                def braid(t):
                    reach = .062*t if i==7 else -.022*t if i==11 else .008*sin(t*.8)
                    z = .085+t*.034 if i==7 else .122+.526*sin(min(t*.278,pi/2))
                    return vec((s*(.497+reach),3.103-step*t,z))
                for j in range(count):
                    centre = braid(j)
                    radius = (.167 if i==0 else .136)-j*.007
                    turn = s*(1 if j%2 else -1)
                    self.oval(centre+vec((turn*.038,0,0)),(radius*.83,radius*1.24,radius),
                              colour*(1.21 if j%2 else .95),6,3,(-.382,0,.653*turn),paint='hair')
                    lock([(*centre+vec((-.061*turn,.083,.052)),.046),
                          (*centre+vec((.042*turn,.015,radius*.77)),.063),
                          (*centre+vec((.072*turn,-.061,radius*.69)),.035),
                          (*centre+vec((-.044*turn,-.137,.052)),.006)],1.26,5)
                knot = braid(count-.29)
                self.oval(knot,(.093,.056,.093),GOLD if i!=7 else self.coat,7,3)
                for k in [-1,1]:
                    lock([(*knot,.039),(*knot+vec((k*.034,-.081,.026)),.063),
                          (*knot+vec((k*.067,-.182,.061)),.004)],1.14,5)
            if i==0:
                lock([(.393,3.283,.173,.09),(.51,3.118,.164,.116),(.5,2.927,.21,.068),
                      (.574,2.8,.255,.051),(.613,2.738,.359,.023),(.528,2.685,.357,.005)],1.22)

        if i in [3,5,15,16]:
            # Coils pinned across a woven bun, plus a trailing ribbon.
            x,y,z = {3:(-.186,3.544,-.472),5:(-.076,3.016,-.427),
                     15:(-.413,3.521,-.382),16:(-.104,3.641,-.448)}[i]
            r = .281 if i==15 else .331
            self.oval((x,y,z),(r,r*.93,r*.92),colour,10,5,paint='hair')
            for k in range(8):
                a = k*tau/8
                lock([(x+.22*sin(a),y+.226*cos(a),z+.146,.096),
                      (x+r*sin(a+.19),y+r*cos(a+.19),z-.038,.108),
                      (x+.238*sin(a+.541),y+.245*cos(a+.541),z-.222,.092),
                      (x+.114*sin(a+1),y+.116*cos(a+1),z-.319,.074),
                      (x,y,z-.337,.016)],1.05+.137*sin(k*3))
            for s in [-1,1]:
                self.path([(x-.138,y,z),(x-.286,y-.29,z),(x-.348+s*.156,y-.619,z-.16),
                           (x-.24+s*.149,y-.793,z-.104)],[.056,.068,.057,.016],self.trim,5)
            if i==15:
                for k in range(4):
                    lock([(x,y,z,.081),(x-.219,y+.068*k,z,.124),
                          (x-.401,y-.178+.141*k,z,.078),
                          (x-.537,y-.118+.131*k,z-.071,.036),
                          (x-.511,y-.015+.126*k,z-.039,.004)],1.18)

        if i in [1,8,9,10,12,13,14]:
            # The painter wears a waxed handlebar. The sage and Rook have long,
            # parted white beards. The two fishermen have shorter, fuller jaws.
            for s in [-1,1]:
                rise = .078 if i==8 else .057 if i in [1,9,14] else -.066
                for k in range(2 if i==13 else 3):
                    t = .033*k
                    lock([(.017*s,3.014+t*.34,.474,.044),(.097*s,3.017+t*.36,.507-t*.52,.054),
                          (.198*s,2.964+t,.462,.058),(.294*s,2.96+t+rise,.422,.044),
                          (.324*s,2.996+t+rise,.366,.026),(.305*s,3.021+t+rise,.359,.004)],
                         1+.17*k,5)
            if i!=8:
                long = i in [10,12]
                depth = .624 if long else .208 if i!=14 else .261
                self.lathe((0,0,.164),[(2.854-depth,.041,.057,colour*.7),
                         (2.872-.56*depth,.282,.287,colour),(2.867,.394,.311,colour),
                         (2.985,.383,.231,colour*.83)],12,paint='hair')
                for k in range(-5,6):
                    t = k*.2
                    side = abs(t)
                    swing = .073*sin(4*k+i) if long else .029*cos(4*k+i)
                    drop = depth*(1-side*.448)+.023*sin(k*7)
                    lock([(.366*t,2.936+.187*side,.436-.222*side*side,.083),
                          (.371*t,2.865+.138*side,.471-.226*side*side,.086),
                          (.344*t+swing*.33,2.828-.193*drop+.087*side,.509-.171*side,.077),
                          (.317*t-swing*.44,2.818-.61*drop+.043*side,.558-.193*side,.069),
                          ((.179 if long else .26)*t+swing,2.812-drop,.599-.185*side,.007)],
                          1.06+.15*cos(k*3.7),6)

        if i==3:
            for s in [-1,1]:
                self.loop((s*.181,3.183,.483),.141,.124,.012,GOLD,16,(0,s*.26,0),4)
                self.path([(.312*s,3.2,.451),(.472*s,3.201,.105)],.011,GOLD,4)
            self.path([(-.055,3.187,.49),(0,3.21,.506),(.055,3.187,.49)],.014,GOLD,5)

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
            rows = [(y,w,d,'ffffff' if j!=4 or i in [10,17] else color)
                    for j,(y,w,d,color) in enumerate(rows)]
            def brim(p,col,k,j,a):
                p.y += (.049*sin(3*a+.42)+.021*sin(6*a))*max(0,p.length-.42)*2
                return p,col
            self.lathe((0,3.55,0),rows,24,(-.166,0,.123),style=brim,paint='hat')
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
            start = len(self.points)
            self.oval((-.039,3.765,-.093),(.598,.249,.551),'ffffff',14,4,(0,0,.119),paint='hat')
            for j in range(start,len(self.points)):
                tile,u,v = self.uvs[j]
                self.uvs[j] = (tile,u,.76+.24*v)
            band = 'ffffff'
            self.lathe((0,3.517,0),[(0,.568,.566,band),(.063,.585,.579,band),(.197,.578,.574,band)],18,(-.113,0,.073),paint='hat')
            if i in [7,14]:
                self.oval((-.117,4,-.148),(.18,.18,.18),t,8,4)
            if i==4:
                self.oval((0,3.618,.409),(.514,.066,.313),c)
            if i==8:
                self.path([(-.39,3.714,.071),(-.56,4.06,.06),(-.836,4.09,.024)],[.03,.101,.006],'c63230')
        elif i in [5,11,12,13]:
            self.oval((0,3.432,-.222),(.645,.622,.531),'ffffff',14,5,paint='hat')
            edge = len(self.points)
            self.loop((0,3.31,.047),.578,.592,.083 if i!=13 else .147,t if i!=12 else c,
                      17,(-.58,0,0))
            if i==13:
                for p in self.points[edge:]:
                    p.z -= .176*max(0,min(1,(3.25-p.y)*4))
            if i==13:
                for j in range(19):
                    a = j*pi/18
                    self.oval((.592*cos(a),3.327+.506*sin(a),.11+.36*sin(a)),(.126,.159,.151),t,6,3)

    def equipment(self):
        i = self.index
        self.part = 'Spine'
        if i in [1,2,3,4,8,12,13,14,15]:
            self.path([(-.398,2.605,.196),(-.303,2.386,.554),(-.042,2.048,.52),(.257,1.776,.402)],
                      [.058,.059,.06,.054],HIDE,5,paint='strap')
            self.box((-.138,2.166,.562),(.064,.046,.018),GOLD,(0,0,-.84))
        if i in [1,3,4,8,9,10,11,12,14,15,16]:
            x = -.428
            self.box((x,1.511,.34),(.184,.197,.098),'754333',(.11,-.38,-.122),paint='bag')
            self.box((x-.039,1.581,.435),(.179,.104,.048),'985e3c',(.14,-.38,-.122),paint='bag')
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
            self.oval((0,2.14,-.534),(.625,.649,.488),'e7bb82',12,6,paint='plain')
            self.path([(0,2.523,-.61),(0,2.795,-.58),(.11,2.996,-.693)],[.34,.093,.204],CREAM,10,paint='plain')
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
                         '995022' if j%2==0 else 'd39451') for j in range(7)],16,ripple=.044,paint='wicker')
            if i==5:
                self.oval((0,1.994,.708),(.431,.147,.264),CREAM)
                self.box((.127,1.819,1),(.127,.24,.032),CREAM)
            else:
                for j in [-1,0,1]:
                    y = 2.123+.109*(1-abs(j))
                    self.path([(.22*j,1.894,.721),(.24*j,y,.722)],.061,CREAM)
                    self.oval((.24*j,y,.722),(.165,.114,.153),'b43e22')
