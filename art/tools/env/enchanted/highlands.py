"""Maple Terraces and Frostspine. Run in Blender with optional prop names after --."""
from math import pi, cos, sin, radians, sqrt, tau
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from enchanted.gouache import unwrap
import envkit as ek
from zen import Acc, boxv, cyl, tube, loft, icov, hip_roof, ring, V

S = (-1, 1)
GOLD, BRASS, TIP = '#eebc62', '#b87539', '#ffdf98'
LACQUER, RED, WINE = '#ba3f2c', '#e44b30', '#913e30'
CEDAR, WOOD, OAK, SHADE = '#a5663d', '#83533b', '#c98c57', '#5e403b'
BLUE, MID, LIP = '#485572', '#566485', '#7887a5'
IVORY, FLAME, SCREEN = '#eee3c5', '#dc732e', '#ab7343'
STONE = ['#8d8397', '#71687d', '#9993a3', '#857e92']
PALE = ['#b7acb7', '#cec4be', '#ada3b3']
SNOW = ['#d0dcf6', '#fcfcfd', '#e6eafb']
ICE = ['#346bd8', '#46a5e3', '#4271c3', '#508ada']
TEAL, DEEP = '#417e8c', '#285070'


def paint_highlands(obj, parts, alpine):
    """Tint the paper screens and tile courses independently of baked occlusion."""
    mesh=obj.data
    colors=mesh.color_attributes['Col'].data
    for face in mesh.polygons:
        pigment=parts.c[face.index]
        window=pigment==SCREEN
        if parts.m[face.index]!='kit' and not window:
            continue
        corners=[mesh.vertices[v].co for v in face.vertices]
        low=min(p.z for p in corners)
        span=max(p.z for p in corners)-low
        roof=pigment in (BLUE,MID,LIP) and face.normal.z>.1
        for i,p in zip(face.loop_indices,corners):
            t=(p.z-low)/span if span>.001 else .5
            if window:
                # Amber at the sill, dusky apricot beneath the lintel.
                colors[i].color=(.445-.195*t,.218-.112*t,.072-.021*t,1)
                continue
            r,g,b,_=colors[i].color
            # Cool grey granite below the mountain woodwork, lichen in the terraces.
            if not alpine and pigment in (STONE,PALE):
                r,g,b=r*.99,g*1.23,b*.98
            if alpine and pigment in (WOOD,CEDAR,OAK):
                r,g,b=r*.96,g*1.17,b*1.29
            sweep=.05*sin(.83*p.x+.55*p.y+1.21*p.z)
            if roof:
                # Lighter, slightly bluer edges distinguish the swept courses.
                r,g,b=r*(1.16-.29*t),g*(1.17-.29*t),b*(1.22-.36*t)
            elif pigment==SNOW:
                r,g,b=r*(.86+.16*t),g*(.91+.1*t),b
            else:
                edge=(t-.5)*min(.22,.53*span)
                r,g,b=r*(1+edge),g*(1+.8*edge),b*(1+.36*edge)
            colors[i].color=(*(min(1,v*(1+sweep)) for v in (r,g,b)),1)


def box(x,y,z,w,d,h,c, taper=1, glow=False, yaw=0):
    a.add(boxv((x,y,z), (w,d,h), rz=yaw, taper=taper), c, 'glow' if glow else 'kit')


def drum(x,y,z,r,h,c,n=8,top=None,glow=False):
    a.add(cyl((x,y,z),r,h,n,top),c,'glow' if glow else 'kit')


def path(points,r,c,n=4,glow=False):
    a.add(tube(points,r,n=n,phase=pi/n), c, 'glow' if glow else 'kit')


def beam(p,q,r,c,n=4):
    path([p,q],r,c,n)


def lens(x,y,z,r,c,depth=.4,glow=False):
    a.add(icov((x,y,z),r,scale=(1,depth,1)), c, 'glow' if glow else 'kit')


def rays(x,y,z,r,c=GOLD,n=8,glow=False):
    points=[]
    for i in range(n*2):
        angle=pi*i/n
        t=r*(.26 if i%2 else .68 if i%4 else 1)
        points.append((x+sin(angle)*t,y,z+cos(angle)*t))
    a.add(loft([[(x,y+.08*r,z)],points,[(x,y-.22*r,z)]]),c,'glow' if glow else 'kit')


def leaf(x,y,z,r,c=RED):
    # Five lobes of a carved maple leaf, slightly folded at the midrib.
    points=[(x+u*r,y,z+v*r) for u,v in [
        (0,-.55),(-.85,-.36),(-.46,-.05),(-.98,.63),(-.34,.39),(0,1.17),
        (.34,.39),(.98,.63),(.46,-.05),(.85,-.36)]]
    a.add(loft([[(x,y+.04*r,z)],points,[(x,y-.23*r,z)]]),c)
    beam((x,y,z-.4*r),(x,y,z-r),.067*r,c)


def scroll(x,y,z,s,r=1):
    points=[]
    for i in range(11):
        t=1.33*pi + i*.51
        f=(1-i*.081)*r
        points.append((x+s*f*cos(t),y,z+f*sin(t)))
    path(points,[r*(.24-.014*i) for i in range(11)],GOLD,5)


