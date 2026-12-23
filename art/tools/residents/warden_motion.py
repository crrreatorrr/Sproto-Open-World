"""Mountain warden animations, in Y-up design coordinates at 24 fps."""
from math import sin, cos, sqrt, tau
from mathutils import Quaternion, Matrix
from forms import vec, blender, bpy

X,Y,Z = vec((1,0,0)),vec((0,1,0)),vec((0,0,1))
I = Quaternion()


def ease(f,lo,hi):
    v = min(1,max(0,(f-lo)/(hi-lo)))
    return v*v*(3-2*v)


def path(f,*keys):
    for (a,p),(b,q) in zip(keys,keys[1:]):
        if f<=b:
            t = ease(f,a,b)
            return p*(1-t)+q*t
    return keys[-1][1]


def turn(pitch=0,yaw=0,roll=0):
    return Quaternion(Y,yaw) @ Quaternion(X,pitch) @ Quaternion(Z,roll)


def limb(a,target,pole,upper,lower):
    # Solve the elbow triangle with a moving pole. Leave the wrist free
    # to follow the weapon even through the last few degrees of extension.
    reach = target-a
    axis = reach.normalized()
    d = max(.01,reach.length)
    l,r = upper.length,lower.length
    along = min(l,(l*l-r*r+d*d)/(2*d))
    bend = (pole-pole.dot(axis)*axis).normalized()
    joint = a+axis*along+bend*sqrt(max(0,l*l-along*along))
    return joint,upper.rotation_difference(joint-a),lower.rotation_difference(target-joint)


# Each hoof plants before the next lifts. The lead legs stay apart while
# the rider aims or drives forward, then return to the original footprints.
STEPS = {
    'npc_alder': {
        'LeftHind': (4,16,56,68,(.126,0,-.568),.284),
        'RightFore': (17,28,42,55,(-.146,0,.782),.453),
    },
    'npc_rowan': {
        'RightHind': (3,14,58,69,(-.147,0,-.582),.249),
        'LeftFore': (15,27,45,57,(.179,0,.517),.342),
    },
}


# During the longer idle, set one hoof a little closer to the body, rest
# there, then replace it. Each rider favours a different diagonal.
IDLE_STEPS = {
    'npc_alder': {
        'RightHind': (36,51,111,126,(-.061,0,.175),.118),
        'LeftFore': (165,180,240,255,(.072,0,.205),.154),
    },
    'npc_rowan': {
        'RightFore': (18,33,81,96,(-.049,0,.19),.141),
        'LeftHind': (138,156,216,234,(.084,0,.207),.127),
    },
}


def carriage(f,alder):
    # Settle onto the diagonally opposite pair before advancing a hoof.
    # Pitch into the spear plant or sit back against the bow's draw.
    if alder:
        load = path(f,(0,0),(11,.39),(20,1),(26,0))
        drive = path(f,(0,0),(20,0),(29,1),(33,.95),(46,0))
        recover = path(f,(0,0),(36,0),(47,1),(57,.2),(68,0))
        sway = path(f,(0,0),(10,-.087),(22,.118),(31,-.055),(49,.089),(62,-.071),(70,0))
        z = -.217*load+.541*drive-.105*recover
        y = -.132*load-.092*drive-.049*recover
        tilt = -.077*load+.084*drive-.039*recover
    else:
        set_back = path(f,(0,0),(9,.42),(19,1),(29,0))
        brace = path(f,(0,0),(20,0),(28,1),(40,.64),(43,.64),(47,.97),(60,.28),(70,0))
        draw = path(f,(0,0),(28,0),(40,1),(43,1),(49,0))
        sway = path(f,(0,0),(9,.084),(20,-.093),(29,.041),(40,.01),(43,.01),
                    (51,-.089),(63,.075),(70,0))
        z = -.149*set_back+.184*brace-.176*draw
        y = -.081*set_back-.098*brace-.048*draw
        tilt = -.058*set_back+.038*brace-.057*draw
    return vec((sway,y,z)),turn(tilt,0,-.46*sway)


# A 1.08 m stride in 24 frames at 24 fps gives a relaxed 1.08 m/s walk.
# Each hind hoof lands a quarter-cycle ahead of the forehoof on its side.
FOOTFALL = {'LeftHind':0,'LeftFore':6,'RightHind':12,'RightFore':18}


