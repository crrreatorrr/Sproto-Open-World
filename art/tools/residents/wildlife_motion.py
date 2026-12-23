"""Looping, in-place bird, fish, insect and wetland poses in model space."""
from math import acos, atan2, cos, hypot, pi, sin, tau

# Frame counts at 24 fps. A flight idle is a glide or hover, never a frozen flap.
ACTIONS = {
    'hen': ('walk',17), 'duck': ('walk',21), 'egret': ('walk',38),
    'crow': ('walk',20), 'gull': ('walk',21), 'pigeon': ('walk',15),
    'koi': ('swim',64), 'canal_fish': ('swim',44),
    'salmon': ('swim',48), 'jump_fish': ('swim',44),
    'eagle': ('fly',62), 'bat': ('fly',15), 'bee': ('fly',12),
    'frog': ('hop',24), 'glow_snail': ('crawl',84),
}


sample_limit = 64


def clips(model):
    action,frames = ACTIONS[model.name]
    return {'idle':{'hen':116,'duck':132,'egret':162,'crow':147,'gull':128,
                    'frog':112,'glow_snail':139,'koi':132,'canal_fish':93,
                    'jump_fish':111,'salmon':124,'pigeon':106,'eagle':153,'bat':39,'bee':31}.get(model.name,72),action:frames}


# Half-stride, planted fraction, foot clearance, weight shift, body roll,
# head thrust, bill dip and ankle extension. Distances in the source mesh.
GAITS = {
    'hen':    (.092,.59,.066,.029,.053,.13,1.054,.23),
    'duck':   (.074,.63,.039,.046,.152,.047,.532,.12),
    'egret':  (.192,.65,.149,.023,.031,.055,1.030,.49),
    'pigeon': (.084,.57,.048,.026,.047,.174,.960,.21),
    'gull':   (.095,.61,.051,.031,.074,.065,.471,.16),
    'crow':   (.089,.59,.066,.028,.045,.128,.677,.27),
}


def pulse(t,centre,width):
    """Compact raised cosine. Holds still on either side of an action."""
    q = abs((t/tau-centre+.5)%1-.5)/width
    return .5+.5*cos(pi*q) if q<1 else 0


def stride(model,name,t,body,walking):
    # Solve a fixed world-space ankle target. Rotate the leg's plane toward
    # the planted foot so the chest can lean over it without dragging it.
    from mathutils import Euler, Vector
    side = 'Left' if name.startswith('Left') else 'Right'
    hip,knee,ankle = (model.bones[side+b][0] for b in ('Thigh','Shin','Foot'))
    origin = model.bones['Hips'][0]
    root = Euler(body[:3]).to_matrix()
    socket = origin+Vector(body[3:])+root@(hip-origin)
    target = ankle.copy()
    toe = 0
    if walking:
        reach,stance,clearance,_,_,_,_,extension = GAITS[model.name]
        phase = (t/tau+stance/2+(0 if side=='Left' else .5))%1
        # Constant velocity through stance, matching the same derivative
        # on lift-off and contact with a cubic return through the air.
        swing = max(0,(phase-stance)/(1-stance))
        arc = sin(pi*swing)**2
        target.z = hip.z-.014+reach*(1+2*(swing*swing*(3-2*swing)-phase)/stance)
        target.y += clearance*arc*(1+.18*cos(pi*swing))
        target.x += (.012 if side=='Left' else -.012)*arc
        toe = extension*arc*(.38+sin(tau*swing))
    d = target-socket
    length = hypot(d.x,d.y)
    spread = ankle.x-hip.x
    tilt = atan2(d.x,-d.y)-atan2(spread,(length*length-spread*spread)**.5)
    planar = Euler((0,0,-tilt)).to_matrix()@d
    top,lower = knee-hip,ankle-knee
    a,b = hypot(top.y,top.z),hypot(lower.y,lower.z)
    distance = hypot(planar.y,planar.z)
    def arc_angle(x,y):
        return acos(max(-1,min(1,(distance*distance+x*x-y*y)/(2*distance*x))))
    def angle(p):
        return atan2(-p.z,-p.y)
    thigh = angle(planar)+arc_angle(a,b)-angle(top)
    shin = angle(planar)-arc_angle(b,a)-angle(lower)
    if name.endswith('Shin'):
        return shin-thigh,0,0,0,0,0
    if name.endswith('Thigh'):
        rotation = root.transposed() @ Euler((thigh,0,tilt)).to_matrix()
    else:
        rotation = Euler((shin,0,tilt)).to_matrix().transposed() @ Euler((toe,0,0)).to_matrix()
    return (*rotation.to_euler(),0,0,0)


