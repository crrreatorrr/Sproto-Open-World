"""UV layout shared with pelts.mjs. UVs are recorded before reduction."""
from math import acos, pi
from carving import Carving, vec, Euler, tau, cos, sin


class PaintedAnimal(Carving):
    def __init__(self,name):
        super().__init__(name)
        self.samples = {}
        self.eyes = []

    def panel(self,start=0,*,front=False,top=False,detail=False,scale=1):
        """Project one continuous swatch over a flank, wing or head.

        A slight bias lets the texture turn over the spine and cheeks.
        Body markings occupy the upper panel. Preserve their position
        regardless of the length of a tail, antlers or other appendages.
        """
        coords = []
        for x,y,z in self.points[start:]:
            u = abs(x) if top else x if front else z+.072*x
            v = z if top else y+.122*abs(x)
            coords.append((u,v))
        left,low = map(min,zip(*coords))
        right,high = map(max,zip(*coords))
        w,h = (150,101) if detail else (247,135)
        cx,cy = (151,200) if detail else (128,72)
        for i,(u,v) in enumerate(coords,start):
            self.samples[i] = (cx+w*scale*((u-left)/max(.0001,right-left)-.5),
                               cy+h*scale*((high-v)/max(.0001,high-low)-.5))

    def barrel(self,sides):
        # Follow arc length from spine to belly so spots and individual
        # locks avoid stretching across the tops of curved backs.
        self.panel()
        for i,(x,y) in self.samples.items():
            a = abs((i%sides)*2/sides-1)
            self.samples[i] = (x,4+136*a)

    def flank(self,start,z0,z1,h,d):
        # Continue the pattern across the overlap at a shoulder or haunch.
        for i in range(start,len(self.points)):
            a,b,c = self.points[i]
            u = (c+.072*a-z0)/(z1-z0)
            v = acos(max(-1,min(1,(b-h)/d)))/pi
            self.samples[i] = (5+246*min(1,max(0,u)),4+135*v)
            self.colours[i] = vec((1,1,1))*(1-.19*v)

    def bare(self,start):
        for i in range(start,len(self.points)):
            self.samples[i] = (248,248)

    def coat_uv(self,mesh):
        uv = mesh.uv_layers.new(name='Pelt')
        for loop in mesh.loops:
            i = loop.vertex_index
            if i in self.samples:
                x,y = self.samples[i]
            elif self.name in ('cow','deer','goat','sheep','lost_lamb','cat','rabbit','snow_hare','squirrel','otter','marmot'):
                a,b,c = self.points[i]
                x,y = 34+29*sin(7*c+3*a),167-18*sin(6*b-.6*a)
            else:
                # Small parts have the same fur density on both sides.
                a,b,c = self.points[i]
                x = 153+74*sin(2.73*c+1.44*a)
                y = 200-48*sin(3.64*b-.63*a-.83)
            uv.data[loop.index].uv = (x/256,1-y/256)

    def gaze(self,p,r,yaw,roundness=1):
        # A buried rim closes the gap between the cornea and the skull.
        start = len(self.points)
        m = Euler((0,yaw,0)).to_matrix()
        n = 9
        prev = None
        for size,z in [(1.19,-.72),(1.056,.12)]:
            row = []
            for j in range(n):
                a = tau*j/n
                u,v = size*cos(a),size*sin(a)
                i = self.point(vec(p)+m@vec((u*r,v*r*roundness,r*z)),'ffffff')
                self.samples[i] = (32+25.6*u,224-25.6*v)
                row.append(i)
            if prev:
                self.join(prev,row)
            prev = row
        centre = self.point(vec(p)+m@vec((0,0,r*.461)),'ffffff')
        self.samples[centre] = (32,224)
        for j in range(n):
            self.faces.append((prev[j-1],prev[j],centre))
        self.eyes.extend(range(start,len(self.points)))
