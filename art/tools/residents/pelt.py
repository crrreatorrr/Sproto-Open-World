"""UV layout shared with pelts.mjs. UVs are recorded before reduction."""
from math import acos, pi
from mathutils.bvhtree import BVHTree
from carving import Carving, vec, Euler, tau, cos, sin


class PaintedAnimal(Carving):
    def __init__(self,name):
        super().__init__(name)
        self.samples = {}
        self.eyes = []
        self.lids = {}
        self.refine = name not in ('hen','duck','pigeon','gull','egret','crow','eagle','bee')

    def seat_eyes(self,mesh):
        # A conforming cornea instead of a cylindrical eyeball. Seat its
        # perimeter on the final cheek surface, including after reduction.
        if not self.lids:
            return
        layer = mesh.uv_layers.active.data
        coords = {loop.vertex_index:layer[loop.index].uv.copy() for loop in mesh.loops
                if layer[loop.index].uv.x<.25 and layer[loop.index].uv.y<.25}
        lips = {loop.vertex_index for loop in mesh.loops
                if layer[loop.index].uv.x>.975 and layer[loop.index].uv.y<.025}
        surface = BVHTree.FromPolygons([v.co for v in mesh.vertices],
            [f.vertices[:] for f in mesh.polygons if not any(i in coords or i in lips for i in f.vertices)])
        # Model space +Z becomes Blender -Y. Fit both sides of the
        # crease to the new muzzle instead of leaving a floating stroke.
        forward = vec((0,-1,0))
        for i in lips:
            v = mesh.vertices[i]
            point = surface.ray_cast(v.co+forward*.07,-forward,.14)[0]
            if point is not None:
                v.co = point+forward*.0014
        for i in coords:
            v = mesh.vertices[i]
            direction,r = self.lids[v.co.x>0]
            point,normal,_,_ = surface.ray_cast(v.co+direction*r*.7,-direction,r*1.9)
            if point is not None and normal.dot(direction)>.12:
                uv = coords[i]
                lift = .33 if abs(uv.x-.125)+abs(uv.y-.125)<.03 else .115
                v.co = point+direction*(r*lift)
        mesh.update()

    def preserve_surface(self,mesh,protect):
        if self.lids:
            scale = (max(v.co.y for v in mesh.vertices)-min(v.co.y for v in mesh.vertices))/(
                max(p.z for p in self.points)-min(p.z for p in self.points))
            self.lids = {side:(v,r*scale) for side,(v,r) in self.lids.items()}
        # Interpolate the sculpt's normal field through the edge collapses.
        # This keeps a round cheek round even on a five-sided ring.
        field = mesh.attributes.new('Sculpt normals','FLOAT_VECTOR','POINT')
        for src,dst in zip(mesh.vertices,field.data):
            dst.vector = src.normal
        if self.name in ('cow','goat','sheep','deer','lost_lamb'):
            # Preserve the boundary between hoof and pastern during reduction.
            protect.add([i for i,p in enumerate(self.points) if p.y < .08],.495,'REPLACE')
            if self.knees:
                protect.add(self.knees,1,'REPLACE')

    def restore_surface(self,mesh):
        self.seat_eyes(mesh)
        field = mesh.attributes['Sculpt normals']
        normals = []
        for src,v in zip(field.data,mesh.vertices):
            target = src.vector.normalized()
            alignment = target.dot(v.normal)
            normals.append(v.normal.lerp(target,min(.87,max(0,alignment))).normalized())
        mesh.attributes.remove(field)
        mesh.normals_split_custom_set_from_vertices(normals)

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
        # Snails and the original flying models keep a buried rim.
        start = len(self.points)
        m = Euler((0,yaw,0)).to_matrix()
        # A shallower cornea under an arched lid, with a small tilt at
        # the outer canthus. Round aquatic eyes keep their circular rim.
        soft = self.refine and self.name not in ('frog','koi','canal_fish','salmon','jump_fish','glow_snail')
        n = 10 if soft else 9
        prev = None
        if self.refine and self.name!='glow_snail':
            self.lids[p[0]>0] = (vec((sin(yaw),-cos(yaw),0)),r)
        rim = [(1,.035)] if self.lids else [(1.19,-.72),(1.056,.12)]
        for size,z in rim:
            row = []
            for j in range(n):
                a = tau*j/n
                u,v = size*cos(a),size*sin(a)
                dx,dy = u,v*roundness
                if soft:
                    dx *= 1.064
                    dy = v*(.89+.12*max(0,v))+.095*u*(1 if yaw>0 else -1)
                i = self.point(vec(p)+m@vec((dx*r,dy*r,r*z)),'ffffff')
                self.samples[i] = (32+25.6*u,224-25.6*v)
                row.append(i)
            if prev:
                self.join(prev,row)
            prev = row
        centre = self.point(vec(p)+m@vec((0,0,r*(.255 if soft else .461))),'ffffff')
        self.samples[centre] = (32,224)
        for j in range(n):
            self.faces.append((prev[j-1],prev[j],centre))
        self.eyes.extend(range(start,len(self.points)))
