"""
Studio render of Lumo the felt octopus with Blender Cycles (real wool fibres, subsurface felt, soft studio light).

The geometry comes from the shared three.js rig (scripts/octo3d/export-glb.mjs), so the web model and these renders
are the same character. Usage (Blender as a Python module, `pip install bpy`):

    python scripts/blender/render.py <glb_dir> <out_dir> [poses,comma] [size] [samples]
"""
import math
import os
import sys

import bpy

GLB, OUT = sys.argv[1], sys.argv[2]
POSES = (sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] else
         'idle,wave,explore,analyze,prepare,write,wait,send,response,celebrate,blocked,rest').split(',')
SIZE = int(sys.argv[4]) if len(sys.argv) > 4 else 1024
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else 96

# Brand colours (sRGB hex) — keep in sync with src/components/octo3d/model.ts
HEX = {
    'body': '#F25A14', 'fibre': '#FF7424', 'freckle': '#F39A78', 'ink': '#120E0C', 'oatmeal': '#EDE3CC',
    'oatmealShade': '#E6DCC4', 'burgundy': '#683D46', 'honey': '#EED18B', 'sage': '#B9C1A0', 'coral': '#F2877A',
}


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c) + (1.0,)


def node_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']


def felt(name, colour, sss=0.25, sheen=0.7, bump=0.25):
    m, nodes, links, p = node_mat(name)
    p.inputs['Base Color'].default_value = lin(colour)
    p.inputs['Roughness'].default_value = 0.88
    p.inputs['Subsurface Weight'].default_value = sss
    p.inputs['Subsurface Radius'].default_value = (1.0, 0.38, 0.18)
    p.inputs['Subsurface Scale'].default_value = 0.06
    p.inputs['Sheen Weight'].default_value = sheen
    p.inputs['Sheen Roughness'].default_value = 0.45
    p.inputs['Sheen Tint'].default_value = lin('#FFC9A8')
    # needle-felt surface: fine fibrous noise as bump
    tex = nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 520
    tex.inputs['Detail'].default_value = 10
    tex.inputs['Roughness'].default_value = 0.7
    b = nodes.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = bump
    b.inputs['Distance'].default_value = 0.01
    links.new(tex.outputs['Fac'], b.inputs['Height'])
    links.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def fibre_mat():
    m, _, _, p = node_mat('fibre')
    p.inputs['Base Color'].default_value = lin(HEX['fibre'])
    p.inputs['Roughness'].default_value = 0.7
    p.inputs['Subsurface Weight'].default_value = 0.35
    p.inputs['Subsurface Radius'].default_value = (1.0, 0.4, 0.2)
    p.inputs['Subsurface Scale'].default_value = 0.02
    p.inputs['Sheen Weight'].default_value = 0.6
    p.inputs['Sheen Tint'].default_value = lin('#FFC9A8')
    return m


def gloss(name, colour, rough=0.06):
    m, _, _, p = node_mat(name)
    p.inputs['Base Color'].default_value = lin(colour)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Specular IOR Level'].default_value = 0.15  # deep black bead; the coat makes the bright highlight
    p.inputs['Coat Weight'].default_value = 1.0
    p.inputs['Coat Roughness'].default_value = 0.03
    return m


def build_materials():
    M = {
        'felt': felt('felt', HEX['body']),
        'armFelt': felt('armFelt', HEX['body']),
        'freckle': felt('freckle', HEX['freckle'], sss=0.1),
        'oatmeal': felt('oatmeal', HEX['oatmeal'], sss=0.05, sheen=0.3, bump=0.12),
        'oatmealShade': felt('oatmealShade', HEX['oatmealShade'], sss=0.05, sheen=0.3, bump=0.12),
        'burgundy': felt('burgundy', HEX['burgundy'], sss=0.05, sheen=0.4),
        'honey': felt('honey', HEX['honey'], sss=0.1, sheen=0.4),
        'sage': felt('sage', HEX['sage'], sss=0.05, sheen=0.4),
        'coral': felt('coral', HEX['coral'], sss=0.15, sheen=0.5),
        'ink': gloss('ink', HEX['ink']),
        'inkMatte': gloss('inkMatte', HEX['ink'], rough=0.45),
        'fibre': fibre_mat(),
    }
    g, _, _, p = node_mat('glass')
    p.inputs['Transmission Weight'].default_value = 1.0
    p.inputs['Roughness'].default_value = 0.02
    M['glass'] = g
    return M


