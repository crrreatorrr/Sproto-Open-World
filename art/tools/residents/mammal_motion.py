"""In-place mammal loops. Pivots and offsets use +Y up and +Z forward."""
from math import acos, atan2, cos, hypot, pi, sin, sqrt, tau
from mathutils import Euler, Vector

sample_limit = 64

# Frames at 24 fps, travel per cycle in body lengths, ground fraction,
# hind-to-fore delay, and toe clearance. An otter trots near the diagonal.
WALK = {'cow': (32,.335,.63,.22,.066), 'deer': (25,.45,.58,.24,.095),
        'goat': (23,.36,.60,.22,.082), 'lost_lamb': (19,.345,.57,.29,.075),
        'sheep': (27,.31,.63,.22,.066), 'cat': (21,.335,.60,.19,.059),
        'otter': (17,.225,.56,.39,.043)}
# The squirrel carries an acorn so only its hind legs touch down.
HOP = {'rabbit': (17,.43,.164), 'snow_hare': (19,.53,.223),
       'squirrel': (16,.31,.127), 'marmot': (20,.245,.077)}
REST = {'cow':156,'sheep':137,'lost_lamb':109,'goat':131,'deer':159,
        'otter':116,'cat':146,'squirrel':96,'rabbit':117,'snow_hare':126,'marmot':141}


def clips(model):
    # Match Model.finish, which normalizes the mesh length on export.
    species = model.name
    action,steps = ('hop',HOP) if species in HOP else ('walk',WALK)
    span = max(p.z for p in model.points)-min(p.z for p in model.points)
    model.stride = steps[species][1]*span
    return {'idle':REST[species],action:steps[species][0]}


def pulse(phase,peak,width):
    """A single soft gesture that wraps over the seam."""
    return max(0,cos(min(pi/2,abs((phase-peak+.5)%1-.5)*pi/(2*width))))**2


def path(phase,plant):
    # Travel at ground speed through stance. A cubic returns the foot in
    # swing with matching speed at release and strike, avoiding a hard stop.
    swing = max(0,(phase-plant)/(1-plant))
    reach = plant*.5-phase+swing*swing*(3-2*swing)
    return reach,swing,sin(pi*swing)**2


def pelvis(species,t):
    """Weight passes from the hindquarters to the supporting shoulder."""
    if species in HOP:
        u = t/tau
        height = HOP[species][2]
        air = max(0,min(1,(u-.302)/.51))
        flight = 4*air*(1-air)
        load = pulse(u,.145,.127)
        absorb = pulse(u,.886,.107)
        # Hips lift behind the shoulders and land after the forepaws.
        pitch = (.067*load-.167*pulse(u,.329,.198)
                 +(.103+height*.67)*pulse(u,.718,.176)+.052*absorb)
        if species=='squirrel':
            pitch *= .48
        return (pitch,0,0,0,height*flight+.012*(1-flight)+.003*load-.002*absorb,0)
    light = species in ('cat','otter')
    hip = sin(t-.39)
    heave = cos(2*t-.52)
    scale = .71 if light else 1
    roll = .035 if species in ('sheep','cow','lost_lamb') else .021
    # The chest and pelvis reach their high points on alternate beats.
    return (.029*heave, .026*cos(t-.32), roll*hip,
            scale*.018*hip, scale*(-.021+.011*heave), -.004*sin(2*t))