class Pose:
    def __init__(self,model,f,clip,scale):
        self.model = model
        self.bind = {k:v[0] for k,v in model.bones.items()}
        self.world = {}
        if clip in ('walk','turnLeft','turnRight'):
            pivot = {'walk':0,'turnLeft':1,'turnRight':-1}[clip]
            self.walk(f,1.08/scale,pivot)
            return
        if clip=='idle':
            self.idle(f)
            return
        t = f*tau/72
        offset,rock = carriage(f,model.alder)
        if model.alder:
            weight = path(f,(0,0),(20,-.34),(29,1),(34,.91),(46,.18),(62,0))
            pitch,yaw,roll = .32*weight,-.61*weight,-.074*weight
        else:
            weight = path(f,(0,0),(12,-.21),(22,.22),(31,.64),(41,1),(46,1.04),(54,.74),(69,0))
            pitch,yaw,roll = .044*weight,-1.03*weight,.046*weight
        self.set('Hips',self.bind['Hips']+offset,rock)
        self.travel = self.withers(offset,rock)
        self.set('Spine',self.bind['Spine']+self.travel+Y*(.009*sin(t)),turn(pitch,yaw,roll))
        head = self.on('Spine',self.bind['Head'])
        if not model.alder:
            # Lean away from the drawing wrist as it passes the cheek.
            head += vec((.119,.047,-.094))*(ease(f,29,39)-ease(f,45,55))
        self.set('Head',head,
                 turn(.036*weight-.033*sin(t+.6)*(1-abs(weight)),.115*sin(t)*(1-abs(weight)),roll*.45))
        if not model.alder:
            # Keep the trailing hair on the free side of the shoulder strap.
            self.set('Pony',self.on('Head',self.bind['Pony']),turn(.053*weight,-.96*weight))
        self.ears()
        self.tail(turn(-.17*weight,.34*sin(t*2)))
        for leg,joint,_,_ in model.leg_blends:
            self.plant(leg,joint,f,STEPS)
        if model.alder:
            self.thrust(f)
        else:
            self.shoot(f)

    def walk(self,f,stride,pivot):
        # Transfer weight across the supporting diagonal. The withers and
        # croup rise in counterpoint while the shoulders steady the weapons.
        t = tau*f/24
        sway = .092*sin(t-.84)
        offset = vec((sway,-.048-.04*cos(2*t-.45),.018*sin(2*t)))
        rock = turn(.029*sin(2*t-.32),-.038*cos(t),-.045*sin(t-.84))
        self.set('Hips',self.bind['Hips']+offset,rock)
        self.travel = self.withers(offset,rock)
        self.set('Spine',self.bind['Spine']+self.travel,turn(.039+.02*sin(2*t),.062*cos(t),-.32*sway))
        self.set('Head',self.on('Spine',self.bind['Head']),turn(.022*sin(2*t-.7),.024*cos(t)+.168*pivot,-.21*sway))
        if not self.model.alder:
            self.set('Pony',self.on('Head',self.bind['Pony']),turn(.061*sin(2*t-1),.058*cos(t-.4)))
        self.ears()
        for i,name in enumerate(('Tail','TailMid','TailTip')):
            parent = self.model.bones[name][1]
            self.set(name,self.on(parent,self.bind[name]),
                     turn(.049+.041*sin(2*t-i*.63),.048*cos(t),(.09+.055*i)*sin(t-i*.53)))
        for leg,joint,_,_ in self.model.leg_blends:
            self.step(leg,joint,(f-FOOTFALL[leg])%24,stride,pivot)
        if self.model.alder:
            self.thrust(0,carry=turn(.143+.028*sin(t),0,-.071))
        else:
            self.shoot(0)

    def step(self,leg,joint,phase,stride,pivot):
        # The planted hoof moves back at exactly ground speed for 14 frames.
        # In the remaining 10, roll off the toe, fold the leg, reach and land.
        rear = leg.endswith('Hind')
        side = 1 if leg.startswith('Left') else -1
        u = max(0,phase-14)/10
        arc = sin(u*tau*.5)**2
        advance = (7-phase)/24 + u**3*(10+u*(6*u-15))
        lift = (.32 if rear else .37)*arc
        pitch = arc*(.26+.45*sin(tau*u))
        if pivot:
            # Counter-rotate each planted hoof through the turn so it
            # stays fixed in the clearing. The hindquarters step across.
            yaw = .81*pivot*advance
            at = vec((side*.46,0,-1.07 if rear else 1.065))
            foot = turn(0,yaw)@at + Y*(.68*lift)
            self.set(leg,foot,turn(.63*pitch,yaw))
        else:
            # Both legs pass through neutral, independent of their idle stagger.
            z = (-1.135 if rear else 1.138)+stride*advance
            foot = vec((self.bind[leg].x+side*.044*arc,lift,z))
            self.set(leg,foot,turn(pitch))
        mid = self.bind[joint]
        base = self.on('Hips',mid)
        offset = foot-self.bind[leg]
        fold = foot.y*(.75 if rear else .97)*(.96+.34*sin(tau*u))
        knee = base.lerp(mid+offset,.5)+Z*(-fold if rear else fold)
        self.set(joint,knee,(mid-self.bind[leg]).rotation_difference(knee-foot))

    def idle(self,f):
        # Breathe through the shift, glance around, and unload the side
        # about to step. Leave the first and last pose ready to attack.
        alder = self.model.alder
        t = tau*f/288
        breath = sin(t*3+(.28 if alder else -.24)*sin(t))
        if alder:
            sway = path(f,(0,0),(39,.092),(72,.046),(117,.097),(147,-.016),
                        (171,-.091),(204,-.052),(246,-.104),(288,0))
            gaze = path(f,(0,0),(36,-.051),(72,.173),(105,.148),(135,.018),
                        (186,-.133),(219,-.155),(261,.035),(288,0))
            swishes = [(69,-.94),(192,.76)]
        else:
            sway = path(f,(0,0),(24,.094),(57,.047),(87,.087),(123,-.028),
                        (144,-.109),(192,-.063),(225,-.12),(267,.019),(288,0))
            gaze = path(f,(0,0),(30,.063),(60,-.166),(96,-.139),(120,.015),
                        (171,.188),(201,.138),(246,-.052),(288,0))
            swishes = [(39,.82),(159,-1.04)]
        # Rock back to free a forefoot and forward to free a hind foot.
        lean = sway if alder else -sway
        offset = vec((sway,.017*breath-.45*abs(sway),.89*lean))
        rock = turn(.27*lean+.006*breath,.09*gaze,-.38*sway)
        self.set('Hips',self.bind['Hips']+offset,rock)
        self.travel = self.withers(offset,rock)
        self.set('Spine',self.bind['Spine']+self.travel+Y*(.013*breath),
                 turn(.017*breath-.12*lean,.29*gaze,-.24*sway))
        self.set('Head',self.on('Spine',self.bind['Head']),
                 turn(-.033*sin(t*3+.6)+.19*lean,gaze,.23*sway))
        if not alder:
            self.set('Pony',self.on('Head',self.bind['Pony']),turn(.026*breath,.59*gaze))
        self.ears(f)
        self.tail(rock,f,swishes)
        for leg,joint,_,_ in self.model.leg_blends:
            self.plant(leg,joint,f,IDLE_STEPS)
        if alder:
            self.thrust(0,planted=True)
        else:
            self.shoot(0)

    def ears(self,f=0):
        # Flick one ear back, overshoot slightly and settle. On a paired
        # flick the second ear responds a few frames after the first.
        if self.model.alder:
            beats = ([(27,.83),(225,1)],[(150,1),(228,.55)])
        else:
            beats = ([(105,.91),(246,.75)],[(12,.77),(108,.56),(195,1)])
        for side,events in zip((1,-1),beats):
            name = 'LeftEar' if side>0 else 'RightEar'
            flick = sum(a*path(f-k,(-3,0),(0,1),(3,-.14),(9,0)) for k,a in events)
            q = turn(-.39*flick,.32*side*flick,-.31*side*flick)
            self.set(name,self.on('Head',self.bind[name]),self.world['Head'][1]@q)

    def tail(self,base,f=0,swishes=()):
        # The wave travels from the dock to the tip, which swings past
        # the centre line before settling. In combat the tail moves as one.
        parent = 'Hips'
        for i,name in enumerate(('Tail','TailMid','TailTip')):
            swing = 0
            for start,strength in swishes:
                u = f-start-3*i
                swing += strength*path(u,(0,0),(9,1),(18,-.56),(27,.19),(39,0))
            roll = swing*(.24+.18*i)
            q = base@turn(.17*roll*roll,-.18*roll,roll)
            self.set(name,self.on(parent,self.bind[name]),q)
            parent = name

    def withers(self,offset,rock):
        # Carry the shoulders and both hands with the base of the torso.
        pivot = self.bind['Spine']-self.bind['Hips']
        return offset+rock@pivot-pivot

    def plant(self,leg,joint,f,steps):
        # The hoof is independent of the barrel. Fold the carpus forward
        # or the hock back as the foot tucks, then roll the toe into place.
        foot = self.bind[leg]
        rear = leg.endswith('Hind')
        lift = tuck = flick = 0
        step = steps[self.model.name].get(leg)
        if step:
            start,plant,leave,end,delta,height = step
            out = ease(f,start,plant)
            back = ease(f,leave,end)
            tuck = sin(tau*.5*out)+.78*sin(tau*.5*back)
            lift = height*tuck
            if steps is IDLE_STEPS:
                tuck *= .35
            # Lead the swing with the joint. The hoof trails the knee,
            # then extends a little ahead of it just before landing.
            flick = sin(tau*out)-.78*sin(tau*back)
            foot = foot+vec(delta)*(out-back)+Y*lift+Z*(.16 if rear else -.24)*flick*tuck
        self.set(leg,foot,turn(.41*tuck+.19*flick*tuck))
        mid = self.bind[joint]
        base = self.on('Hips',mid)
        shift = foot-self.bind[leg]
        bend = (.62 if rear else .78)*lift+.41*max(0,mid.y-base.y)
        knee = mid+(base-mid)*.48+shift*.52+Z*(-bend if rear else bend)
        lower = (mid-self.bind[leg]).rotation_difference(knee-foot)
        self.set(joint,knee,lower)

    def set(self,name,p,q=I,scale=1):
        self.world[name] = (p,q,scale)

    def on(self,name,p):
        base,q,_ = self.world[name]
        return base+q@(p-self.bind[name])

    def arm(self,side,target,opening,hand=I):
        up,fore,wrist = [side+suffix for suffix in ('Arm','Elbow','Hand')]
        a,b,c = [self.bind[k] for k in (up,fore,wrist)]
        shoulder = self.on('Spine',a)
        pole = (b-a).normalized().lerp(opening[0],opening[1])
        elbow,q1,q2 = limb(shoulder,target,pole,b-a,c-b)
        self.set(up,shoulder,q1)
        self.set(fore,elbow,q2)
        self.set(wrist,target,hand)

    def thrust(self,f,planted=False,carry=None):
        # Lift the butt clear, swing it outside the flank, then drive the
        # point forward as the leading hoof meets the ground.
        wind = ease(f,0,17)
        drive = ease(f,22,29)
        withdraw = ease(f,33,47)
        lower = ease(f,47,69)
        ready = wind-lower
        strike = drive-withdraw
        grip = self.bind['Spear']
        point = self.travel+path(f,(0,grip),(8,vec((1.16,4.12,1.74))),(19,vec((1.283,3.64,.94))),
                     (22,vec((1.294,3.6,.865))),(29,vec((.994,3.671,2.608))),
                     (33,vec((.996,3.666,2.595))),(46,vec((1.246,3.72,1.36))),
                     (56,vec((1.22,4.03,1.82))),(69,grip))
        angle = path(f,(0,0),(7,.21),(19,1.36),(24,1.44),(29,1.59),(35,1.581),
                     (46,1.335),(55,.83),(69,0))
        shaft = turn(angle,-.126*ready-.106*strike,-.02*ready)
        # The grip is rigid in hand space, including during recovery.
        if planted:
            # Pivot the resting shaft around its ferrule, keeping the end
            # on the ground while the hand follows the rider.
            shaft = turn(self.travel.z/grip.y,0,-self.travel.x/grip.y)
            point = grip+(shaft@Y-Y)*grip.y
        elif carry is not None:
            shaft = carry
            point += vec((.125,.355,.028))
        self.set('Spear',point,shaft)
        wrist = point+shaft@(self.bind['LeftHand']-grip)
        self.arm('Left',wrist,(vec((-.13,-1,.13)),ready),shaft)
        free = self.on('Spine',self.bind['RightHand'])
        self.arm('Right',free+vec((-.27,.012,-.095))*strike,(vec((-1,-.5,0)),ready))

    def shoot(self,f):
        # The arrow starts in the quiver. Follow its nock over the shoulder,
        # then constrain it to the string until release.
        grip = self.bind['Bow']
        brace = self.bind['String']-grip
        pull = path(f,(0,0),(30,0),(41,1),(43,1),(44,.014),(45,-.09),(47,.036),(50,0))
        depth = .945
        full_draw = vec((-.343,4.158,2.779))
        bow = path(f,(0,grip),(12,vec((.542,3.682,2.096))),(21,vec((.54,3.795,2.192))),
                   (30,vec((-.246,3.962,2.413))),(41,full_draw),
                   (43,full_draw),(45,vec((-.242,4.183,2.805))),
                   (51,vec((-.13,4.23,2.60))),(59,vec((.368,3.87,2.247))),(70,grip))+self.travel
        # Keep the limb tips and string in the forward plane even while
        # the shoulders turn. Only the limbs bend as the draw loads them.
        self.arm('Left',bow,(vec((1,-.12,-.18)),1),turn(0,-.55))
        self.set('Bow',bow)
        for side,sign in [('Upper',1),('Lower',-1)]:
            self.set(side+'Limb',bow,turn(-.216*pull*sign))
        string = bow+brace-Z*(depth*pull)
        self.set('String',string)
        rack = self.on('Spine',self.bind['Arrow'])
        rest = self.world['Spine'][1]
        hand = self.on('Spine',self.bind['RightHand'])
        reach = ease(f,0,11)-ease(f,55,70)
        nock = self.travel+path(f,(0,hand-self.travel),(5,vec((-1.06,3.98,1.36))),
                    (11,rack-self.travel),(15,vec((-1.472,5.056,.464))),
                    (20,vec((-1.124,4.701,1.483))),(25,vec((-.858,4.18,1.962))),
                    (30,string-self.travel))
        axis = self.model.arrow_axis
        direction = path(f,(0,rest@axis),(12,rest@axis),(17,vec((.116,-.66,.74))),
                         (22,vec((.31,-.12,1))),(30,Z)).normalized()
        # Take the shaft just below the feathers, sliding to the nock
        # as it comes round the head. Follow through behind the cheek.
        grasp = ease(f,5,11)-ease(f,15,22)
        fingers = nock + (direction*.365+vec((.126,-.025,.082-.168*ease(f,12,17))))*grasp
        anchor = full_draw+brace-Z*depth
        wrist = fingers if f<=43 else self.travel+path(f,(43,anchor),(46,vec((-.738,4.321,1.427))),
                     (51,vec((-.802,4.162,1.422))),(59,vec((-.83,3.55,1.571))),(70,hand-self.travel))
        pole = path(f,(0,vec((-1,-.3,.4))),(10,vec((-1,.06,.62))),
                    (21,vec((-1,.05,.85))),(32,vec((-1,-.18,.61))),
                    (43,vec((-1,-.22,.365))),(59,vec((-1,-.4,.38))))
        pole = pole.lerp(rest@vec((-.75,-.08,1)),ease(f,22,28)-ease(f,48,55))
        pole = pole.lerp(rest@vec((-1,-.47,.24)),ease(f,31,39)-ease(f,45,51))
        self.arm('Right',wrist,(pole,reach),turn(.2*reach,-.62*reach))
        size = 1
        if f<=11:
            nock = rack
        elif f>43:
            # Accelerate through the returning string, then coast on a
            # ballistic arc. Reset the spare arrow inside the quiver.
            t = min(13,f-43)
            advance = depth*(t*t if t<=1 else 1+2*(t-1))
            # Once free, the arrow no longer follows the horse's movement.
            release = anchor+self.withers(*carriage(43,False))
            nock = release+vec((0,.017*t-.012*t*t,advance))
            direction = vec((0,.017-.024*t,2*depth)).normalized()
            if f>55:
                size = .0001
            if f>56:
                size = max(.0001,ease(f,58,68))
                direction = rest@axis
                nock = rack+direction*(1.42*(1-size))
        self.set('Arrow',nock,axis.rotation_difference(direction),size)