def bird(model,walking,name,t,s):
    species = model.name
    _,_,_,sway,lean,thrust,depth,_ = GAITS[species]
    tall,duck = species=='egret',species=='duck'
    pitch = yaw = roll = dx = dy = dz = 0
    if walking:
        # Each step crests at single support. The neck reaches before
        # contact, then holds the gaze level as the breast catches up.
        weight = cos(t-.05)
        drop = (.046 if tall else .023)-(.012 if tall else .009)*cos(2*t-.27)
        body = (.04-.026*cos(2*t+.13),-.028*sin(t),-lean*weight,sway*weight,-drop,0)
        advance = sin(2*t-.44)+.26*sin(4*t-.88)
        if name=='Neck':
            pitch = thrust*advance
            dz = thrust*.107*advance
        elif name=='Head':
            pitch = -thrust*advance+.029*cos(2*t-.24)
            roll = lean*.86*weight
            yaw = .021*sin(t)
        elif name=='Tail':
            pitch = .045*sin(2*t-.58)
            yaw = (.17 if duck else .074)*cos(t-.32)
        elif name.endswith('Wing'):
            pitch = .027*sin(2*t-.6)
            yaw = -s*.035*(1+.54*sin(t+s*.82))
    else:
        # A bout of foraging breaks into a longer pause. Egrets follow
        # prey with the bill while crows cock the head before probing.
        peck = pulse(t,.26,.054 if species in ('hen','pigeon') else .083)
        if species in ('hen','pigeon','duck'):
            peck += .95*pulse(t,.39 if duck else .367,.064 if duck else .051)
        if tall:
            peck = .54*pulse(t,.29,.19)+.58*pulse(t,.33,.045)
        look = .42*pulse(t,.65,.083)+.27*pulse(t,.728,.115)-.3*pulse(t,.924,.072)
        weight = .72*sin(t+.46)+.19*sin(2*t)
        breath = .5-.5*cos(3*t+.34*sin(t))
        body = (.175*peck+.012*breath,0,-lean*.27*weight,
                .015*weight,-.028*peck-.004*breath,0)
        if name=='Neck':
            pitch = depth*peck-.052*pulse(t,.575,.09)
            yaw = .21*look
            dy = .008*breath
        elif name=='Head':
            pitch = .21*peck-.076*pulse(t,.59,.067)+.058*pulse(t,.745,.052)
            yaw = look
            roll = (-.46 if species=='crow' else -.29)*look
        elif name=='Tail':
            shake = pulse(t,.813,.094)
            pitch = -.07*peck+.11*shake
            yaw = (.21 if duck else .128)*shake*sin(15*t)+.035*sin(2*t)
        elif name.endswith('Wing'):
            ruffle = pulse(t,.782+.022*s,.062)
            pitch = .025*breath+.076*ruffle
            yaw = -s*(.015+.148*ruffle)
    if name=='Hips':
        return body
    if name.endswith(('Thigh','Shin','Foot')):
        return stride(model,name,t,body,walking)
    return pitch,yaw,roll,dx,dy,dz


