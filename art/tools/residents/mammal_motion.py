"""Local poses for the grazing herds and small mammals. Game axes, radians, 24 fps."""
from math import acos, atan2, cos, hypot, pi, sin, tau

# Duration, stride half-span and clearance in the model's design coordinates.
WALK = {'cow': (31,.134,.065), 'deer': (24,.165,.095), 'goat': (23,.126,.085),
        'lost_lamb': (19,.114,.074), 'sheep': (26,.118,.065),
        'cat': (20,.099,.061), 'otter': (18,.079,.046)}
# Duration and jump height. The squirrel keeps its paws on its acorn.
HOP = {'rabbit': (16,.157), 'snow_hare': (18,.205), 'squirrel': (15,.125), 'marmot': (18,.081)}


def clips(model):
    species = model.name
    if species in HOP:
        return {'idle': 78, 'hop': HOP[species][0]}
    return {'idle': 108 if species=='cow' else 96, 'walk': WALK[species][0]}


def bend(distance,a,b):
    return acos(max(-1,min(1,(a*a+distance*distance-b*b)/(2*a*distance))))


def step(model,name,t,body_y):
    """Solve each two-link limb in its own sagittal plane.

    Keep the sole flat and travel backwards at constant speed on the ground.
    The back and front limbs bend in opposite directions. Carry the small
    reach correction at the buried upper pivot instead of stretching a foot.
    """
    joint = next(k for k in ('Thigh','Shin','Paw') if name.endswith(k))
    leg = name[:-len(joint)]
    hip,knee,toe = (model.bones[leg+k][0] for k in ('Thigh','Shin','Paw'))
    hind = 'Hind' in leg
    _,stride,clearance = WALK[model.name]
    # Four contacts, a little nearer the diagonal for the trotting otter.
    lag = .38 if model.name=='otter' else .26
    phase = (t/tau + (.5 if leg.startswith('Left') else 0) + (0 if hind else lag))%1
    swing = max(0,(phase-.59)/.41)
    lift = sin(pi*swing)**2
    advance = (1-phase*2/.59) if not swing else -cos(pi*swing)
    target = stride*advance
    down = hip.y + body_y - toe.y - clearance*lift

    a,b = hypot(hip.y-knee.y,knee.z-hip.z),hypot(knee.y-toe.y,toe.z-knee.z)
    reach = min(a+b-.0004,hypot(down,target))
    level = (reach**2-target**2)**.5
    line = atan2(target,level)
    sign = -1 if hind else 1
    upper = atan2(knee.z-hip.z,hip.y-knee.y)-line-sign*bend(reach,a,b)
    lower = atan2(toe.z-knee.z,knee.y-toe.y)-line+sign*bend(reach,b,a)
    if joint=='Thigh':
        return upper,0,0,0,level-down,0
    if joint=='Shin':
        return lower-upper,0,0,0,0,0
    return .18*lift*sin(tau*swing)-lower,0,0,0,0,0


def pose(model,clip,name,t):
    species = model.name
    side = 1 if name.startswith('Left') else -1
    idle,hop = clip=='idle',clip=='hop'
    small = species in HOP or species in ('cat','otter')
    pitch = yaw = roll = dy = 0
    arc = .5-.5*cos(t)
    if not idle and not hop:
        dy = -.019+.007*cos(2*t+.45)
    if name=='Hips':
        if hop:
            # Round off takeoff and landing, keeping both planted at the seam.
            dy = HOP[species][1]*arc*(1.45-.45*arc)
    elif name.endswith(('Thigh','Shin','Paw')):
        if hop:
            # Hind legs push back then fold as the forepaws reach for landing.
            hind = 'Hind' in name
            strength = HOP[species][1]/.18
            sweep = strength*arc*sin(t)
            if name.endswith('Thigh'):
                pitch = (.33 if hind else -.39)*sweep
            elif name.endswith('Shin'):
                pitch = (-.49 if hind else .52)*sweep
            else:
                pitch = (.32 if hind else -.24)*sweep
        elif not idle:
            return step(model,name,t,dy)
        dy = 0
    elif name=='Chest':
        dy = .009*sin(2*t) if idle else 0
        pitch = -.024*sin(2*t) if idle else -.115*sin(t) if hop else .024*sin(2*t)
        yaw = 0 if idle or hop else .045*sin(t)
    elif name=='Neck':
        if idle:
            pitch = (.064 if small else .495)*arc**2
            yaw = .061*sin(t)
        else:
            pitch = .059*sin(t-.4) if hop else .065*cos(2*t-.3)
    elif name=='Head':
        if idle:
            # Follow the neck down to browse and turn to listen on the rise.
            pitch = (.072 if small else .338)*arc**2 + .037*sin(4*t)
            yaw = (.109 if species=='squirrel' else .216)*sin(t+.17)
            roll = .066*sin(2*t-.46)
        else:
            pitch = .057*sin(t-.84) if hop else -.041*cos(2*t-.8)
            yaw = .041*sin(t-.3)
    elif name.endswith('Ear'):
        flick = max(0,cos(2*t+side*1.1))**8
        pitch = .213*flick if idle else -.24*arc if hop else .066*sin(2*t+side*.3)
        roll = .189*side*flick if idle else .068*side*sin(t+.14*side)
    elif name=='Bell':
        pitch = -.375*arc**2+.055*sin(4*t) if idle else .19*sin(2*t-.76)
        roll = .103*sin(2*t) if idle else .15*sin(t)
    elif name=='Tail':
        rate = 2 if idle else 1
        yaw = (.114 if species=='otter' else .226)*sin(rate*t)
        roll = (.36 if species=='cow' else .117)*sin(rate*t+.68)
        pitch = .072*sin(2*t) if species!='otter' else .095+.026*sin(2*t)
    elif name=='TailTip':
        yaw = .248*sin((2 if idle else 1)*t-.92)
        roll = .211*sin(t-.56) if species!='otter' else 0
        pitch = .103*sin(t-.45) if species!='otter' else 0
    # Body displacement belongs to the root only.
    return pitch,yaw,roll,0,dy if name in ('Hips','Chest') else 0,0
