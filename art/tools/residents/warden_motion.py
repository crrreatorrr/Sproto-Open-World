"""Orchard warden demonstrations, in Y-up design coordinates at 24 fps."""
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


class Pose:
    def __init__(self,model,f,attack):
        self.model = model
        self.bind = {k:v[0] for k,v in model.bones.items()}
        self.world = {}
        t = f*tau/72
        weight = 0
        pitch,yaw,roll = .022*sin(t),.034*sin(t),0
        offset = vec((0,0,0))
        if attack and model.alder:
            weight = path(f,(0,0),(20,-.34),(29,1),(34,.91),(46,.18),(62,0))
            offset = vec((.064*weight,-.126*abs(weight),.38*weight))
            pitch = .32*weight
            yaw = -.61*weight
            roll = -.074*weight
        elif attack:
            weight = path(f,(0,0),(12,-.21),(22,.22),(31,.64),(41,1),(46,1.04),(54,.74),(69,0))
            pitch,yaw,roll = .044*weight,-1.03*weight,.046*weight
        self.set('Hips',self.bind['Hips']+offset)
        self.set('Spine',self.bind['Spine']+offset+Y*(.009*sin(t)),turn(pitch,yaw,roll))
        self.set('Head',self.on('Spine',self.bind['Head']),
                 turn(.036*weight-.033*sin(t+.6)*(1-abs(weight)),.115*sin(t)*(1-abs(weight)),roll*.45))
        self.set('Tail',self.bind['Tail']+offset,turn(-.17*weight,.34*sin(t*2)))
        for k in ('LeftFore','RightFore','LeftHind','RightHind'):
            shift = vec((0,0,0))
            if k=='RightFore' and attack and model.alder:
                lift = path(f,(0,0),(17,0),(24,.32),(28,0),(42,0),(49,.24),(57,0))
                step = ease(f,19,28)-ease(f,42,56)
                shift = Y*lift+Z*(.596*step)
            self.set(k,self.bind[k]+shift)
        if model.alder:
            self.thrust(f if attack else 0)
        else:
            self.shoot(f if attack else 0)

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

    def thrust(self,f):
        # Lift clear of the ground before reversing the grip. Set the rear
        # end outside the flank, then drive the point with the lead hoof.
        wind = ease(f,0,17)
        drive = ease(f,22,29)
        withdraw = ease(f,33,47)
        lower = ease(f,47,69)
        ready = wind-lower
        strike = drive-withdraw
        grip = self.bind['Spear']
        point = path(f,(0,grip),(8,vec((1.16,4.12,1.74))),(19,vec((1.13,3.64,.94))),
                     (22,vec((1.11,3.6,.865))),(29,vec((.595,3.59,3.09))),
                     (33,vec((.61,3.58,3.04))),(46,vec((1.12,3.72,1.24))),
                     (56,vec((1.18,4.03,1.72))),(69,grip))
        angle = path(f,(0,0),(7,.21),(19,1.36),(24,1.44),(29,1.59),(35,1.581),
                     (46,1.335),(55,.83),(69,0))
        shaft = turn(angle,-.096*ready-.078*strike,-.13*ready+.13*strike)
        self.set('Spear',point+shaft@Y*(1.54*ready),shaft)
        self.arm('Left',point,(vec((1,-.36,-.2)),ready),shaft)
        free = self.on('Spine',self.bind['RightHand'])
        self.arm('Right',free+vec((-.27,.012,-.095))*strike,(vec((-1,-.5,0)),ready))

    def shoot(self,f):
        # The arrow starts in the quiver. Follow its nock over the shoulder,
        # then constrain it to the string until release.
        grip = self.bind['Bow']
        brace = self.bind['String']-grip
        aim = ease(f,12,30)-ease(f,53,69)
        pull = path(f,(0,0),(30,0),(41,1),(43,1),(44,.014),(45,-.09),(47,.036),(50,0))
        lift = ease(f,29,40)-ease(f,49,62)
        bow = path(f,(0,grip),(12,vec((1,3.615,1.79))),(21,vec((.65,3.72,2.04))),
                   (30,vec((.038,3.969,2.372))),(41,vec((-.18,4.242,2.66))),
                   (43,vec((-.18,4.242,2.66))),(46,vec((-.14,4.335,2.683))),
                   (51,vec((-.095,4.24,2.6))),(59,vec((.52,3.866,2.16))),(70,grip))
        orient = turn(.05*lift,1.905*aim,.083*aim)
        # Align the bow's original string axis to vertical at full draw.
        orient = (orient@self.string_axis()).rotation_difference(Y).slerp(I,1-aim)@orient
        self.arm('Left',bow,(vec((.68,-1,-.48)),aim),turn(0,-.55*aim))
        self.set('Bow',bow,orient)
        for side,sign in [('Upper',1),('Lower',-1)]:
            self.set(side+'Limb',bow,turn(-.158*pull*sign)@orient)
        string = bow+orient@brace-Z*(.647*pull)
        string += (.095*Y-.065*X)*aim
        self.set('String',string)
        rack = self.on('Spine',self.bind['Arrow'])
        rest = self.world['Spine'][1]
        hand = self.on('Spine',self.bind['RightHand'])
        reach = ease(f,0,11)-ease(f,55,70)
        nock = path(f,(0,hand),(5,vec((-1.06,3.98,1.36))),(11,rack),
                    (15,vec((-1.086,4.97,.383))),(20,vec((-1.124,4.701,1.483))),
                    (25,vec((-.858,4.18,1.962))),(30,string))
        if f>=30:
            nock = string
        axis = self.model.arrow_axis
        direction = path(f,(0,rest@axis),(12,rest@axis),(17,vec((.3,-.66,.74))),
                         (22,vec((.31,-.12,1))),(30,Z)).normalized()
        # Take the shaft just below the feathers, sliding to the nock
        # as it comes round the head. Follow through behind the cheek.
        fingers = nock + direction*(.365*(ease(f,5,11)-ease(f,15,22)))
        anchor = vec((-.245,4.337,2.66))+self.aim_brace()-Z*.647
        wrist = fingers if f<=43 else path(f,(43,anchor),(46,vec((-.431,4.291,1.436))),
                     (51,vec((-.625,4.175,1.292))),(59,vec((-.83,3.55,1.571))),(70,hand))
        self.arm('Right',wrist,(vec((-1,.31,-.74)),reach),turn(.2*reach,-.62*reach))
        size = 1
        if f<=11:
            nock = rack
        elif f>43:
            # Accelerate through the returning string, then coast on a
            # ballistic arc. Reset the spare arrow inside the quiver.
            t = min(13,f-43)
            advance = .64*t*t if t<=1 else .64+1.28*(t-1)
            nock = anchor+vec((0,.017*t-.012*t*t,advance))
            direction = vec((0,.017-.024*t,1.28)).normalized()
            if f>55:
                size = .0001
            if f>56:
                size = max(.0001,ease(f,58,68))
                direction = rest@axis
                nock = rack+direction*(1.42*(1-size))
        self.set('Arrow',nock,axis.rotation_difference(direction),size)

    def string_axis(self):
        a,b = self.model.string
        return (b-a).normalized()

    def aim_brace(self):
        q = turn(.05,1.905,.083)
        return (q@self.string_axis()).rotation_difference(Y)@q@(self.bind['String']-self.bind['Bow'])


def animate(model,obj,rig):
    # Blend the pasterns into the weight shift, leaving planted toes fixed.
    def assign(i,base,bone,t):
        obj.vertex_groups['mixamorig:'+base].add([i],1-t,'REPLACE')
        obj.vertex_groups['mixamorig:'+bone].add([i],t,'REPLACE')
    for leg,first,last in model.leg_blends:
        for i in range(first,last):
            assign(i,'Hips',leg,1-ease(model.points[i].y,.25,2.32))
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
    for clip in ['idle','attack']:
        previous = {}
        for f in range(0,73,1 if clip=='attack' else 3):
            pose = Pose(model,f,clip=='attack')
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
