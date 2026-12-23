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
            'pelt': (0,0,256,100), 'scarf': (0,100,96,48),
            'iris': (96,100,68,48), 'ear': (164,100,44,48), 'whiskers': (208,100,48,48),
            'fur': (0,148,128,64), 'face': (128,148,128,64),
            'bib': (0,212,208,44),
            'stem': (0,184,208,72), 'veil': (0,0,256,184),
        }
        layer = me.uv_layers.new(name='Double coat' if self.name=='npc_nobu' else 'Veil')
        for face in me.polygons:
            coords = [self.uvs.get(i) for i in face.vertices]
            # Give the shared temple vertices a second UV on the nape.
            if all(coords) and {c[0] for c in coords}=={'face','fur'}:
                coords = [('fur',0 if u>.5 else 1,v) if part=='face' else (part,u,v)
                          for part,u,v in coords]
            if not all(coords):
                coords = [None]*len(coords)
            wraps = coords[0] and max(c[1] for c in coords)-min(c[1] for c in coords)>.5
            for loop,coord in zip(face.loop_indices,coords):
                # The two swatches at bottom right preserve painted details and light lenses.
                x,y = 220,234
                if coord:
                    part,u,v = coord
                    if part=='lamp':
                        x = 244
                    elif len(coords)<=4 and all(c[0]==part for c in coords):
                        l,t,w,h = panels[part]
                        if wraps and part in ('fur','scarf','veil','stem') and u<.5:
                            u += 1
                        x,y = l+3+(w-6)*u,t+3+(h-6)*(1-v)
                layer.data[loop].uv = (x/256,1-y/256)
        if self.name=='npc_nobu':
            self.coat_normals(me)
        self.uvs.clear() # skip the human costume unwrap in Model.finish

    def coat_normals(self,me):
        # Soften the join where the shoulders, throat and tapered locks
        # emerge through the coat. Transfer shading only at bake time.
        me.update()
        shell = [f for f in self.faces if f[0] not in self.overcoat]
        surface = BVHTree.FromPolygons([v.co for v in me.vertices],shell)
        normals = [v.normal.copy() for v in me.vertices]
        for i,amount in self.overcoat.items():
            p,_,face,distance = surface.find_nearest(me.vertices[i].co)
            patch = shell[face]
            n = sum((normals[j] / (.006+(me.vertices[j].co-p).length)
                     for j in patch),vec((0,0,0))).normalized()
            weight = amount*max(0,1-distance/.09)
            if normals[i].dot(n)>-.2:
                normals[i] = normals[i].lerp(n,weight).normalized()
        me.normals_split_custom_set_from_vertices(normals)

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

    def lock(self,root,tip,normal,width,lift,tint='fffdf8'):
        """A tapered lock lying flat against the coat with a raised central ridge."""
        root,tip,n = vec(root),vec(tip),vec(normal).normalized()
        d = tip-root
        side = d.cross(n).normalized()
        n = side.cross(d).normalized()
        # Carry the underlying coat's shading into the root of each lock.
        start = len(self.points)
        # Winding around the growth axis. The first edge is inside the coat.
        last = []
        for u,w,h in [(0,.82,-.86),(.4,1,.04),(.72,.48,.18)]:
            centre = root+u*d+lift*h*n+width*.16*sin(pi*u)*side
            row = []
            for a,b in [(0,-1),(-1,-.11),(-.4,.75),(.28,1),(.96,.04)]:
                p = centre+width*w*a*side+lift*w*b*n
                idx = self.point(p,linear(tint)*(.99+.08*b))
                self.uvs[idx] = ('fur',.5+.205*a,1-u)
                row.append(idx)
            if last:
                self.join(last,row)
            else:
                self.faces.append(row[::-1])
            last = row
        idx = self.point(tip,tint)
        self.uvs[idx] = ('fur',.49,0)
        for j in range(5):
            self.faces.append((last[j-1],last[j],idx))
        for i in range(start,idx+1):
            self.overcoat[i] = .95-.28*((i-start)/15)**2

    def herd(self):
        # Nobu. The tuck behind the ribs and the swept-back hock keep the
        # silhouette athletic beneath the longer white guard hairs.
        white,cream,shade = 'ffffff','fff7ec','e7daca'
        self.bone('Hips',(0,.617,0))
        self.weights = {}
        self.overcoat = {}
        def trunk(p,col,k,j,t):
            p.z -= .053*cos(tau*k/14) + .018*sin(3*t+.83*k)*.28
            return p,col*(.968-.096*cos(t))
        start = len(self.points)
        ribs = [(-.536,.01,.011),(-.518,.087,.103),(-.482,.154,.175),(-.403,.191,.201),
                (-.299,.185,.192),(-.205,.164,.171),(-.116,.166,.178),
                (-.018,.178,.204),(.103,.198,.233),(.208,.207,.26),
                (.317,.209,.261),(.402,.193,.23),(.484,.149,.16),(.539,.063,.085)]
        self.lathe((0,.593,0),[(z,w,d,white) for z,w,d in ribs],16,(pi/2,0,0),style=trunk)
        for i in range(len(self.points)-start):
            k,j = divmod(i,16)
            self.uvs[start+i] = ('pelt',(ribs[k][0]+.536)/1.075,1-abs(j/8-1))

        for s in (-1,1):
            for hind in [True,False]:
                x = .123*s
                z = (-.501 if hind else .333)+s*(-.044 if hind else .048)
                leg = [(0,.065,.092,.034),(.036,.076,.102,.034),
                       (.076,.066,.085,.014),(.13,.05,.057,-.02)]
                if hind:
                    leg += [(.187,.048,.055,-.021),(.258,.056,.071,-.006),(.337,.071,.102,.047),
                            (.432,.102,.142,.132),(.548,.116,.167,.146),(.672,.102,.152,.138),
                            (.756,.038,.074,.147)]
                else:
                    leg += [(.206,.049,.052,-.016),(.295,.056,.071,-.018),(.375,.068,.089,-.018),
                            (.46,.085,.111,-.015),(.551,.098,.134,-.019),(.65,.091,.117,-.017),
                            (.751,.032,.067,-.024)]
                key = ('Left' if s>0 else 'Right')+('Hind' if hind else 'Fore')
                self.bone(key+'Upper',(x,.627,z+(.142 if hind else .001)),'Hips')
                self.bone(key+'Lower',(x,.381,z+(.148 if hind else -.103)),key+'Upper')
                self.bone(key+'Paw',(x,.097,z-.014),key+'Lower')
                start = len(self.points)
                def muscle(p,col,k,j,t):
                    # Three rounded toes are part of the paw. Draw the
                    # two creases back into a smooth arch above the pads.
                    if k < 3:
                        j = min(j,12-j)
                        a = [0,.302,.649,1.267,1.918,2.543,pi][j]
                        w,d = leg[k][1:3]
                        p.x = 1.085*w*sin(a)*(1 if t<=pi else -1)
                        p.z = 1.064*d*cos(a)
                        if j==1:
                            p.z -= [.016,.021,.008][k]
                            p.y -= [0,.002,.006][k]
                            col *= [.4,.5,.78][k]
                        if j==2:
                            p.z += .012
                    p.z += leg[k][3]
                    p.x += s*(.009*sin(k*pi/10)-.038*max(0,k-8))
                    return p,col
                self.lathe((x,0,z),[(y,w*1.085,d*1.064,cream if y<.13 else white) for y,w,d,_ in leg],
                           12,style=muscle,paint='fur')
                for i in range(start,len(self.points)):
                    h = self.points[i].y
                    self.overcoat[i] = min(1,max(0,(h-.338)/.16))
                    upper = max(0,min(1,(h-.299)/.164))
                    paw = max(0,min(1,(.156-h)/.091))
                    body = max(0,min(1,(h-.525)/.185))
                    self.weights[i] = {key+'Upper':upper-body,key+'Lower':1-upper-paw,
                                       key+'Paw':paw,'Hips':body}

        self.bone('Tail',(0,.741,-.391),'Hips')
        self.bone('TailCurl',(-.006,.914,-.467),'Tail')
        self.bone('TailTip',(-.054,.922,-.221),'TailCurl')
        self.plume()

        self.bone('Chest',(0,.615,.251),'Hips')
        start = len(self.points)
        self.path([(0,.595,.262),(0,.703,.357),(0,.808,.415),
                   (0,.896,.469),(0,.988,.504),(0,1.079,.519)],
                  [.192,.214,.226,.229,.216,.136],white,16,paint='fur')
        for i in range(start,len(self.points)):
            if i<start+32:
                self.overcoat[i] = .95
            # Share the base with the ribs and the nape with the head.
            y = self.points[i].y
            body = min(1,max(0,(.725-y)/.16))
            head = min(1,max(0,(y-.89)/.165))
            self.weights[i] = {'Hips':body,'Chest':1-body-head,'Head':head}
        # Feathering runs back and down from the cheeks over the collar.
        for s in (-1,1):
            self.part = 'Chest'
            for j,(z,h) in enumerate([(.412,.893),(.509,.859),(.594,.822)]):
                self.lock((s*(.151+.024*sin(j)),1.011,z+.04),
                          (s*(.231-.008*j),h,z-.123+.012*j), (s,-.3,.26),.084,.027)
            self.part = 'Hips'
            for j in range(2):
                self.lock((.126*s,.708-.073*j,-.359),((.148-.013*j)*s,.536-.069*j,-.536),
                          (.77*s,.1,-.63),.051,.035)
            for j in range(2):
                self.lock((.105*s,.418+.012*j,.205-.102*j),
                          (.077*s,.344+.037*j,.033-.101*j),(.33*s,-1,.1),.047,.022)
        self.part = 'Chest'

        self.bone('Bib',(0,.751,.641),'Chest')
        self.bone('Scarf',(-.241,.851,.285),'Chest')
        self.part = 'Chest'
        self.kerchief()
        self.bone('Head',(0,.981,.498),'Chest')
        self.akita_head()

    def plume(self):
        # A short, forward-leaning spiral. Ease each ring onto the next
        # joint so the crown follows the wag and the tip can trail behind.
        def ramp(u,lo,hi):
            t = min(1,max(0,(u-lo)/(hi-lo)))
            return t*t*(3-2*t)

        last = []
        for k in range(25):
            u = k/24
            # Keep the cross sections radial and under one full turn.
            # The inner edge stays clear even when the joints twist.
            a = -1.25+u*6.005
            inner = .019+.087*(1-ramp(u,0,.25))-.01*ramp(u,.75,1)
            outer = (.218+.044*sin(pi*u)**.7-.046*ramp(u,.52,.76)
                     -.083*ramp(u,.69,.91)-.047*ramp(u,.9,1))
            width = (.076+.065*sin(pi*u)**.8)*(1-.7*ramp(u,.875,1.04))
            root = ramp(u,0,.19)
            curl = ramp(u,.085,.47)
            tip = ramp(u,.52,.91)
            row = []
            for j in range(14):
                theta = j*tau/14
                flow = 5*theta+u*11
                h = cos(theta)
                fray = (.014*sin(flow)+.01*cos(6*theta-8*u))*sin(pi*u)*(.64+.36*h)
                r = inner+(outer-inner)*(.5+.5*h)+fray
                y = .878+r*sin(a)*.91-.038*(1-root)
                z = -.308-r*cos(a)*1.09+.016*sin(a)
                x = -.087*u**3-(width+fray)*sin(theta)
                col = linear('fffdf7')*(.913+.128*h+.047*sin(flow))
                idx = self.point((x,y,z),col)
                angle = (theta+.26*sin(5*u)-.41*sin(theta)*sin(pi*u)+.66*u)%tau
                self.uvs[idx] = ('fur',angle/tau,1-u)
                self.weights[idx] = {'Hips':1-root,'Tail':root*(1-curl),
                                     'TailCurl':curl-tip,'TailTip':tip}
                row.append(idx)
            if last:
                self.join(last,row)
            else:
                self.faces.append(row[::-1])
            last = row
        self.faces.append(last)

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
                    r = .239+.007*sin(k*3.61+.26*side*(i-8))+.017*sin(v*pi)
                    y = .776+.107*v-side*.122*cos(a)
                    if side==1:
                        y -= point*.193*(1-v)+.023*v*point**2
                    z = .377+side*r*cos(a)+.042*v+.073*max(0,-side)*cos(a)
                    idx = self.point((side*r*sin(a),y,z),white)
                    row.append(idx)
                    if side==1:
                        self.uvs[idx] = ('bib',i/16,v)
                        # Gather the lower cloth as the neck bends forward.
                        fold = (1-v)*point**.72
                        self.weights[idx] = {'Chest':1-fold,'Bib':fold}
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
                self.uvs[hem[-1]] = ('bib' if side==1 else 'scarf',i/16,.94)
                if i:
                    self.faces.append((last[i-1],idx,hem[i],hem[i-1]))
        # Wrapped knot and three tapered ends. A raised fold runs down
        # the face of each ribbon as it twists away from the shoulder.
        knot = len(self.points)
        self.oval((-.239,.848,.295),(.06,.059,.067),white,10,6,(.2,.34,-.59),paint='scarf')
        # Keep the two end caps in the same dye as the sides of the knot.
        for i in range(10):
            self.colours[knot+i] = self.colours[knot+50+i] = linear('354888')
        for delta in [(-.066,-.018,-.204),(-.088,-.2,-.221),(-.046,-.257,-.081)]:
            d = vec(delta)
            origin = vec((-.249,.85,.283))
            across = vec((-1,0,0)).cross(d).normalized()
            normal = d.cross(across).normalized()
            last = []
            for k,w in enumerate([.018,.033,.046,.041,.023,.002]):
                u = k/5
                centre = origin+d*u+normal*.018*sin(pi*u)+across*.017*sin(tau*u)
                row = []
                for i in range(8):
                    t = i*tau/8
                    fold = .31*sin(t)+.11*cos(4*t)+(.43*u-.19)*cos(t)
                    p = centre+w*(across*cos(t)+normal*fold)
                    idx = self.point(p,linear(white)*(.88+.19*cos(4*t)))
                    self.uvs[idx] = ('scarf',i/8,1-u)
                    self.weights[idx] = {'Chest':1-u,'Scarf':u}
                    row.append(idx)
                if k:
                    self.join(last,row)
                else:
                    self.faces.append(row[::-1])
                last = row
            self.faces.append(last)

    def akita_head(self):
        fur = 'fffefa'
        # A wide brow, shallow stop and gently flared cheekbones.
        profile = [(-.195,.094,.108,.549),(-.163,.149,.161,.555),(-.123,.201,.186,.54),
                   (-.066,.226,.203,.537),(-.018,.224,.209,.536),(.04,.212,.202,.536),
                   (.086,.196,.19,.536),(.132,.167,.162,.533),(.17,.123,.13,.53),
                   (.195,.071,.082,.528),(.202,.026,.031,.527)]
        start = len(self.points)
        def cranium(p,col,k,j,t):
            p.z += profile[k][3]
            if k==6:
                p.z += .006*max(0,cos(t))**3
            return p,col
        n = 24
        self.lathe((0,1.031,0),[(y,w,d,fur) for y,w,d,z in profile],n,style=cranium)
        for i in range(start,len(self.points)):
            x,y,z = self.points[i]
            j = (i-start)%n
            if n//4<j<3*n//4:
                self.uvs[i] = ('fur',(j-n//4)/(n//2),(y-.836)/.401)
            else:
                self.uvs[i] = ('face',.5+x/.48,min(1,(y-.836)/.391))

        # The soft bib runs continuously below the jaw and over the top hem.
        def bib(p,col,k,j,t):
            # The lower edge dips in front and rolls up into the cheek.
            p.y += (1-cos(t))*.062*max(0,1-k/4)
            p.y += (.011*sin(t*7)+.009*sin(t*11))*max(0,1-k/3)
            p.z += .006*sin(6*t+.78*k)
            return p,col
        start = len(self.points)
        self.lathe((0,0,.497),[(.744,.122,.17,'f4e7d7'),(.776,.166,.201,'fffaf4'),
                   (.828,.201,.224,fur),(.892,.216,.224,fur),(.946,.217,.184,fur),
                   (.992,.189,.153,fur)],24,style=bib,paint='fur')
        for i in range(start,len(self.points)):
            self.overcoat[i] = .88
            # Anchor the ruff at the collar while the chin tilts above it.
            head = min(1,max(0,(self.points[i].y-.766)/.161))
            self.weights[i] = {'Chest':1-head,'Head':head}
        self.bone('Smile',(0,.932,.775),'Head')
        self.part = 'Head'
        self.lid_axes = {}
        self.muzzle()
        for s in [-1,1]:
            self.akita_eye(s)
            # Broken contours on the outward sweep from temple to ruff.
            for j,(x,y,z) in enumerate([(.242,1.044,.459),(.257,.996,.439),(.251,.933,.467),
                                        (.219,.876,.522),(.205,.825,.508)]):
                self.lock((s*(x-.078),y+.106,z+.142),(s*x,y,z),
                          (s,.08,.33),.063+.007*(j%2),.028)
            self.bone(('Left' if s>0 else 'Right')+'Ear',(.145*s,1.141,.542),'Head')
            self.akita_ear(s)
            self.part = 'Head'

    def muzzle(self):
        # Rows from the lower jaw up to the bridge. Twin pads overhang the
        # lip crease and meet in a shallow groove below the nose.
        rows = [(.872,.046,.112,'e3d5ca'),(.89,.096,.145,'fff9ed'),
                (.916,.113,.16,'fffdf7'),(.928,.117,.161,'946c55'),
                (.933,.119,.166,'493334'),(.938,.123,.169,'f7efdf'),
                (.967,.124,.178,'fffefa'),(.996,.114,.181,'fffefa'),
                (1.022,.094,.158,'ffffff'),(1.041,.07,.138,'ffffff'),
                (1.056,.052,.099,'ffffff'),(1.084,.043,.044,'ffffff')]
        last = []
        for k,(y,w,d,tint) in enumerate(rows):
            row = []
            for j in range(-10,11):
                t = j*pi/20
                u = abs(j)/10
                crease = max(0,1-abs(k-4)*.25)
                lift = crease*(.014*max(0,1-3.2*u)**2+.046*u**2)
                lobe = .015*min(1,crease*1.5)*sin(pi*min(1,u*1.52))
                col = tint if k not in (3,4) else blend(tint,'f7e0c7',max(0,(u-.75)*4))
                z = .662+d*cos(t)+lobe
                idx = self.point((w*sin(t),y+lift,z),col)
                # Lift only the corners, tapering into the two whisker pads.
                influence = crease * max(0, 1-((u-.63)/.42)**2)
                if influence:
                    self.weights[idx] = {'Head':1-influence,'Smile':influence}
                self.uvs[idx] = ('whiskers',1-u,max(0,min(1,(k-4)/5))) if k>=5 else ('fur',.3+u*.23,.25+k/13)
                row.append(idx)
                if last and len(row)>1:
                    a = len(row)-1
                    self.faces.append((last[a-1],last[a],idx,row[a-1]))
            last = row
        self.path([(0,1.008,.846),(0,.976,.844),(0,.945,.83)],
                  [.004,.003,.002],'4a3530',5)
        # Soft triangular nose leather, with a lighter ridge and recessed nares.
        self.lathe((0,0,.837),[(.989,.019,.018,'382f32'),(.994,.038,.03,'3d3137'),
                   (1.014,.05,.037,'403438'),(1.035,.052,.037,'4d4146'),
                   (1.05,.046,.031,'64575c'),(1.056,.032,.024,'86797b'),
                   (1.059,.017,.013,'958687')],16)
        for s in (-1,1):
            self.path([(.012*s,1.016,.871),(.02*s,1.025,.869),(.03*s,1.028,.866),
                       (.04*s,1.022,.858),(.044*s,1.019,.851)],
                      [.0015,.007,.008,.005,.001],'1c1619',6)

    def akita_eye(self,s):
        # Rounded dark eyes with a soft, slightly flattened lower lid.
        # Match the corneal highlight orientation on both sides of the head.
        q = vec((s*.09,1.079,.7175))
        mat = Euler((-.15,s*.428,-s*.091)).to_matrix()
        side = 'Left' if s>0 else 'Right'
        for lid,offset in [('Upper',.023),('Lower',-.017)]:
            name = side+lid+'Lid'
            self.bone(name,q+mat@vec((0,offset,0)),'Head')
            self.lid_axes[name] = mat@vec((0,-.034 if offset>0 else .034,0))
        self.part = 'Head'
        start = len(self.points)
        last = []
        n = 18
        for r,depth,tint in [(1.2,-.008,'edcfb9'),(1.035,.001,'c8997d'),
                             (.953,.004,'ffffff'),(.60,.008,'ffffff')]:
            row = []
            for j in range(n):
                t = j*tau/n
                x = cos(t)*r
                y = sin(t)*r*(1-.114*cos(t)**2)*(1 if j<=n//2 else .74)
                p = q+mat@vec((.031*x,.0235*y,depth))
                idx = self.point(p,tint)
                self.uvs[idx] = ('iris',.5+.41*x,.5+.41*y)
                row.append(idx)
            if last:
                self.join(last,row)
            last = row
        center = self.point(q+mat@vec((0,0,.009)),'ffffff')
        self.uvs[center] = ('iris',.5,.5)
        for j in range(n):
            self.faces.append((last[j-1],last[j],center))

        # Meet on a shallow arch. Keep a fine curved lash at full closure.
        # Corners stay anchored and the cornea follows the local lid plane.
        for i in range(start,len(self.points)):
            x,y,_ = mat.transposed()@(self.points[i]-q)
            seam = .0015-.006*(x/.031)**2
            displacement = y-seam
            lid = side+('Upper' if displacement>0 else 'Lower')+'Lid'
            weight = min(1,.901*abs(displacement)/.034)
            self.weights[i] = {'Head':1-weight,lid:weight}

    def akita_ear(self,s):
        # Broad shell with a rounded tip, soft pale rim and painted velvet.
        outline = [(.045,1.13),(.073,1.202),(.122,1.274),(.148,1.304),(.165,1.31),
                   (.18,1.298),(.204,1.23),(.216,1.156),(.196,1.094),(.108,1.08)]
        if s>0:
            outline.reverse()
        prev = []
        for size,depth,c in [(.27,-.087,'eddccd'),(.89,-.051,'fff9ec'),
                             (1,.0,'ffffff'),(.87,.041,'ffffff'),(.74,.049,'fffbf8'),
                             (.61,.044,'fff9f5'),(.37,.029,'fff5ef'),(.09,.026,'fff5ef')]:
            row = []
            for x,y in outline:
                px,py = .144+size*(x-.144),1.167+size*(y-1.167)
                idx = self.point((s*px,py,.536+depth+.25*(py-1.17)+.22*(.146-px)),c)
                if depth>0 and size<.85:
                    self.uvs[idx] = ('ear',.5+(px-.144)/.163,(py-1.08)/.205)
                else:
                    self.uvs[idx] = ('fur',(px-.04)/.18,(py-1.075)/.24)
                row.append(idx)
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