def lantern(x,y,z,r,pendant=True):
    # Pierced bronze collars framing a warm silk lantern.
    rings=[ring((x,y,z+h*r),w*r,6) for h,w in
           [(-1,.52),(-.44,.94),(.53,.94),(1,.52)]]
    a.add(loft(rings),FLAME,'glow')
    for s in S:
        drum(x,y,z+s*r-.1*r,.72*r,.2*r,BRASS,6)
    if pendant:
        drum(x,y,z-1.93*r,.19*r,.95*r,RED,5,.08*r)
        lens(x,y,z-1.32*r,.22*r,GOLD,1)
        drum(x,y,z+1.08*r,.08*r,1.91*r,WOOD,4)


def banner(x,y,z,w,h,alpine=False):
    # Stepped hem and appliqué set forward of the cloth on both faces.
    zc=z-h*.58
    for k in (0,1):
        b=w*(.5-.038*k)
        outline=[(x-b,z),(x+b,z),(x+b,z-h+.29*w),(x,z-h+k*.075*w),(x-b,z-h+.29*w)]
        depth=.035+.011*k
        a.add(loft([[(u,y+side*depth,t) for u,t in outline] for side in S]),
              (GOLD if alpine else BRASS) if k==0 else (DEEP if alpine else IVORY))
    for side in S:
        if alpine:
            rays(x,y+.066*side,zc,w*.38,TIP)
        else:
            leaf(x,y+.067*side,zc,w*.38,RED)
    drum(x,y,z-h-.32*w,.065*w,.34*w,GOLD,6,.025*w)


def moon(x,y,z,r):
    # Asymmetric curled crescent. Five-point cross sections form a bright raised ridge.
    points=[]
    sizes=[]
    for i in range(17):
        t=radians(96+i*15.5)
        points.append((x+r*cos(t),y,z+r*sin(t)))
        sizes.append(r*(.018+.235*sin(pi*i/16)))
    path(points,sizes,GOLD,7)
    path([(u,y-rad*.91,v) for (u,_,v),rad in zip(points,sizes)],.041*r,TIP,4)
    rays(x+r*.35,y,z+r*.39,r*.27,TIP,4,True)


def gable(x,y,z,w,h,depth,c):
    span=[(x-w/2,z),(x+w/2,z),(x,z+h)]
    a.add(loft([[(u,y+s*depth*.5,v) for u,v in span] for s in S]),c)


def window(x,y,z,w,h,face=0,door=False):
    def panel(u,v,t,sx,sy,sz,color,glow=False):
        box(x+u*cos(face)-v*sin(face),y+u*sin(face)+v*cos(face),z+t,sx,sy,sz,color,glow=glow,yaw=face)
    panel(0,0,0,w+.17,.19,h+.15,SHADE)
    panel(0,-.09,.085,w,.095,h-.02,SCREEN,True)
    panel(0,-.144,.062,.074,.132,h,WOOD)
    panel(0,-.147,h*.58,w,.108,.065,WOOD)
    panel(0,-.13,-.012,w+.31,.26,.115,OAK)
    if door:
        for s in S:
            panel(.45*s*w,-.155,.04,.145,.11,h,RED)
        panel(0,-.143,.01,w,.14,h*.23,WOOD)
        panel(0,-.145,h*.83,w,.12,.077,CEDAR)
        rays(x,y-.248,z+h*.55,w*.39,GOLD)


def stair_flight(x,y,z,width,run,rise,count,alpine=False):
    for i in range(count):
        h=(i+1)*rise/count
        back=y+(i+.5)*run/count
        box(x,back,z,width,run/count,h,STONE if alpine else PALE)
        box(x,back-.025,z+h-.052,width+.026,run/count+.055,.052,PALE if alpine else '#ecd0ae')
    for s in S:
        u=x+s*(width*.5+.076)
        beam((u,y,z+.07),(u,y+run,z+rise+.07),.168,STONE if alpine else CEDAR)
        for end in (0,1):
            t=z+rise*end
            box(u,y+run*end,t,.28,.28,.32,STONE if alpine else LACQUER)
            box(u,y+run*end,t+.32,.33,.33,.14,SNOW if alpine else GOLD,.44)


def step_inlay(width,count,alpine):
    # The long paths repeat these six times, so keep the trim flush with the treads.
    for j in range(count):
        z=(j+1)*1.5/count
        y=-1.5+j*3/count
        box(0,y-.014,z-.078,width-.04,.036,.031,DEEP if alpine else BRASS)
        for side in S:
            u=side*(width*.5-.194)
            box(u,y+.076,z+.002,.105,.105,.006,TEAL if alpine else LACQUER,yaw=pi/4)
            box(u,y+.076,z+.008,.053,.053,.006,ICE if alpine else GOLD,yaw=pi/4)
            edge=side*(width*.5+.076)
            box(edge,y+1.5/count,0,.26,3/count-.024,z-.038,STONE if alpine else WOOD)
            box(edge,y+1.5/count,z-.058,.29,3/count-.022,.088,PALE if alpine else OAK)
    for side in S:
        for end in (0,1):
            x=side*(width*.5+.076)
            y=3*end-1.5
            z=1.5*end
            if alpine:
                crystal(x,y,z+.433,.302,.092)
            else:
                leaf(x,y-.17,z+.182,.127,GOLD)


def zen_temple_steps():
    stair_flight(0,-1.5,0,3.08,3,1.5,5)
    step_inlay(3.08,5,False)


def mtn_steps():
    stair_flight(0,-1.5,0,1.9,3,1.5,6,True)
    step_inlay(1.9,6,True)


