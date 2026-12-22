"""Blender 5.2 batch entry point."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
sys.dont_write_bytecode = True
from people import *
from crowd import Crowd,ROLES
from fauna import Fauna
from centaur import Warden
from wildlife import Companion,KINDS
args = sys.argv[sys.argv.index('--')+1:]
folder = Path(args[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start, scene.frame_end = 0,72
mat = bpy.data.materials.new('Paint')
mat.use_nodes = True
nodes = mat.node_tree.nodes
shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
colour = nodes.new('ShaderNodeVertexColor')
colour.layer_name = 'Paint'
colour.location = (-360,260)
mat.node_tree.links.new(colour.outputs[0],shader.inputs['Base Color'])
shader.inputs['Roughness'].default_value = .79

def group(label):
    g = bpy.data.collections.new(label)
    scene.collection.children.link(g)
    return g

def export(model,collection,x,y,**options):
    objects = model.finish(collection,**options)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[-1]
    # Keep the full source mesh in the editable scene. Collapse can leave
    # coincident faces on thin details, so validate the game mesh before export.
    source = None
    if isinstance(model,Fauna):
        limit = 400 if model.name in ['glow_snail','bee','bat'] else 800 if model.name=='lost_lamb' else 650
        tris = sum(len(f)-2 for f in model.faces)
        if tris>limit:
            obj = objects[0]
            # Reduce in the bind pose. Decimation interpolates the joint
            # groups along with the UVs. Never bake a frame of the idle.
            skin = obj.modifiers['Skin']
            skin.show_viewport = False
            reduction = obj.modifiers.new(name='Population budget',type='DECIMATE')
            reduction.ratio = (limit-4)/tris
            reduction.use_collapse_triangulate = True
            if getattr(model,'eyes',None):
                protect = obj.vertex_groups.new(name='Preserve details')
                protect.add(list(range(len(model.points))),.12,'REPLACE')
                for indices,weight in getattr(model,'details',[]):
                    protect.add(indices,.12+.56*weight,'REPLACE')
                if model.refine:
                    model.preserve_surface(obj.data,protect)
                protect.add(model.eyes,1,'REPLACE')
                reduction.vertex_group = protect.name
                reduction.vertex_group_factor = 7
                reduction.invert_vertex_group = True
            deps = bpy.context.evaluated_depsgraph_get()
            reduced = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
            reduced.validate()
            reduced.update()
            if model.refine and model.eyes:
                model.restore_surface(reduced)
                obj.data.attributes.remove(obj.data.attributes['Sculpt normals'])
                model.seat_eyes(obj.data)
            obj.modifiers.remove(reduction)
            source = obj.data
            obj.data = reduced
            skin.show_viewport = True
            bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=str(folder/(model.name+'.glb')),use_selection=True,
        export_apply=len(objects)==1,export_format='GLB',export_vertex_color='ACTIVE',export_yup=True,export_texcoords=True,
        export_animation_mode='NLA_TRACKS',export_animations=len(objects)>1,export_force_sampling=True,
        export_frame_range=False,export_skins=True,export_anim_slide_to_zero=True)
    if source is not None:
        obj.data = source
        bpy.data.meshes.remove(reduced)
    if (model.uvs or hasattr(model,'coat_uv')) and len(args)>1:
        # Keep material preview and exported GLB in sync. Embed the atlas in the blend.
        cloth = mat.copy()
        cloth.name = model.name+(' coat' if isinstance(model,Fauna) else ' textiles')
        tree = cloth.node_tree
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(folder/(model.name+'.png')))
        tex.image.pack()
        tex.location = (-670,-20)
        vertex = tree.nodes.get(colour.name)
        vertex.location = (-670,260)
        mult = tree.nodes.new('ShaderNodeMixRGB')
        mult.blend_type = 'MULTIPLY'
        mult.inputs[0].default_value = 1
        mult.location = (-310,260)
        tree.links.new(vertex.outputs[0],mult.inputs[1])
        tree.links.new(tex.outputs[0],mult.inputs[2])
        tree.links.new(mult.outputs[0],tree.nodes.get(shader.name).inputs['Base Color'])
        if model.name=='npc_talking_mushrooms':
            glow = tree.nodes.new('ShaderNodeTexImage')
            glow.image = bpy.data.images.load(str(folder/(model.name+'-glow.png')))
            glow.image.pack()
            glow.location = (-670,-350)
            bsdf = tree.nodes.get(shader.name)
            bsdf.inputs['Emission Color'].default_value = (.48,.112,.61,1)
            tree.links.new(glow.outputs[0],bsdf.inputs['Emission Strength'])
        objects[0].data.materials[0] = cloth
    objects[-1].location = (x,y,0)

residents = group('Villagers')
for i,(key,(*_,h,w)) in enumerate(CAST.items()):
    if key in ('rowan','alder'):
        model = Warden('npc_'+key)
        model.make()
        export(model,residents,6.9,2.5 if key=='rowan' else 5.25,height=h)
        continue
    model = Person('npc_'+key)
    model.make(key)
    export(model,residents,(i%6-2.5)*2.08,5-i//6*2.5,height=h,wide=w)


animals = group('Wildlife and companions')
idx = 0
for family,names in KINDS.items():
    for name in names.split():
        m = Companion(name) if name.startswith('npc_') else Fauna(name)
        if isinstance(m,Fauna):
            if family in ('herd','runner'):
                import mammal_motion as motion
            else:
                import wildlife_motion as motion
            m.motion = motion
        elif name=='npc_nobu':
            import akita_motion
            m.motion = akita_motion
        getattr(m,family)()
        options = {'length':1,'centred':family=='fish' or name in ['eagle','bee','bat']}
        if name=='npc_nobu':
            options = {'height':1.15}
        elif name=='npc_talking_mushrooms':
            options = {'height':1.1}
        elif name=='lost_lamb':
            options = {'length':.7}
        export(m,animals,(idx%6-2.5)*2.08,-2.5-idx//6*2.08,**options)
        idx += 1

crowd = group('Crowd')
for idx,name in enumerate(ROLES):
    m = Crowd('crowd_'+name)
    height = m.make(name)
    export(m,crowd,(idx-4.5)*1.2,7.5,height=height)
if len(args)>1:
    bpy.ops.object.select_all(action='DESELECT')
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_distance = 11
            view.region_3d.view_location = (0,2.5,1)
            view.region_3d.view_rotation = vec((0,1,-.39)).to_track_quat('-Z','Y')
            view.shading.type='SOLID'
            view.shading.color_type='VERTEX'
            view.shading.show_cavity=True
            view.overlay.show_overlays=False
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[1]).resolve()),compress=True)
