"""Hard-surface modelling for headless Blender: bevelled plates, lathes, tubes and booleans, merged per node and material. Game axes, centimetres."""
import bpy, math, os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sdfkit
from sdfkit import material, planar_uv, empty, export, preview, reset
pi = math.pi
def R(rx=0, ry=0, rz=0):
    c, s = math.cos, math.sin; X = np.array([[1, 0, 0], [0, c(rx), -s(rx)], [0, s(rx), c(rx)]]); Y = np.array([[c(ry), 0, s(ry)], [0, 1, 0], [-s(ry), 0, c(ry)]]); Z = np.array([[c(rz), -s(rz), 0], [s(rz), c(rz), 0], [0, 0, 1]]); return X @ Y @ Z
class Part:
    def __init__(s, v, f): s.v = np.asarray(v, float); s.f = [tuple(int(i) for i in q) for q in f]
    def at(s, x=0, y=0, z=0): return Part(s.v + (x, y, z), s.f)
    def rot(s, rx=0, ry=0, rz=0): return Part(s.v @ R(rx, ry, rz).T, s.f)
    def scale(s, x=1, y=1, z=1): f = s.f if x * y * z > 0 else [q[::-1] for q in s.f]; return Part(s.v * (x, y, z), f)
    def __add__(s, o): n = len(s.v); return Part(np.vstack([s.v, o.v]), s.f + [tuple(i + n for i in q) for q in o.f])
    def ob(s, n='t'):
        me = bpy.data.meshes.new(n); me.from_pydata([(a, -c, b) for a, b, c in s.v.tolist()], [], s.f); o = bpy.data.objects.new(n, me); bpy.context.collection.objects.link(o); return o
    def cut(s, *os_, op='DIFFERENCE', solver='EXACT'):
        o = s.ob(); t = [q.ob('c') for q in os_]
        for q in t: m = o.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.solver = solver; m.object = q
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); v = [(p.co.x, p.co.z, -p.co.y) for p in me.vertices]; f = [tuple(p.vertices) for p in me.polygons]
        for q in t + [o]: bpy.data.objects.remove(q)
        return Part(v, f)
def join(ps): ps = list(ps); v = []; f = []; n = 0; [(v.append(p.v), f.extend(tuple(i + k for i in q) for q in p.f)) for p, k in zip(ps, np.cumsum([0] + [len(p.v) for p in ps[:-1]]))]; return Part(np.vstack(v), f)
def rpoly(w, d, r, seg=6):
    r = max(min(r, w / 2 - 1e-4, d / 2 - 1e-4), 1e-4); o = []
    for cx, cz, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, pi / 2), (-w / 2 + r, -d / 2 + r, pi), (w / 2 - r, -d / 2 + r, 1.5 * pi)):
        for i in range(seg + 1): a = a0 + pi / 2 * i / seg; o.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return o
def inset(p, b):
    p = np.array(p, float); a, c = np.roll(p, 1, 0), np.roll(p, -1, 0); e1 = p - a; e2 = c - p; n1 = np.stack([-e1[:, 1], e1[:, 0]], 1) / np.maximum(np.linalg.norm(e1, axis=1, keepdims=True), 1e-9); n2 = np.stack([-e2[:, 1], e2[:, 0]], 1) / np.maximum(np.linalg.norm(e2, axis=1, keepdims=True), 1e-9); m = n1 + n2; L = np.maximum((m * n1).sum(1, keepdims=True), .3); return p + m / L * b
def prism(poly, h, b=0.0, bs=2):
    """Extrudes a counter-clockwise (x, z) outline along y, with rounded rims."""
    lv = []
    if b > 0:
        for i in range(bs + 1): a = pi / 2 * i / bs; lv.append((b * (1 - math.sin(a)), -h / 2 + b * (1 - math.cos(a))))
        lv += [(q, -y) for q, y in reversed(lv)]
    else: lv = [(0, -h / 2), (0, h / 2)]
    n = len(poly); v = []; f = []
    for q, y in lv: v += [(x, y, z) for x, z in (inset(poly, q) if q else np.array(poly))]
    for l in range(len(lv) - 1):
        for i in range(n): j = (i + 1) % n; f.append((l * n + i, (l + 1) * n + i, (l + 1) * n + j, l * n + j))
    f.append(tuple(range(n))); f.append(tuple((len(lv) - 1) * n + i for i in reversed(range(n)))); return Part(v, f)
def plate(w, h, d, r=.1, b=.03, seg=5, bs=2): return prism(rpoly(w, d, r, seg), h, min(b, h * .49, r * .95 if r > .001 else b), bs)
def box(w, h, d, b=.03): return plate(w, h, d, max(b, .001), b, 2, 2) if b else prism([(w / 2, d / 2), (-w / 2, d / 2), (-w / 2, -d / 2), (w / 2, -d / 2)], h)
def cyl(r, h, b=.02, seg=24, r2=None):
    p = [(r * math.cos(2 * pi * i / seg), r * math.sin(2 * pi * i / seg)) for i in range(seg)]; q = prism(p, h, min(b, h * .4, r * .5) if b else 0, 2)
    if r2 is not None: t = (q.v[:, 1:2] + h / 2) / h; q.v[:, [0, 2]] *= 1 + (r2 / r - 1) * t
    return q
def cx(r, h, b=.02, seg=24): return cyl(r, h, b, seg).rot(0, 0, pi / 2)
def cz(r, h, b=.02, seg=24): return cyl(r, h, b, seg).rot(pi / 2)
def lathe(prof, seg=32):
    v = []; f = []; n = len(prof)
    for i in range(seg): a = 2 * pi * i / seg; v += [(r * math.cos(a), y, r * math.sin(a)) for r, y in prof]
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(n - 1): f.append((i * n + k, i * n + k + 1, j * n + k + 1, j * n + k))
    return Part(v, f)
