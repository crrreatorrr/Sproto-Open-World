"""Continuous head surfaces for close-up characters and light crowd meshes."""
from math import pi, sin, cos, exp
from forms import blend


# Height, width, depth, forward shift, projection of the bridge and tip,
# cheek fullness, vertical position on the painted portrait (top to bottom).
PROFILES = [
    (2.793,.135,.186,.154,0,0,1),
    (2.848,.232,.279,.114,0,0,.932),
    (2.905,.304,.339,.064,0,0,.84),
    (2.963,.355,.389,.031,.006,.007,.747),
    (3.018,.395,.421,.014,.011,.023,.66),
    (3.049,.412,.429,.012,.051,.027,.609),
    (3.077,.426,.438,.009,.096,.027,.565),
    (3.122,.451,.446,.004,.057,.018,.489),
    (3.184,.463,.451,0,.024,-.012,.378),
    (3.254,.471,.46,0,.013,.002,.253),
    (3.362,.466,.455,-.008,0,0,.091),
    (3.526,.446,.424,-.021,0,0,0),
    (3.697,.267,.306,-.033,0,0,0),
]
# Equal lengths of a scanline cover smaller angles near the nose.
ARCS = [(0,0),(.096,.056),(.187,.109),(.291,.167),(.415,.228),
        (.562,.301),(.751,.382),(.935,.447),(1.25,.5),(1.81,.5),(2.46,.5),(pi,.5)]
CROWD_ARCS = [(0,0),(.218,.124),(.497,.27),(.887,.434),(1.42,.5),(2.202,.5),(pi,.5)]


def sculpt(m):
    crowd = m.name.startswith('crowd_')
    key = m.name.split('_',1)[1]
    child = key in ('child','dock_kid_a','dock_kid_b','truffle')
    elder = key in ('brushwell','pilgrim_sage','old_rook','ice_fisher_b','old_murmur','pilgrim')
    broad = key in ('fisher_reed','ferro_boatman','ice_fisher_a','ice_fisher_b',
                    'brother_rake','guard','monk','porter','farmhand','knotwell','alder')
    width = 1.04 if broad else 1.016 if child else .993
    jaw = 1.105 if broad else 1.04 if child else .975
    nose = .48 if child else .86 if elder or broad else .65
    arcs = CROWD_ARCS if crowd else ARCS
    around = arcs+[(-a,-u) for a,u in reversed(arcs[1:-1])]
    last = []
    for k,(y,w,d,z,n,cheek,v) in enumerate(PROFILES):
        if crowd and k==1:
            y -= .04
            w *= .88
        if k==12 and key in ('brother_rake','monk'):
            w,d,y = .22,.238,3.711
        if crowd and k==3:
            y-=.024
        if crowd and k==10 and key=='monk':
            y+=.109
        if crowd and k not in (1,3,5,6,8,10,12):
            continue
        ring = []
        for a,u in around:
            radius = w*width*(1+(jaw-1)*max(0,1-k/6))
            ridge = exp(-(a/(.16 if broad else .138))**2)
            fullness = exp(-((abs(a)-.49)/.3)**2)
            # Raise the nose from the same surface as the cheeks. Recess
            # the eye and round the cheek below it without intersecting caps.
            x = radius*sin(a)
            depth = z+d*cos(a)+n*ridge*nose+(.16 if k==8 else .66)*cheek*fullness
            height = y + (.012 if child else .006)*fullness*exp(-((k-6)/1.7)**2)
            index = m.point((x,height,depth),'ffffff')
            m.uvs[index] = ('portrait',.5+u,1-v)
            ring.append(index)
        if last:
            m.join(last,ring)
        else:
            m.faces.append(ring[::-1])
        last = ring
    if key in ('monk','brother_rake'):
        apex = m.point((0,3.784,-.033),'ffffff')
        m.uvs[apex] = ('portrait',0,1)
        for j in range(len(last)):
            m.faces.append((last[j-1],last[j],apex))
    else:
        m.faces.append(last)

    for s in (-1,1):
        x = s*.45*width
        if crowd:
            m.bulb((x,3.114,.036),(.095,.136,.101),m.skin,4,2)
        else:
            # Press an inner ridge into each ear and warm the recessed skin.
            def rim(p,c,k,j,a):
                if k in [1,2] and cos(a)>.8:
                    p.z -= .048
                    c = blend(c,'983d31',.48)
                return p,c
            m.oval((x,3.119,.041),(.094,.139,.088),m.skin,6,4,(0,s*.28,-s*.11),style=rim)
