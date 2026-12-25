"""Builds the game's people with the MPFB (MakeHuman) add-on for Blender.
Run: blender --background --python tools/build_people.py -- <output folder> [id ...]
All assets used (skins, hair, clothes) are CC0."""
import bpy, bmesh, sys, os, glob, random, json, importlib, traceback
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]; OUT = args[0]; ONLY = set(args[1:]); os.makedirs(OUT, exist_ok=True)
P = 'bl_ext.user_default.mpfb.services.'
svc = lambda f, c: getattr(importlib.import_module(P + f), c)
Human, Target, Export, Clothes, Location = svc('humanservice', 'HumanService'), svc('targetservice', 'TargetService'), svc('exportservice', 'ExportService'), svc('clothesservice', 'ClothesService'), svc('locationservice', 'LocationService')
DATA = Location.get_user_data(); TARGETS = os.path.join(Location.get_mpfb_data('targets'))
M, F = 1.0, 0.0
# id: gender, age, race, muscle, weight, height, clothes, shoes, hair, eyebrow, face seed
PEOPLE = {
 'm0': (M, .5, 'caucasian', .55, .5, .52, 'male_casualsuit02', 'shoes06', 'short02', 'eyebrow001', 11),
 'm1': (M, .56, 'asian', .5, .47, .47, 'male_casualsuit03', 'shoes01', 'short04', 'eyebrow002', 12),
 'm2': (M, .5, 'african', .62, .5, .55, 'male_casualsuit06', 'shoes05', 'afro01', 'eyebrow003', 13),
 'm3': (M, .78, 'caucasian', .5, .66, .5, 'male_casualsuit05', 'shoes02', 'short03', 'eyebrow004', 14),
 'm4': (M, .6, 'african', .55, .56, .52, 'male_elegantsuit01', 'shoes03', 'short01', 'eyebrow006', 15),
 'm5': (M, .52, 'mixed', .6, .55, .53, 'male_casualsuit04', 'shoes04', 'short01', 'eyebrow005', 16),
 'f0': (F, .5, 'caucasian', .5, .46, .5, 'female_casualsuit01', 'shoes05', 'braid01', 'eyebrow009', 21),
 'f1': (F, .5, 'asian', .48, .45, .46, 'female_elegantsuit01', 'shoes03', 'long01', 'eyebrow010', 22),
 'f2': (F, .54, 'african', .52, .52, .5, 'female_casualsuit01', 'shoes06', 'afro01', 'eyebrow011', 23),
 'f3': (F, .8, 'caucasian', .5, .6, .47, 'male_casualsuit03', 'shoes01', 'short04', 'eyebrow012', 24),
 'f4': (F, .5, 'mixed', .5, .5, .5, 'male_casualsuit02', 'shoes05', 'ponytail01', 'eyebrow008', 25),
 'w0': (M, .5, 'mixed', .58, .5, .53, 'male_worksuit01', 'shoes02', 'short02', 'eyebrow001', 31),
 'w1': (F, .5, 'caucasian', .52, .5, .5, 'male_worksuit01', 'shoes02', 'ponytail01', 'eyebrow009', 32),
}
FACE = [('nose', 'nose-scale-horiz'), ('nose', 'nose-scale-vert'), ('nose', 'nose-hump'), ('nose', 'nose-point-width'), ('chin', 'chin-width'), ('chin', 'chin-prominent'), ('chin', 'chin-height'), ('chin', 'chin-bones'), ('mouth', 'mouth-scale-horiz'), ('mouth', 'mouth-lowerlip-volume'), ('forehead', 'forehead-temple'), ('head', 'head-scale-horiz'), ('cheek', '*-cheek-bones'), ('cheek', '*-cheek-volume')]
U = 'expression/units/caucasian/'
KEYS = {'smile': [('mouth-corner-puller', .75), ('eye-left-slit', .18), ('eye-right-slit', .18)], 'open': [('mouth-open', .75)], 'blink': [('eye-left-closure', 1), ('eye-right-closure', 1)], 'frown': [('eyebrows-left-down', .8), ('eyebrows-right-down', .8), ('mouth-depression', .35)], 'raise': [('eyebrows-left-up', .8), ('eyebrows-right-up', .8)]}
def one(pattern): return glob.glob(os.path.join(DATA, pattern))[0]
def coords(o): return [v.co.copy() for v in o.data.vertices]
def assign(o, name):
    o.data.materials.clear(); o.data.materials.append(bpy.data.materials.get(name) or bpy.data.materials.new(name))
def split_outfit(o):
    """Loose parts above the hips become 'top', the rest 'bottom'."""
    me = o.data; par = list(range(len(me.vertices)))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for e in me.edges: par[find(e.vertices[0])] = find(e.vertices[1])
    lo, hi = {}, {}
    for v in me.vertices: r = find(v.index); lo[r] = min(lo.get(r, 9), v.co.z); hi[r] = max(hi.get(r, -9), v.co.z)
    top = max(hi.values()); low = min(lo.values()); mid = low + (top - low) * .5
    me.materials.clear()
    for n in ('bottom', 'top'): me.materials.append(bpy.data.materials.get(n) or bpy.data.materials.new(n))
    n = 0
    for p in me.polygons: p.material_index = 1 if lo[find(p.vertices[0])] > mid * .86 else 0; n += p.material_index
    return n, len(me.polygons)