def flight(model,active,name,t,s):
    pitch = yaw = roll = dy = 0
    bee,bat = model.name=='bee',model.name=='bat'
    if not bee and not bat:
        # Two powerful strokes with a soft handoff to a banked glide.
        # The wrist trails the arm and the primaries fold on the way up.
        bank = .105*sin(t-.4)+.045*sin(2*t) if active else .145*sin(t)
        beat = 4*t-.84
        envelope = pulse(t,.314,.356) if active else 0
        span = .73*min(1,1.58*envelope)
        velocity = cos(beat)
        stroke = sin(beat+.21*velocity)
        recovery = max(0,velocity)
        if name.endswith('Wing'):
            roll = s*(-.289+span*stroke+.049*sin(2*t))-.38*bank
            yaw = s*(.046+span*(.213*velocity+.131*recovery))
            pitch = -.135*span*velocity
        elif name.endswith('Hand'):
            roll = -s*(.102+span*(.414*velocity+.25*recovery))
            yaw = s*(.11+.63*span*recovery)
            pitch = -.22*span*cos(beat-.53)
        elif name=='Hips':
            dy = -.077*span*sin(beat-.49)+.021*sin(t)
            pitch = -.043+.073*span*velocity
            roll = bank
        elif name=='Head':
            pitch = .041-.069*span*cos(beat-.26)+(.116 if active else .213)*pulse(t,.76,.247)
            yaw = (.137 if active else .263)*sin(t+.65)
            roll = -.85*bank
        elif name=='Tail':
            pitch = .06+.148*span*sin(beat-.68)
            yaw = -.63*bank
        elif name.endswith('Talon'):
            pitch = .923+.067*span*cos(beat-.31)
        return pitch,yaw,roll,0,dy,0

    # A bee's paired wings sweep back and forth together. Bats curl the
    # outer membrane in strongly while recovering from the downstroke.
    cycles = (3 if active else 7) if bee else (2 if active else 5)
    beat = cycles*t+.24*sin(t)
    span = (.64 if active else .56) if bee else (.836 if active else .693)
    span *= .91+.09*cos(t+.64*s)
    phase = beat-(.18 if name.endswith('Hindwing') else 0)
    up = max(0,cos(phase))
    if name.endswith(('Wing','Hindwing')):
        roll = s*(span*sin(phase+.151*cos(phase))-(.307 if bee else .23))
        yaw = s*span*(.45 if bee else .277)*cos(phase+.39)
        pitch = -span*(.47 if bee else .18)*cos(phase)
    elif name.endswith('Hand'):
        roll = -s*span*(.48*cos(beat-.21)+.33*up)
        yaw = s*span*(.76*up+.12)
        pitch = -.297*span*cos(beat-.56)
    elif name=='Hips':
        dy = -span*(.012 if bee else .064)*sin(beat-.41)
        pitch = (.17 if active and bee else -.06)+.05*span*cos(beat)
        roll = .066*sin(t)
    elif name=='Head':
        pitch = -.061*span*cos(beat-.33)
        yaw = (.07 if active else .221)*sin(t)
    elif name.endswith('Ear'):
        roll = s*.21*pulse(t,.61+.077*s,.112)
    elif name.endswith('Antenna'):
        yaw = .154*sin(t+.76*s)
        pitch = .112*cos(2*t+s)
    elif name=='Abdomen':
        pitch = -.22+.074*sin(beat-.61)+.108*sin(t)
    elif name.endswith('Legs'):
        pitch = (.23 if active else -.124)+.088*cos(t+s*.5)
    return pitch,yaw,roll,0,dy,0


# Strokes per loop, characteristic surge, backbone flex and fin spread.
# The long-finned koi sculls gently between beats. The smaller canal fish
# gets up to speed in short bursts. The salmon drives from its tail.
SWIM = {
    'koi':        (3, .48, .126, .32, .51, .31),
    'canal_fish': (4, .69, .152, .38, .64, .23),
    'jump_fish':  (4, .44, .112, .32, .59, .21),
    'salmon':     (4, .24, .092, .29, .62, .17),
}


def swim(model,active,name,t,s):
    count,surge,back,tail,tip,fan = SWIM[model.name]
    # Vary both amplitude and cadence through a stroke sequence. Reducing
    # thrust during the coast lets the last wave travel out through the tail.
    power = (1+cos(t))*.5
    if active:
        beat = count*t+surge*sin(t)
        effort = 1-surge*(1-power)
    else:
        beat = 3*t+.49*sin(t)
        effort = .12+.27*power**2
    pitch = yaw = roll = dy = 0
    if name.endswith('Fin'):
        # Scull down and back on the power stroke, fold on recovery.
        stroke = (2 if active else 4)*t+.31*s+.34*sin(t)
        spread = fan*(1.27-.55*effort)
        roll = s*(.072+spread*sin(stroke-.34))
        yaw = -s*spread*(.31+.83*cos(stroke))
        pitch = spread*(.64*cos(stroke+.37)-.28*sin(2*stroke))
    elif name=='Hips':
        yaw = .037*effort*sin(beat)+.046*sin(t)
        roll = -.058*sin(t-.45)+.024*effort*sin(beat-.71)
        pitch = -.035*cos(t+.46)-.017*effort*sin(beat)
        dy = .009*sin(t-.4)
    else:
        # Absolute heading targets (radians) at increasing distances down
        # the spine. Subtract the parent heading for a local rotation.
        # Neutralize the curved bind pose along the same three spans.
        base = model.curvature
        spine = atan2(.394*base,1)+back*effort*sin(beat-1.52)
        narrow = atan2(.761*base,1)+tail*effort*sin(beat-2.56)
        reach = 1.26 if model.name=='koi' else 1.18
        caudal = atan2(reach*base,1)+tip*effort*sin(beat-3.61)
        yaw = {'Spine':spine,'Peduncle':narrow-spine,'Caudal':caudal-narrow}[name]
    return pitch,yaw,roll,0,dy,0


