"""Looping, in-place bird, fish, insect and wetland poses in model space."""
from math import acos, atan2, cos, hypot, pi, sin, tau

# Frame counts at 24 fps. A flight idle is a glide or hover, never a frozen flap.
ACTIONS = {
    'hen': ('walk',17), 'duck': ('walk',20), 'egret': ('walk',32),
    'crow': ('walk',17), 'gull': ('walk',20), 'pigeon': ('walk',15),
    'koi': ('swim',26), 'canal_fish': ('swim',19),
    'salmon': ('swim',17), 'jump_fish': ('swim',16),
    'eagle': ('fly',21), 'bat': ('fly',7), 'bee': ('fly',5),
    'frog': ('hop',21), 'glow_snail': ('crawl',52),
}


def clips(model):
    action,frames = ACTIONS[model.name]
    return {'idle':{'bee':12,'bat':24}.get(model.name,72),action:frames}


def stride(model,name,t,lift_body):
    """Solve the backward knee from ankle and hip, keeping the toes level."""
    side = 'Left' if name.startswith('Left') else 'Right'
    hip,knee,ankle = (model.bones[side+b][0] for b in ('Thigh','Shin','Foot'))
    length = lambda p: hypot(p.y,p.z)
    angle = lambda p: atan2(-p.z,-p.y)
    upper,lower = knee-hip,ankle-knee
    a,b = length(upper),length(lower)
    beat = t if side=='Left' else t+pi
    high = max(0,sin(beat))
    reach = min(.165,(a+b)*.36)
    # Ease off the ground with the heel first and draw the toes up before contact.
    target = ankle-hip
    target.z = -.024-reach*cos(beat)
    target.y += reach*.63*high**2-lift_body
    d = length(target)
    def arc(x,y):
        return acos(max(-1,min(1,(d*d+x*x-y*y)/(2*d*x))))
    thigh = angle(target)+arc(a,b)-angle(upper)
    shin = angle(target)-arc(b,a)-angle(lower)
    if name.endswith('Thigh'):
        return thigh
    if name.endswith('Shin'):
        return shin-thigh
    return -shin+.26*sin(2*beat)*high**2


def bird(model,walking,name,t,s):
    pitch = yaw = roll = dy = 0
    h = model.bones['Hips'][0].y
    # A small knee bend makes room for a full stride without raising the toes.
    lift = -.025*h/.34 + .008*cos(2*t)
    if name=='Hips':
        dy = lift if walking else 0
    elif name=='Neck':
        peck = max(0,sin(t))**6
        pitch = .13*sin(2*t) if walking else (.56 if model.name=='egret' else .86)*peck
        yaw = .043*sin(t)
    elif name=='Head':
        pitch = -.105*sin(2*t-.36) if walking else .36*max(0,sin(t))**6
        yaw = .052*sin(t) if walking else .42*min(0,sin(t))*cos(2*t)
        roll = .067*cos(t) if not walking else .036*sin(t)
    elif name=='Tail':
        pitch = .1*cos(2*t-.29) if walking else .082*sin(2*t)
        yaw = .137*sin(t) if walking else .12*sin(t)*max(0,cos(2*t))
    elif name.endswith('Wing'):
        pitch = .051*sin(2*t+.6)
        yaw = -s*(.05+.045*cos(t*s) if walking else .15*max(0,cos(t-.63*s))**8)
    elif walking:
        pitch = stride(model,name,t,lift)
    return pitch,yaw,roll,0,dy,0