def torus(r, t, seg=28, s2=8): return lathe([(r + t * math.cos(-2 * pi * i / s2), t * math.sin(-2 * pi * i / s2)) for i in range(s2 + 1)], seg)
def sph(r, seg=20, y0=-1, y1=1): return lathe([(max(1e-4, r * math.cos(a)), r * math.sin(a)) for a in np.linspace(math.asin(max(-1, y0)), math.asin(min(1, y1)), 10)], seg)
def tube(pts, r, seg=8, n=0):
    P = np.array(pts, float)
    if n:
        q = []; e = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
        for i in range(1, len(e) - 2):
            for t in np.linspace(0, 1, n, endpoint=False): a, b, c, d = e[i - 1:i + 3]; q.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        P = np.array(q + [P[-1]])
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); u = np.cross(T[0], (0, 1, 0) if abs(T[0][1]) < .9 else (1, 0, 0)); v = []; f = []
    for p, t in zip(P, T):
        u = u - t * (u @ t); u /= np.linalg.norm(u); w = np.cross(t, u); v += [p + r * (math.cos(a) * u + math.sin(a) * w) for a in np.linspace(0, 2 * pi, seg, endpoint=False)]
    for i in range(len(P) - 1):
        for k in range(seg): j = (k + 1) % seg; f.append((i * seg + k, i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k))
    f.append(tuple(reversed(range(seg)))); f.append(tuple((len(P) - 1) * seg + k for k in range(seg))); return Part(v, f)
def sheet(fn, nu, nv, th):
    """Closed curved panel: fn(u, v) gives the outer surface point, th its thickness."""
    p = np.array([[fn(i / nu, j / nv) for j in range(nv + 1)] for i in range(nu + 1)], float); n = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)); n /= np.linalg.norm(n, axis=2, keepdims=True); q = p - n * th; W = nv + 1; N = (nu + 1) * W; I = lambda i, j: i * W + j; f = []
    for i in range(nu):
        for j in range(nv): a = (I(i, j), I(i + 1, j), I(i + 1, j + 1), I(i, j + 1)); f.append(a); f.append(tuple(k + N for k in reversed(a)))
    rim = [I(i, 0) for i in range(nu)] + [I(nu, j) for j in range(nv)] + [I(i, nv) for i in range(nu, 0, -1)] + [I(0, j) for j in range(nv, 0, -1)]
    for a, b in zip(rim, rim[1:] + rim[:1]): f.append((b, a, a + N, b + N))
    return Part(np.vstack([p.reshape(-1, 3), q.reshape(-1, 3)]), f)
def slots(n, pitch, w, h, d, axis='x', b=0): return join(box(w, h, d, b).at(*((i - (n - 1) / 2) * pitch if a == axis else 0 for a in 'xyz')) for i in range(n))
def screw(r=.25, h=.12): return cyl(r, h, .03, 14).cut(box(r * 1.2, h, r * .26, 0).at(0, h * .6), box(r * .26, h, r * 1.2, 0).at(0, h * .6))
class Model:
    def __init__(s, name): reset(); s.root = empty(name); s.nodes = {'': (s.root, np.zeros(3))}; s.bag = {}
    def node(s, name, x=0, y=0, z=0, parent=''): o = empty(name, s.nodes[parent][0]); p = np.array([x, y, z], float); q = p - s.nodes[parent][1]; o.location = (q[0], -q[2], q[1]); s.nodes[name] = (o, p); return s
    def add(s, mat, *ps, node=''): s.bag.setdefault((node, mat), []).extend(ps); return s
    def mirror(s, mat, *ps, node=''): return s.add(mat, *ps, *[p.scale(-1) for p in ps], node=node)
    def finish(s, path, prev=None, views=None, colors=None, angle=38):
        for (node, mat), ps in s.bag.items():
            o, piv = s.nodes[node]; p = join(ps); p.v = p.v - piv; q = p.ob(f'{node or "body"}_{mat}'); q.parent = o; me = q.data; me.materials.append(material(mat))
            import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-4); bm.to_mesh(me); bm.free()
            me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); m = q.modifiers.new('w', 'WEIGHTED_NORMAL'); m.keep_sharp = True; me2 = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); q.modifiers.clear(); q.data = me2; planar_uv(me2, .35)
        export(path)
        if prev: preview(prev, views, colors=colors)
COL = dict(alu=((.33, .35, .37), .36, .9), dark=((.035, .038, .042), .45, .3), black=((.012, .013, .015), .5), gloss=((.008, .009, .01), .08), key=((.02, .021, .024), .55), rubber=((.015, .015, .016), .9), steel=((.62, .64, .66), .28, 1), glass=((.01, .012, .015), .05), white=((.82, .83, .84), .4), glow=((.1, .5, 1), .3, 0, 5), brass=((.72, .5, .2), .3, 1), copper=((.75, .36, .2), .3, 1), orange=((.85, .3, .05), .5), blue=((.05, .2, .5), .5), green=((.02, .2, .09), .4), red=((.6, .05, .03), .5), grey=((.2, .21, .22), .5), panel=((.7, .71, .69), .5), clear=((.5, .55, .6), .1), pei=((.35, .24, .1), .6), screen=((.03, .1, .2), .2, 0, .6), yellow=((.8, .55, .05), .5))
def args(): a = sys.argv[sys.argv.index('--') + 1:]; return a[0], (a[1] if len(a) > 1 else None)
