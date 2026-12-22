"""Mesh drawing tools. Design coordinates are game space, X right, Y up, +Z forward."""
import json
from pathlib import Path
from math import cos, sin, tau, pi, sqrt
from mathutils import Vector, Euler
from mathutils.bvhtree import BVHTree
import bpy

HUMAN_UVS = json.loads(Path(__file__).with_name('islands.json').read_text())

def vec(p):
    return Vector(p)

def linear(c):
    return vec([(x/255)**2.2 for x in bytes.fromhex(c)]) if isinstance(c,str) else c

def blend(c,d,t):
    return linear(c).lerp(linear(d),t)

def blender(p):
    return vec((p[0],-p[2],p[1]))

class Model:
    def __init__(self, name):
        self.name = name
        self.points, self.colours, self.faces, self.groups = [], [], [], {}
        self.bones = {}
        self.uvs = {}
        self.part = 'Hips'

    def bone(self,name,at,parent=None):
        self.part = name
        self.bones[name] = (vec(at),parent)

    def point(self,p,c):
        i = len(self.points)
        self.groups.setdefault(self.part,[]).append(i)
        self.points.append(vec(p))
        self.colours.append(linear(c))
        return i

    def join(self,a,b):
        for i in range(len(a)):
            j = (i+1)%len(a)
            self.faces.append((a[i],a[j],b[j],b[i]))

    def lathe(self, pos, rows, n=12, rot=(0,0,0), ripple=0, phase=0, style=None, paint=None):
        origin = vec(pos)
        mat = Euler(rot).to_matrix()
        last = []
        for k,(y,w,d,c) in enumerate(rows):
            row = []
            for i in range(n):
                t = i*tau/n+phase
                scale = 1+ripple*(-1 if i%2 else 1)
                pigment = linear(c)*(.78 if ripple and i%2 else 1)
                p = vec((w*sin(t)*scale,y,d*cos(t)*scale))
                if style:
                    p,pigment = style(p,pigment,k,i,t)
                row.append(self.point(origin+mat@p,pigment))
                if paint:
                    level = (y-rows[0][0])/(rows[-1][0]-rows[0][0])
                    self.uvs[row[-1]] = (paint, ((i+n//2)%n)/n, level)
            if last:
                self.join(last,row)
            else:
                self.faces.append(row[::-1])
            last = row
        self.faces.append(last)

    def oval(self,p,size,c,n=8,r=4,rot=(0,0,0),style=None,paint=None):
        a,b,d = size
        rows = []
        for j in range(r):
            t = (1.05 if r==3 else 1.21)*(2*j/(r-1)-1)
            rows.append((b*sin(t),a*cos(t),d*cos(t),linear(c)*(.85+.26*sin(t))))
        self.lathe(p,rows,n,rot,style=style,paint=paint)

    def path(self,points,radii,c,n=6,paint=None):
        """Swept round profile with parallel transported radial axes."""
        path = [vec(p) for p in points]
        last = []
        for k,p in enumerate(path):
            axis = (path[min(k+1,len(path)-1)]-path[max(0,k-1)]).normalized()
            u = (axis.orthogonal() if not k else u-axis*axis.dot(u)).normalized()
            w = axis.cross(u)
            radius = radii[k] if isinstance(radii,list) else radii
            col = c[k] if isinstance(c,list) else c
            row = [self.point(p+radius*(cos(i*tau/n)*u+sin(i*tau/n)*w),
                              linear(col)*(.9+.11*cos(i*tau/n))) for i in range(n)]
            if paint:
                for i,idx in enumerate(row):
                    self.uvs[idx] = (paint,i/n,k/(len(path)-1))
            if last:
                self.join(last,row)
            else:
                self.faces.append(row[::-1])
            last = row
        self.faces.append(last)

    def loop(self,p,rx,ry,r,c,n=14,rot=(0,0,0),sides=5):
        m = Euler(rot).to_matrix()
        self.path([vec(p)+m@vec((rx*cos(i*tau/n),ry*sin(i*tau/n),0)) for i in range(n+1)],r,c,sides)

    def box(self,p,size,c,rot=(0,0,0),paint=None):
        a,b,d = size
        self.lathe(p,[(-b,a*1.414,d*1.414,linear(c)*.63),(b,a*1.414,d*1.414,c)],4,rot,phase=pi/4,paint=paint)

    def finish(self,collection,height=None,length=None,centred=False,wide=1):
        ps = self.points
        low = min(p.y for p in ps)
        high = max(p.y for p in ps)
        back,front = min(p.z for p in ps),max(p.z for p in ps)
        scale = height/(high-low) if height else length/(front-back) if length else 1
        def transform(p):
            return blender((p.x*wide,p.y-((low+high)/2 if centred else low),
                            p.z-((back+front)/2 if length else 0)))*scale
        pts = [transform(p) for p in ps]
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(pts,[],self.faces)
        for f in me.polygons:
            f.use_smooth = True
        if hasattr(self,'coat_uv'):
            self.coat_uv(me)
        if self.uvs:
            # Island bounds in atlas pixels, with the seam hidden down the back.
            human = self.name!='crowd_lanternSpirit'
            if human:
                tiles = dict(HUMAN_UVS,bag=HUMAN_UVS['leather'],plain=(116,209,64,31))
            else:
                tiles = {'coat':(0,0,256,96)}
            uv = me.uv_layers.new(name='Tailoring')
            for face in me.polygons:
                coords = [self.uvs.get(i) for i in face.vertices]
                seam = coords[0] and max(a[1] for a in coords)-min(a[1] for a in coords) > .5
                for idx,item in zip(face.loop_indices,coords):
                    x,y = (103,245) if human else (244,246)
                    if item and item[0]=='portrait':
                        # Both side margins have the same skin tone. At the
                        # back seam and the crown, sample only the margin.
                        _,u,v = item
                        if seam or len(coords)>4:
                            u = 0
                        l,t,w,h = tiles['portrait']
                        x,y = l+2+u*(w-4),t+2+(1-v)*(h-4)
                    elif item and len(coords)>4:
                        # Solid lining on the inside of hems and brims.
                        l,t,w,h = tiles[item[0]]
                        x,y = l+w*.21,t+h*.4
                    elif item:
                        tile,u,v = item
                        if tile=='sleeve':
                            v = 1-v
                        if tile=='bag':
                            # Unfold each face of the satchel independently.
                            corner = idx-face.loop_start
                            u,v = (0,1,1,0)[corner],(0,0,1,1)[corner]
                        elif seam and u < .5:
                            u += 1
                        l,t,w,h = tiles[tile]
                        x,y = l+2+u*(w-4),t+2+(1-v)*(h-4)
                    uv.data[idx].uv = (x/256,1-y/256)
        me.update()
        bvh = BVHTree.FromPolygons(pts,self.faces)
        paint = me.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='POINT')
        reach = (high-low)*scale*.085
        for v,a,c in zip(me.vertices,paint.data,self.colours):
            n = v.normal
            u = n.orthogonal().normalized()
            w = n.cross(u)
            dark = 0
            for j in range(6):
                d = (n+(u*cos(j*2.4)+w*sin(j*2.4))*(.32+.31*j)).normalized()
                dist = bvh.ray_cast(v.co+n*reach*.012,d,reach)[3]
                if dist is not None:
                    dark += (1-dist/reach)*.084
            a.color = (*[min(1,x*(1-dark)*1.12) for x in c],1)
        # Sharp-edged coat markings use separate colours on either side of the border.
        if getattr(self,'patches',None):
            tint = me.color_attributes.new(name='Markings',type='BYTE_COLOR',domain='CORNER')
            for f in me.polygons:
                dye = linear(self.patches.get(f.index,'ffffff'))
                for i in f.loop_indices:
                    col = paint.data[me.loops[i].vertex_index].color
                    tint.data[i].color = (*(dye[j]*col[j] for j in range(3)),1)
            me.color_attributes.remove(paint)
            me.color_attributes['Markings'].name = 'Paint'
            me.color_attributes.active_color_index = 0
        me.materials.append(bpy.data.materials['Paint'])
        obj = bpy.data.objects.new(self.name,me)
        collection.objects.link(obj)
        tris = sum(len(f)-2 for f in self.faces)
        print('Mesh',self.name,tris,flush=True)
        if not self.bones:
            return [obj]
        rig = bpy.data.objects.new(self.name+' rig',bpy.data.armatures.new(self.name))
        collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='EDIT')
        bones = rig.data.edit_bones
        for name,(at,parent) in self.bones.items():
            b = bones.new('mixamorig:'+name)
            b.head = transform(at)
            b.tail = b.head+vec((0,.09,0))
            if parent:
                b.parent = bones['mixamorig:'+parent]
        motion = getattr(self,'motion',None)
        if motion:
            import animal_rig
            animal_rig.align(self,bones,transform,scale)
        bpy.ops.object.mode_set(mode='OBJECT')
        assert self.groups.keys() <= self.bones.keys()
        for name in self.bones:
            idx = self.groups.get(name,[])
            group = obj.vertex_groups.new(name='mixamorig:'+name)
            if motion and getattr(self,'weights',None):
                idx = [i for i in idx if i not in self.weights]
            if idx:
                group.add(idx,1,'REPLACE')
        if motion:
            animal_rig.bind(self,obj)
        for i in getattr(self,'hem',[]):
            p = self.points[i]
            influence = min(.86,max(0,(1.44-p.y)/1.15))
            if influence:
                obj.vertex_groups['mixamorig:Spine'].add([i],1-influence,'REPLACE')
                bias = max(0,min(1,.5+p.x*.95))
                for side,w in [('Left',bias),('Right',1-bias)]:
                    obj.vertex_groups['mixamorig:'+side+'UpLeg'].add([i],influence*w,'REPLACE')
        obj.parent = rig
        obj.modifiers.new(name='Skin',type='ARMATURE').object = rig
        rig.animation_data_create()
        if motion:
            animal_rig.animate(self,rig,scale)
            bpy.context.scene.frame_set(0)
            return [obj,rig]
        for clip in (['idle','walk'] if 'LeftUpLeg' in self.bones else ['idle']):
            walk = clip=='walk'
            frames = 24 if walk else 72
            for name in self.bones:
                b = rig.pose.bones['mixamorig:'+name]
                b.rotation_mode='XYZ'
                for i in range(17):
                    t = tau*i/16
                    beat = sin(t)
                    s = 1 if name.startswith('Left') else -1
                    pitch = yaw = roll = dy = 0
                    if name=='Hips':
                        dy = -.055*sin(t)**2 if walk else 0
                        yaw = .055*beat if walk else 0
                    elif name=='Spine':
                        pitch = (.055 if walk else 0)+.022*beat
                        yaw = -.115*beat if walk else .034*beat
                        dy = .009*beat
                    elif name=='Head':
                        pitch = -.033*sin(t+.6)
                        yaw = .06*beat if walk else .115*sin(t)
                        roll = .03*cos(t)
                    elif name.endswith('UpLeg') and walk:
                        pitch = s*(.276 if getattr(self,'long',False) else .36)*beat-.06
                    elif name.endswith('Leg') and walk:
                        pitch = .085+.49*max(0,s*cos(t))
                    elif name.endswith('Foot') and walk:
                        pitch = -.16*max(0,s*cos(t))
                    elif name.endswith('Arm'):
                        pitch = s*(.16 if walk else .024)*beat
                    elif name=='Tail':
                        yaw = .34*sin(t*2)
                    elif name.startswith('Cap'):
                        roll = .1*sin(t+int(name[-1]))
                        dy = .025*sin(t+int(name[-1]))
                    else:
                        continue
                    b.rotation_euler = (pitch,-roll,yaw)
                    b.location = (0,0,dy)
                    b.keyframe_insert('rotation_euler',frame=i*frames/16)
                    b.keyframe_insert('location',frame=i*frames/16)
            data = rig.animation_data
            action = data.action
            action.name = self.name+' '+clip
            data.action = None
            track = data.nla_tracks.new()
            track.name = clip
            track.strips.new(clip,0,action)
            track.mute = walk
        bpy.context.scene.frame_set(0)
        return [obj,rig]