def zen_torii():
    for s in S:
        x=s*2.35
        drum(x,0,-.07,.73,.61,PALE,8,.61)
        drum(x,0,.54,.62,.84,BLUE,8,.52)
        drum(x,0,1.38,.58,.17,GOLD)
        beam((x,0,1.49),(.955*x,0,7.2),.412,RED,12)
        for y in S:
            leaf(x,y*.573,.937,.285,GOLD)
        for z in (1.51,5.15,6.61):
            drum(x*(1-.007*z),0,z,.461,.121,BRASS,10)
        drum(.955*x,0,6.73,.51,.28,LACQUER,10,.64)
        banner(s*3.09,-.278,5.66,.76,2.2)
        # Trailing strips of crimson tied above the cloth panels.
        path([(s*3.24,-.21,5.83),(s*3.33,-.1,4.53),(s*3.75,-.02,3.23)],.194,WINE)
        box(3.57*s,0,5.55,.155,.52,.57,GOLD)
        scroll(.77*s,-.445,7.76,s,.45)
        for i in range(5):
            leaf(s*(2.38+.24*i),-.06,7.82+.17*sin(i),.31,[RED,'#eb3415','#ba201e'])
    box(0,0,5.54,7.18,.43,.55,RED)
    box(0,0,6.02,7.25,.47,.069,GOLD)
    box(0,0,6,.72,.58,1.28,LACQUER)
    rays(0,-.39,6.03,.38,GOLD,4)
    for dz,h,col,d in [(0,.49,LACQUER,.73),(.45,.34,BLUE,.95),(.76,.091,GOLD,.98)]:
        outline=[]
        for i in range(-14,15):
            u=i/14
            x=u*4.18
            z=6.88+.7*u**4+dz
            outline.append([(x,-d/2,z),(x,d/2,z),(x+u*h*.34,d/2,z+h),(x+u*h*.34,-d/2,z+h)])
        a.add(loft(outline),col)
    for s in S:
        path([(s*1.299,.17,7.609),(s*2.074,.133,7.865),(s*2.612,.191,8.426),
              (s*3.11,.183,8.542)],[.138,.118,.087,.028],WOOD,6)
        for j in range(6):
            leaf(s*(2.396+.186*j),.191,8.377+.218*sin(j*2.115),.311,[RED,'#eb3415','#c91f25'])
        path([(s*3.71,0,7.96),(s*4.36,0,8.36),(s*4.46,0,8.69)],[.12,.18,.044],GOLD,6)
        for j in range(2):
            x=s*(.84+j*.63)
            z=4.67+.19*j
            path([(x,-.49,z),(x-.13,-.46,z-.21),(x+.075,-.47,z-.36),
                  (x-.092,-.47,z-.54),(x+.087,-.46,z-.74)],.098,IVORY)
        path([(0,-.71,4.79),(s*.36,-.72,5.02),(s*.52,-.72,4.92),
              (s*.49,-.69,4.65),(s*.36,-.68,4.6),(0,-.63,4.78)],.091,GOLD,6)
    for phase in (0,pi):
        line=[]
        for i in range(73):
            u=i/36-1
            t=tau*8*u+phase
            line.append((2.48*u,-.525+.069*cos(t),4.714+1.39*u*u+.069*sin(t)))
        path(line,.151,GOLD if phase else OAK,6)
    drum(0,-.62,3.86,.236,.9,GOLD,10,.073)
    lens(0,-.75,4.74,.22,BRASS,1)
    for s in S:
        rays(0,.242*s,8.49,1.66,GOLD)
        path([(0,.35*s,8.49),(0,.46*s,8.49)],.897,GOLD,20)
        path([(0,.44*s,8.49),(0,.52*s,8.49)],.78,BRASS,20)
        lens(0,.52*s,8.49,.727,GOLD,.33)
        rays(0,.72*s,8.49,.297,TIP,4,True)


def maple_roof(w,d,z,topx,topy,rise,cols=10,front=False,large=False):
    # Continuous upturned fascia, crest and ridge hooks along the folded hip.
    lift=.89 if large else .71
    height=.37 if large else .27
    def crest(x,y,t):
        if front and y < 0 and abs(x)<3:
            return 1.42*cos(pi*x/6)**2*(1-t)**1.4
        return 0
    rows=hip_roof(a,w,d,z,topx,topy,z+rise,cols,cols,rings=4 if large else 3,
                  curve=1.88,thick=height,lift=lift,out=.29,close_top=True,hips=False,
                  extra_lift=crest,tile=[MID,BLUE],lip=LIP,fascia=BLUE,soffit=WOOD,wall=(w*.68,d*.68))
    for k in range(4):
        i=k*cols
        edge=rows[0][i:i+cols+1]
        if k==3:
            edge.append(rows[0][0])
        path([(p.x,p.y,p.z-height+.021) for p in edge],.082,GOLD)
        tip=rows[0][i]
        hook=[tip+V((tip.x*.026,tip.y*.026,.295)),tip]
        path(hook+([row[i] for row in rows[1:]] if large else [rows[1][i]]),
             [.051,.179]+([.13]*(len(rows)-1) if large else [.09]),GOLD)
        if large:
            lantern(tip.x*.92,tip.y*.92,tip.z-1.41,.412)
        else:
            lantern(tip.x*.953,tip.y*.953,tip.z-.986,.308,False)
            drum(tip.x*.953,tip.y*.953,tip.z-.7,.055,.55,GOLD,4)
    return rows


