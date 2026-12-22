"""Budgeted surfaces for rigid instanced figures and wildlife."""
from forms import *


class Carving(Model):
    def loft(self, rings, n, rot=(0,0,0), shape=None, phase=0, closed=True):
        """Rings of (centre, width, depth, colour). Zero radii make a single pole."""
        mat = Euler(rot).to_matrix()
        prev = []
        for k,(p,w,d,c) in enumerate(rings):
            row = []
            for j in range(n if w else 1):
                a = tau*j/n+phase
                v = vec((w*sin(a),0,d*cos(a)))
                col = linear(c)
                if shape:
                    v,col = shape(v,col,k,j,a)
                row.append(self.point(vec(p)+mat@v,col))
            if prev:
                if min(len(prev),len(row))==1:
                    for j in range(n):
                        f = (prev[0],row[(j+1)%n],row[j]) if len(prev)==1 else (prev[j],prev[(j+1)%n],row[0])
                        self.faces.append(f)
                else:
                    self.join(prev,row)
            elif len(row)>1 and closed:
                self.faces.append(row[::-1])
            prev = row
        if len(prev)>1 and closed:
            self.faces.append(prev)

    def bulb(self,p,size,c,n=6,r=2,rot=(0,0,0),shape=None):
        mat = Euler(rot).to_matrix()
        rows = []
        for j in range(r+2):
            a = j*pi/(r+1)
            f = sin(a) if 0<j<=r else 0
            center = vec(p)+mat@vec((0,-size[1]*cos(a),0))
            rows.append((center,size[0]*f,size[2]*f,linear(c)*(.96-.18*cos(a))))
        self.loft(rows,n,rot,shape)

    def sweep(self,pts,rs,c,n=5,ends=False):
        """Ends inside adjacent geometry can stay open. Taper a tip to zero for a point."""
        pts = list(map(vec,pts))
        last = []
        for k,(p,r) in enumerate(zip(pts,rs)):
            axis = (pts[min(k+1,len(pts)-1)]-pts[max(k-1,0)]).normalized()
            u = (axis.orthogonal() if not k else u-axis*axis.dot(u)).normalized()
            v = axis.cross(u)
            tint = linear(c[k] if isinstance(c,list) else c)
            if not r:
                tip = self.point(p,tint)
                for j in range(n):
                    self.faces.append((last[j],last[(j+1)%n],tip))
                return
            row = [self.point(p+r*(u*cos(tau*j/n)+v*sin(tau*j/n)),tint*(.97+.073*cos(tau*j/n))) for j in range(n)]
            if last:
                self.join(last,row)
            elif ends:
                self.faces.append(row[::-1])
            last = row
        if ends:
            self.faces.append(last)

    def inset(self,p,w,h,c,yaw=0,n=6,raise_by=.004,tilt=0):
        """Low-relief decoration on a front-facing surface."""
        mat = Euler((0,yaw,tilt)).to_matrix()
        rim = [self.point(vec(p)+mat@vec((w*cos(j*tau/n),h*sin(j*tau/n),0)),linear(c)*.86) for j in range(n)]
        center = self.point(vec(p)+mat@vec((0,0,raise_by)),c)
        for j in range(n):
            self.faces.append((rim[j],rim[(j+1)%n],center))

    def gaze(self,p,r,yaw,iris='834520',roundness=1):
        """Eye socket, warm iris, pupil and a pin of reflected light."""
        start = len(self.points)
        m = Euler((0,yaw,0)).to_matrix()
        for z,radius,color in [(-.21,1.22,'372127'),(.06,1,iris),(.25,.75,'201724')]:
            self.inset(vec(p)+m@vec((0,0,r*z)),radius*r,radius*r*roundness,color,yaw,8,.18*r)
        self.inset(vec(p)+m@vec((-.24*r,.34*r,.449*r)),.225*r,.22*r,'fffbdf',yaw,5,.05*r)
        self.eyes = getattr(self,'eyes',[])+list(range(start,len(self.points)))