def target(model,leg,t):
    """World-space paw displacement and pitch relative to a planted sole."""
    hind = 'Hind' in leg
    left = leg.startswith('Left')
    side = 1 if left else -1
    u = t/tau
    if model.name in HOP:
        # A still-loading hind pair follows the reaching forelimbs.
        landing = (.81 if model.name=='squirrel' else .85) if hind else .74
        release = .30 if hind else .15
        phase = (u-landing)%1
        advance,swing,lift = path(phase,1+release-landing)
        height = HOP[model.name][2]
        # The long folded hocks trail the body at takeoff.
        bias = -.227 if hind else -.143
        z = model.stride*(advance+bias)
        y = (height+.069 if hind else height+.081)*lift
        toe = (1.02 if hind else .55)*lift*cos(swing*pi-.18)
        return .018*side*lift,y,z,toe
    _,_,plant,lag,clearance = WALK[model.name]
    phase = (u+(.5 if left else 0)-(0 if hind else lag))%1
    advance,swing,lift = path(phase,plant)
    # Brush off the toe, then relax the wrist as the foot passes the body.
    toe = (.32 if hind else .45)*lift*sin(tau*swing+.38)
    arc = max(clearance*lift*(1+.18*cos(pi*swing)),.111*abs(sin(toe)))
    return .013*side*lift,arc,advance*model.stride,toe


def step(model,name,t,body):
    """Solve the two segments in a plane tilted toward the planted foot."""
    joint = next(k for k in ('Thigh','Shin','Paw') if name.endswith(k))
    leg = name[:-len(joint)]
    hip,knee,toe = (model.bones[leg+k][0] for k in ('Thigh','Shin','Paw'))
    root = model.bones['Hips'][0]
    parent = Euler(body[:3]).to_matrix()
    p = root + parent @ (hip-root) + Vector(body[3:])
    dx,dy,dz,angle = target(model,leg,t)
    # Average out the slight fore-aft stagger of the sculpted resting feet.
    other = ('Right' if leg.startswith('Left') else 'Left')+('Hind' if 'Hind' in leg else 'Fore')+'Paw'
    neutral = .5*(toe.z+model.bones[other][0].z)
    lateral,down,forward = toe.x+dx-p.x,p.y-toe.y-dy,neutral+dz-p.z
    a,b = hypot(hip.y-knee.y,knee.z-hip.z),hypot(knee.y-toe.y,toe.z-knee.z)
    # The shoulder and thigh slide inside the torso when a leg is close
    # to full extension. Keep the shaft lengths and floor contact exact.
    limit = sqrt(max(.0001,(a+b-.0004)**2-forward**2-lateral**2))
    adjust = min(0,limit-down)
    if dy > .0001 and model.name in HOP:
        # Recover a trailing foot promptly when the trunk rises and keep a
        # little flex at the knee through swing.
        adjust *= 1-min(1,dy/.029)
    down = min(limit,down)
    depth = hypot(down,lateral)
    reach = max(abs(a-b)+.0001,hypot(depth,forward))
    line = atan2(forward,depth)
    sign = -1 if 'Hind' in leg else 1
    def bend(length,opposite):
        return acos(max(-1,min(1,(length*length+reach*reach-opposite*opposite)/(2*length*reach))))
    upper = atan2(knee.z-hip.z,hip.y-knee.y)-line-sign*bend(a,b)
    lower = atan2(toe.z-knee.z,knee.y-toe.y)-line+sign*bend(b,a)
    lean = atan2(lateral,down)
    if joint=='Thigh':
        frame = parent.transposed() @ Euler((upper,0,lean)).to_matrix()
        delta = parent.transposed() @ Vector((0,adjust,0))
        return (*frame.to_euler(),*delta)
    if joint=='Shin':
        return lower-upper,0,0,0,0,0
    foot = Euler((lower,0,lean)).to_matrix().transposed() @ Euler((angle,0,0)).to_matrix()
    return (*foot.to_euler(),0,0,0)