def zen_pagoda():
    for z,w,h,col in [(-.16,8.65,.4,STONE),(.24,8.28,.85,PALE),(1.09,8.41,.17,STONE)]:
        box(0,0,z,w,w,h,col,.967)
    for s in S:
        for j in range(7):
            box(s*4.065,j*1.123-3.37,.263,.266,1.098,.846,STONE,.85)
            if abs(j-3)>1:
                box(j*1.123-3.37,s*4.065,.263,1.098,.266,.846,STONE,.85)
    stair_flight(0,-5.59,0,2.84,1.64,1.26,6)
    for i in range(5):
        size=3.43-i*.41
        z=1.26 if i==0 else 6.43+3.64*(i-1)
        h=3.49 if i==0 else 1.96
        box(0,0,z-.085,2*size,2*size,h+.51,RED)
        for angle in range(4):
            def rotated(u,v):
                return (u,v) if angle==0 else (-v,u) if angle==1 else (-u,-v) if angle==2 else (v,-u)
            x,y=rotated(0,-size)
            box(x,y,z+h*.18,size*1.56,.088,h*.66,SCREEN,glow=True,yaw=angle*pi/2)
            for j in range(-2,3):
                x,y=rotated(.375*size*j,-size-.058)
                box(x,y,z,.124,.182,h,WOOD)
            x,y=rotated(0,-size-.092)
            box(x,y,z+h*.61,size*1.59,.104,.087,WOOD,yaw=angle*pi/2)
        for s in S:
            for t in S:
                box(s*size,t*size,z,.31,.31,h,RED)
                box(s*size,t*size,z+h-.57,.37,.37,.44,BRASS,1.43)
        if i:
            box(0,0,z-.113,2*size+.92,2*size+.92,.23,WOOD)
            for s in S:
                box(s*(size+.37),0,z+.442,.116,2*size+.91,.114,RED)
                box(0,s*(size+.37),z+.442,2*size+.91,.116,.114,RED)
                for t in S:
                    box(s*(size+.36),t*(size+.36),z,.164,.164,.66,LACQUER)
        else:
            window(0,-size-.18,z,2.14,2.96,door=True)
            for s in S:
                banner(2.29*s,-size-.386,z+3.34,1.37,2.22)
        maple_roof(size+1.83-i*.149,size+1.83-i*.149,z+h,size-.43 if i<4 else .47,
                   size-.43 if i<4 else .47,1.93 if i<4 else 2.72,cols=8)
    drum(0,0,21.62,.241,4.17,BRASS,8,.121)
    for i in range(4):
        r=.853-i*.149
        z=22.42+.806*i
        drum(0,0,z,r,.25,GOLD,10,r*.49)
        drum(0,0,z+.24,r*.44,.23,BRASS)
    drum(0,0,25.33,.344,.716,GOLD,8,.02)


def zen_temple():
    box(0,0,-.086,13.89,9.48,1.116,STONE,.977)
    box(0,0,1.03,14.35,9.91,.324,WOOD)
    box(0,0,1.334,14.44,10,.092,OAK)
    box(0,0,1.426,11.72,7.05,3.63,WINE)
    stair_flight(0,-6.474,0,3.43,1.55,1.426,6)
    for s in S:
        for j in range(9):
            x=(j-4)*1.664
            box(x,s*4.61,-.015,.69,.83,.56,PALE,.75)
            box(x,s*4.61,.536,.4,.4,.514,WOOD)
            if abs(x)>1.56 or s==1:
                box(x,s*4.84,1.414,.195,.195,.86,LACQUER)
                box(x,s*4.84,2.27,.261,.261,.161,GOLD,.33)
        for h in [1.76,2.097]:
            for j in S:
                box(j*4.79,s*4.84,h,4.48,.122,.113,RED)
            box(s*6.94,0,h,.122,9.81,.113,RED)
        for j in range(-3,4):
            box(s*6.94,j*1.246,1.404,.2,.2,.799,RED)
        for j in range(3):
            window(s*5.901,2.133*(j-1),1.914,1.546,1.755,s*pi/2)
        for j in range(-2,3):
            if j or s>0:
                window(2.28*j,s*3.568,1.868,1.71,1.894,0 if s<0 else pi)
        for j in range(6):
            x=(j-2.5)*2.307
            drum(x,s*3.872,1.405,.199,3.12,RED)
            drum(x,s*3.872,1.405,.249,.314,BRASS)
            box(x,s*3.869,3.978,.506,.676,.332,OAK,1.49)
            box(x,s*3.869,4.30,1.33,.722,.26,RED)
        for j in S:
            lantern(s*5.415,j*5.271,3.859,.399)
        banner(3.52*s,-4.258,4.61,1.419,2.155)
        box(2.494*s,-5.589,0,.974,.96,.214,STONE)
        box(2.494*s,-5.589,.211,.803,.81,.433,PALE,.883)
        lantern(2.494*s,-5.589,1.071,.423,False)
        box(2.494*s,-5.589,1.50,1.14,1.14,.32,BLUE,.24)
        lens(2.494*s,-5.589,1.925,.157,GOLD,1)
    window(0,-3.792,1.435,2.721,2.998,door=True)
    box(0,0,4.298,12.55,8.32,.529,LACQUER)
    gable(0,-4.213,4.64,5.321,1.67,.48,WOOD)
    for s in S:
        box(s*3.52,-4.136,4.522,1.53,.363,.145,OAK)
    # Carved karahafu porch, with the same curve carried out over the roof.
    for y in (-4.682,-5.842):
        path([(3*i/12,y,4.754+1.398*cos(pi*i/24)**2) for i in range(-12,13)],.149,RED,6)
        leaf(0,y-.168,5.95,.518,GOLD)
    maple_roof(7.965,5.824,4.971,4.11,2.03,1.926,16,True,True)
    box(0,0,6.52,8.341,4.16,.965,WINE)
    maple_roof(5.708,3.657,7.431,3.14,.218,1.952,10,False,True)
    path([(-3.83,0,9.988),(-3.17,0,9.503),(3.17,0,9.503),(3.83,0,9.988)],.217,BRASS,6)
    moon(0,-.248,10.501,1.21)
    for s in S:
        for j in range(9):
            x=s*(2.14+.345*j)
            z=9.556-.228*j+.292*sin(j*1.5)
            leaf(x,-.35-.32*j,z,.51,[RED,'#f84724','#b81725'])





