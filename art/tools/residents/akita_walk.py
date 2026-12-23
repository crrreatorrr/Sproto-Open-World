"""In-place, four-beat walk for Nobu's game rig, sampled at 24 fps."""
from math import acos, atan2, cos, hypot, pi, sin, sqrt, tau

# A cycle covers this distance in model space. For a moving shot, advance
# the character by STRIDE times the character's export scale each second.
STRIDE = .635
STANCE = 15/24


def leg_pose(model, prefix, joint, t, bob, sway):
    hind = prefix.endswith('Hind')
    left = prefix.startswith('Left')
    # Hind foot, same-side forefoot, opposite hind foot, opposite forefoot.
    phase = (t/tau + (.5 if left else 0) + (5/24 if hind else 0)) % 1
    swing = max(0, (phase-STANCE)/(1-STANCE))
    # During stance the foot moves backwards at constant speed. Smoothstep
    # returns it over a low arc with that same speed at both contacts.
    advance = STRIDE*(.5*STANCE-phase+swing*swing*(3-2*swing))
    arc = sin(pi*swing)**2
    toe = (.22 if hind else .27)*arc*(1.35-swing)
    lift = (.081 if hind else .092)*arc

    a,b,c = [model.bones[prefix+part][0] for part in ('Upper','Lower','Paw')]
    thigh, shin = (b-a).length,(c-b).length
    # Re-centre the staggered neutral pose onto parallel tracks. The
    # shoulder blade glides forward on reach, then back under load.
    stride_z = (-.438 if hind else .339) + advance
    glide = (.21 if hind else .25)*advance + .68*((-.359 if hind else .334)-a.z)
    dz = stride_z-a.z-glide
    dy = c.y-a.y+lift-bob
    # Transfer the last few millimetres to the shoulder or hip when reaching
    # back. Keep the bend continuous instead of clamping a paw above ground.
    limit = sqrt((thigh+shin-.004)**2-dz*dz)
    drop = min(0,dy+limit)
    sign = -1 if hind else 1

    def solve(y,z):
        d = hypot(y,z)
        line = atan2(-z,-y)
        upper = line+sign*acos((thigh**2+d*d-shin**2)/(2*thigh*d))
        lower = line-sign*acos((shin**2+d*d-thigh**2)/(2*shin*d))
        return upper,lower

    u,v = solve(c.y-a.y,c.z-a.z)
    p,q = solve(dy-drop,dz)
    if joint=='Upper':
        # The chest sways across stationary feet rather than carrying them.
        return p-u,0,0,-sway,drop,glide
    if joint=='Lower':
        return q-v-(p-u),0,0,0,0,0
    return toe-(q-v),0,0,0,0,0


def stride_pose(model,clip,name,t):
    bob = -.016-.009*cos(2*t-.47)
    sway = -.013*sin(t+.28)
    pitch = yaw = roll = x = y = z = 0
    if name=='Hips':
        x,y = sway,bob
    elif name=='Chest':
        y = .007*cos(2*t-.2)
        pitch = .021*sin(2*t-.64)
        yaw = .032*sin(t-.42)
        roll = .021*sin(t+.58)
    elif name=='Head':
        pitch = -.015+.041*cos(2*t-.17)
        yaw = -.036*sin(t-.18)
        roll = -.026*sin(t+.65)
    elif name.endswith('Ear'):
        side = 1 if name.startswith('Left') else -1
        pitch = .056*cos(2*t-.75)+.019*sin(4*t+side*.2)
        roll = side*.035*sin(2*t-.43)
    elif name=='Tail':
        roll = .229*sin(t-.51)
        yaw = -.104*sin(t-.94)
        pitch = .063*cos(2*t-.81)
    elif name in ('TailCurl','TailTip'):
        delay = .97 if name=='TailCurl' else 1.48
        roll = .082*sin(t-delay)
        pitch = .056*cos(2*t-delay)
    elif name=='Scarf':
        pitch = .072*sin(2*t-.87)
        roll = .078*sin(t-1.14)
    else:
        for part in ('Upper','Lower','Paw'):
            if name.endswith(part):
                return leg_pose(model,name[:-len(part)],part,t,bob,sway)
    return pitch,yaw,roll,x,y,z
