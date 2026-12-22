"""Nobu's listening idle, greeting, walk and pauses. Times are in frames at 24 fps."""
from math import sin, cos, tau
from akita_walk import stride_pose

IDLE_FRAMES = 288
GREET_FRAMES = 144
# Sample short blinks on every frame, including the 12 Hz portrait redraw.
sample_limit = IDLE_FRAMES


def clips(model):
    return {'idle':IDLE_FRAMES,'greet':GREET_FRAMES,'walk':24,'sniff':66,'look':72}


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


def greeting(model,name,t):
    """A six-second loop for a nearby visitor, with a quick first wag."""
    f = t*GREET_FRAMES/tau
    grin = pulse(f,4,12,22,37) + .7*pulse(f,80,92,100,119)
    listen = pulse(f,32,45,53,72)
    pitch = yaw = roll = x = y = z = 0
    if name in ('Tail','TailCurl','TailTip'):
        # The base leads. The two shorter arcs reverse later as the
        # momentum ripples around the curl. Keep the low tip off the back.
        beat = 12*t + .67*sin(2*t)
        energy = .72+.28*cos(2*t-.64)
        lag,swing,twist = {'Tail':(0,.49,-.16), 'TailCurl':(.57,.14,-.09),
                           'TailTip':(1.12,-.066,.142)}[name]
        roll = swing*energy*sin(beat-lag)
        yaw = twist*energy*sin(beat-lag-.47)
        if name=='Tail':
            # Lift slightly on the downswing as the curl rolls toward the rump.
            pitch = .018*cos(beat*2)-.033
            y = .034*energy*max(0,sin(beat))**2
    elif name=='Scarf':
        roll = .041*sin(4*t-.6)+.024*grin
        pitch = -.047*grin+.033*sin(4*t-.43)
        yaw = .037*sin(2*t-.32)
    elif name=='Chest':
        y = .007*sin(4*t)+.009*grin
        pitch = -.032*grin+.012*sin(4*t)
    elif name=='Head':
        pitch = -.082-.051*grin+.036*sin(4*t+.52)
        roll = .119*listen-.065*pulse(f,97,109,118,138)+.017*sin(2*t)
        yaw = .049*sin(2*t)
    elif name.endswith('Ear'):
        side = 1 if name.startswith('Left') else -1
        roll = -side*(.065+.082*grin)
        pitch = -.083+.035*sin(4*t+side*.46)
    elif name=='Smile':
        y = .015+.009*grin
        z = -.005-.003*grin
    elif name.endswith('Lid'):
        # A longer happy eye closure on greeting, then a normal blink.
        blink = pulse(f,10,13,19,24) + pulse(f,92,94,95,98)
        soften = (.29+.15*grin) if 'Lower' in name else .056
        x,y,z = model.lid_axes[name]*(blink+(1-blink)*soften)
    return pitch,yaw,roll,x,y,z


def resting(model,name,t,sniff):
    """A deliberate scent check or an ear-led glance in two directions."""
    f = t/tau*(66 if sniff else 72)
    pitch = yaw = roll = x = y = z = 0
    side = 1 if name.startswith('Left') else -1
    if sniff:
        dip = pulse(f,3,22,46,64)
        # Two short inhalations, then follow the scent sideways before rising.
        breath = pulse(f,22,25,26,30)+.82*pulse(f,32,35,36,40)
        trace = pulse(f,7,21,24,36)-.92*pulse(f,28,42,45,58)
        if name=='Chest':
            pitch = 1.498*dip+.018*breath
            yaw = .105*trace
            y,z = -.029*dip,.123*dip
        elif name=='Head':
            pitch = -.39*dip+.026*breath+.078*pulse(f,1,11,13,21)
            roll = -.081*trace
        elif name=='Bib':
            gather = pulse(f,5,21,47,63)
            pitch = -.48*gather
            y,z = .224*gather,-.02*gather
        elif name=='Scarf':
            pitch = -1.18*pulse(f,5,24,48,65)
            yaw = .106*trace
        elif name.endswith('Ear'):
            pitch = -.17*dip+.058*breath
            roll = -side*(.105*dip+.092*pulse(f+side*2,42,45,46,50))
        elif name.endswith('Lid'):
            blink = pulse(f,7,9,10,13)+pulse(f,48,50,51,54)
            x,y,z = model.lid_axes[name]*(blink+(1-blink)*.1*dip)
        elif name=='Tail':
            pitch = -.075*dip
            roll = .135*sin(t*2)*dip
        elif name=='TailCurl':
            roll = .064*sin(t*2-.52)*dip
    else:
        # An ear catches the sound a fraction before the head turns.
        first = pulse(f,6,19,27,41)
        second = pulse(f,31,45,53,69)
        shift = first-.72*second
        if name=='Chest':
            yaw = .117*shift
            y = .011*first+.006*second
        elif name=='Head':
            yaw = .485*shift
            pitch = -.107*first+.023*second
            roll = .082*pulse(f,16,24,28,36)-.054*second
        elif name.endswith('Ear'):
            flick = pulse(f+2*side,1,6,11,20)+pulse(f-3*side,31,35,37,42)
            pitch = -.18*flick+.038*second
            roll = side*.061*flick-.079*shift
        elif name.endswith('Lid'):
            x,y,z = model.lid_axes[name]*pulse(f,31,33,34,37)
        elif name=='Tail':
            roll = -.063*shift+.071*sin(3*t)*first
        elif name=='Scarf':
            yaw = -.075*shift
            roll = -.034*second
    return pitch,yaw,roll,x,y,z


def pose(model,clip,name,t):
    if clip in ('sniff','look'):
        return resting(model,name,t,clip=='sniff')
    if clip=='greet':
        return greeting(model,name,t)
    if clip=='walk':
        return stride_pose(model,clip,name,t)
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
    elif name=='TailCurl':
        yaw = -.04*sin(8*t-.66)
        roll = .042*pleased*sin(8*t-.45)
    elif name=='TailTip':
        yaw = .062*sin(8*t-1.19)
        pitch = .025*sin(4*t-1)
    elif name=='Scarf':
        pitch = .016*sin(3*t-.5)
        roll = .028*listen
    return pitch,yaw,roll,x,y,z