def crystal(x,y,z,h,r,lean=0):
    a.add(loft([[(x,y,z)],ring((x+lean*.21,y,z+h*.21),r*.77,6),
                ring((x+lean*.64,y,z+h*.64),r,6),[(x+lean,y,z+h)]]),ICE,'glow')
    lens(x+lean*.64,y-r,z+h*.64,r*.16,'#dcffff',.34,True)


def bridge(snow=False):
    # Both spans follow the sampled deck and handrail curves in propSolids.ts.
    radius=20 if snow else 4.5
    width=.87 if snow else 1.14
    def deck(x):
        return .05-2*(1-(x/20)**2) if snow else .12+1.68*cos(pi*.5*min(abs(x)/4.5,1))**1.15
    count=80 if snow else 28
    def cuts(n):
        return [radius*(i*2/n-1) for i in range(n+1)]
    xs=cuts(count)
    for idx,(x0,x1) in enumerate(zip(xs,xs[1:])):
        panels=[]
        for x in (x0,x1):
            y=width-(.014 if snow else .058)
            h=deck(x)
            panels.append([(x,-y,h-.154),(x,y,h-.154),(x,y,h),(x,-y,h)])
        a.add(loft(panels),[WOOD,CEDAR,OAK] if snow else [RED,LACQUER])
        if not idx%3:
            for side in S:
                drum(x0,side*y*.85,deck(x0),.039,.016,BRASS,5)
    if snow:
        for side in S:
            box(side*20.69,0,-.22,1.43,1.68,.27,CEDAR)
    else:
        for x in (-2.6,2.6):
            for y in (-.85,.85):
                box(x,y,-.6,.248,.248,deck(x)+.4,WINE)
                box(x,y,-.62,.389,.389,.68,PALE,.77)
    for side in S:
        y=side*width
        posts=cuts(24 if snow else 10)
        for dz,r,col in ((-.178,.148,WOOD if snow else WINE),(.44,.053,OAK if snow else RED),
                         (1.01 if snow else .92,.097,OAK if snow else RED),
                         (.948,.045,SNOW if snow else GOLD)):
            path([(x,y,deck(x)+dz) for x in posts],r,col,5)
        for i,x in enumerate(posts):
            z=deck(x)
            if 0<i<len(posts)-1:
                if snow:
                    beam((x,y,z-.21),(x,y,z+.99),.06,BRASS,5)
                    if i%4==0:
                        crystal(x,y,z+1,.47,.112)
                        drum(x,y,z+.889,.14,.164,BRASS,5)
                else:
                    box(x,y,z-.13,.137,.142,1.13,RED)
                    drum(x,y,z+.942,.122,.158,GOLD,6,.063)
                    leaf(x,side*1.278,z-.181,.241,GOLD)
                continue
            h=2.06 if snow else 1.35
            drum(x,y,z-.35,.215,h+.35,WOOD if snow else LACQUER,8,.173)
            for dz in (.11,.935,h-.11):
                drum(x,y,z+dz,.239,.105,BRASS if snow else GOLD)
            if snow:
                crystal(x,y,z+h,.845,.26)
                for sign in S:
                    crystal(x+sign*.144,y,z+h,.441,.098,sign*.125)
                banner(x,y*1.231,z+1.64,.531,1.373,True)
                beam((x-.324,y*1.204,z+1.695),(x+.324,y*1.204,z+1.695),.05,BRASS)
                beam((x,y,z+.9),(x*1.127,y*1.42,-1.556),.057,WOOD)
            else:
                lantern(x,y,z+1.662,.263,False)
                box(x,y,z+1.958,.688,.688,.165,BLUE,.23)
                lens(x,y,z+2.138,.109,GOLD,1)
        if not snow:
            for i in range(5):
                u=(i-2)*1.8
                path([(u+t*.9,y+side*.078,deck(u+t*.9)-.355+.177*t*t)
                      for t in (-1,-.5,0,.5,1)],.029,GOLD)
                leaf(u,y+side*.105,deck(u)-.358,.222,TIP)


def zen_bridge():
    bridge()


def mtn_rope_bridge():
    bridge(True)