def animate(model,obj,rig):
    # Keep hooves rigid and blend the guard into the joint above the pastern.
    def assign(i,base,bone,t):
        obj.vertex_groups['mixamorig:'+base].add([i],1-t,'REPLACE')
        obj.vertex_groups['mixamorig:'+bone].add([i],t,'REPLACE')
    for name in ('TailMid','TailTip'):
        obj.vertex_groups.new(name='mixamorig:'+name)
    for i in model.groups['Tail']:
        drop = model.bones['Tail'][0].y-model.points[i].y
        assign(i,'Tail','TailMid',ease(drop,.32,1))
        if drop>1:
            assign(i,'TailMid','TailTip',ease(drop,1,1.79))
    for leg,joint,first,last in model.leg_blends:
        obj.vertex_groups.new(name='mixamorig:'+joint)
        for i in range(first,last):
            y = model.points[i].y
            assign(i,leg,joint,ease(y,.26,.94))
            if y>1.28:
                assign(i,joint,'Hips',ease(y,1.28,2.31))
    for side,start in model.cuffs:
        for row,w in enumerate((0,0,0,.06,.32,.48,.9)):
            for j in range(6):
                assign(start+row*6+j,side+'Elbow',side+'Hand',w)
    for part,i,w in getattr(model,'bow_blends',[]):
        assign(i,'Bow',part,w)

    scale = (rig.data.bones['mixamorig:Head'].head_local.z-
             rig.data.bones['mixamorig:Hips'].head_local.z)/(4.29-2.36)
    data = rig.animation_data
    # Replace the generic resident idle with a pose keyed on the same
    # joints as the demonstration, so the hands stay on the weapons.
    for track in list(data.nla_tracks):
        old = track.strips[0].action
        data.nla_tracks.remove(track)
        if not old.users:
            bpy.data.actions.remove(old)
    # Work in absolute design space to keep the hands on the weapons. The
    # inverse bind transforms convert each pose to Blender's local channels.
    basis = Matrix(((1,0,0),(0,0,-1),(0,1,0)))
    bones = {k:rig.pose.bones['mixamorig:'+k] for k in model.bones}
    offsets = {}
    for key,b in bones.items():
        bind = b.bone.matrix_local
        offsets[key] = bind.inverted() @ b.parent.bone.matrix_local if b.parent else bind.inverted()
    for clip,end,step in [('idle',288,3),('walk',24,1),('attack',72,1),
                          ('turnLeft',24,1),('turnRight',24,1)]:
        previous = {}
        for f in range(0,end+1,step):
            pose = Pose(model,f,clip,scale)
            world = {}
            for name,(p,q,s) in pose.world.items():
                tr = (basis @ q.to_matrix() @ basis.transposed()).to_4x4()
                tr.translation = blender(p)*scale
                world[name] = tr
            for name,b in bones.items():
                parent = model.bones[name][1]
                tr = world[name]
                if parent:
                    tr = world[parent].inverted() @ tr
                local = offsets[name] @ tr
                q = local.to_quaternion()
                if name in previous and previous[name].dot(q)<0:
                    q.negate()
                previous[name] = q
                b.rotation_mode = 'QUATERNION'
                b.rotation_quaternion = q
                b.location = local.translation
                b.keyframe_insert('rotation_quaternion',frame=f)
                b.keyframe_insert('location',frame=f)
                if name=='Arrow':
                    b.scale = (pose.world[name][2],)*3
                    b.keyframe_insert('scale',frame=f)
        action = data.action
        action.name = model.name+' '+clip
        data.action = None
        track = data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip,0,action)
        track.mute = True
    data.nla_tracks[0].mute = False
    bpy.context.scene.frame_set(0)
