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
        # Each loft ring bends as a unit at the ankle and knee.
        for j,(a,b,c) in enumerate(rings):
            for i in range(start+j*n,start+(j+1)*n):
                self.weights[i] = {k:w for k,w in zip(names+['Hips'],(a,b,c,1-a-b-c)) if w>1e-6}
        self.part = 'Hips'

    def tuck_belly(self,first,ratio):
        # Keep the underside between the inner thigh seams as the knee
        # flexes, including on the full-resolution editable mesh.
        for i in range(first,first+8*12,12):
            self.points[i].y = max(self.points[i].y,self.points[i+1].y*ratio)

    def herd(self):
        cow,deer,goat,lamb = [self.name==n for n in ['cow','deer','goat','lost_lamb']]
        wool = lamb or self.name=='sheep'
        sheep = self.name=='sheep'
        h = .671 if deer else .505 if sheep else .533 if lamb else .573
        self.mammal_body(h)
        width = .267 if cow else .182 if deer else .225 if goat else .24 if lamb else .318
        depth = .302 if cow else .211 if deer else .269 if goat or lamb else .351
        coat = 'bf743c' if deer else 'fff4df' if goat or wool else 'fff6e6'
        mask = '745546' if sheep else coat
        def pelt(v,col,k,j,a):
            # Narrow spinal ridge over a sprung rib cage. Flatter haunches
            # turn under towards the stifle, the belly tucks at the waist.
            c = cos(a)
            v.x *= 1+.095*c-.135*c*c
            if c>0 and k in (2,3,4):
                v.z *= 1-(.19 if deer else .10 if cow else .06)*c
            if wool:
                v *= 1+.064*cos(5*a+k*2.85)+.023*cos(3*a-k*.4)
            if deer:
                col = linear('fffbf3')
            return v,col*(.994-.113*c)
        profiles = [
            (-.506,.273,.317,.051),(-.464,.749,.717,.034),(-.341,1,1,.029),
            (-.224,.975,.953,.016),(-.113,.882 if deer else .995,.898 if deer else .982,-.002),
            (.051,.956,1.016,-.013),(.205,1,1.053,.011),(.339,.818,.925,.046),
            (.402 if cow else .422,.556,.66,.054),(.443 if cow else .468,.273,.34,.078)]
        self.loft([((0,h+dy,z),width*w,depth*d,coat) for z,w,d,dy in profiles],
                  12,(pi/2,0,0),pelt)
        self.barrel(12)
        self.keep(0,.173)
        self.patches = {}
        self.knees = []
        self.chest_weights(0)
        # Cut a three-quad opening under each haunch and shoulder. Each
        # opening has eight boundary vertices, shared with the thigh so
        # the painted coat cannot slide across a separate leg surface.
        holes = {12*k+j for k in (1,2,3,5,6,7) for j in (1,10)}
        self.faces = [face for face in self.faces if len(face)!=4 or face[0] not in holes]
        for s in [-1,1]:
            for f in [-1,1]:
                # A diagonal pair of hooves advanced, the opposite pair braced.
                hind = f<0
                shift = s*f*(.031 if deer else .018)
                z = f*(.303 if deer else .279)
                x = s*width*(.52 if sheep else .61)
                factor = .61 if deer else .73 if lamb else .829 if goat else .907 if sheep else 1
                leg = mask if wool else coat
                start = len(self.points)
                foot_start = len(self.faces)
                n = 8
                # The fetlock sits behind the toe. The hock bends back from the
                # thigh, while the front cannon bone rises to a forward knee.
                foot = 'c39770' if deer else 'ecd5bc'
                cuff = 'e9bf88' if deer else 'fce6c5' if goat or wool else leg
                profile = [
                    (0,.076,.103,shift+.027,.005,foot),
                    (.066,.062,.078,shift+.004,.004,foot),
                    (.093,.091 if lamb or goat else .071,.075,shift-.008,.004,cuff if not sheep else leg),
                    (.159,.064 if not lamb else .104,.055 if goat else .064,shift-.019,.002,leg),
                    (h*.46,.077,.069 if goat else .089,shift*.46+(-.058 if hind else .017),.004,leg)]
                self.loft([((x+dx*s,y,z+dz),w*factor,d*factor,c)
                           for y,w,d,dz,dx,c in profile],n,phase=pi/n,closed=False)
                self.faces.insert(foot_start,list(reversed(range(start,start+n))))
                flex = .22 if goat else 0
                self.limb(start,s,hind,
                          [(x,h*.94,z-.016*f),(x,h*.46,z+profile[4][3]),(x,.089,z+shift)],
                          [(0,0,1),(0,0,1),(0,.38,.62),(flex,1-flex,0),(.52,.48,0)],n)
                thigh = ('Left' if s>0 else 'Right')+('Hind' if hind else 'Fore')+'Thigh'
                base = 1 if hind else 5
                rim = []
                for j in range(n):
                    k = j if s>0 else 7-j
                    outer = k<4
                    section = base+(3-k if outer else k-4)
                    i = 12*section+(s*(2 if outer else 1))%12
                    rim.append(i)
                    p = self.points[i]
                    edge = section in (base,base+3)
                    p.x = s*width*((.81 if edge else .997) if outer else (.39 if edge else .203))
                    p.y = h*((.878 if edge else .817) if outer else (.72 if edge else .646))
                    p.z = z+(.154 if hind else .134)*(1 if outer else .79)*((section-base)/1.5-1)
                    # Roll the upper leg into the chest and pelvis. No
                    # duplicate boundary vertices, weights or UV islands.
                    influence = (.21 if edge else .39) if outer else .45
                    self.weights[i] = {thigh:influence,('Hips' if hind else 'Chest'):1-influence}
                    u = 5+246*(p.z+.072*p.x+.506)/.949
                    self.samples[i] = (max(5,min(251,u)),88 if outer else 113)
                self.join(list(range(start+4*n,start+5*n)),rim)
                self.details.append((rim,.383))
                # A decimated face spanning shoulder to ankle folds over
                # during swing. Preserve a complete section at the knee.
                if deer or goat:
                    self.knees.extend(range(start+4*n,start+5*n))
                for i in range(start,start+5*n):
                    p = self.points[i]
                    # Taper to the pale stocking without running a long
                    # strip of the flank pattern down the leg.
                    u = 5+246*(p.z+.072*p.x+.506)/.949
                    self.samples[i] = (max(5,min(251,u)),139-18*p.y/(h*.46))
                    if cow or wool or goat:
                        self.colours[i] *= .94
                    elif deer:
                        self.colours[i] = linear('fff3db')*(.70+.24*p.y/h)
                for idx in range(foot_start,foot_start+n+1):
                    self.patches[idx] = '664638' if not deer else '623f31'
                self.keep(start,.168)
                self.details.append((list(range(start,start+2*n)),.233))
            if goat:
                tufts = len(self.points)
                for j in range(4):
                    z = .31-.162*j
                    self.sweep([(.139*s,h+.144,z),(.176*s,h-.03,z-.054),
                                (.172*s,h-.195,z-.104),
                                (.159*s,h-.342+.045*cos(j*3.8),z-.168)],
                               [.094,.104,.074,0],[coat,'fff3d9','f8e4be','e8b97e'],5)
                self.panel(tufts)
                self.chest_weights(tufts)
        if sheep:
            self.tuck_belly(12,.94)
        self.bone('Tail',(0,h+.079,-.422),'Hips')
        tail = len(self.points)
        if cow:
            self.sweep([(0,h+.16,-.382),(.014,h+.133,-.50),(.065,h+.04,-.539),(.094,h-.188,-.554),
                        (.105,h-.287,-.565),(.098,h-.346,-.56),(.067,h-.413,-.535)],
                       [.047,.032,.023,.026,.054,.042,0],
                       ['fff4dc','edcc9a','c48858',WOOD,'5a3025','733b25',DARK],5)
            self.keep(tail,.435)
            self.part = 'Hips'
            self.bulb((0,h-.271,-.105),(.079,.086,.113),'de9776',7)
        elif deer or goat:
            self.sweep([(0,h+.153,-.383),(0,h+.128,-.47),(0,h+.08,-.54),
                        (0,h-.017,-.575),(0,h-.068,-.583)],
                       [.062,.077,.06,.035,0],[coat,coat,coat,'f6cb91',CREAM],6)
            self.keep(tail,.239)
        else:
            self.bulb((0,h+.068,-.482),(.097,.103,.097),CREAM,7,3,(-.64,0,0))
            self.panel(tail)
        y = h+(.457 if deer else .317 if goat else .297 if cow else .351 if lamb else .254)
        self.bone('Neck',(0,h,.258),'Chest')
        neck = len(self.points)
        if deer or goat:
            # Layer a cream bib over the windpipe with a taper into the breast.
            self.loft([((0,yy,z),w,d,coat) for yy,z,w,d in [
                (h+.015,.199,.137,.145),(h+.107,.277,.164,.174),
                (y-.148,.368,.135,.164),(y-.056,.415,.129,.142),(y+.029,.455,.111,.123)]],
                9,shape=lambda v,c,k,j,a:(v,blend(c,CREAM,max(0,cos(a)*1.7-.74))))
            for j in (-1,0,1):
                x = .071*j
                self.sweep([(x,y-.065,.482),(x,y-.153,.493 if goat else .523),
                            (x,y-.233,.485 if goat else .52),
                            (x*1.32,h-.047+.065*abs(j),.512)],
                           [.063,.068 if goat else .083,.055,0],[CREAM,'ffedce','f2d39f','d59b61'],5)
        else:
            neck_radius = .181 if cow else .193 if lamb else .277
            self.sweep([(0,h,.211),(0,h+.102,.318),(0,y-.071,.399),(0,y,.465)],
                       [neck_radius*1.18,neck_radius,neck_radius*.921,neck_radius*.717],
                       [coat,coat,coat,coat],9)
            if wool:
                self.panel(neck,front=True)
        if deer:
            # The front of the bib uses the neutral undercoat island.
            for i in range(neck,len(self.points)):
                p = self.points[i]
                self.samples[i] = (34+146*p.x,150+39*(y-p.y))
        self.keep(neck,.132)
        if cow:
            collar = len(self.points)
            self.loft([((0,h+.094,.378),.185,.189,WOOD),((0,h+.149,.418),.174,.184,'6d3622')],
                      10,(.715,0,0),closed=False)
            self.keep(collar,.168)
            self.details.append(([collar,collar+10],.73))
            # The suspended bell swings independently of the grazing head.
            # Fit its crown to the leather and flare the lip away from the brisket.
            self.bone('Bell',(0,h+.016,.541),'Neck')
            bell = len(self.points)
            self.lathe((0,h-.122,.541),[(0,.082,.068,'6b330f'),(.019,.088,.074,'ffcf51'),
                        (.037,.073,.061,'974314'),(.112,.052,.045,'fbb632'),(.138,.036,.034,'9a551b')],8)
            for p in self.points[bell:]:
                p.z += .091*(h+.016-p.y)
            self.keep(bell,.45)
            self.details.append(([bell+i for i in (8,10,12,14,24,26,28,30)],.846))
            self.bulb((0,h-.13,.554),(.027,.03,.026),'bf7a21',5,1)
            self.bare(collar)
            # Mirror the leather grain at the back and front of the collar.
            for i in range(20):
                self.samples[collar+i] = (234+17*(i//10),149+77*abs((i%10)/5-1))
            for i in range(40):
                self.samples[bell+i] = (234+17*(i//8)/4,149+77*abs((i%8)/4-1))
        self.bone('Head',(0,y-.048,.437),'Neck')
        if goat:
            beard = len(self.points)
            self.sweep([(0,y-.094,.692),(0,y-.174,.713),(0,y-.246,.726),(0,y-.335,.709)],
                       [.063,.052,.041,0],['fff0d2','ffedc8','ebc793','f4cf9a'],6)
            self.keep(beard,.211)
        r = .154 if deer else .168 if goat else .216 if lamb else .204 if cow else .197
        muzzle = 'ffae93' if cow else 'f4ca99' if deer else '987465' if sheep else mask
        # A round high forehead rolls into cheekbones and a tapered bridge.
        # The calf's muzzle is broad and soft, the lamb's is distinctly short.
        snout = .776 if cow else .81 if goat else .768 if deer else .735 if lamb else .752
        jaw = .788 if cow else .548 if lamb or sheep else .474
        low = -.042 if lamb else -.048 if deer else -.074
        def face(v,col,k,j,a):
            if k>=6:
                v.x *= 1-.143*cos(a)
            if deer:
                col = blend(col,'fff1cc',max(0,min(1,1.6*cos(a)-.42)))
            return v,col*(.982-.109*cos(a))
        start = len(self.points)
        skull = [((0,y+dy,z),w*r,d*r,col) for z,dy,w,d,col in [
            (.321,0,.381,.445,mask),(.398,.017,.834,.901,mask),(.472,.014,.997,1.04,mask),
            (.536,.011,1,1,mask),(.591,.002,.902,.889,mask),(.627,-.011,.753,.719,mask),
            (.657,low*.47,.677 if cow else .571,.58,mask),
            (snout-.051,low*.94,jaw,.478 if cow else .440,muzzle),
            (snout-.018,low,jaw*.922,.419,muzzle),
            (snout,low,jaw*.624,.287,muzzle)]]
        self.loft(skull[:8] if cow else skull,12,(pi/2,0,0),face)
        self.panel(start,detail=True,front=True)
        if cow:
            nose = len(self.points)
            self.loft([((0,y+low,.702),r*.594,r*.366,muzzle)]+skull[7:],10,(pi/2,0,0))
            self.bare(nose)
        self.keep(start,.327)
        if not cow:
            start = len(self.points)
            self.loft([((0,low+y+dy,snout+dz),w,d,c) for dy,dz,w,d,c in [
                (-.001,.006,.011,.013,'b76860' if lamb else DARK),
                (.032,0,.05,.029,'f38875' if lamb else '37272a'),
                (.057,-.011,.038,.023,'ffc0af' if lamb else '513737')]],7)
            self.bare(start)
            self.keep(start,.326)
            self.details.append(([start+j for j in (0,7,8,9,12,13,14)],.904))
        for s in [-1,1]:
            self.gaze((s*r*.764,y+.027,.619),.032 if deer else .044 if lamb else .038,
                      s*(.911 if deer or goat else .756),1.012)
            self.bone('LeftEar' if s>0 else 'RightEar',(s*.102,y+.06,.531),'Head')
            ear_y = -.084 if sheep else -.048 if lamb else .093 if deer else .037 if goat else -.029
            ear_x = .305 if cow else .233 if goat else .299
            rim = '924b2b' if cow else mask
            ear = len(self.points)
            self.ear((s*.108,y+(.042 if wool or cow or goat else .071),.515 if sheep else .502),
                     (s*ear_x,ear_y,.061 if wool else -.056 if cow else .022),
                     .099 if cow else .091 if lamb else .069,.089,rim,
                     'ff9f82' if lamb else 'e18c70' if cow else 'a55d46' if sheep else 'd68761')
            self.keep(ear,.475)
            if cow or deer or wool:
                self.details.append(([ear+10,ear+12,ear+14,ear+16],.79))
            self.part = 'Head'
            if cow:
                nostril = len(self.points)
                self.inset((s*.064,y+low+.013,snout-.003),.025,.019,'74352f',s*.11,6,.013,s*.44)
                self.bare(nostril)
                self.eyes.extend(range(nostril,len(self.points)))
            # A narrow line over the lower muzzle. Reserve a white UV
            # sample for it so the exporter can conform it after reduction.
            w = jaw*r
            smile = []
            for t,lift in [(0,-.026),(.33,-.025),(.57,-.020),(.73,-.009)]:
                row = []
                for d in (-.004,.004):
                    i = self.point((s*w*t,y+low+lift+d,snout-.04*t*t),'874332' if lamb or cow else '55332b')
                    row.append(i)
                    self.samples[i] = (250,250)
                if smile:
                    face = (smile[-2],row[0],row[1],smile[-1])
                    self.faces.append(face if s>0 else face[::-1])
                smile.extend(row)
            self.details.append((smile,.89))
            if cow or goat:
                start = len(self.points)
                if goat:
                    self.sweep([(s*x,y+dy,z) for x,dy,z in [
                        (.099,.121,.477),(.123,.226,.418),(.151,.305,.348),
                        (.182,.347,.253),(.197,.35,.148),(.202,.32,.06),
                        (.204,.26,.009),(.19,.178,-.002)]],
                        [.061,.056,.052,.047,.039,.03,.022,0],
                        ['634032','b38c6b','724632','957059','73503a','543327','8f6543',DARK],6)
                else:
                    self.sweep([(s*x,y+dy,z) for x,dy,z in [
                        (.092,.137,.471),(.144,.193,.467),(.2,.219,.469),
                        (.241,.247,.491),(.264,.285,.509),(.258,.321,.531)]],
                        [.065,.057,.047,.037,.022,0],['724730','aa7450','745038','68402e','492f2b',DARK],6)
                self.bare(start)
                self.keep(start,.397)
            if deer:
                antler = len(self.points)
                self.sweep([(.061*s,y+.095,.444),(.126*s,y+.201,.404),(.265*s,y+.251,.363),
                            (.395*s,y+.267,.333),(.478*s,y+.31,.35),(.519*s,y+.372,.381),
                            (.51*s,y+.441,.422)],
                           [.042,.039,.034,.032,.025,.018,0],
                           [WOOD,'774025',WOOD,'955c37','af774d','cb955e','fee1ac'],5)
                for j in range(2):
                    x = .164+.161*j
                    self.sweep([(x*s,y+.213+.045*j,.393-.047*j),
                                ((x+.036)*s,y+.293+.029*j,.391),
                                ((x+.018)*s,y+.362+.054*j,.431),
                                ((x-.037)*s,y+.389+.062*j,.48)],
                               [.032,.026,.018,0],[WOOD,'aa6f47','cb965e','f4c788'],4)
                self.bare(antler)
                self.keep(antler,.326)
        if cow or goat:
            tuft = len(self.points)
            for j in [-1,0,1]:
                self.sweep([(.044*j,y+.114,.423),(.056*j,y+r,.486),(.066*j+.019,y+r*.86,.586),
                            (.074*j+.039,y+.083+.029*abs(j),.664)],
                           [.065,.083,.049,0],['ebc693',CREAM,'fff4dc','ebc087'],5)
            self.keep(tuft,.168)
        if wool:
            start = len(self.points)
            for j in [-2,-1,0,1,2]:
                # Leave room for the ears to flick under the temple curls.
                end = abs(j)==2
                self.bulb((j*.076,y+r*.95-.009*j*j,.54-.012*j*j),
                          (.081 if end else .103,.064 if end else .093,.101 if end else .133),CREAM,7,3)
            self.panel(start,front=True,scale=.6)
            self.keep(start,.155)


    def paw(self,s,z,foot,coat,h,*,hind=False):
        # Roll from the sole into a rounded toe and a narrow wrist. Keep the
        # three lowest rings attached to the same pivots as the gait solver.
        cat = self.name=='cat'
        sit = hind and self.name not in ('cat','otter')
        x = s*(.153 if hind else .135)
        toe = .128 if sit else .112
        start = len(self.points)
        rows = [((x,.002,z+.007),.059,.731*toe,blend(foot,DARK,.23)),
                ((x,.033,z+.024),.082,toe,foot),
                ((x,.068,z+.026),.076,.946*toe,foot),
                ((x,.088,z-.012),.061,.658*toe,blend(foot,coat,.34))]
        if sit:
            rows.append(((x,.135,z-.074),.072,.065,coat))
        elif hind:
            rows.extend([((x,.126,z-.064),.053,.064,coat),
                         ((x,.189 if cat else .159,z-.098),.065,.071,coat)])
        else:
            rows.append(((x,.143,z-.05),.054,.061,coat))

        def pad(v,col,k,j,a):
            # The outer digits fan out towards the front.
            if k<3:
                v.x *= 1+.18*cos(a)
                if cos(a)>.66 and k==1:
                    v.z += .006
                if cos(a)<-.48:
                    col = blend(col,coat,.26)
            if cat and k>3:
                col = linear('fff1db')
            return v,col

        n = 8
        self.loft(rows,n,phase=pi/8,shape=pad,closed=False)
        self.faces.append(list(reversed(range(start,start+n))))
        base = [(0,0,1),(0,0,1),(0,.09,.91)]
        if sit:
            pivots = [(x,h,-.182),(x,.158,-.133),(x,.066,z)]
            weights = [*base,(0,.13,.76),(.05,.09,.34)]
        elif hind:
            pivots = [(x,h+.019,-.195),rows[5][0],(x,.072,z)]
            weights = [*base,(0,.59,.41),(0,1,0),(.21,.47,0)]
        else:
            pivots = [(x,h+.044,.217),(x,.156,z-.05),(x,.072,z)]
            # Long bounds tuck the wrists much farther up the chest.
            wrist = (.08,.11,.28) if self.name=='otter' else (.08,.11,.4)
            weights = [*base,(0,.12,.8),wrist]
        self.limb(start,s,hind,pivots,weights,n)
        # Reuse the eight boundary points of the torso opening. The
        # outside arc forms the shoulder or rump, the inside the armpit.
        thigh = ('Left' if s>0 else 'Right')+('Hind' if hind else 'Fore')+'Thigh'
        ring = []
        centre = (-.198 if sit else -.235) if hind else .206
        spread = (.131 if sit else .126) if hind else .097
        for j in range(n):
            k = j if s>0 else 7-j
            outer = k<4
            column = 3-k if outer else k-4
            index = 1+12*((0 if hind else 4)+column)+(s*(2 if outer else 1))%12
            ring.append(index)
            end = column in (0,3)
            p = self.points[index]
            station = self.points[1+12*((0 if hind else 4)+column)].z
            target = centre+spread*((column-1.5)/1.5)*(.88 if not outer else 1)
            p.z = station*.79+target*.21 if end else station*.37+target*.63
            p.x = s*((.239 if sit else .202 if hind else .175)*(.78 if end else 1)
                     if outer else (.097 if end else .056))
            p.y = h*(.93 if outer else .74)+(.018 if end and hind else 0)
            w = .06 if end else .29 if outer else .31
            self.weights[index] = {thigh:w,('Hips' if hind else 'Chest'):1-w}
            self.samples[index] = (self._coat_u(p),86 if outer else 113)
        self.join(list(range(len(self.points)-n,len(self.points))),ring)
        self.details.append((ring,.49))
        # Both sides sample the same coat at the seam. Fade toward the
        # underside of the painted flank, avoiding the eye and face islands.
        for i in range(start,len(self.points)):
            p = self.points[i]
            self.samples[i] = (self._coat_u(p),139-22*p.y/rows[-1][0][1])
            if p.y>.078:
                self.colours[i] = blend(self.colours[i],'fff9ef',.85)
        self.keep(start,.154)
        # Preserve the toe curve at the lowest level of detail. Give the
        # front arc priority over the instep hidden inside the shin.
        self.details.append((list(range(start,start+3*n)),.348))
        self.details.append(([start+j for j in (0,2,4,6)],.89))
        self.details.append(([start+n+j for j in (0,1,2,6,7)]+[start+2*n],.734))

    def _coat_u(self,p):
        a,b = self.flank_range
        return max(5,min(251,5+246*(p.z+.072*p.x-a)/(b-a)))

    def whiskers(self,s,chin):
        # Taper from the whisker pads. Two fine arcs per cheek read clearly
        # even when the face occupies only a few pixels.
        start = len(self.points)
        for k in range(2):
            self.sweep([(.064*s,chin-.012*k,.536),(.154*s,chin+.026-.033*k,.58),
                        (.253*s,chin+.021-.048*k,.572)],[.003,.002,0],
                       'f6d9ae' if k else '895636',3)
        self.keep(start,.403)

    def _runner_ear(self,s,neck,skin):
        # A folded rim around a recessed concha. The outside edge turns
        # towards the viewer and the back of each ear continues into the skull.
        hare = self.name=='snow_hare'
        lop = hare or self.name=='rabbit'
        cat = self.name=='cat'
        start = len(self.points)
        if not (lop or cat or self.name=='squirrel'):
            # Recessed ear bowl and pinna share a rim. A separate flat
            # insert would float clear of the ear during the flick.
            self.loft([((x*s,neck+y,z),w,d,tint) for x,y,z,w,d,tint in [
                (.148,.112,.263,0,0,skin),
                (.151,.108,.305,.075,.075,skin),
                (.165,.123,.352,.054,.057,skin),
                (.174,.129,.365,.037,.041,'b27357'),
                (.165,.128,.343,0,0,'4e2c27')]],7,(pi/2,0,0))
            self.keep(start,.396)
            return
        base = vec((s*(.067 if lop else .109),neck+.071,.346))
        height = (.483 if hare else .438) if lop else .21 if cat else .251
        tilt = ((.215 if s<0 else .089) if lop else .087 if cat else .052)
        axis = vec((s*tilt,height,-.136 if lop else -.042))
        across = vec((height,-s*tilt,-s*.22*height)).normalized()
        lining = 'eaa7a6' if hare else 'f7a684' if cat else 'd9856a'
        shape = ([(0,.036),(.28,.074),(.61,.102),(.84,.075),(.97,.036),(1,0)]
                 if lop else [(0,.079),(.2,.095),(.52,.068),(.81,.034),(1,0)])
        outer = [(-w,t) for t,w in shape[:-1]]+[(w,t) for t,w in reversed(shape)]
        # Front outline runs anticlockwise in XY.
        outer.reverse()
        rim,inner = [],[]
        for x,t in outer:
            p = base+axis*t+x*across
            tip = hare and t>.8
            edge = '483846' if tip else skin
            rim.append(self.point(p,edge))
            inner.append(self.point(p*.688+(base+axis*.424)*.312+vec((0,0,.024)),
                                    '65505a' if tip else lining))
        self.join(rim,inner)
        for edge,d,tint in [(inner,-.009,blend(lining,'76372b',.64)),(rim[::-1],-.085,skin)]:
            k = self.point(base+axis*.393+vec((0,0,d)),tint)
            for i in range(len(edge)):
                self.faces.append((edge[i-1],edge[i],k))
        self.keep(start,.405)
        self.details.append(([inner[1],inner[-2],inner[len(inner)//2]],.644))

    def runner(self):
        name = self.name
        rabbit = name in ('snow_hare','rabbit')
        cat = name=='cat'
        squirrel = name=='squirrel'
        otter = name=='otter'
        marmot = name=='marmot'
        c = {'rabbit':'b97749','snow_hare':'f1eff3','cat':'f19746','marmot':'986447',
             'otter':'854f39','squirrel':'d76a31'}[name]
        bib = 'dda45f' if marmot else 'efcbab' if otter else 'ffdeae' if name=='rabbit' else CREAM
        neck = .664 if squirrel else .611 if cat else .527 if rabbit else .461 if otter else .507
        h = .359 if cat else .274 if otter else .291
        self.mammal_body(h)
        # Separate back profiles give each species its own line of action.
        # The cat tucks up at the waist. The squirrel sits high on its rump.
        if cat:
            profile = [(-.427,0,0),(-.353,.78,.026),(-.235,1,.026),(-.124,.885,.018),
                       (-.032,.854,.022),(.092,.98,.016),(.189,1.026,.051),(.295,.743,.079),(.357,0,.098)]
            width,height = .168,.176
        elif otter:
            profile = [(-.516,0,0),(-.456,.58,-.011),(-.32,.945,.018),(-.203,1,.014),
                       (-.036,.931,-.014),(.133,.901,-.015),(.25,.834,.018),(.336,.568,.059),(.388,0,.096)]
            width,height = .179,.166
        elif squirrel:
            profile = [(-.381,0,-.016),(-.302,.769,-.007),(-.227,.978,-.004),(-.12,1,.011),
                       (0,.946,.033),(.098,.957,.077),(.171,.942,.118),(.235,.812,.153),(.308,0,.2)]
            width,height = .181,.224
        else:
            profile = [(-.463,0,.035),(-.391,.687,.043),(-.276,.974,.062),(-.168,1.058,.051),
                       (-.058,1.012,.019),(.062,.974,.015),(.178,.916,.04),(.267,.798,.067),(.346,0,.095)]
            width,height = (.229,.245) if marmot else (.206,.234)
        # Eight complete rings between the two poles. Separate the rear
        # and front openings by a continuous bridge across the waist.
        profile.insert(4,tuple((a+b)*.5 for a,b in zip(profile[3],profile[4])))
        stations = [-.326,-.245,-.168,-.069,.058,.15,.236,.326] if not squirrel else [-.30,-.227,-.15,-.068,.025,.098,.171,.235]
        for k,z in enumerate(stations,1):
            profile[k] = z,*profile[k][1:]
        self.flank_range = profile[0][0],profile[-1][0]
        self.loft([((0,h+rise,z),r*width,r*height,'fff9ef') for z,r,rise in profile],
                  12,(pi/2,0,0))
        openings = {1+12*k+j for k in (0,1,2,4,5,6) if not squirrel or k<3 for j in (1,10)}
        self.faces = [f for f in self.faces if len(f)!=4 or f[0] not in openings]
        self.panel()
        self.keep(0,.169)
        self.chest_weights(0)
        self.bone('Neck',(0,h+.016,.21),'Chest')
        # Convex throat with a pale bib fading into the colour of the nape.
        def throat(v,col,k,j,a):
            f = max(0,min(1,(cos(a)-.27)*2))
            return v,blend(c,bib,f)
        start = len(self.points)
        self.loft([((0,h-.136,.221),0,0,c),((0,h-.106,.216),.114,.124,c),
                   ((0,h-.043,.214),.159,.167,c),((0,h+.057,.221),.176,.178,c),
                   ((0,neck-.071,.249),.158,.129 if squirrel else .167,c),((0,neck+.041,.277),.128,.122,c),
                   ((0,neck+.09,.28),0,0,c)],10,shape=throat)
        self.keep(start,.204)
        self.bone('Head',(0,neck-.05,.288),'Neck')
        # Eye sockets sit on the brow ring. The muzzle projects farther on
        # the rodents, with broader cheeks on the tabby and river otter.
        width,depth,eye,angle,lift = {
            'rabbit':    (.194,.203,.044,.649,.027),
            'snow_hare': (.188,.206,.043,.657,.031),
            'cat':       (.219,.197,.047,.565,.018),
            'marmot':    (.207,.214,.039,.631,.044),
            'squirrel':  (.188,.196,.045,.636,.025),
            'otter':     (.193,.203,.038,.592,.039),
        }[name]
        level = neck+lift
        ysize = .833 if otter else .94 if squirrel else 1
        cheek = 1.083 if cat or squirrel else 1.013
        def face(v,col,k,j,a):
            if k<=1:
                col = blend(col,bib,.85)
            elif k==2:
                col = blend(col,bib,max(0,.8*cos(a)))
            if cat:
                col = linear('fffbf1')
            if k in (1,2,3):
                v.z += (.027 if rabbit or marmot else .014)*max(0,cos(a))**5
            return v,col
        start = len(self.points)
        self.loft([((0,neck+y*ysize,z),width*w,depth*d,c) for y,z,w,d in [
            (-.159,.372,0,0),(-.132,.363,.616,.651),(-.092,.355,.898,.813),
            (-.036,.34,cheek,.957),(lift/ysize,.327,1,1),(.104,.306,.887,.908),
            (.162,.291,.632,.659),(.192,.281,.332,.418),(.204,.276,0,0)]],16,shape=face)
        self.panel(start,front=True,detail=True)
        self.keep(start,.272)
        snout = neck+(.007 if otter or marmot else -.024 if cat else -.019)
        # One continuous whisker pad with a central groove, extending into
        # the skull far enough to retain the smile after simplification.
        start = len(self.points)
        def muzzle(v,col,k,j,a):
            if k in (2,3) and j==0:
                v.z -= .007
                v.y += .006
            if k in (0,1,4,5,6):
                col = blend(col,c,.39)
            return v,col
        breadth = .113 if otter else .121 if marmot else .101
        self.loft([((0,snout+y,z),breadth*f,d,bib) for y,z,f,d in [
            (-.112,.479,0,0),(-.085,.492,.734,.068),(-.059,.504,.973,.079),
            (-.031,.507,1,.081),(-.003,.499,.822,.072),(.017,.481,.517,.058),
            (.034,.455,0,0)]],12,shape=muzzle)
        self.keep(start,.376)
        self.details.append(([start+k*12+j+1 for k in (1,2) for j in (1,11)],.643))
        for s in [-1,1]:
            self.gaze((s*width*sin(angle),level,.327+depth*cos(angle)),
                      eye,angle*s,1.046 if rabbit else .981)
            self.whiskers(s,snout-.026)
            self.bone('LeftEar' if s>0 else 'RightEar',(s*.112,neck+.118,.307),'Head')
            self._runner_ear(s,neck,c)
            foot = '54352d' if otter or marmot else 'edb679' if squirrel or name=='rabbit' else CREAM
            self.part = 'Hips'
            self.paw(s,-.174+s*.047 if cat or otter else -.04,foot,c,h,hind=True)
            if squirrel:
                self.part = 'Chest'
                start = len(self.points)
                # Carry the nut below the arc of the dipping muzzle.
                self.sweep([(.11*s,.441,.211),(.161*s,.351,.282),(.156*s,.289,.372),
                            (.114*s,.296,.467),(.075*s,.327,.528)],
                           [.084,.078,.064,.052,.042],c,7)
                self.bulb((.077*s,.331,.536),(.048,.057,.056),foot,6)
                self.keep(start,.316)
            else:
                self.paw(s,.287+s*(.067 if cat or otter else .017),foot,c,h)
            self.part = 'Head'
        if otter:
            self.tuck_belly(1,.78)
        # A shallow triangular leather nose transitions to the muzzle.
        start = len(self.points)
        pink = cat or rabbit
        leather = 'd77665' if pink else '392426'
        w = .053 if otter or marmot else .037
        self.loft([((0,snout-.03,.581),.009,.009,'643334'),
                   ((0,snout-.007,.576),w*.89,.026,leather),
                   ((0,snout+.009,.569),w,.026,leather),
                   ((0,snout+.018,.556),w*.59,.017,'f2a18d' if pink else '68433b')],7)
        self.bare(start)
        self.keep(start,.491)
        # Preserve a dark bridge back into the muzzle when the nose is
        # reduced. Otherwise the entire leather nose becomes a floating face.
        self.details.append(([start+2,start+7,start+10,start+14,start+19,start+21],.91))
        if rabbit:
            self.bone('Tail',(0,h+.097,-.373),'Hips')
            start = len(self.points)
            self.bulb((0,h+.126,-.438),(.106,.113,.111),CREAM,9,4,(-.32,0,0))
            self.keep(start,.165)
        elif cat or squirrel:
            if squirrel:
                start = len(self.points)
                self.part = 'Chest'
                self.loft([((0,y,.542),r,r,k) for y,r,k in [
                    (.254,0,'9a4b25'),(.299,.063,'ad6233'),(.357,.079,'da9245'),
                    (.366,.089,'623525'),(.399,.075,'6f4029'),(.413,.023,'50271c')]],8)
                self.sweep([(0,.405,.542),(.012,.427,.561)],[.016,.01],WOOD,4,ends=True)
                self.keep(start,.474)
                # Full brush that rolls back into itself at the tip.
                z = [-.301,-.436,-.531,-.567,-.592,-.569,-.478,-.356,-.233,-.17,-.188,-.256,-.314]
                y = [.336,.334,.352,.41,.517,.657,.768,.827,.813,.734,.659,.634,.667]
                radii = [.05,.063,.105,.147,.18,.193,.192,.18,.138,.106,.072,.044,0]
            else:
                z = [-.36,-.444,-.516,-.578,-.584,-.559,-.492,-.444,-.439,-.488,-.566,-.606]
                y = [.437,.418,.415,.469,.554,.658,.733,.811,.892,.941,.953,.947]
                radii = [.047,.058,.064,.063,.059,.06,.062,.065,.066,.065,.057,0]
            start = len(self.points)
            self.bone('Tail',(0,y[0],z[0]),'Hips')
            # Keep the first two rings between the hocks through push-off.
            self.sweep([(.084*sin(j*.561)*min(1,j*.25),y[j],z[j]) for j in range(len(z))],radii,
                       [CREAM if k>=10 else '913720' if cat and k%2 else c for k in range(len(z))],7)
            if squirrel:
                self.panel(start)
                for i in range(start,len(self.points)):
                    self.colours[i] = linear('fffafa')
            else:
                for i in range(start,len(self.points)):
                    k,j = divmod(i-start,7)
                    self.samples[i] = (235+17*abs(j/3.5-1),149+k*7)
                    self.colours[i] = linear('fff2e9')
            self.keep(start,.275)
            self.tail_tip(start,(.084*sin(4*.561),y[4],z[4]),4)
        elif marmot:
            self.bone('Tail',(0,.315,-.391),'Hips')
            start = len(self.points)
            self.sweep([(0,.315,-.391),(.005,.264,-.469),(.061,.177,-.541),
                        (.156,.149,-.593),(.258,.167,-.594)],[.06,.071,.071,.058,0],'60473a',7)
            self.keep(start,.192)
            self.part = 'Head'
            for s in (-1,1):
                start = len(self.points)
                self.box((.017*s,snout-.091,.551),(.015,.025,.013),CREAM)
                self.keep(start,.32)
        else:
            start = len(self.points)
            self.bone('Tail',(0,h,-.391),'Hips')
            self.sweep([(0,h,-.391),(0,.184,-.548),(.026,.114,-.703),(.124,.069,-.881),
                        (.248,.043,-.944),(.355,.054,-.919)],[.089,.102,.083,.05,.029,0],c,7)
            self.panel(start,scale=.62)
            for i in range(start,len(self.points)):
                self.colours[i] = linear('ffede5')
            self.keep(start,.177)
            self.tail_tip(start,(.026,.114,-.703),2)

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
        koi = name=='koi'
        carp = name=='canal_fish'
        flank,back,fin = {
            'koi':('fffcee','f4dcbe','f6a672'),'canal_fish':('e3e3ec','485783','807284'),
            'jump_fish':('efc18a','715b3c','b77744'),'salmon':('ef7253','862838','783e42')}[name]

        # Tail stock, shoulder and skull sections. Salmonids have a separate
        # lower jaw beneath the projecting snout, carp a small puckered lip.
        def sheen(v,col,k,j,a):
            top = -cos(a)
            col = blend(flank,back,max(0,top)**1.36)
            if k>=8 and salmon:
                col = blend('bca58b','42383f',.5+.5*top)
            if top<-.26:
                col = blend(col,CREAM,(-top-.26)*(.49 if salmon else 1.11))
            if k>=10 and top<-.38 and (salmon or trout):
                col = blend(col,'381f1f',min(1,(-top-.38)*1.9))
            return v,col

        # Width and depth vary separately so the silver bream reads as a
        # deep-bodied fish next to the more tubular trout and long-finned koi.
        profile = [(-.342,-.006,.025,.059),(-.277,-.007,.034,.053),
                   (-.207,-.011,.052,.081),(-.121,-.007,.075,.124),
                   (-.037,.001,.091,.153),(.052,.009,.101,.166),
                   (.136,.010,.099,.158),(.195,.005,.094,.143),
                   (.229,.000,.087,.135),(.258,-.002,.085,.126)]
        if trout or salmon:
            profile += [(.341,.007,.068,.088),(.389,.022,.059,.059),
                        (.452,.046,.039,.029),(.484,.036,.019,.013)]
        else:
            profile += [(.335,-.009,.072,.103),(.393,-.023,.062,.079),
                        (.438,-.036,.044,.044),(.458,-.041,.032,.024)]
        def section(z,y,w,h):
            if koi:
                w *= 1.16
                y += .014*max(0,min(1,(.339-z)*7.4))
            elif carp:
                h *= 1+.22*max(0,1-abs(z-.06)*3.4)
            elif salmon:
                y += .022*max(0,1-abs(z-.09)*4.6)
                h *= .95
            else:
                h *= .773 if z<.32 else .942
            return ((0,y,z),w,h,flank)
        self.loft([section(*row) for row in profile],12,(pi/2,0,0),sheen)
        self.barrel(12)
        start = len(self.points)
        if trout or salmon:
            self.loft([((0,y,z),w,d,c) for z,y,w,d,c in [
                (.259,-.058,.064,.027,'94634c'),(.331,-.064,.063,.03,'d9a585'),
                (.408,-.061,.048,.019,'efc794'),(.469,-.024,.029,.016,'c49873'),
                (.482,-.009,.005,.006,'b38060')]],8,(pi/2,0,0))
        else:
            self.loop((0,-.043,.456),.033,.018,.009,'f0a355' if koi else 'a3736b',10,sides=4)
            self.inset((0,-.043,.46),.027,.016,'4a2522',0,8)
        self.bare(start)
        self.keep(start,.31)

        # Two tapering lobes, gently curved away from the centre ray.
        fin_start = len(self.points)
        last = None
        for j in range(13):
            t = (j-6)/6
            edge = abs(t)
            reach = (.464 if trout else .471 if salmon else .435)
            reach += (.211 if koi else .138 if carp else .066)*edge**1.57
            rise = (.182 if koi or carp else .144)*t*(1.22 if t<0 and koi else 1)
            row = []
            for f in [0,.44,.76,1]:
                z = -.299-f*(reach-.299)
                y = (.045*t-.006)*(1-f)+f*rise+.017*t*sin(pi*f)
                x = (.006*(j%2)+.017)*sin(pi*f)
                hue = blend(fin,CREAM,f*(.88 if koi else .28))
                for side in [-1,1]:
                    # Bring both sides together at the trailing and outer
                    # edges. Keep separate normals for the two faces.
                    half = .005 if f<1 and edge<1 else 0
                    row.append(self.point((x+half*side,y,z),hue*(1 if j%2 else .77)))
            if last:
                for k in [0,2,4]:
                    for side in [0,1]:
                        a = k+side
                        q = (last[a],last[a+2],row[a+2],row[a])
                        self.faces.append(q if side else q[::-1])
            last = row
        self.panel(fin_start,detail=True)
        self.keep(fin_start,.23)

        def sail(root,outline,colour):
            # Pleated fan with a painted ridge on each ray.
            start = len(self.points)
            for s in (-1,1):
                centre = self.point((s*.008,*root),colour)
                row = [self.point((0,y,z),
                                  blend(colour,CREAM,.56 if koi else .14)*(1 if i%2 else .71))
                       for i,(y,z) in enumerate(outline)]
                for a,b in zip(row,row[1:]):
                    q = (centre,a,b)
                    self.faces.append(q if (s>0)==(root[0]<0) else q[::-1])
            self.panel(start,detail=True)
            self.keep(start,.37)

        high = .287 if koi else .263 if carp else .206 if trout else .243
        sail((high*.44,.035),[(high*.53,.134),(high*.86,.040),(high,-.024),
              (high*.98,-.066),(high*.87,-.100),(high*.69,-.119),
              (high*.43,-.164),(high*.23,-.179)],fin)
        sail((-.066,-.113),[(-.04,-.205),(-.105,-.216),(-.164,-.212),
              (-.171,-.193),(-.147,-.124),(-.069,-.071)],fin)
        if salmon or trout:
            sail((.044,-.189),[(.06,-.135),(.102,-.178),(.117,-.225),(.086,-.207),(.046,-.233)],fin)

        for s in [-1,1]:
            self.bone(('Left' if s>0 else 'Right')+'Fin',(.067*s,-.038,.167),'Hips')
            fin_start = len(self.points)
            self.feather((.067*s,-.038,.167),(.19*s,-.217 if koi else -.145,-.046),.059,
                         'ffd7a9' if koi else fin,(s,0,0))
            self.panel(fin_start,detail=True)
            self.part = 'Hips'
            fin_start = len(self.points)
            self.feather((.037*s,-.067,-.002),(.096*s,-.213 if koi or carp else -.158,-.151),.04,fin,(s,0,0))
            self.panel(fin_start,detail=True)
            self.gaze(((.081 if koi else .069)*s,.032 if trout or salmon else .016,.332),
                      .034 if carp or koi else .029,s*1.24)
            lip = len(self.points)
            width = 1.15 if koi else 1
            depth = .74 if trout else 1.02 if carp else .91 if salmon else 1
            self.sweep([(.048*s*width,.094*depth,.257),(.088*s*width,.027,.220),
                        (.083*s*width,-.045*depth,.226),(.049*s*width,-.09*depth,.273)],
                       [.005,.008,.007,0],blend(fin,DARK,.57),4)
            if koi:
                self.sweep([(.035*s,-.046,.444),(.067*s,-.077,.438),(.081*s,-.156,.371)],
                           [.011,.007,0],'d6914c',5)
            self.bare(lip)
            self.keep(lip,.38)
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
            # Keep the foot nearly flat along its length. The mantle ruffles
            # slightly where it meets the shell's lip.
            def mantle(v,col,k,j,a):
                if k<4:
                    v.x *= 1+.25*cos(a)+.065*cos(7*a)
                return v,col
            self.loft([((0,y,z),w,d,c) for y,w,d,z,c in [
                (0,.122,.486,-.051,'a95c2b'),(.033,.171,.511,-.048,'edac60'),
                (.062,.168,.498,-.033,'ffe49a'),(.101,.145,.419,.001,'e49e46'),
                (.155,.115,.201,.231,'e7aa5d'),(.232,.097,.148,.304,'f0b665'),
                (.297,.119,.123,.356,'f9c272'),(.349,.089,.093,.363,'ffdc90'),
                (.374,.04,.041,.361,'ffedac')]],12,shape=mantle)
            self.keep(0,.16)
            self.blend_joint(0,lambda p:p.y,'Hips','Head',.105,.243)
            self.bone('Shell',(0,.102,-.103),'Hips')
            shell = len(self.points)
            # A lens-shaped whorl with an incurved centre and a flared
            # front opening. Match the growth ridges to the painted spiral.
            last = None
            for offset,r in [(-.216,.063),(-.235,.339),(-.209,.63),(-.130,.913),
                             (0,1),(.130,.913),(.209,.63),(.235,.339),(.216,.063)]:
                row = []
                for j in range(16):
                    a = j*tau/16
                    y = .348+.293*r*cos(a)
                    z = -.132+(.337+.027*sin(a))*r*sin(a)
                    u,v = 128+343*(z+.132),72-222*(y-.348)
                    ridge = r*16.02-a
                    x = offset*(1+.047*sin(ridge))
                    vertex = self.point((x,y,z),blend('c8ffd7','fffed3',.5+.46*sin(ridge)))
                    self.samples[vertex] = u,v
                    row.append(vertex)
                if last:
                    self.join(last,row)
                else:
                    self.faces.append(row[::-1])
                last = row
            self.faces.append(row)
            self.keep(shell,.09)
            for s in [-1,1]:
                side = 'Left' if s>0 else 'Right'
                self.bone(side+'Feeler',(.055*s,.199,.394),'Head')
                feeler = len(self.points)
                # Start within the mantle, clear of the swinging eyestalks.
                self.sweep([(.034*s,.183,.368),(.099*s,.184,.455),(.139*s,.176,.495)],
                           [.026,.018,.012],'e5a65a',4,True)
                self.keep(feeler,.77)
                self.bone(side+'Eye',(.052*s,.253,.383),'Head')
                self.sweep([(.052*s,.253,.383),(.078*s,.365,.412),
                            (.116*s,.46,.434),(.128*s,.552,.443)],
                           [.039,.021,.016,.023],['efad53','ffda83','ebb262','d48939'],6)
                eye = len(self.points)
                self.bulb((.128*s,.552,.443),(.054,.065,.061),'ffcd74',7,3)
                self.keep(eye,.49)
                self.gaze((.145*s,.56,.486),.032,s*.468,1.09)
        elif self.name=='frog':
            self.bone('Hips',(0,.147,-.043))
            self.bulb((0,.147,-.043),(.193,.141,.251),'698927',12,5)
            self.bone('Throat',(0,.172,.023),'Hips')
            self.loft([((0,y,z),w,d,c) for y,z,w,d,c in [
                (.028,.099,.079,.091,'c9964d'),(.063,.106,.139,.141,'eabd70'),
                (.132,.115,.166,.172,'ffdc96'),(.174,.109,.189,.189,'ffedb2'),
                (.213,.103,.165,.157,'ebbe70')]],12)
            self.bone('Head',(0,.213,.041),'Hips')
            self.loft([((0,y,z),w,d,c) for y,z,w,d,c in [
                (.183,.083,.185,.188,'597427'),(.21,.092,.226,.219,'dfca43'),
                (.243,.099,.238,.22,'c6d83e'),(.281,.088,.217,.183,'8eb830'),
                (.318,.054,.185,.138,'648c28'),(.344,.01,.094,.096,'719526')]],14)
            # Project the same markings across the trunk and its limbs.
            # Reusing a separate skin panel on each thigh breaks the dorsal
            # stripe at the joint each time the frog crouches.
            def skin(start):
                for i in range(start,len(self.points)):
                    x,y,z = self.points[i]
                    self.samples[i] = (max(5,min(250,124+372*(z+.072*x))),
                                       max(5,min(139,139-378*(y+.122*abs(x)))))
            skin(0)
            for s in [-1,1]:
                side = 'Left' if s>0 else 'Right'
                self.bone(side+'Thigh',(.138*s,.145,-.086),'Hips')
                hip = len(self.points)
                self.bulb((.188*s,.12,-.135),(.132,.116,.157),'72932b',10,4,(.139,s*.268,0))
                self.bone(side+'Arm',(.136*s,.169,.096),'Hips')
                shoulder = len(self.points)
                self.sweep([(.136*s,.145,.096),(.188*s,.113,.114),(.205*s,.071,.135),
                            (.213*s,.055,.17),(.212*s,.029,.237)],
                           [.043,.048,.036,.04,.026],['698927','88a62b','78922a','a2b63b','b1992e'],7)
                for i in range(shoulder,shoulder+7):
                    self.weights[i] = {'Hips':.68,side+'Arm':.32}
                self.bone(side+'Hock',(.156*s,.09,-.186),side+'Thigh')
                heel = len(self.points)
                self.sweep([(.156*s,.09,-.186),(.256*s,.045,-.091),(.253*s,.028,.099)],
                           [.079,.049,.034],['597024','91a639','dc9b31'],6,True)
                self.keep(heel,.26)
                self.details.append(([i for i in range(heel,len(self.points)) if self.points[i].y<.012],.74))
                skin(hip)
                self.part = 'Head'
                # Colour the raised orbit itself, keeping the gold ring
                # flush against the eye even in a grazing side view.
                start = len(self.points)
                def orbit(v,col,k,j,a):
                    forward = .44*s*sin(a)+.9*cos(a)
                    return v,blend('80a333','edb734',max(0,forward*2-.63))
                self.bulb((.125*s,.311,.148),(.113,.108,.111),'789e24',11,5,shape=orbit)
                self.bare(start)
                self.keep(start,.28)
                self.gaze((.167*s,.327,.234),.059,s*.457,.94)
                self.dot((.058*s,.269,.287),.011,'493d20',s*.39)
                mouth = len(self.points)
                self.sweep([(0,.208,.312),(.096*s,.208,.292),(.16*s,.212,.25),(.208*s,.233,.183)],
                           [.004,.006,.006,0],'503828',4)
                self.bare(mouth)
                self.keep(mouth,.42)
                self.part = side+'Arm'
                for j in [-1,0,1]:
                    toe = len(self.points)
                    self.sweep([(.211*s,.028,.218),(.212*s+.054*j,.018,.317-.026*abs(j))],
                               [.018,.014],'dbab39',4)
                    self.bulb((.212*s+.054*j,.016,.317-.026*abs(j)),(.022,.014,.025),'ffb931',5,1)
                    self.keep(toe,.465)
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
            self.loft([((0,y,z),w,d,c) for y,z,w,d,c in [
                (.011,-.293,.028,.033,'49302c'),(.009,-.198,.107,.101,'624039'),
                (.005,-.086,.148,.151,'71493e'),(0,.019,.169,.166,'915f52'),
                (.01,.095,.143,.126,'bf8c6b'),(.016,.165,.079,.101,'c38f6f')]],9,(pi/2,0,0))
            self.bone('Head',(0,.048,.13),'Hips')
            self.loft([((0,y,z),w,d,c) for y,z,w,d,c in [
                (-.063,.176,.065,.051,'d5936d'),(-.019,.185,.127,.111,'bf7f61'),
                (.066,.181,.159,.139,'986053'),(.132,.152,.148,.147,'754537'),
                (.207,.137,.113,.118,'573329'),(.23,.118,.052,.059,'694037')]],10)
            face = len(self.points)
            self.sweep([(-.034,.027,.300),(0,.017,.306),(.034,.027,.300)],
                       [.004,.006,.004],'42201d',4)
            self.loft([((0,y,z),w,d,c) for y,z,w,d,c in [
                (.034,.319,.013,.015,'47222a'),(.055,.319,.039,.022,'a74e4c'),
                (.071,.317,.028,.021,'f09881')]],7)
            self.bare(face)
            self.keep(face,.49)
            for s in [-1,1]:
                side = 'Left' if s>0 else 'Right'
                self.part = 'Hips'
                self.sweep([(.076*s,-.046,-.161),(.101*s,-.088,-.278),(.119*s,-.117,-.319)],
                           [.041,.021,.012],'54332f',5,True)
                self.part = 'Head'
                self.gaze((s*.072,.103,.291),.039,s*.437,1.09)
                self.bone(side+'Ear',(.071*s,.111,.197),'Head')
                self.ear((.071*s,.119,.211),(.085*s,.251,.026),.080,.069,'703f36','ea9982')
                self.bone(side+'Wing',(.076*s,0,-.039),'Hips')
                self.bone(side+'Hand',(.527*s,.217,.154),side+'Wing')
                self.part = side+'Wing'
                wing_start = len(self.points)
                # Cambered membrane spans the fingers with a scalloped trailing edge.
                last = None
                for j in range(10):
                    f = j/9
                    d = .246*sin(f*2.855)
                    # The inner wing stops at the ribcage. A full-length
                    # root folds through the feet and the opposite wing
                    # when the shoulder rolls into the downstroke.
                    taper = max(0,1-3*f)
                    sweep = max(0,1-1.8*f)
                    length = .018+(.316+.165*(1-f))*(1-f**4)-.395*taper
                    x = s*(.072+.799*f)
                    row = []
                    for k in range(3):
                        # The wrist and the tips of the four elongated fingers
                        # support a double-sided membrane, tapered at the tip.
                        y = d+(.056*(k%2)-.103*k+.032*k*sin(pi*j/3)**2)*(1-.95*f**3)*(1-.8*taper)
                        z = .138+.053*sin(pi*f)-.177*sweep-.5*(length-.127*sin(pi*j/3)**2)*k
                        for layer in [0,1]:
                            row.append(self.point((x,y-.009*layer,z),'814539' if j%3==0 else 'cc917c'))
                    if last:
                        for k in [0,2]:
                            for layer in [0,1]:
                                a=k+layer
                                face = (last[a],row[a],row[a+2],last[a+2])
                                self.faces.append(face if (s>0)!=(layer==1) else face[::-1])
                    last = row
                self.panel(wing_start,top=True)
                self.sweep([(.076*s,0,-.058),(.341*s,.205,.102),(.527*s,.245,.19),
                            (.707*s,.19,.167),(.87*s,.07,.137)],[.035,.028,.022,.018,0],'783f33',5)
                # Thin finger ridges lead out from the wrist to the two
                # scallop tips. Keep the edge crease visible from below.
                for j in [3,6]:
                    f = j/9
                    x = s*(.072+.799*f)
                    length = .018+(.316+.165*(1-f))*(1-f**4)
                    front = .138+.053*sin(pi*f)-.177*max(0,1-1.8*f)
                    self.sweep([(x,.246*sin(f*2.855),front),
                                (x,.246*sin(f*2.855)-.047*(1-.95*f**3),front-length*.5),
                                (x,.246*sin(f*2.855)-.206*(1-.95*f**3),front-length)],
                               [.017,.014,0],'6f392d',4)
                self.blend_joint(wing_start,lambda p:abs(p.x),side+'Wing',side+'Hand',.378,.668)
