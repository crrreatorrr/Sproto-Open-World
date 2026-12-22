"""Town, field and trail silhouettes. Coordinates in the same scale as the cast."""
import json
from pathlib import Path
from carving import *

CREAM,GOLD,BOOT,INK,WOOD,STEEL = 'ffebc9','f8bb52','603325','291c26','8d5332','8492a6'
# Height, tunic, trim, hair, skin, turn of the head
ROLES = json.loads(Path(__file__).with_name('crowd.json').read_text())
WHITE = 'ffffff'

class Crowd(Carving):
    def wrap(self,tile,n,levels):
        """Bind the last complete rings to a strip, with the seam at the back."""
        start = len(self.points)-n*len(levels)
        for k,v in enumerate(levels):
            for j in range(n):
                self.uvs[start+n*k+j] = (tile, ((j+n//2)%n)/n, v)

    def make(self,id):
        self.id = id
        height,self.coat,self.trim,self.hair,self.skin,yaw = ROLES[id]
        if id=='lanternSpirit':
            self.lantern()
            return height
        self.seated = id=='traveller'
        self.long = id in ['villager','shopper','monk','pilgrim']
        self.costume()
        start = len(self.points)
        self.portrait()
        pivot = vec((0,2.725,0))
        turn = Euler((.13 if id in ['farmhand','monk','traveller'] else -.057,yaw,.052*sin(11*yaw))).to_matrix()
        for j in range(start,len(self.points)):
            self.points[j] = pivot+turn@(self.points[j]-pivot)*(1.09 if id=='child' else .928)
        self.work()
        for p in self.points:
            if id=='child':
                p.y -= .455*min(p.y/1.5,1)
            if id in ['farmhand','porter','monk']:
                p.z += max(0,p.y-1.46)*(.246 if id=='porter' else .164)
            if self.seated:
                p.y -= 1.12
        return height

    def costume(self):
        id,c,t = self.id,self.coat,self.trim
        broad = id in ['guard','monk','porter']
        w = .551 if broad else .469
        bottom = 1.28 if self.seated else .43 if self.long else 1.131
        hem = .839 if self.long else .657
        for s in [-1,1]:
            x,z = .264*s,.168*s
            if self.seated:
                self.sweep([(x,1.54,0),(s*.709,1.533,.438),(-s*.214,1.296,.763)],[.266,.233,.171],'503645',6)
                self.bulb((-s*.302,1.294,.756),(.271,.162,.174),BOOT,6)
                continue
            if not self.long:
                self.loft([((x,.548,z),.169,.17,BOOT),((x,.729,z),.219,.214,t),
                           ((x,.832,z),.237,.248,'50363a'),((x,1.469,0),.251,.25,'47323a')],5,closed=False)
            self.loft([((x,0,z+.066),.198,.33,INK),((x,.133,z+.085),.212,.347,'a65e33'),
                       ((x,.24,z),.164,.189,BOOT),((x,.656,z),.199,.18,BOOT)],6,(0,s*.16,0))
            self.wrap('leather',6,[0,.21,.42,1])
        def folds(v,col,k,j,a):
            f = (.046 if j%2 else -.036)*max(0,1-k*.126)
            v *= 1+f
            v.y -= (.031*sin(a*3+.716)+.018*cos(a))*(1 if k<3 else .17)
            return v,col*(.95+f*3.15)
        self.loft([((0,y,0),r,d,WHITE) for y,r,d in [
            (bottom,hem,.52),(bottom+.083,hem-.016,.515),(bottom+.122,hem-.023,.507),
            (1.709,w,.374),(1.76,w+.038,.416),(1.907,w+.029,.406),
            (1.93,w,.382),(2.409,w+.124,.38),(2.557,w+.04,.305),(2.65,.229,.23)]],
            10,shape=folds)
        self.wrap('coat',10,[0,.045,.064,.54,.58,.66,.69,.882,.95,1])
        self.inset((0,1.827,.43),.122,.099,GOLD,n=4,raise_by=.021)
        self.inset((0,1.827,.456),.061,.049,BOOT,n=4)
        if id in ['villager','shopper','pilgrim','traveller','guard']:
            def cowl(v,col,k,j,a):
                v.y += (.238*cos(a)+.078*sin(2*a))*(1 if k<2 else .137)
                return v,col*(.8 if j%2 else 1)
            self.loft([((0,1.987,0),.852,.492,WHITE),((0,2.084,0),.847,.498,WHITE),
                       ((0,2.557,0),.611,.418,WHITE),((0,2.731,0),.276,.279,WHITE)],10,shape=cowl)
            self.wrap('cape',10,[0,.14,.78,1])
        if id in ['child','farmhand','porter','monk']:
            self.sweep([(-.391,2.556,.266),(-.227,2.317,.413),(.267,1.834,.422),(.477,1.548,.276)],
                       [.064]*4,BOOT if id!='monk' else t,4)
            self.wrap('strap',4,[0,.25,.78,1])
        if id in ['child','monk','traveller','porter','farmhand','pilgrim']:
            scarf = 'b53e32' if id in ['farmhand','child'] else t
            self.loft([((0,2.451,.024),.371,.38,scarf),((0,2.609,.027),.476,.411,scarf),
                       ((0,2.783 if id!='porter' else 2.979,0),.32,.321,scarf)],9,(.147,0,.098))
            self.wrap('plain',9,[0,.5,1])
        self.inset((0,2.507,.465),.079,.083,GOLD,0,7,.038)
        self.sweep([(0,2.53,0),(0,2.928,0)],[.235,.224],self.skin,5)

    def hair_uv(self,n,rows):
        # The two pole vertices sit outside the regular rings of a round lock.
        end = len(self.points)-1
        start = end-rows*n-1
        self.uvs[start] = ('hair',.5,0)
        for j in range(rows*n):
            self.uvs[start+1+j] = ('hair',((j+n//2)%n)/n,(1+j//n)/(rows+1))
        self.uvs[end] = ('hair',.5,1)

    def portrait(self):
        id,hair,skin = self.id,self.hair,self.skin
        def cheeks(v,col,k,j,a):
            if k==2 and .29<cos(a)<.927:
                col = blend(skin,'d25640',.33)
            return v,col
        self.loft([((0,y,z),w,d,skin) for y,z,w,d in [
            (2.75,.158,.137,.169),(2.842,.077,.288,.324),(3.035,.022,.419,.427),
            (3.234,0,.454,.463),(3.48,0,.457,.412),(3.674,0,.293,.249)]],12,shape=cheeks)
        self.bulb((0,3.062,.45),(.062,.054,.076),skin,6)
        self.sweep([(-.118,2.981,.411),(0,2.943,.442),(.122,2.987,.414)],[.009,.016,.007],'813937',3)
        for s in [-1,1]:
            self.gaze((s*.169,3.168,.423),.057,.385*s,'8a4827',1.19)
            self.sweep([(.079*s,3.299,.456),(.177*s,3.331,.433),(.283*s,3.301,.371)],
                       [.013,.026,0],hair,4)
            self.bulb((s*.431,3.082,.048),(.084,.146,.099),skin,4)
        if id=='monk':
            self.bulb((0,3.384,-.059),(.474,.466,.442),skin,10,3)
            self.bulb((0,3.813,-.205),(.174,.175,.198),hair,7)
        else:
            self.bulb((0,3.302,-.144),(.529,.502,.436),hair,7,2)
            self.hair_uv(7,2)
            for s in [-1,1]:
                self.sweep([(.064*s,3.666,.258),(.272*s,3.534,.328),(.422*s,3.389,.177),(.438*s,3.104,.129)],
                           [.147,.186,.093,0],hair,4)
            self.sweep([(.174,3.669,.321),(0,3.542,.418),(-.154,3.47,.428),(-.314,3.362,.356)],
                       [.096,.122,.076,0],hair,4)
        if id in ['guard','pilgrim','monk','traveller']:
            self.loft([((0,2.475 if id=='pilgrim' else 2.621,.341),.048,.064,hair),
                       ((0,2.839,.24),.329,.26,hair),((0,3.051,.13),.41,.324,hair)],8)
            self.wrap('hair',8,[0,.61,1])
            for s in [-1,1]:
                self.sweep([(0,3.013,.478),(.127*s,2.987,.484),(.272*s,3.047,.387)],[.029,.073,0],hair,4)
        if id in ['villager','farmhand','pilgrim','guard']:
            r = .61 if id=='guard' else .958
            self.loft([((0,y,0),w,w,WHITE) for y,w in [
                (3.533,r),(3.607,r),(3.663,.558),(3.782,.538),
                (4.044 if id=='pilgrim' else 3.966,.088 if id=='pilgrim' else .326)]],
                10,(-.163,0,.079))
            self.wrap('hat',10,[0,.16,.44,.64,1])
            if id=='guard':
                self.sweep([(0,3.831,0),(0,4.067,-.037),(0,4.139,-.307),(0,3.948,-.506)],
                           [.058,.123,.127,0],self.coat,4)
        if id=='villager':
            for j in range(4):
                self.bulb((-.455+.053*(j%2),3.08-j*.181,.114+j*.113),(.146,.167,.146),hair,4)
                self.hair_uv(4,2)
        if id in ['child','porter']:
            self.oval((-.06,3.673,-.046),(.608,.305,.601),WHITE,10,4,(0,0,.116),paint='hat')
            self.lathe((0,3.519,0),[(0,.547,.537,WHITE),(.094,.57,.558,WHITE)],10,(-.089,0,.074),paint='hat')
        if id in ['shopper','traveller']:
            self.oval((0,3.349,-.248),(.656,.667,.612),WHITE,8,4,paint='hat')
            self.loop((0,3.32,.115),.556,.631,.114,self.trim,11,(-.474,0,0),3)


    def work(self):
        id,c,t = self.id,self.coat,self.trim
        hands = {
            'villager':((-.396,1.902,.761),(.396,1.902,.761)),
            'farmhand':((-.213,2.181,.701),(.119,1.603,.704)),
            'monk':((-.206,2.153,.653),(.121,1.576,.655)),
            'traveller':((-.261,1.89,.7),(.261,1.89,.7)),
            'porter':((-.398,2.239,.368),(.398,2.239,.368)),
            'shopper':((-.768,1.617,.347),(.497,2.246,.478)),
            'child':((-.668,1.644,.429),(.417,1.93,.464))
        }.get(id,((-.695,1.568,.234),(.784,2.038,.437)))
        for s,hand in zip([-1,1],hands):
            elbow = (.712*s,1.952,.181)
            if id in ['farmhand','monk','villager','traveller']:
                elbow = (.612*s,1.946,.318)
            cloth = CREAM if id in ['villager','farmhand'] else STEEL if id=='guard' else c
            cuff = vec(elbow).lerp(vec(hand),.802)
            self.sweep([(.42*s,2.426,0),(.582*s,2.284,.038),elbow,cuff,hand],[.166,.226,.161,.204,.121],
                       [cloth,cloth,cloth,t,self.skin],5)
            self.wrap('sleeve',5,[0,.18,.53,.94,1])
            self.bulb(hand,(.142,.165,.146),self.skin,5)
        if id in ['guard','pilgrim']:
            self.sweep([(.784,.036,.438),(.784,3.633,.438)],[.049,.047],WOOD,5,True)
            if id=='guard':
                self.inset((0,2.197,.509),.084,.085,GOLD,n=5,raise_by=.031)
                self.lathe((.784,3.511,.438),[(0,.089,.072,GOLD),(.249,.153,.087,STEEL),(.667,.007,.006,'e6fafa')],4)
            else:
                self.bulb((.784,3.591,.438),(.116,.138,.116),GOLD,6)
                self.box((0,2.193,-.518),(.416,.411,.275),BOOT,paint='bag')
        if id in ['monk','farmhand']:
            z = .682
            self.sweep([(-.425,2.556,z),hands[0],hands[1],(.764,.472,z),(.973,.086,z)],
                       [.051,.046,.047,.052,.047],WOOD,5,True)
            if id=='monk':
                self.lathe((.946,0,z),[(0,.297,.147,'ca8735'),(.394,.093,.068,'fbd895'),(.465,.131,.088,BOOT)],8,ripple=.109)
            else:
                self.box((.937,.103,.812),(.212,.052,.193),STEEL,(-.185,0,0))
        if id=='monk':
            for j in range(9):
                a = (j-4)*.228
                self.bulb((.465*sin(a),2.183+.253*abs(sin(a)),.43*cos(a)),(.046,.051,.046),
                          BOOT if j%3 else GOLD,4,1)
        if id=='farmhand':
            self.box((.435,1.652,.327),(.193,.18,.081),BOOT,(.05,.364,-.071),paint='bag')
            self.box((.468,1.721,.404),(.191,.083,.051),'a15838',(0,.364,-.071),paint='bag')
            self.inset((.516,1.657,.458),.033,.043,GOLD,.36)
        if id=='porter':
            self.box((0,2.325,-.67),(.567,.829,.349),'b5854c',paint='bag')
            for s in [-1,1]:
                self.box((s*.31,2.334,-.674),(.058,.847,.37),BOOT)
                self.sweep([(s*.33,2.881,-.557),(s*.36,2.647,.096),(s*.411,2.227,.412),
                            (s*.463,1.659,.097)],[.081]*4,BOOT,4)
                self.wrap('strap',4,[0,.23,.57,1])
            self.sweep([(-.716,3.245,-.792),(.716,3.245,-.792)],[.216,.216],t,9,True)
        if id=='child':
            for s in [-1,1]:
                self.sweep([(0,2.491,.387),(.12*s,2.329,.429),(.116*s,2.19,.412)],
                           [.051,.066,0],t,5)
            self.inset((0,3.717,.529),.063,.066,GOLD,n=5)
            self.box((.471,1.487,.377),(.207,.218,.119),BOOT,(0,.45,.055),paint='bag')
            self.box((.512,1.577,.472),(.21,.103,.061),'ad6638',(0,.45,.055),paint='bag')
            self.inset((.564,1.518,.547),.047,.059,GOLD,.45,5)
        if id=='shopper':
            self.loop((-.786,1.334,.371),.191,.25,.036,BOOT,8,sides=3)
            self.bulb((-.79,1.065,.368),(.337,.407,.277),CREAM,8,3)
            self.sweep([(-.951,1.261,.419),(-.79,1.359,.412),(-.629,1.261,.419)],
                       [.058,.043,.058],BOOT,4)
            for s in [-1,1]:
                self.sweep([(.29*s,3.148,.156),(.399*s,2.809,.33),(.346*s,2.522,.494)],
                           [.134,.112,0],self.hair,5)
        if id=='traveller':
            self.lathe((0,1.656,.713),[(0,.165,.172,WOOD),(.283,.354,.342,'b36330'),(.331,.35,.35,GOLD)],10)
        if id=='villager':
            self.lathe((0,1.59,.715),[(0,.347,.259,BOOT),(.299,.434,.298,'c77c41'),
                      (.394,.472,.312,'f7b75a'),(.459,.454,.307,WOOD)],10,ripple=.053,paint='wicker')
            for j,fruit in enumerate(['cd4221','9ebc33','ef8027']):
                self.bulb(((j-1)*.224,2.083,.708),(.151,.146,.154),fruit,5)

    def lantern(self):
        self.lathe((0,0,0),[(.08,.121,.113,BOOT),(.104,.169,.158,GOLD),(.16,.19,.187,'ff983f'),
                     (.363,.248,.236,'fff6be'),(.511,.198,.187,'ffe089'),(.563,.158,.156,'e97930'),
                     (.572,.291,.281,BOOT),(.611,.25,.239,'932f31'),(.701,.089,.083,GOLD)],16,ripple=.035,paint='coat')
        self.loop((0,.739,0),.064,.074,.016,GOLD)
        for j in range(10):
            a = tau*j/10
            self.sweep([(.16*sin(a),.12,.16*cos(a)),(.239*sin(a),.364,.232*cos(a)),
                        (.17*sin(a),.552,.17*cos(a))],[.006,.007,.006],'d69855',4)
        for s in [-1,1]:
            self.gaze((s*.08,.353,.227),.023,.339*s,INK,1.4)
            self.inset((s*.132,.301,.191),.026,.012,'fc8a52',s*.536)
            self.sweep([(.1*s,.134,0),(.146*s,.013,0),(.103*s,-.107,-.093),(.143*s,-.18,-.216)],
                       [.031,.041,.03,0],['963341','fd7360','cc80ee','ffe0fc'],6)
        self.sweep([(0,.12,0),(0,-.023,-.034),(-.036,-.183,-.132),(0,-.299,-.304)],
                   [.063,.079,.048,0],['aa4d47','b282f6','e7acfa','fffbfe'],8)
        self.sweep([(-.031,.302,.241),(0,.291,.242),(.031,.302,.241)],[.005,.006,.005],INK,4)
