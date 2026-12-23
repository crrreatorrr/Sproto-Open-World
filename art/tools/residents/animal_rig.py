"""Animal joints, skin weights and reusable in-place animation tracks."""
from math import tau
from mathutils import Euler, Vector
from forms import blender


def align(model, bones, transform, scale):
    # Point each shaft along the chain in the editable file. Choose the
    # centreline over the first leg when a parent has several children.
    for name,(pivot,parent) in model.bones.items():
        bone = bones['mixamorig:'+name]
        children = [p for p,q in model.bones.values() if q == name and (p-pivot).length > .001]
        if children:
            bone.tail = transform(min(children,key=lambda p: abs(p.x-pivot.x)))
        else:
            axis = pivot-model.bones[parent][0] if parent else Vector((0,0,1))
            if axis.length < .001:
                axis = Vector((0,0,1))
            bone.tail = bone.head+blender(axis.normalized())*(.083*scale)


def bind(model, obj):
    weights = getattr(model,'weights',{})
    for i,parts in weights.items():
        assert 1 <= len(parts) <= 4 and min(parts.values()) >= 0
        total = sum(parts.values())
        for name,w in parts.items():
            if w:
                obj.vertex_groups['mixamorig:'+name].add([i],w/total,'REPLACE')
    assert all(v.groups for v in obj.data.vertices), model.name


def animate(model, rig, scale):
    motion = model.motion
    # Convert local game-space offsets to the rest frame of each joint.
    # This leaves animation authoring independent of the bone roll.
    axes = Euler((tau/4,0,0)).to_quaternion()
    joints = []
    for name in model.bones:
        b = rig.pose.bones['mixamorig:'+name]
        b.rotation_mode = 'QUATERNION'
        basis = b.bone.matrix_local.to_quaternion().inverted() @ axes
        joints.append((name,b,basis))
    for index,(clip,frames) in enumerate(motion.clips(model).items()):
        samples = min(frames,getattr(motion,'sample_limit',32))
        for i in range(samples+1):
            t = tau*(i%samples)/samples
            frame = frames*i/samples
            for name,b,basis in joints:
                pitch,yaw,roll,dx,dy,dz = motion.pose(model,clip,name,t)
                q = Euler((pitch,yaw,roll),'XYZ').to_quaternion()
                b.rotation_quaternion = basis @ q @ basis.inverted()
                b.location = basis @ Vector((dx,dy,dz))*scale
                b.keyframe_insert('rotation_quaternion',frame=frame)
                b.keyframe_insert('location',frame=frame)
        data = rig.animation_data
        action = data.action
        action.name = model.name+' '+clip
        data.action = None
        track = data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip,0,action)
        strip.extrapolation = 'NOTHING'
        track.mute = index != 0