def mountains_eyrie_camp():
    # Felt tent. The peak bows between two frost-covered A frames.
    def cloth(x,y):
        return (x,y,.055+1.989*(1-abs(x/1.669))**1.36+.192*y*y+.234)
    for s in S:
        for row in range(5):
            cols=[]
            for j in range(9):
                y=(j/4-1)*1.178
                p=[cloth(s*(row+i)*1.669/5,y) for i in range(2)]
                cols.append(p+[(x,y,z-.044) for x,y,z in p[::-1]])
            a.add(loft(cols),GOLD if row==4 else [DEEP,TEAL,'#20516d'])
        # End panels follow the canvas outline to the corner anchors.
        sections=[]
        for j in range(-5,6):
            u,y,z=cloth(j*1.669/5,s*1.056)
            sections.append([(u,y-.016,.014),(u,y+.016,.014),(u,y+.016,z),(u,y-.016,z)])
        a.add(loft(sections),DEEP)
        box(0,s*1.065,.049,2.752,.118,.551,TEAL)
        box(1.364*s,0,.013,.092,2.031,.409,DEEP)
        for sx in S:
            pts=[cloth(sx*j/5*1.669,s*1.22) for j in range(6)]
            path(pts,.084,OAK,6)
            path([(x,y,z+.082) for x,y,z in pts],.069,SNOW,6)
            drum(sx*1.579,s*1.054,-.179,.113,.694,WOOD,7)
            beam((sx*.789,s*1.219,1.234),(sx*1.789,s*1.179,.057),.027,BRASS)
            rays(sx*.769,1.199*s,.443,.207,TIP)
    gable(0,-1.136,.013,1.56,1.797,.053,SHADE)
    for s in S:
        path([(0,-1.19,1.927),(s*.37,-1.21,1.27),(s*.59,-1.225,.817),(s*.79,-1.238,.032)],
             [.046,.135,.104,.061],OAK,6)
        beam((0,-1.253,1.81),(s*.61,-1.218,1.075),.031,GOLD)
    # Tie the flag and hanging lantern into the ridge beam.
    drum(0,-1.392,2.384,.048,.294,WOOD,5)
    beam((0,-1.522,2.42),(0,1.526,2.42),.081,WOOD,7)
    lantern(0,-1.421,1.996,.201)
    rays(0,1.103,1.14,.565,GOLD)
    # Wind pennants, snow cap, packs and a coil of climbing rope.
    path([(.0,1.267,2.44),(.0,.66,2.295),(0,0,2.283),(0,-.66,2.291),(0,-1.269,2.488)],.11,SNOW,7)
    drum(.0,1.234,2.266,.049,.955,OAK)
    a.add(loft([[(0,y,3.192),(.032,y,3.192),(.025,y,z),(0,y,z)]
                for y,z in [(1.238,2.85),(1.65,2.918),(1.953,3.16)]]),RED)
    box(.998,-1.135,.0,.54,.45,.449,CEDAR)
    for i in range(5):
        drum(.998,-1.219,.469+i*.059,.233,.056,[OAK,GOLD],10)
    box(-.96,-1.12,.0,.445,.41,.404,WOOD,.8)
    lantern(-.96,-1.16,.615,.193,False)
    crystal(-1.386,-1.165,.06,.632,.111,-.13)


def drifts(x,y,z,r):
    for j in (-1,0,1):
        a.add(icov((x+j*r*.571,y,z),r*(.58 if j else .79),scale=(1,.69,.33)),SNOW)


def alpine_roof(x,y,z,w,d,h,small=False):
    # Concave shingle courses sweeping up at the gables. Snow slips down one eave.
    rows=4 if small else 7
    columns=4 if small else 6
    def pt(t,v,side):
        return (x+side*t*w,y+v*d,z+h*((1-t)**1.69+.11*abs(v)**4))
    for s in S:
        for i in range(rows):
            cols=[]
            for j in range(columns+1):
                v=j*2/columns-1
                p=[pt((i+k)/rows,v,s) for k in (0,1)]
                cols.append(p+[(u,b,l-.16) for u,b,l in p[::-1]])
            # Keep top quads and underside. Internal seams between courses need no walls.
            verts,faces=loft(cols)
            keep=[f for j,f in enumerate(faces) if j%4 in (0,2) or j>=4*columns
                  or (j%4==3 and i==0) or (j%4==1 and i==rows-1)]
            if s<0:
                keep=[f[::-1] for f in keep]
            a.add((verts,keep),[TEAL,'#255269','#327687','#295f71'] if i not in (0,rows-1) else SNOW,
                  recalc=False)
        for end in S:
            edge=[pt(i/rows,end,s) for i in range(rows+1)]
            path([(u,b,l-.114) for u,b,l in edge],.101 if small else .173,OAK,5)
            path([(u,b,l+.035) for u,b,l in edge],.076 if small else .142,SNOW,5)
        if not small:
            for j in (-3,-2,-1):
                u,v,l=pt(1,j*.204,s)
                drum(u,v,l-.333,.008,.366,'#b5d3f9',4,.104)


