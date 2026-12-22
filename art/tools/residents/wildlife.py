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
    def eye(self,p,r):
        start = len(self.points)
        self.oval(p,(r,r,r),DARK,6,3)
        self.oval(vec(p)+vec((r*.42*(1 if p[0]>=0 else -1),r*.423,r*.76)),(r*.301,)*3,'ffffff',4,3)

        self.eyes = getattr(self,'eyes',[]) + list(range(start,len(self.points)))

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
            if cow and k>0 and sin(5*t+1.2*k)+cos(4*k-t*2)>.58:
                c = linear('60362a')
            if deer and k<2:
                c = linear('f0c591')
            if wool:
                tuft = cos(8*t+1.55*k)*cos(k*1.63)+.42*sin(5*t-k)
                p *= 1+.054*tuft
                c *= .84+.187*tuft
            return p,c
        if wool:
            self.oval((0,h,0),(.273,.284,.436) if lamb else (.32,.331,.498),
                      body,18,10,style=patches)
        else:
            self.oval((0,h,0),(.258 if cow else .206,.275 if not hound else .224,.467),body,
                      16 if cow else 11,7 if cow else 5,style=patches)
        for s in [-1,1]:
            for end in [-1,1]:
                a = .141*s
                z = end*.295
                knee = z-.072 if end<0 else z+.039
                self.path([(a,.064,z),(a,.149,z-.02),(a,h*.512,knee),(a,h,z)],
                          [.051,.042,.055,.108],[hooves,face,body,body],6)
                self.lathe((a,0,z+.018),[(0,.074,.099,hooves),(.041,.077,.097,hooves),(.104,.056,.064,hooves)],7)
                if hound:
                    for y,b,r in [(h,z,.141),(h*.512,knee,.069),(.15,z,.05)]:
                        self.oval((a,y,b),(r,r*1.22,r),steel)
                        self.path([(a,y,b),(a+s*r,y,b),(a+s*r*1.16,y,b)],[r*.77,r*.72,r*.49],[silver,brass,brass],9)
                if deer:
                    for j in range(5):
                        self.oval((.177*s,h+.107+j%2*.024,end*(.028+j*.055)),(.014,.019,.023),IVORY,5,3)
            if goat:
                for j in range(6):
                    self.path([(.146*s,h+.129,.3-j*.107),(.194*s,h-.068,.25-j*.101),
                               (.146*s,h-.238-.076*cos(j*2.4),.12-j*.096)],[.086,.091,.002],['ffe9c7',IVORY,'dfb67f'],5)
        if cow:
            for s in [-1,1]:
                for z,y,ry,rz in [(-.174,.054,.144,.127),(.124,-.035,.115,.09),(.206,.11,.074,.062)]:
                    self.oval((.214*s,h+y,z),(.056,ry,rz),'542e26',7,4,(.29,0,0))
        if hound:
            self.bone('Tail',(0,h,-.351),'Hips')
        if hound or cow:
            self.path([(0,h+.08,-.35),(0,h+.078,-.54),(.1,h+(.12 if hound else -.12),-.688),
                       (.175,h+(.286 if hound else -.302),-.73)],[.05,.037,.058,.007],
                      [steel,brass,silver,IVORY] if hound else [IVORY,BROWN,BROWN,DARK],7)
        else:
            self.oval((0,h,-.443),(.066,.126,.071),IVORY,7,4,(-.68,0,0))
        head = h+(.398 if deer or hound else .239)
        self.path([(0,h,.245),(0,h+.127,.354),(0,head,.488)],[.203,.169,.121],[body,face,face],9)
        if hound:
            self.lathe((0,h+.179,.393),[(-.124,.127,.18,'9e231d'),(.02,.212,.2,'dc3123'),(.065,.196,.187,'fd5730')],12,(.51,0,0))
            self.path([(0,h+.176,.526),(0,h+.034,.592),(0,h-.174,.569)],[.091,.082,.003],'d92721')
            self.bone('Head',(0,head,.464),'Hips')
        self.oval((0,head,.502),(.175,.183,.198),face,11,5)
        if wool:
            self.oval((0,head-.071,.621),(.121,.091,.114),face,9,5)
        else:
            self.oval((0,head-.075,.663),(.141 if cow else .111,.096,.139),PINK if cow else face,9,4)
        if cow:
            self.lathe((0,h-.119,.474),[(0,.099,.09,BROWN),(.042,.095,.091,GOLD),(.146,.052,.057,GOLD)],8)
        else:
            self.oval((0,head-.052,.724 if wool else .782),(.045,.03,.029) if wool else (.061,.041,.034),PINK if lamb else DARK,7,3)
        for s in [-1,1]:
            if cow:
                self.oval((s*.056,head-.057,.783),(.021,.02,.016),BROWN,5,3)
            if hound:
                self.oval((.128*s,head+.033,.647),(.054,.047,.053),'39ffed')
                self.path([(.092*s,head+.054,.464),(.121*s,head+.204,.449),(.158*s,head+.371,.403)],
                          [.075,.067,.002],[steel,brass,silver])
                self.oval((.128*s,head+.095,.581),(.073,.033,.111),silver)
                self.path([(.152*s,head,.485),(.201*s,head,.485)],[.086,.06],brass,10)
            else:
                self.eye((.129*s,head+.012,.615),.047 if wool else .038)
                self.oval((.228*s,head+.076,.482),(.158,.066,.067),face,7,4,(0,0,s*(-.36 if wool else .4)))
                self.oval((.241*s,head+.076,.532),(.097,.032,.02),PINK,6,3,(0,0,s*(-.36 if wool else .4)))
            if deer:
                self.path([(.084*s,head+.132,.446),(.217*s,head+.321,.408),(.394*s,head+.408,.382),(.452*s,head+.541,.43)],
                          [.053,.044,.031,.005],BROWN)
                for j in [0,1]:
                    self.path([((.2+.124*j)*s,head+.303+.068*j,.399),((.192+.123*j)*s,head+.52+.054*j,.542)],
                              [.039,.002],BROWN)
            if goat or cow:
                self.path([(.103*s,head+.11,.487),(.147*s,head+.237,.442),
                           (.192*s,head+(.341 if goat else .26),.36 if goat else .445),
                           (.228*s,head+(.346 if goat else .283),.211 if goat else .46),
                           (.24*s,head+(.242 if goat else .338),.102 if goat else .493)],
                          [.065,.057,.049,.034,.004],[BROWN,'a17a5c','82593b','6e493d',DARK])
        if goat:
            self.path([(0,head-.105,.641),(0,head-.212,.68),(0,head-.381,.642)],[.088,.062,.004],IVORY)
        if wool:
            for j in range(5):
                self.oval((.097*cos(j*2.4),head+.139+j*.006,.513+.104*sin(j*2.4)),(.098,.084,.092),IVORY,7,4)

    def runner(self):
        name = self.name
        rabbit = name in ['snow_hare','rabbit']
        cat,squirrel,otter = name=='cat',name=='squirrel',name=='otter'
        c = dict(snow_hare='f5f7ff',rabbit='b37649',cat='e88628',squirrel='c85323',marmot='936543',otter='76402a')[name]
        h = .41 if cat else .287 if otter else .302
        neck = .48 if otter else .639 if squirrel else .564
        def stripes(p,col,k,i,t):
            if cat and k>=2 and i%3==0:
                col = linear('a94a20')
            return p,col
        self.oval((0,h,0),(.208,.171 if otter or cat else .266,.398),c,14,6,style=stripes)
        self.oval((0,neck-.146,.26),(.172,.214,.145),IVORY)
        self.oval((0,neck,.318),(.219,.21,.212),c,10,5)
        for s in [-1,1]:
            self.eye((.115*s,neck+.014,.492),.049)
            self.oval((.063*s,neck-.069,.508),(.081,.059,.073),IVORY,7,3)
            if cat or otter:
                self.path([(.126*s,h,-.213),(.143*s,.229,-.17),(.146*s,.148,-.213),(.144*s,.058,-.199)],
                          [.115,.088,.062,.052],c,7)
            else:
                self.oval((.155*s,.118,-.131),(.113,.081,.164),c,7,4)
            self.oval((.144*s,.052,-.199 if cat else -.143),(.082,.057,.116),IVORY if cat or rabbit else c,7,3)
            if not cat and not otter:
                self.oval((.119*s,.271,-.164),(.134,.219,.204),c)
            if squirrel:
                self.path([(.12*s,.438,.226),(.134*s,.329,.39),(.078*s,.416,.502)],[.077,.063,.043],c)
            else:
                self.path([(.12*s,.335,.214),(.133*s,.067,.29),(.131*s,.05,.38)],[.076,.057,.043],[c,c,IVORY])
            if rabbit or cat or squirrel:
                y = .48 if rabbit else .232
                self.path([(.091*s,neck+.096,.282),(.139*s,neck+y*.653,.248),(.182*s,neck+y*.951,.215),(.202*s,neck+y+.078,.202)],
                          [.102,.094,.068,.021],[c,c,c,DARK if name=='snow_hare' else c],7)
                self.oval((.14*s,neck+.124+y*.36,.332),(.047,y*.364,.028),PINK,7,3,(-.164,0,-s*.212))
            else:
                self.oval((.157*s,neck+.131,.257),(.071,.069,.058),c)
        self.oval((0,neck-.036,.566),(.044,.032,.029),PINK if cat or rabbit else DARK,6,3)
        if rabbit:
            self.oval((0,h,-.384),(.113,.111,.109),IVORY)
        elif squirrel or cat:
            r = .166 if squirrel else .067
            self.path([(0,h-.024,-.269),(0,h,-.502),(.03,h+.247,-.604),(.053,h+.408,-.615),(.06,h+.53,-.592),
                       (.1,h+.635,-.458),(.144,h+.642,-.25),(.134,h+.515,-.161)],
                      [.082,r*.76,r,r*1.12,r*1.22,r*1.06,r*.71,.02],[c,c,c,BROWN if cat else c,c,c,c,IVORY],9)
        else:
            self.path([(0,h,-.266),(0,.112,-.531),(.063,.055,-.77),(.218,.042,-.943)],[.128,.103,.053,.008],c,8)


    def bird(self):
        name = self.name
        tall,hen,duck,eagle = name=='egret',name=='hen',name=='duck',name=='eagle'
        c,wing,head = {
            'hen':('c66624','aa4520','ef9942'),'crow':('272237','403854','292339'),
            'duck':('ad6937','82614c','17654b'),'pigeon':('9ca7bc','697693','48646c'),
            'gull':(IVORY,'9aa4b3',IVORY),'egret':('fff8ee','fff5e7','fffafa'),
            'eagle':('52332a','493333','fff3d9')}[name]
        h = .706 if tall else .352
        self.oval((0,h,0),(.214,.199,.363),c,10,5,(-.195,0,0))
        y = h+(.615 if tall else .132 if eagle else .293)
        self.path([(0,h,.177),(0,h+.162,.246),(0,y-.105,.258),(0,y,.331)],
                  [.147,.079 if tall else .14,.065 if tall else .117,.092],[c,IVORY if duck or eagle else c,head,head],8)
        self.oval((0,y,.343),(.149,.141,.165),head,9,5)
        beak = DARK if name in ['crow','pigeon'] else GOLD
        self.path([(0,y,.45),(0,y-.015,.573),(0,y-.068,.8 if tall else .668 if duck else .612)],
                  [.072,.047,.029 if duck else .005],beak,7)
        for s in [-1,1]:
            self.eye((.111*s,y+.018,.433),.032)
            if duck and s==1:
                self.oval((0,y-.026,.577),(.087,.026,.116),GOLD,8,3)
            if name=='pigeon':
                self.oval((.093*s,y-.104,.301),(.057,.071,.091),'735380',7,3)
            foot = DARK if tall or name=='crow' else GOLD if hen or duck else PINK
            if eagle:
                self.path([(.117*s,h,.019),(.52*s,h+.165,0),(.908*s,h+.251,-.109)],
                          [.141,.152,.019],wing,8)
                for j in range(9):
                    self.oval((s*(.266+.09*j),h+.025*j,-.198),(.104,.042,.301),
                              wing if j<4 else DARK,7,4,(.12,-s*(.277+j*.073),s*.27))
            else:
                self.path([(.083*s,h-.088,0),(.095*s,.04,-.052),(.095*s,.021,.089)],
                          [.032,.021,.016],foot,5)
                for j in [-1,1]:
                    self.path([(.095*s,.027,-.051),(.095*s+.046*j,.017,.085)],[.017,.009],foot,4)
                self.oval((.152*s,h,-.074),(.087,.147,.302),wing,8,4,(-.196,0,0))
                for j in range(4):
                    self.oval((.223*s,h+.048*j-.076,-.122-j*.019),(.028,.052,.175),
                              '326aa8' if duck and j==1 else blend(wing,c,.22*j),6,3,(-.27,0,0))
        for j in range(-2,3):
            self.oval((.048*j,h+(.17 if hen else .041),-.337),(.065,.049,.224),
                      wing if hen else DARK if not eagle else IVORY,6,3,(.95 if hen else .212,-.092*j,0))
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
                if sin(3*t+k*1.02)+cos(k*4.2)>.518:
                    col = linear(top)
            else:
                col = blend(c,top,max(0,-cos(t)))
            return p,col
        self.lathe((0,0,0),[(z,r*.625,r,c) for z,r in [(-.317,.033),(-.241,.059),(-.136,.124),
                    (-.051,.143),(.067,.151),(.19,.139),(.27,.121),(.381,.093),(.462,.03)]],
                   12,(pi/2,0,0),style=scales)
        self.oval((0,.126,-.041),(.022,.06,.132),fin,7,3,(-.311,0,0))
        if self.name in ['jump_fish','salmon']:
            for s in [-1,1]:
                for j in range(10):
                    self.oval((s*(.091-.003*abs(j-5)),.034+.02*(j%2),-.13+j*.041),(.009,.011,.013),BROWN,5,3)
        for s in [-1,1]:
            self.oval((0,.056*s,-.383),(.018,.051,.129),fin,8,4,(s*.517,0,0))
            self.oval((s*.103,-.064,.125),(.029,.029,.113),fin,7,4,(-.364,-s*.47,0))
            self.eye((s*.068,.031,.326),.021)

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
        elif self.name=='glow_snail':
            self.oval((0,.082,0),(.146,.075,.473),'d9a052')
            self.path([(0,.071,.216),(0,.139,.309),(0,.271,.376)],[.131,.099,.088],'efb673')
            self.oval((0,.288,-.105),(.235,.26,.275),'4bbfad',10,5)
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
                self.lathe((x,0,z),[(.64*h,.146*h,.149*h,'fff9df'),(.6*h,.49*h,.49*h,'ff9bf5'),
                                      (.65*h,.511*h,.511*h,'783598'),(.872*h,.369*h,.369*h,'9b44da'),
                                      (h,.109*h,.109*h,'d077ff')],16,ripple=.016)
                for k in range(8):
                    a = 2.4*k
                    self.oval((x+.39*h*sin(a),h*.845,z+.39*h*cos(a)),(.049*h,.029*h,.049*h),'ffdeff',6,3,(-.852,a,0))
                for s in [-1,1]:
                    self.eye((x+.107*s*h,.459*h,z+.149*h),.046*h)
                    self.oval((x+s*.247*h,.313*h,z+.039*h),(.067*h,.112*h,.081*h),IVORY,7,3,(0,0,s*.517))
                self.path([(x+h*.051*k,.394*h+.023*h*abs(k),z+.221*h) for k in [-1,0,1]],.009*h,DARK,4)
