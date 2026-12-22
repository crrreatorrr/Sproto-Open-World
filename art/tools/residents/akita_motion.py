"""Nobu's listening idle. Times are in frames at 24 fps."""
from math import sin, cos, tau

IDLE_FRAMES = 288
# Sample short blinks on every frame, including the 12 Hz portrait redraw.
sample_limit = IDLE_FRAMES


def clips(model):
    return {'idle':IDLE_FRAMES}


def pulse(f,start,peak,hold,end):
    def ease(t):
        return t*t*(3-2*t)
    if f<=start or f>=end:
        return 0
    if f<peak:
        return ease((f-start)/(peak-start))
    if f>hold:
        return ease((end-f)/(end-hold))
    return 1


def pose(model,clip,name,t):
    f = t*IDLE_FRAMES/tau
    listen = pulse(f,43,59,73,101)
    pleased = pulse(f,57,79,95,122) + .84*pulse(f,139,156,177,205)
    pitch = yaw = roll = x = y = z = 0
    if name.endswith('Lid'):
        blink = (pulse(f,32,34,35,38) + pulse(f,142,145,147,151)
                 + pulse(f,220,222,223,226))
        # A tiny cheek lift softens the gaze just after the slow blink.
        squint = .245 if 'Lower' in name else .083
        x,y,z = model.lid_axes[name]*(blink+(1-blink)*pleased*squint)
    elif name=='Smile':
        y = .012*pleased
        z = -.004*pleased
    elif name=='Head':
        pitch = -.015+.021*sin(3*t) + .034*pulse(f,135,147,150,172) - .024*listen
        yaw = .063*sin(2*t) - .078*listen + .047*pulse(f,199,219,239,274)
        roll = .012*sin(3*t) + .146*listen - .053*pulse(f,215,234,244,268)
    elif name.endswith('Ear'):
        side = 1 if name.startswith('Left') else -1
        pitch = -.085*pulse(f+side*1.5,39,44,47,58) + .046*pleased
        roll = side*(.039*pleased-.029*listen)
    elif name=='Chest':
        y = .004*sin(3*t)
        pitch = .009*sin(3*t+.36)
    elif name=='Tail':
        yaw = (.135+.112*pleased)*sin(8*t)
        roll = .035*sin(4*t)
    return pitch,yaw,roll,x,y,z
