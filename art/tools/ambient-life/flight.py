"""Periodic wing rotations for the rigid, pivot-based ambient meshes."""
from math import sin, cos, tau

# Loop seconds, strokes, half-amplitude, glide fraction, backsweep, feathering.
# Long-winged birds carry momentum through an extended glide. The smaller
# insects keep moving their wings, with lift biased toward the upper stroke.
FLIGHT = {
    'frostspine-ptarmigan': (1.48, 5, .90, .22, .17, .19),
    'willowrun-kingfisher': (1.02, 5, .87, .15, .21, .24),
    'veilfalls-heron': (2.70, 3, .77, .18, .22, .19),
    'thornwood-owl': (2.46, 3, .83, .32, .25, .26),
    'bellmere-swift': (1.68, 4, .58, .43, .14, .18),
    'orchard-butterfly': (1.12, 4, 1.00, .16, .20, .23),
    'veilfall-dragonfly': (.48, 5, .39, 0, .19, .24),
    'rootdeep-firefly': (.72, 5, .56, 0, .15, .22),
    'frostspine-moth': (.97, 5, .94, .045, .14, .25),
}


def rotation(pitch, yaw, roll):
    # Unit quaternion for intrinsic XYZ, returned in glTF order.
    a,b,c = cos(pitch/2),cos(yaw/2),cos(roll/2)
    x,y,z = sin(pitch/2),sin(yaw/2),sin(roll/2)
    return (x*b*c+a*y*z, a*y*c-x*b*z, a*b*z+x*y*c, a*b*c-x*y*z)


def stroke(name, side, u):
    _, beats, amp, glide, sweep, twist = FLIGHT[name]
    # Enter/leave the glide with the wings nearly horizontal and at rest.
    v = min(1, u/(1-glide))
    life = tau*u
    power = 1
    if glide:
        edge = min(1, beats*min(v,1-v)*2.45)
        power = edge*edge*(3-2*edge)
    t = tau*beats*v + .13*sin(life)
    # A faster power stroke, a slower folded recovery and brief pauses
    # near the extreme of each stroke. Lag the angle of attack behind lift.
    phase = t + .21*sin(t-.55) + .045*sin(2*t)
    if side==0:
        return rotation(-.022-.092*power*sin(phase-.78)+.032*sin(life),
                        .067*sin(life+.22)+.019*power*sin(phase), .022*cos(life))
    insect = name in ('orchard-butterfly','veilfall-dragonfly','rootdeep-firefly','frostspine-moth')
    up = .46 if name=='orchard-butterfly' else .31 if name=='frostspine-moth' else .16 if insect else .12
    bias = .065 + (.21 if insect else .037)*sin(life+.32)
    spread = amp*(.94+.06*cos(life+side*.26))
    lift = up + spread*cos(phase+.024*side*sin(life))
    # Positive mirrored yaw takes the tips aft during the upstroke.
    fold = .5-.5*sin(phase-.23)
    yaw = side*sweep*(.17+power*fold) + .031*sin(life+.4)
    roll = side*(bias+(lift-bias)*power) + .024*sin(2*life+.6)
    pitch = twist*power*sin(phase-.39) + .036*cos(life)
    return rotation(pitch,yaw,roll)


def flutter(name, doc, buffer, tail=False):
    duration,beats = FLIGHT[name][:2]
    count = beats*16
    time = buffer([duration*i/count for i in range(count+1)],'SCALAR')
    samples,channels = [],[]
    for side,node in [(-1,2),(1,3)]+([(0,4)] if tail else []):
        values = [stroke(name,side,k/count) for k in range(count)]
        out = buffer(values+[values[0]],'VEC4')
        channels.append({'sampler':len(samples),'target':{'node':node,'path':'rotation'}})
        samples.append({'input':time,'output':out,'interpolation':'LINEAR'})
    doc['animations'] = [{'name':'Flutter','samplers':samples,'channels':channels}]
    return duration
