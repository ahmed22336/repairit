"""Signed-distance modelling helpers for headless Blender. Game axes: x right, y up, z towards the viewer; Blender is z-up, so meshes are converted on creation."""
import bpy, math, numpy as np, openvdb as vdb
import os
LOD = float(os.environ.get('LOD', '1')); SKIP = set(os.environ.get('SKIP', '').split(','))
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name):
    m = bpy.data.materials.get(name)
    if not m: m = bpy.data.materials.new(name); m.diffuse_color = (.7, .7, .7, 1)
    return m
class Grid:
    def __init__(s, lo, hi, v):
        s.lo, s.v = np.array(lo, float), v; n = [int(math.ceil((b - a) / v)) + 1 for a, b in zip(lo, hi)]
        s.x, s.y, s.z = np.meshgrid(*[np.arange(k, dtype=np.float32) * v + a for k, a in zip(n, lo)], indexing='ij', sparse=True); s.n = n
    def mesh(s, d, name, mat, faces=0, parent=None, uv=1.0):
        if name in SKIP: return None
        faces = max(60, int(faces * LOD)) if faces else 0
        d = np.broadcast_to(d, s.n).astype(np.float32); g = vdb.FloatGrid(background=float(s.v * 4)); g.copyFromArray(np.clip(d, -s.v * 4, s.v * 4).copy())
        p, q = g.convertToQuads(isovalue=0.0)[:2]
        if len(p) < 4: raise RuntimeError('empty ' + name)
        gx, gy, gz = np.gradient(d, s.v)
        w = p * s.v + s.lo; me = bpy.data.meshes.new(name); me.from_pydata([(a, -c, b) for a, b, c in w.tolist()], [], q.tolist()); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); me.materials.append(material(mat))
        if faces and len(me.polygons) * 2 > faces:
            m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = faces / (len(me.polygons) * 2); dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me2; me = me2
        co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); gp = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); f = (gp - s.lo) / s.v
        N = np.stack([tri(a, f) for a in (gx, gy, gz)], 1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6)
        me.update(); fn = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('normal', fn); fn = fn.reshape(-1, 3); v0 = np.array([pl.vertices[0] for pl in me.polygons]); NB = np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1)
        if (fn * NB[v0]).sum(1).mean() < 0: me.flip_normals()
        me.shade_smooth(); me.normals_split_custom_set_from_vertices(NB.tolist()); planar_uv(me, uv)
        if parent: ob.parent = parent
        return ob
def tri(a, f):
    i = np.clip(np.floor(f).astype(int), 0, np.array(a.shape) - 2); t = np.clip(f - i, 0, 1); r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                r = r + a[i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz] * abs(1 - dx - t[:, 0]) * abs(1 - dy - t[:, 1]) * abs(1 - dz - t[:, 2])
    return r
def planar_uv(me, k=1.0):
    """Box projection, so one tiling micro-surface fits every part."""
    uv = me.uv_layers.new(name='UVMap'); n = len(me.loops); vi = np.empty(n, int); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    fn = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('normal', fn); fn = np.abs(fn.reshape(-1, 3)); ax = np.repeat(fn.argmax(1), [p.loop_total for p in me.polygons]); c = co[vi]; o = np.empty((n, 2), np.float32)
    o[:, 0] = np.where(ax == 0, c[:, 1], c[:, 0]); o[:, 1] = np.where(ax == 2, c[:, 1], c[:, 2]); uv.data.foreach_set('uv', (o * k).ravel())
# --- distance functions ---
mx, mn = np.maximum, np.minimum
def ln(*a): return np.sqrt(sum(q * q for q in a))
def rbox(x, y, z, hx, hy, hz, r=.1):
    a, b, c = abs(x) - hx + r, abs(y) - hy + r, abs(z) - hz + r; return ln(mx(a, 0), mx(b, 0), mx(c, 0)) + mn(mx(a, mx(b, c)), 0) - r
def rrect(x, z, hx, hz, r): a, b = abs(x) - hx + r, abs(z) - hz + r; return ln(mx(a, 0), mx(b, 0)) + mn(mx(a, b), 0) - r
def ext(d2, y, h, r=0.0):
    a, b = d2 + r, abs(y) - h + r; return mn(mx(a, b), 0) + ln(mx(a, 0), mx(b, 0)) - r
def cyl(x, y, z, r, h, e=.03): return ext(ln(x, z) - r, y, h, e)
def capsule(x, y, z, a, b, ra, rb):
    p, d = (x - a[0], y - a[1], z - a[2]), [b[i] - a[i] for i in range(3)]; t = np.clip((p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / sum(q * q for q in d), 0, 1); return ln(p[0] - t * d[0], p[1] - t * d[1], p[2] - t * d[2]) - (ra + (rb - ra) * t)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def cut(a, b): return mx(a, -b)
def empty(name, parent=None): o = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(o); o.parent = parent; return o
def export(path, draco=True):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=False, export_materials='EXPORT', export_draco_mesh_compression_enable=draco, export_draco_mesh_compression_level=7, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=11, export_animations=False)
    t = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'}; print('TRIS', sum(t.values()), t)
def preview(path, views, size=(1100, 800), colors=None):
    """Quick Cycles render to judge a shape outside the game."""
    colors = colors or {}; s = bpy.context.scene; s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = True
    s.cycles.device = 'GPU'; s.cycles.samples = 48; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = size; s.view_settings.view_transform = 'AgX'
    for m in bpy.data.materials:
        c = colors.get(m.name)
        if not c: continue
        m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c[0], 1); b.inputs['Roughness'].default_value = c[1]; b.inputs['Metallic'].default_value = c[2] if len(c) > 2 else 0
        if m.name == 'glassclear': b.inputs['Transmission Weight'].default_value = 1; b.inputs['IOR'].default_value = 1.05
        if len(c) > 3: b.inputs['Emission Color'].default_value = (*c[0], 1); b.inputs['Emission Strength'].default_value = c[3]
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .4, .45, 1); tmp = []
    def area(loc, power, sz): l = bpy.data.lights.new('l', 'AREA'); l.energy = power; l.size = sz; o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = (-__import__('mathutils').Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); tmp.append(o)
    r = max(v[1] for v in views); area((-r, -r * .6, r * 1.1), 60 * r * r, r * .7); area((r, r, r * .6), 30 * r * r, r); area((0, -r * .5, -r), 20 * r * r, r)
    c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(co); s.camera = co; tmp.append(co); c.lens = 60; c.clip_end = 1e4
    from mathutils import Vector
    for i, (d, dist, tgt, *hide) in enumerate(views):
        for o in bpy.data.objects:
            if o.type == 'MESH': o.hide_render = bool(hide and o.name in hide[0])
        t = Vector((tgt[0], -tgt[2], tgt[1])); v = Vector((d[0], -d[2], d[1])).normalized(); co.location = t + v * dist; co.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = f'{path}_{i}.png'; bpy.ops.render.render(write_still=True)
    for o in tmp: bpy.data.objects.remove(o)