def grow_fur(obj, fibre, count, length, children=7):
    obj.data.materials.append(fibre)
    mod = obj.modifiers.new('fur', 'PARTICLE_SYSTEM')
    s = mod.particle_system.settings
    s.type = 'HAIR'
    s.count = count
    s.hair_length = length
    s.use_advanced_hair = True
    # advanced hair: strand length comes from the emission velocity, not hair_length
    s.normal_factor = length
    s.factor_random = length * 0.6  # fibres leave the surface in every direction: felt, not combed fur
    s.material_slot = 'fibre'
    s.child_type = 'INTERPOLATED'
    s.rendered_child_count = children
    s.child_percent = 1
    s.child_length = 0.85
    s.roughness_1 = 0.012
    s.roughness_2 = 0.02
    s.roughness_2_size = 1.0
    s.roughness_endpoint = 0.01
    s.root_radius = 1.0
    s.tip_radius = 0.0
    s.radius_scale = 0.0018
    s.use_close_tip = True
    s.display_step = 3
    s.render_step = 3


def setup_scene():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.max_bounces = 8
    sc.cycles.transparent_max_bounces = 16
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = 0.0

    world = bpy.data.worlds.new('studio')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = lin('#FFF1E4')
    bg.inputs['Strength'].default_value = 0.4
    # the world is black in reflections: the eyes mirror the soft boxes only (crisp highlights, deep black bead)
    wn, wl = world.node_tree.nodes, world.node_tree.links
    lp = wn.new('ShaderNodeLightPath')
    black = wn.new('ShaderNodeBackground')
    black.inputs['Color'].default_value = (0, 0, 0, 1)
    mix = wn.new('ShaderNodeMixShader')
    wl.new(lp.outputs['Is Glossy Ray'], mix.inputs['Fac'])
    wl.new(bg.outputs[0], mix.inputs[1])
    wl.new(black.outputs[0], mix.inputs[2])
    wl.new(mix.outputs[0], wn['World Output'].inputs['Surface'])
    sc.world = world

    # camera matches the three.js stage: (0, 2.1, 9.4) Y-up looking at (0, 1, 0), 26° vertical FOV
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle = math.radians(26)
    cam.location = (0, -9.4, 2.1)
    sc.collection.objects.link(cam)
    target = bpy.data.objects.new('target', None)
    target.location = (0, 0, 1.0)
    sc.collection.objects.link(target)
    c = cam.constraints.new('TRACK_TO')
    c.target = target
    c.track_axis = 'TRACK_NEGATIVE_Z'
    c.up_axis = 'UP_Y'
    sc.camera = cam

    def area(name, loc, size, power, colour, shadow=False):
        L = bpy.data.lights.new(name, 'AREA')
        L.use_shadow = shadow  # only the key light casts a floor shadow
        L.shape = 'DISK'
        L.size = size
        L.energy = power
        L.color = lin(colour)[:3]
        o = bpy.data.objects.new(name, L)
        o.location = loc
        sc.collection.objects.link(o)
        t = o.constraints.new('TRACK_TO')
        t.target = target
        t.track_axis = 'TRACK_NEGATIVE_Z'
        t.up_axis = 'UP_Y'

    area('key', (-3.6, -4.8, 6.2), 4.5, 1050, '#FFF3E6', shadow=True)    # big soft box, upper left front
    area('fill', (4.5, -3.5, 1.4), 5.0, 230, '#FFF0E4')     # cool, weak: keeps the shadow side readable
    area('rim', (2.4, 5.2, 3.8), 2.2, 900, '#FFE6CF')       # back light: crisp glowing fibre edge
    area('rim2', (-4.2, 3.2, 1.8), 2.0, 380, '#FFB37E')     # warm kick on the other edge

    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    bpy.context.active_object.is_shadow_catcher = True


def render(pose, M):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M = build_materials()
    setup_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.join(GLB, f'{pose}.glb'))
    fibre = M['fibre']
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH':
            continue
        for slot in o.material_slots:
            if slot.material:
                key = slot.material.name.split('.')[0]
                if key in M:
                    slot.material = M[key]
        for poly in o.data.polygons:
            poly.use_smooth = True
        name = o.name.split('.')[0]
        if name == 'mantle':
            grow_fur(o, fibre, 140000, 0.011, children=5)
        elif name.startswith('arm'):
            grow_fur(o, fibre, 1200 if name.startswith('armcap') else 14000, 0.008, children=5)
    # face features sit ON the wool (beads sewn on top), so the fibres never veil them
    mantle = next((o for o in bpy.context.scene.objects if o.name.split('.')[0] == 'mantle'), None)
    if mantle:
        bpy.context.view_layer.update()
        centre = mantle.matrix_world.translation.copy()
        for o in bpy.context.scene.objects:
            if o.type == 'MESH' and o.material_slots and o.material_slots[0].material and o.material_slots[0].material.name.split('.')[0] in ('ink', 'inkMatte', 'coral'):
                wpos = o.matrix_world.translation
                d = (wpos - centre).normalized()
                o.matrix_world.translation = wpos + d * 0.024
                o.scale = o.scale * 1.08
    bpy.context.scene.render.filepath = os.path.join(OUT, f'{pose}.png')
    bpy.ops.render.render(write_still=True)


os.makedirs(OUT, exist_ok=True)
for p in POSES:
    render(p, None)
    print('rendered', p, flush=True)