def mountains_tarnhollow_inn():
    # Original scale 1.4 in-world, timber walls inside a 7.2 x 8.6 m box.
    box(0,0,-.17,7.236,8.662,.952,STONE,.972)
    box(0,0,.769,7.131,8.536,3.156,CEDAR)
    box(0,0,3.814,7.377,8.753,.31,WOOD)
    # The gable follows the curved rafters, ending under the ridge tile.
    sections=[]
    for i in range(-7,8):
        x=i*.506
        z=4.135+3.483*(1-abs(x/4.273))**1.69
        sections.append([(x,-4.241,4.029),(x,4.241,4.029),(x,4.241,z),(x,-4.241,z)])
    a.add(loft(sections),[WOOD,CEDAR])
    alpine_roof(0,0,4.174,4.273,4.742,3.483)
    for s in S:
        for j in (-1,1):
            box(3.481*s,4.182*j,.572,.27,.285,3.506,WOOD)
            window(2.453*s,4.303*j,1.451,1.167,1.13,0 if j<0 else pi)
        for j in (-1,0,1):
            window(s*3.586,j*2.524,1.473,1.173,1.238,s*pi/2)
        box(s*3.537,0,.738,.295,8.719,.269,OAK)
        box(0,s*4.287,.731,7.239,.25,.258,OAK)
        box(0,s*4.287,3.195,7.239,.25,.222,WOOD)
        for j in (-1,1):
            beam((s*3.4,j*4.342,2.494),(s*2.571,j*4.342,3.821),.149,OAK)
            beam((s*2.975,j*4.333,4.157),(0,j*4.333,7.639),.157,OAK)
        banner(1.689*s,-4.551,3.869,.765,1.617,True)
        box(s*1.174,-4.471,.41,.261,.437,3.493,WOOD)
        lantern(s*1.174,-4.863,2.316,.222)
        drum(2.567*s,-4.674,.0,.385,.847,OAK,8,.451)
        for dz in (.155,.711):
            drum(2.567*s,-4.674,dz,.461,.087,DEEP)
        drifts(s*2.567,-4.674,.904,.519)
    stair_flight(0,-5.238,0,1.875,.965,.716,3,True)
    box(0,-4.433,.707,1.971,.303,2.234,SHADE)
    box(0,-4.606,.732,1.592,.081,2.255,OAK)
    for i in range(-2,3):
        box(i*.308,-4.664,.756,.034,.031,2.176,WOOD)
    path([(.97*cos(pi*i/10),-4.618,2.755+.704*sin(pi*i/10)) for i in range(11)],.129,BRASS,5)
    rays(0,-4.734,1.682,.304,GOLD,4)
    box(0,-4.346,4.064,.221,.332,3.512,OAK)
    # Antler crest, forked crown and compass.
    for s in S:
        path([(0,-4.759,4.107),(s*.914,-4.824,4.784),(s*1.471,-4.781,4.946),
              (s*2.022,-4.824,5.376),(s*2.241,-4.757,5.897)],
             [.172,.146,.115,.073,.009],TIP,6)
        for j in (0,1):
            u=.868+j*.717
            z=4.706+j*.367
            path([(s*u,-4.793,z),(s*(u-.079),-4.816,z+.41),(s*(u+.058),-4.77,z+.82)],
                 [.121,.074,.009],TIP,5)
    lens(0,-4.676,4.318,.543,BRASS)
    rays(0,-4.941,4.318,.445,TIP)
    # Diamond window in the loft. Glazing sits behind hewn radial muntins.
    path([(0,-4.42,5.729),(0,-4.49,5.729)],.619,OAK,8)
    path([(0,-4.48,5.729),(0,-4.537,5.729)],.482,SCREEN,8,True)
    for j in range(2):
        u=.386
        w=.386 if j else -.386
        beam((-u,-4.565,5.729-w),(u,-4.565,5.729+w),.062,WOOD)
    for side in S:
        box(1.69*side,-4.42,3.804,.94,.373,.099,OAK)
        box(1.17*side,-4.594,3.111,.134,.627,.112,BRASS)
        beam((side*1.44,-4.326,4.808),(side*1.44,-4.824,4.978),.079,WOOD)
        for y in (-2.422,0,2.422):
            box(3.487*side,y,-.02,.334,.357,.696,PALE,.942)
    box(-2.297,1.387,4.33,.848,.91,3.483,STONE)
    for z in (7.482,7.86):
        box(-2.297,1.387,z,1.121,1.153,.167,PALE)
    drifts(-2.297,1.387,8.089,.567)