def pose(model,clip,name,t):
    species = model.name
    side = 1 if name.startswith('Left') else -1
    idle,hop = clip=='idle',clip=='hop'
    small = species in HOP or species in ('cat','otter')
    u = t/tau
    body = (0,)*6 if idle else pelvis(species,t)
    if name=='Hips':
        return body
    if name.endswith(('Thigh','Shin','Paw')):
        return (0,)*6 if idle else step(model,name,t,body)
    pitch = yaw = roll = dy = 0
    # A browse is held briefly, punctuated by smaller pulls of grass.
    # Smaller creatures stop to sniff or turn toward a sound.
    graze = (.5-.5*cos(t))**1.7
    nibble = graze*(.046*sin(7*t+.45)+.019*sin(11*t))
    look = pulse(u,.182,.136)-.81*pulse(u,.844,.154)
    sniff = pulse(u,.54,.19)*sin(9*t)
    rise = sin((4 if small else 3)*t+.23*sin(t))
    flight = pulse(u,.52,.35)
    if name=='Chest':
        if idle:
            dy = .007*rise
            pitch = -.013*rise + (.048*graze if not small else 0)
        elif hop:
            pitch = .035*pulse(u,.128,.121)-.045*flight
        else:
            yaw = -.058*cos(t-.42)
            roll = -.06*sin(t-.31)
    elif name=='Neck':
        if idle:
            dip = {'cow':.93,'sheep':.81,'lost_lamb':.64,'goat':.61,'deer':.32}.get(species,.088)
            pitch = dip*graze+.016*rise + (.06*sniff if small else .35*nibble)
            yaw = .145*look+.057*sin(2*t)
        elif hop:
            pitch = -.58*body[0]+.059*sin(t-.47)
        else:
            pitch = (.047 if small else .066)*sin(2*t-.88)
            yaw = -.021*sin(t)
    elif name=='Head':
        if idle:
            if small:
                pitch = .11*graze+.05*sniff-.122*pulse(u,.78,.132)
                if species=='squirrel':
                    pitch += .15*graze+.028*sin(12*t)
                yaw = (.11 if species=='squirrel' else .316)*look
            else:
                pitch = (.21 if species=='deer' else .396)*graze+nibble
                yaw = (.354 if species=='deer' else .182)*look+.07*sin(3*t)
            roll = .089*look+.038*cos(2*t)
        elif hop:
            pitch = -.39*body[0]-.043*sin(t-.17)
        else:
            pitch = -.046*sin(2*t-.69)-.017*cos(2*t)
            yaw = .024*sin(t+.39)
            roll = .018*sin(t)
    elif name.endswith('Ear'):
        flick = pulse(u,.244+.091*side,.046)+.68*pulse(u,.81+.024*side,.038)
        if idle:
            pitch = -.186*flick+.09*look
            roll = .216*side*flick
            yaw = side*.15*pulse(u,.665,.21)
        elif hop:
            pitch = -.377*pulse(u,.452+.019*side,.246)+.141*pulse(u,.88,.12)
            roll = side*.082*sin(t-.82)
        else:
            pitch = .056*sin(2*t-1.13+side*.2)
            roll = side*.057*sin(t+.14*side)
    elif name=='Bell':
        pitch = -.93*graze+.046*sin(7*t-.61) if idle else .134*sin(2*t-1.44)
        roll = .057*sin(3*t) if idle else .129*sin(t-.86)
    elif name in ('Tail','TailTip'):
        tip = name=='TailTip'
        if species=='otter':
            pitch = .096+.018*sin(2*t) if not tip else 0
            yaw = (.14 if not tip else .23)*sin((2 if idle else 1)*t-(.94 if tip else 0))
        elif idle:
            swish = pulse(u,.46,.2)*sin(6*t)+.56*pulse(u,.84,.092)
            roll = (.47 if species=='cow' else .245)*swish
            yaw = .26*sin(2*t-(.87 if tip else 0))
            pitch = .102*sin(3*t-.81) if tip else .074*cos(2*t)
        elif hop:
            pitch = .173*sin(t-(1.17 if tip else .53))
            yaw = .108*sin(t-.75)
        else:
            roll = (.31 if species=='cow' else .132)*sin(t-(1.09 if tip else .39))
            yaw = .154*sin(t-(1.24 if tip else .51))
            pitch = .077*sin(2*t-.69)
    return pitch,yaw,roll,0,dy,0