def trim_socks(o, h):
    """Drops the hidden sock tops so they cannot poke through trouser legs."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if min(v.co.z for v in f.verts) > h], context='FACES')
    bm.to_mesh(o.data); bm.free()
def build(pid, spec):
    gender, age, race, muscle, weight, height, clothes, shoes, hair, brow, seed = spec
    bpy.ops.wm.read_homefile(use_empty=True)
    R = {'asian': (1, 0, 0), 'caucasian': (0, 1, 0), 'african': (0, 0, 1), 'mixed': (.25, .45, .3)}[race]
    body = Human.create_human(macro_detail_dict={'gender': gender, 'age': age, 'muscle': muscle, 'weight': weight, 'proportions': .62, 'height': height, 'cupsize': .45, 'firmness': .6, 'race': dict(zip(('asian', 'caucasian', 'african'), R))})
    rnd = random.Random(seed)
    for d, n in FACE:
        w = rnd.uniform(-.55, .55); s = 'incr' if w > 0 else 'decr'
        for f in glob.glob(os.path.join(TARGETS, d, f'{n}-{s}.target.gz')): Target.load_target(body, f, weight=abs(w))
    Target.bake_targets(body)
    low = min(v.co.z for v in body.data.vertices if v.index < 13380)
    for v in body.data.vertices: v.co.z -= low
    rig = Human.add_builtin_rig(body, 'game_engine')
    add = lambda f, t: Human.add_mhclo_asset(f, body, asset_type=t, subdiv_levels=0, material_type='GAMEENGINE')
    parts = {'eyes': add(one('eyes/high-poly/*.mhclo'), 'Eyes'), 'brows': add(one(f'eyebrows/{brow}/*.mhclo'), 'Eyebrows'), 'lashes': add(one('eyelashes/eyelashes01/*.mhclo'), 'Eyelashes'), 'teeth': add(one('teeth/teeth_base/*.mhclo'), 'Teeth'), 'hair': add(one(f'hair/{hair}/*.mhclo'), 'Hair'), 'outfit': add(one(f'clothes/{clothes}/*.mhclo'), 'Clothes'), 'shoes': add(one(f'clothes/{shoes}/*.mhclo'), 'Clothes')}
    follow = {k: parts[k] for k in ('brows', 'lashes', 'teeth')}; follow = {k: v for k, v in follow.items() if v}
    if not body.data.shape_keys: body.shape_key_add(name='Basis')
    shapes = {k: {} for k in follow}
    for key, units in KEYS.items():
        tmp = [Target.load_target(body, os.path.join(TARGETS, U + u + '.target.gz'), weight=w, name='tmp%d' % i) for i, (u, w) in enumerate(units)]
        for i, (u, w) in enumerate(units): body.data.shape_keys.key_blocks['tmp%d' % i].value = w
        body.shape_key_add(name=key, from_mix=True)
        body.data.shape_keys.key_blocks[key].value = 0
        for k, o in follow.items():
            Clothes.fit_clothes_to_human(o, body, set_parent=False); shapes[k][key] = coords(o)
            extra = [b for b in body.data.shape_keys.key_blocks if b.name.startswith('temporary')]
            for b in extra: body.shape_key_remove(b)
        for i in range(len(units)): body.shape_key_remove(body.data.shape_keys.key_blocks['tmp%d' % i])
    for k, o in follow.items():
        Clothes.fit_clothes_to_human(o, body, set_parent=False)
        for b in [b for b in body.data.shape_keys.key_blocks if b.name.startswith('temporary')]: body.shape_key_remove(b)
        o.shape_key_add(name='Basis')
        for key in KEYS:
            sk = o.shape_key_add(name=key, from_mix=False)
            for i, c in enumerate(shapes[k][key]): sk.data[i].co = c
            sk.value = 0
    Export.bake_modifiers_remove_helpers(body, bake_masks=True, bake_subdiv=False, remove_helpers=True)
    assign(body, 'skin'); info = {}
    for k, o in parts.items():
        if not o: info[k] = None; continue
        if k == 'outfit': info['split'] = split_outfit(o)
        else: assign(o, k)
    if clothes != 'female_elegantsuit01': trim_socks(parts['shoes'], .105 if gender == M else .095)
    body.name = 'body'
    for k, o in parts.items():
        if o: o.name = k
    objs = [body, rig] + [o for o in parts.values() if o]
    for o in objs:
        if o.type == 'MESH':
            for p in o.data.polygons: p.use_smooth = True
            for m in list(o.modifiers):
                if m.type != 'ARMATURE': o.modifiers.remove(m)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.hide_set(False); o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, pid + '.glb'), export_format='GLB', use_selection=True, export_materials='EXPORT', export_image_format='NONE', export_morph=True, export_morph_normal=False, export_try_sparse_sk=True, export_animations=False, export_skins=True, export_def_bones=False, export_yup=True)
    info.update(verts={o.name: len(o.data.vertices) for o in objs if o.type == 'MESH'}, height=max(v.co.z for v in body.data.vertices), keys=[k.name for k in body.data.shape_keys.key_blocks], uv=[u.name for u in body.data.uv_layers])
    return info
for pid, spec in PEOPLE.items():
    if ONLY and pid not in ONLY: continue
    try: print('@@', pid, json.dumps(build(pid, spec)))
    except Exception: print('@@ FAIL', pid); traceback.print_exc()