def mtn_watchtower_ruin():
    # Retreating courses lead up from a ruined gate to an open observatory.
    box(0,0,-.327,6.337,6.408,6.355,'#534a69',.92)
    for angle in range(4):
        phi=pi*angle/2
        def at(u,v,z):
            return (u*cos(phi)-v*sin(phi),u*sin(phi)+v*cos(phi),z)
        for i in range(9):
            w=3.148-.029*i
            m=6+i%2
            for j in range(m):
                u=w*(2*(j+.5)/m-1)
                if angle==0 and abs(u)<1.6 and i<6:
                    continue
                box(*at(u,-w,i*.67-.103),2*w/m-.018,.381,.654,
                    STONE if i not in (0,8) else PALE,yaw=phi)
        beam(at(-3.08,-2.958,6.092),at(3.08,-2.958,6.092),.232,STONE)
        for j in range(6):
            box(*at((j-2.5)*1.06,-2.975,6.129),1.055,.625,.218,SNOW,.859,yaw=phi)
        for j in (-2.346,0,2.346):
            drum(*at(j,-2.926,6.152),.097,1.044,WOOD,6)
            drum(*at(j,-2.926,7.182),.154,.088,BRASS,6)
        beam(at(-2.412,-2.926,7.149),at(2.412,-2.926,7.149),.091,OAK)
    # Recessed arch and voussoirs.
    box(0,-3.223,.56,2.48,.231,2.624,SHADE)
    box(0,-3.35,.569,2.147,.067,2.429,WOOD)
    for i in range(9):
        x=(i-4)*.222
        box(x,-3.388,.573,.21,.031,2.214+sqrt(1.403-x*x),CEDAR)
    for s in S:
        for j in range(4):
            box(1.43*s,-3.307,j*.678,.55,.63,.649,PALE)
        for dz in (1.032,2.291):
            box(.641*s,-3.433,dz,.933,.139,.14,BLUE)
    for j in range(11):
        p=[]
        for t in (j+.025,j+.975):
            co,si=cos(t*pi/11),sin(t*pi/11)
            p.append([(r*co,y,2.714+r*si) for r,y in [(1.153,-3.65),(1.78,-3.65),
                                                      (1.78,-2.818),(1.153,-2.818)]])
        a.add(loft(p),PALE if j!=5 else BRASS)
    rays(0,-3.488,2.119,.665,GOLD)
    stair_flight(0,-4.471,.011,2.36,1.084,.61,3,True)
    for s in S:
        banner(s*2.39,-3.502,5.902,1.044,3.416,True)
        beam((s*2.39,-2.926,5.889),(s*2.39,-3.603,5.889),.09,WOOD)
        beam((s*2.39-.69,-3.511,5.87),(s*2.39+.69,-3.511,5.87),.084,GOLD)
        for j in range(4):
            x=s*(3.272+j*.417)
            h=1.49-j*.248
            a.add(icov((x,-2.728+.365*j,.077),h,scale=(1,1,1),jit=.084,rng=a.rng),STONE)
            drifts(x,-2.728+.365*j,h*.861,h*.741)
        for j in range(3):
            crystal(s*(3.693+.286*j),-3.514,.119,.9+j*.319,.216,s*(j-.6)*.147)
    # Open arcade. A broken return wall traces the line of the former parapet.
    for s in S:
        for t in S:
            x=1.771*s
            y=.564+1.771*t
            for i in range(6):
                box(x,y,6.001+.648*i,.735,.735,.642,STONE,.977)
            box(x,y,9.78,.871,.871,.253,PALE)
            box(x,y,6.034,.878,.871,.423,PALE)
            for j in range(2):
                box(s*2.777,1.987-.731*j,6.096,.611,.676,2.975-j*.953,STONE)
                box(s*2.777,1.987-.731*j,9.071-j*.953,.678,.773,.272,SNOW,.77)
        for v in range(2):
            pts=[]
            for i in range(13):
                u=1.765*cos(pi*i/12)
                j=1.766*s
                pts.append((j if v else u,.564+(u if v else j),9.063+1.544*sin(i*pi/12)))
            path(pts,.455,STONE,6)
    drum(0,.564,10.735,3.144,.471,STONE,12,3.326)
    drum(0,.564,11.196,3.334,.275,SNOW,12,3.113)
    for side in S:
        for j in (-1,1):
            x=side*3.113
            y=j*2.616
            box(x,y,-.11,.764,.747,6.041,STONE,.72)
            box(x,y,5.932,.869,.814,.325,PALE,.93)
            drifts(x,y,6.284,.453)
        for y in (-1.21,1.21):
            x=side*3.201
            box(x,y,2.199,.276,.739,2.721,PALE,.892)
            box(side*3.318,y,2.362,.112,.512,2.453,BLUE)
            box(side*3.377,y,2.506,.099,.199,2.062,ICE,glow=True)
            box(x,y,4.905,.48,.817,.201,SNOW,.56)
        banner(side*1.48,3.471,5.844,1.151,3.96,True)
        beam((side*1.48,2.996,5.862),(side*1.48,3.572,5.862),.087,WOOD)
        beam((side*1.48-.729,3.472,5.861),(side*1.48+.729,3.472,5.861),.082,GOLD)
    for j in range(12):
        x=2.758*cos(tau*j/12)
        y=.564+2.758*sin(tau*j/12)
        drum(x,y,11.271,.079,1.562,BRASS,6)
        if j%2:
            drum(x,y,9.891,.025,.983,'#b9d3f9',4,.170)
    drum(0,.564,11.347,1.371,.497,BLUE,10,.976)
    crystal(0,.564,11.611,4.058,1.09)
    for j in range(3):
        z=12.721+.116*j
        path([(2.73*cos(tau*k/24),.564+2.73*sin(tau*k/24),z) for k in range(25)],
             .137,GOLD if j!=1 else BRASS,6)
    for i in range(8):
        t=i*pi/4
        x=2.72*cos(t)
        y=.564+2.72*sin(t)
        drum(x,y,12.891,.256,.233,BRASS)
        crystal(x,y,13.097,.941,.233)
    lens(0,-2.34,12.867,.736,BRASS)
    rays(0,-2.666,12.867,.572,TIP)


MODELS = {
    'zen_temple': 10000, 'zen_pagoda': 10000, 'zen_torii': 10000, 'zen_bridge': 10000,
    'zen_temple_steps': 4000, 'mtn_watchtower_ruin': 10000, 'mountains_tarnhollow_inn': 4000,
    'mountains_eyrie_camp': 3000, 'mtn_rope_bridge': 10000, 'mtn_steps': 4000,
}


if __name__ == '__main__':
    for name in ek.only_args() or MODELS:
        ek.reset()
        a=Acc(759)
        globals()[name]()
        obj=a.build(name,.036)
        paint_highlands(obj,a,not name.startswith('zen_'))
        print('COUNTS',name,ek.triangles(obj),tuple(round(x,3) for x in obj.dimensions),flush=True)
        unwrap(obj, name)
        ek.export_prop(obj,'enchanted',name,MODELS[name])
