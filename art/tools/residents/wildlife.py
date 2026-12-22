"""Wildlife inventory and the two rigged companions."""
from forms import *

DARK, IVORY, PINK, GOLD, BROWN = '29212c','fff1cf','e78068','eca336','8a4c2e'
KINDS = {
    'herd':'cow sheep goat deer lost_lamb npc_nobu',
    'runner':'rabbit snow_hare cat squirrel marmot otter',
    'bird':'hen pigeon crow gull duck egret eagle',
    'fish':'koi canal_fish jump_fish salmon',
    'odd':'frog glow_snail bee bat npc_talking_mushrooms',
}

class Companion(Model):
    def coat_uv(self,me):
        """Fur and kerchief, or mushroom cap and gill light. Pixel bounds match companions.mjs."""
        panels = {
            'pelt': (0,0,256,100), 'scarf': (0,100,256,48),
            'fur': (0,148,128,64), 'face': (128,148,128,64),
            'bib': (0,212,208,44),
            'stem': (0,184,208,72), 'veil': (0,0,256,184),
        }
        layer = me.uv_layers.new(name='Double coat' if self.name=='npc_nobu' else 'Veil')
        for face in me.polygons:
            coords = [self.uvs.get(i) for i in face.vertices]
            wraps = coords[0] and max(c[1] for c in coords)-min(c[1] for c in coords)>.5
            for loop,coord in zip(face.loop_indices,coords):
                # The two swatches at bottom right preserve painted details and light lenses.
                x,y = 220,234
                if coord:
                    part,u,v = coord
                    if part=='lamp':
                        x = 244
                    elif len(coords)<=4:
                        l,t,w,h = panels[part]
                        if wraps and u<.5:
                            u += 1
                        x,y = l+3+(w-6)*u,t+3+(h-6)*(1-v)
                layer.data[loop].uv = (x/256,1-y/256)
        self.uvs.clear() # skip the human costume unwrap in Model.finish

    def eye(self,p,r):
        q = vec(p)
        r *= .91
        s = 1 if p[0]>=0 else -1
        yaw = .22
        m = Euler((0,s*yaw,0)).to_matrix()
        self.lathe(p,[(-.416*r,.93*r,.99*r,'352329'),(.078*r,r,1.06*r,'713e24'),
                      (.37*r,.62*r,.69*r,'211723')],6,(pi/2,s*yaw,0))
        center = q+m@vec((-.19*r,.306*r,.392*r))
        self.faces.append([self.point(center+m@vec((r*.227*cos(a),r*.227*sin(a),0)),'ffffff')
                           for a in [0,pi/2,pi,3*pi/2]])

    def herd(self):
        # Nobu. The tuck behind the ribs and the swept-back hock keep the
        # silhouette athletic beneath the longer white guard hairs.
        white,cream,shade = 'ffffff','fff7ec','e7daca'
        self.bone('Hips',(0,.617,0))
        def trunk(p,col,k,j,t):
            p.z -= .053*cos(tau*k/14) + .018*sin(3*t+.83*k)*.28
            return p,col*(.968-.096*cos(t))
        start = len(self.points)
        ribs = [(-.523,.024,.033),(-.511,.093,.117),(-.486,.154,.175),(-.403,.191,.201),
                (-.299,.185,.192),(-.205,.164,.171),(-.116,.166,.178),
                (-.018,.178,.204),(.103,.198,.233),(.208,.207,.26),
                (.317,.209,.261),(.402,.193,.23),(.484,.149,.16),(.539,.063,.085)]
        self.lathe((0,.593,0),[(z,w,d,white) for z,w,d in ribs],16,(pi/2,0,0),style=trunk)
        for i in range(len(self.points)-start):
            k,j = divmod(i,16)
            self.uvs[start+i] = ('pelt',(ribs[k][0]+.523)/1.062,1-abs(j/8-1))

        for s in (-1,1):
            for hind in [True,False]:
                x = .123*s
                z = (-.501 if hind else .333)+s*(-.044 if hind else .048)
                leg = [(0,.062,.076,.023),(.036,.076,.088,.023),
                       (.085,.065,.075,-.002),(.124,.049,.052,-.024)]
                if hind:
                    leg += [(.194,.047,.049,-.019),(.247,.058,.073,-.012),(.327,.071,.099,.049),
                            (.433,.099,.145,.133),(.548,.113,.162,.157),(.674,.096,.136,.15),
                            (.756,.038,.074,.147)]
                else:
                    leg += [(.206,.049,.053,-.016),(.29,.057,.072,-.02),(.36,.075,.094,-.025),
                            (.429,.086,.108,-.031),(.531,.108,.131,-.027),(.637,.091,.12,-.024),
                            (.751,.032,.067,-.024)]
                def muscle(p,col,k,j,t):
                    p.z += leg[k][3]
                    p.x += s*(.013*sin(k*pi/10)-.044*max(0,k-8))
                    return p,col
                self.lathe((x,0,z),[(y,w*1.085,d*1.064,cream if y<.13 else white) for y,w,d,_ in leg],
                           10,style=muscle,paint='fur')
                for j in range(-1,2):
                    self.oval((x+.041*j,.036,z+.088-.013*abs(j)),(.031,.038,.057),
                              cream,7,4,(-.156,j*.089,0),paint='fur')

        self.bone('Tail',(0,.741,-.391),'Hips')
        curl = [(0,.698,-.386),(0,.759,-.499),(.019,.859,-.54),(.031,.949,-.51),
                (.049,1.003,-.43),(.068,1.017,-.337),(.085,.993,-.251),
                (.106,.93,-.201),(.13,.86,-.197),(.164,.811,-.241),
                (.18,.786,-.297),(.184,.83,-.349),(.177,.879,-.357)]
        self.path(curl,[.056,.071,.089,.112,.121,.13,.131,.126,.111,.091,.075,.052,.012],
                  white,12,paint='fur')
        for i in [2,3,4,5,6]:
            a = vec(curl[i])
            axis = (vec(curl[i+1])-a).normalized()
            outer = vec((.35,axis.z,-axis.y))
            self.path([a+.05*outer,a+.102*outer+.038*axis,a+.119*outer+.081*axis],
                      [.039,.034,.002],cream,5,paint='fur')

        self.part = 'Hips'
        self.path([(0,.593,.269),(0,.703,.357),(0,.808,.415),
                   (0,.896,.469),(0,.988,.504),(0,1.079,.519)],
                  [.211,.215,.226,.229,.216,.136],white,16,paint='fur')
        # Slightly overhanging ruff with feathered tips along the cheeks.
        for s in (-1,1):
            for j in range(4):
                z = .345+.076*j
                self.path([(.123*s,.982,z+.031),(.185*s,.923,z),(.207*s,.868,z-.036),
                           (.203*s,.831+.021*cos(j*2),z-.078)],
                          [.07,.079,.05,.003],white,6,paint='fur')

            # Guard hairs break the outline over the haunch and under the chest.
            for j in range(3):
                y = .697-.068*j
                self.path([(.132*s,y,-.393),(.148*s,y-.036,-.451),
                           (.136*s,y-.087,-.508),(.117*s,y-.117,-.551)],
                          [.052,.054,.033,.002],cream,5,paint='fur')
            for j in range(2):
                z = .19-.104*j
                self.path([(.092*s,.416,z),(.095*s,.382+.022*j,z-.057),
                           (.084*s,.352+.029*j,z-.129)],
                          [.043,.039,.003],white,5,paint='fur')
        self.kerchief()
        self.bone('Head',(0,.981,.498),'Hips')
        self.akita_head()

    def kerchief(self):
        # Folds run from the knot at the shoulder to the long triangular point.
        white = 'ffffff'
        for side in [1,-1]:
            last = []
            for k in range(6):
                row = []
                v = k/5
                for i in range(17):
                    a = (i-8)*pi/16
                    point = max(0,1-abs(i-8)/8)
                    r = .239+.011*sin(k*3.61+.48*i)+.011*sin(v*pi)
                    y = .776+.107*v-side*.122*cos(a)
                    if side==1:
                        y -= point*.184*(1-v)
                    z = .377+side*r*cos(a)+.042*v+.073*max(0,-side)*cos(a)
                    idx = self.point((side*r*sin(a),y,z),white)
                    row.append(idx)
                    if side==1:
                        self.uvs[idx] = ('bib',i/16,v+(1-point)*(1-v)*.912)
                    else:
                        self.uvs[idx] = ('scarf',i/16,v)
                    if i and k:
                        self.faces.append((last[i-1],last[i],idx,row[i-1]))
                last = row
            # Roll the top edge in towards the neck.
            hem = []
            for i,idx in enumerate(last):
                p = self.points[idx].copy()
                p.x *= .86
                p.z = .419+(p.z-.419)*.86
                p.y -= .012
                hem.append(self.point(p,white))
                self.uvs[hem[-1]] = ('scarf',i/16,.86)
                if i:
                    self.faces.append((last[i-1],idx,hem[i],hem[i-1]))
        self.oval((-.222,.848,.295),(.078,.071,.079),white,10,5,(.11,.35,-.28),paint='scarf')
        for delta in [(-.105,-.039,-.237),(-.104,-.193,-.224),(-.076,-.243,-.084)]:
            d,q = vec(delta),vec((-.234,.846,.271))
            self.path([q,q+d*.42+vec((-.011,.014,0)),q+d*.73,q+d],
                      [.026,.046,.036,.004],white,6,paint='scarf')

    def akita_head(self):
        fur = 'fffefa'
        # Broad temples taper into a short, deep wedge-shaped muzzle.
        profile = [(-.195,.081,.091,.549),(-.168,.132,.151,.555),(-.123,.186,.184,.54),
                   (-.07,.231,.203,.537),(-.014,.23,.211,.536),(.043,.215,.204,.536),
                   (.102,.182,.18,.533),(.149,.145,.149,.532),(.182,.095,.101,.529),
                   (.196,.039,.042,.527)]
        start = len(self.points)
        def cranium(p,col,k,j,t):
            p.z += profile[k][3]
            return p,col
        self.lathe((0,1.031,0),[(y,w,d,fur) for y,w,d,z in profile],20,style=cranium)
        for i in range(start,len(self.points)):
            x,y,z = self.points[i]
            self.uvs[i] = ('face',.5+x/.465,(y-.836)/.391)
        self.lathe((0,1.006,0),[(z,w,d,fur) for z,w,d in [
            (.579,.128,.115),(.663,.137,.117),(.733,.113,.092),(.789,.089,.077),
            (.832,.072,.058),(.86,.044,.033)]],14,(pi/2,0,0),paint='fur')
        self.oval((0,.931,.738),(.098,.061,.111),'f2e5d4',12,5,paint='fur')
        self.oval((0,1.025,.859),(.059,.045,.036),'231f28',12,6,(-.23,0,0))
        self.path([(0,1.024,.89),(0,.995,.876),(0,.965,.855)],
                  [.004,.005,.006],'15131a',5)
        for s in [-1,1]:
            self.oval((.029*s,1.026,.887),(.012,.009,.006),'09090d',7,3,(0,s*.39,.16*s))
            self.path([(0,.965,.854),(.051*s,.949,.826),(.082*s,.941,.792),
                       (.101*s,.944,.758),(.11*s,.953,.738)],
                      [.005,.0055,.0055,.005,.003],'493231',6)
            # Almond eyes sit under a slim dark lid, with warm irises and a sky glint.
            q = vec((.086*s,1.074,.722))
            rot = (0,.412*s,.156*s)
            mat = Euler(rot).to_matrix()
            self.oval(q,(.039,.021,.015),'2e201d',10,5,rot)
            self.oval(q+mat@vec((0,0,.009)),(.019,.018,.012),'784229',9,4,rot)
            self.oval(q+mat@vec((0,.003,.016)),(.013,.014,.009),'17141b',8,4,rot)
            self.oval(q+mat@vec((-.005,.008,.024)),(.005,.005,.004),'ffffff',6,3)
            self.path([(.048*s,1.061,.743),(.066*s,1.08,.738),(.091*s,1.091,.726),
                       (.109*s,1.089,.716),(.134*s,1.08,.694)],
                      [.002,.005,.006,.004,.002],'34231f',5)
            for j in range(3):
                self.path([(.146*s,1.063,.609-.064*j),(.193*s,1.007,.593-.063*j),
                           (.223*s,.971,.549-.064*j),(.25*s,.946,.502-.066*j)],
                          [.053,.058,.039,.004],fur,5,paint='fur')
            self.akita_ear(s)

    def akita_ear(self,s):
        # Paired shells leave a thick pale rim around a recessed velvet centre.
        outline = [(.058,1.144),(.103,1.237),(.153,1.306),(.181,1.321),
                   (.197,1.301),(.214,1.209),(.209,1.11),(.176,1.067),(.103,1.08)]
        if s>0:
            outline.reverse()
        prev = []
        for size,depth,c in [(.23,-.071,'eddccd'),(.87,-.037,'f5e8d5'),
                             (1,.00,'ffffff'),(.81,.037,'fff9ef'),(.62,.028,'edc4ad'),
                             (.43,.012,'cb8c7f'),(.11,.001,'8e584a')]:
            row = [self.point(((.153+size*(x-.153))*s,1.17+size*(y-1.17),
                               .531+depth+.19*(y-1.17)*size),c) for x,y in outline]
            if prev:
                self.join(prev,row)
            else:
                self.faces.append(row[::-1])
            prev = row
        self.faces.append(prev)

    def odd(self):
        self.bone('Hips',(0,0,0))
        for j,(x,z,h) in enumerate([(0,-.56,1.1),(-.722,-.139,.794),(.765,-.032,.72),(-.387,.57,.546),(.34,.58,.437)]):
            self.bone('Cap'+str(j),(x,.069,z),'Hips')
            self.lathe((x,0,z),[(0,.19*h,.198*h,IVORY),(.184*h,.291*h,.26*h,IVORY),(.55*h,.176*h,.177*h,'ffc089'),
                                  (.701*h,.18*h,.18*h,'b36c6a')],12,paint='stem')
            start = len(self.points)
            self.lathe((x,0,z),[(.64*h,.146*h,.149*h,'fff9df'),(.6*h,.49*h,.49*h,'ff9bf5'),
                                  (.65*h,.511*h,.511*h,'783598'),(.872*h,.369*h,.369*h,'9b44da'),
                                  (h,.109*h,.109*h,'d077ff')],16,ripple=.016)
            # The cap doubles back under its lip. Give the gills the bottom of the
            # same strip so their glow ends precisely at the rim, clear of the face.
            for row,v in enumerate([0,.27,.38,.76,1]):
                for i in range(16):
                    self.uvs[start+row*16+i] = ('veil',((i+8)%16)/16,v)
            for k in range(10):
                a = 2.4*k
                d = .251 if k%3==0 else .392
                height = .914 if k%3==0 else .797
                self.oval((x+d*h*sin(a),h*height,z+d*h*cos(a)),(.05*h,.029*h,.057*h),'ffdeff',6,3,(-.852,a,0),paint='lamp')
            for s in [-1,1]:
                self.eye((x+.107*s*h,.459*h,z+.167*h),.046*h)
                self.oval((x+.161*s*h,.411*h,z+.154*h),(.037*h,.021*h,.023*h),'f89581',5,3)
                self.oval((x+.118*s*h,.059*h,z+.168*h),(.087*h,.064*h,.106*h),IVORY,6,3,paint='stem')
                self.oval((x+s*.247*h,.313*h,z+.039*h),(.067*h,.112*h,.081*h),IVORY,7,3,(0,0,s*.517),paint='stem')
            self.path([(x+h*.051*k,.394*h+.023*h*abs(k),z+.221*h) for k in [-1,0,1]],.009*h,DARK,4)