# Frog key poses at 24 fps. Frame, height, torso pitch, thigh, hock,
# foreleg and head. The toe initially points *forward* from the heel,
# so start opening the thigh before letting the hock swing down.
LEAP = [
    ( 0, 0,     0,     0,     0,     .014,  0),
    ( 2,-.002,  .015, -.010, -.009, -.017,  .057),
    ( 3,-.004,  .030, -.014, -.020, -.054,  .088),
    ( 4, .046, -.112, -.083,  .276,  .110,  .004),
    ( 5, .109, -.272, -.244,  .710,  .323,  .050),
    ( 6, .200, -.408, -.421, 1.326,  .512,  .138),
    ( 8, .351, -.329, -.530, 2.274,  .284,  .198),
    (10, .423, -.175, -.510, 3.047, -.041,  .105),
    (12, .412, -.027, -.445, 2.550, -.279,  .010),
    (14, .332,  .128, -.258, 1.190, -.165, -.076),
    (16, .182,  .297,  .006,  .232,  .307, -.162),
    (17, .099,  .251,  .064,  .016,  .095, -.116),
    (18, .027,  .073,  .088, -.035,  .012,  .072),
    (19,-.003,  .013,  .004, -.025, -.025,  .153),
    (20,-.004, -.005,  .003, -.013,  .001,  .091),
    (22, .002, -.012, -.003,  .014,  .044, -.042),
    (24, 0,     0,     0,     0,     .014,  0),
]


def leap(frame):
    # Cubic interpolation with shared tangents and a periodic seam.
    for i,b in enumerate(LEAP[1:]):
        if frame <= b[0]:
            a = LEAP[i]
            p = LEAP[i-1] if i else LEAP[-2]
            q = LEAP[i+2] if i+2<len(LEAP) else LEAP[1]
            d = b[0]-a[0]
            u = (frame-a[0])/d
            m = d*u*(1-u)**2/((b[0]-p[0])%24)
            n = -d*u*u*(1-u)/((q[0]-a[0])%24)
            return [a[j]+u*u*(3-2*u)*(b[j]-a[j])+m*(b[j]-p[j])+n*(q[j]-a[j])
                    for j in range(1,len(a))]


def frog(hopping,name,t):
    pitch = yaw = roll = dy = dz = 0
    if not hopping:
        breath = (.5-.5*cos(4*t+.4*sin(t)))**2
        if name=='Throat':
            dy = -.007*breath
            dz = .017*breath
        elif name=='Head':
            yaw = .209*max(0,sin(t))**3-.135*max(0,-sin(t+.67))**5
            pitch = -.022*breath+.048*sin(t-.19)
            roll = -.35*yaw
        elif name.endswith('Arm'):
            pitch = .014
    else:
        height,body,thigh,hock,arm,head = leap(24*t/tau)
        if name=='Hips':
            pitch,dy = body,height
        elif name=='Head':
            pitch = head
        elif name.endswith('Arm'):
            pitch = arm
        elif name.endswith('Thigh'):
            pitch = thigh
        elif name.endswith('Hock'):
            pitch = hock
    return pitch,yaw,roll,0,dy,dz


def snail(moving,name,t,s):
    # The foot stays in contact. Two ripples advance the head, then
    # carry the shell forward with a delay. The stalks probe separately.
    wave = 2*t+.22*sin(t)
    probe = max(0,cos(t+.86*s))**5
    pitch = yaw = roll = dy = dz = 0
    if name=='Head':
        yaw = (.093 if moving else .194)*sin(t)
        pitch = -.047*cos(wave)-.058*max(0,sin(t-.62))
        dz = (.046 if moving else .012)*sin(wave)
        dy = .008*cos(wave-.41)
    elif name=='Shell':
        roll = -.026*sin(t-.32)
        pitch = -.042*cos(wave-1.41)
        dy = .004*sin(wave-.76)
        dz = (.021 if moving else .005)*sin(wave-1.32)
    elif name.endswith('Eye'):
        roll = -s*(.07*sin(t+.45*s)+.185*probe)
        pitch = .09*cos(wave+.35*s)+.18*probe
        dy = -.024*probe
    elif name.endswith('Feeler'):
        yaw = s*(.119*sin(wave+.71*s)+.30*probe)
        pitch = .145*sin(wave+.61*s)+.126*probe
    return pitch,yaw,roll,0,dy,dz


def pose(model,clip,name,t):
    s = 1 if name.startswith('Left') else -1
    active = clip!='idle'
    action = ACTIONS[model.name][0]
    if action=='walk':
        return bird(model,active,name,t,s)
    if action=='fly':
        return flight(model,active,name,t,s)
    if action=='swim':
        return swim(model,active,name,t,s)
    if action=='hop':
        return frog(active,name,t)
    return snail(active,name,t,s)