def flight(model,active,name,t,s):
    pitch = yaw = roll = dy = 0
    bee,bat = model.name=='bee',model.name=='bat'
    # Bats flutter while looking around. Bees hover on quick, shallow wingbeats.
    beat = t if active else t*(2 if bee else 3 if bat else 1)
    span = (.79 if bat else .68 if bee else .54) if active else (.48 if bat else .49 if bee else .099)
    if name.endswith(('Wing','Hindwing')):
        phase = beat-(.35 if name.endswith('Hindwing') else 0)
        roll = s*(span*sin(phase)-(.29 if bee else .19 if bat else .245 if active else .064))
        yaw = s*span*.28*cos(phase+.42)
        pitch = span*.26*cos(phase)
    elif name.endswith('Hand'):
        # The wrist folds on the recovery stroke and extends on the power stroke.
        roll = -s*(.51 if bat else .37)*span*cos(beat-.23)
        yaw = s*span*.49*max(0,cos(beat))
        pitch = .36*span*cos(beat-.54)
    elif name=='Hips':
        dy = -span*(.028 if bee else .073)*sin(beat-.36)
        pitch = .089*span*cos(beat)
    elif name=='Head':
        pitch = -.076*span*cos(beat)
        yaw = (.049 if active else .22)*sin(t)
    elif name=='Tail':
        pitch = .11*sin(beat+.45)
        yaw = .06*sin(t)
    elif name.endswith('Talon'):
        pitch = .39+.08*cos(beat)
    elif name.endswith('Ear'):
        roll = s*.132*sin(t+s)
    elif name.endswith('Antenna'):
        yaw = .154*sin(t+.76*s)
        pitch = .085*cos(beat)
    elif name=='Abdomen':
        pitch = -.08+.132*sin(beat-.38)
    elif name.endswith('Legs'):
        pitch = .14+.122*cos(beat+s*.5)
    return pitch,yaw,roll,0,dy,0


def swim(model,active,name,t,s):
    pitch = yaw = roll = 0
    beat = t if active else 2*t
    if name.endswith('Fin'):
        roll = .34*s*sin(beat-.41)
        yaw = -.24*s*cos(beat)
        pitch = -.143*sin(beat+.67)
    elif name=='Hips':
        yaw = (.095 if active else .042)*sin(beat)
        roll = .055*sin(t+.42)
        pitch = .037*cos(t)
    else:
        # The painted rest mesh has a curved lateral line. Cancel its bias
        # before sending a wave of increasing amplitude down the spine.
        phase,amp,straighten = {
            'Spine': (1.75,.172,.39),
            'Peduncle': (2.83,.251,.36),
            'Caudal': (3.86,.365,.295),
        }[name]
        yaw = model.curvature*straighten + amp*(1 if active else .46)*sin(beat-phase)
    return pitch,yaw,roll,0,0,0


def frog(hopping,name,t):
    pitch = dy = 0
    if not hopping:
        if name=='Throat':
            dy = -.019*(1-cos(2*t))*.5
        if name=='Head':
            return -.035*sin(2*t),.162*sin(t),.055*sin(t+.26),0,0,0
    else:
        # Load the spring, launch with extended hocks, reach for the landing.
        phase = (t/tau-.18)/.646
        air = max(0,4*phase*(1-phase))
        push = air*max(0,1.58-2*phase)
        land = air*max(0,2*phase-.65)
        if name=='Hips':
            dy = .311*air
            pitch = -.241*push+.203*land
        elif name=='Head':
            pitch = .14*push-.17*land
        elif name.endswith('Arm'):
            pitch = -.52*land+.235*push
        elif name.endswith('Thigh'):
            pitch = -.548*push
        elif name.endswith('Hock'):
            pitch = 2.64*push+.548*land
        elif name=='Throat':
            dy = -.018*(1-air)
    return pitch,0,0,0,dy,0


def snail(moving,name,t,s):
    pitch = yaw = roll = dy = dz = 0
    if name=='Head':
        yaw = .111*sin(t)
        pitch = .084*cos(t)
        dz = (.067 if moving else .014)*sin(t)
    elif name=='Shell':
        roll = .044*cos(t)
        pitch = -.063*sin(t-.714)
        dy = .009*sin(2*t)
        dz = (.039 if moving else .009)*sin(t-1.4)
    elif name.endswith('Eye'):
        roll = .125*sin(t+s*.941)
        pitch = .123*cos(2*t+s)
    elif name.endswith('Feeler'):
        yaw = .175*cos(t+.643*s)
        pitch = .192*sin(2*t)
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
