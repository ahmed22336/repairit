"""Wireless game controller in centimetres, lying face down like on the repair bench.
Run: blender --background --python tools/models/controller.py -- public/models/controller.glb [preview prefix]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sdfkit import *
A = sys.argv[sys.argv.index('--') + 1:]; reset(); G = Grid((-9.2, -2.2, -6.6), (9.2, 4.6, 7.4), .055); x, y, z = G.x, G.y, G.z; ax = abs(x)
SEAM = 1.95; SX, SZ = 3.9, 1.15; DX, DZ = 6.05, -1.75
def body(x, y, z):
    ax = abs(x); mid = rbox(x, (y - 1.72 - .012 * ax * ax * .4) * 1.0, z + .35, 6.2, 1.34, 3.35, 1.2)
    h = capsule(ax, (y - 1.75) * 1.42, z, (5.85, 0, -1.75), (6.55, .75, 4.25), 2.35, 1.72) / 1.2
    return smin(mid, h, 1.15)
B = body(x, y, z)
top = ext(rrect(ax - 5.2, y - 2.55, 1.5, .82, .5), z + 4.3 + .05 * (ax - 5.2) ** 2, .78, .3); scoop = ln(y - 3.0, z + 6.0) - 1.35
L2 = smax(top, -scoop, .3); L1 = rbox(ax - 5.2, y - 1.22, z + 3.98 + .06 * (ax - 5.2) ** 2, 1.55, .42, .55, .24)
usb = ext(rrect(x, y - 1.62, .5, .19, .18), z + 4, 1.2); jack = ln(x, y - 1.3) - .2
screws = [(5.6, -1.4), (4.9, 2.6)]
shell = cut(B, B + .2)
gap = lambda d, g=.05: d - g
# --- rear cover ---
rear = mx(shell, SEAM + .018 - y); lip = mx(mx(B + .2, -(B + .32)), mx(SEAM - .16 - y, y - SEAM - .3)); rear = mn(rear, lip)
for a, b in screws:
    q = ln(ax - a, z - b); rear = mn(rear, mx(mx(mx(q - .66, B + .02), 1.98 - y), y - 3.3)); rear = cut(rear, mx(q - .45 - .06 * np.clip(y - 3, 0, 1), 2.98 - y)); rear = cut(rear, q - .17)
rear = cut(rear, gap(L2)); rear = cut(rear, usb); rear = cut(rear, cyl(x - 1.4, y - 3.1, z + 2.7, .09, .6))
root = empty('controller'); G.mesh(rear, 'cover', 'grip', 34000, root, .35)
# --- front shells: white plates, dark centre, touchpad ---
region = smin(ln(ax - SX, z - SZ) - 1.95, rrect(x, z - 2.6, 3.0, 2.35, .9), .9); region = mx(region, -(z + 2.6)); pad = rrect(x, z + 2.06, 2.95, 1.62, .42)
front = mx(shell, y - SEAM + .018); under = mx(front, y - 1.45)
holes = lambda d: cut(cut(d, ln(ax - SX, z - SZ) - 1.42), mx(jack, 2 - z))
well = ln(ax - DX, z - DZ)
bev = lambda q, g: q + g
W = mx(mx(front, -(region - .03)), -(mx(pad - .04, y - 1.2)))
W = cut(W, mx(rrect(x, z - DZ, 0, 0, 0) * 0 + well - 1.62, -(B + .07))); W = smax(W, -mx(well - 1.62, -(B + .07)), .03)
W = cut(cut(W, gap(L1)), gap(L2)); W = cut(W, usb)
def quad(r, d): return mn(ln(ax - DX - d, z - DZ) - r, mn(ln(ax - DX + d, z - DZ) - r, mn(ln(ax - DX, z - DZ - d) - r, ln(ax - DX, z - DZ + d) - r)))
arm = lambda g: mn(rrect(x - DX, z - DZ, 1.2 + g, .42 + g, .14), rrect(x - DX, z - DZ, .42 + g, 1.2 + g, .14))
W = cut(W, mx(quad(.5, .92), x)); W = cut(W, mx(arm(.05), -x)); pill = rrect(ax - 3.62, z + 2.75, .13, .36, .13); W = cut(W, pill - .04); light = rrect(ax - 3.12, z + 1.95, .07, 1.25, .07); W = cut(W, light - .02)
G.mesh(W, 'front', 'white', 30000, root, .35)
K = mx(cut(shell, mx(shell, 0) * 0 - 1), y - SEAM + .018); K = mx(mx(front, region + .03), 0 * z - 9); K = holes(K); K = cut(K, mx(pad - .04, y - 1.2))
home = ln(x, z - .55) - .42; mute = rrect(x, z - 1.75, .42, .13, .13); K = cut(K, home - .04); K = cut(K, mute - .03)
for i in range(-4, 5):
    for j in range(2): K = cut(K, ln(x - i * .22 - (j % 2) * .11, z + .12 - j * .19) - .055)
G.mesh(K, 'centre', 'black', 16000, root, .5)
T = mx(mx(mx(B - .05, -(B + .16)), pad + .02), y - 1.2); G.mesh(T, 'touchpad', 'touch', 5000, root, .35)
G.mesh(mx(mx(mx(B - .012, -(B + .2)), light + .01), y - 1), 'light', 'glow', 700, root)
G.mesh(mx(mx(mx(B - .06, -(B + .3)), pill + .0), y - 1), 'pills', 'clear', 900, root); G.mesh(mx(mx(mx(B - .06, -(B + .3)), mn(home, mute)), y - 1), 'home', 'blackgloss', 1200, root)
G.mesh(mx(mx(mx(B - .1 + .05 * ln((ax - DX) / 1.2, (z - DZ) / 1.2), -(B + .55)), smax(arm(-.02), -(rrect(abs(abs(x - DX) - abs(z - DZ)), 0 * z, .03, 9, .01)), .03)), mx(-x, y - 1.3)), 'dpad', 'clear', 3600, root)
G.mesh(mx(mx(mx(B - .15 + .22 * quad(.42, .92) * quad(.42, .92) * 0, -(B + .55)), quad(.43, .92)), mx(x, y - 1.3)), 'buttons', 'clear', 3600, root)
G.mesh(L1, 'bumpers', 'blackgloss', 3600, root, .5); G.mesh(mx(L2, 1.72 - y), 'triggers', 'black', 7000, root, .5)
# --- inside: frame, posts, membranes, motors, trigger levers ---
F = ext(rrect(x, z - .1, 5.15, 2.55, .5), y - .86, .09, .02); F = cut(F, ln(ax - SX, z - SZ) - 1.3); F = cut(F, rrect(ax - 1.4, z - 1.2, .8, .7, .2)); F = cut(F, rrect(ax - 1.9, z + 1.4, 1.5, .55, .15))
for zz in (-2.3, -.45, 2.35): F = mn(F, rbox(x, y - .92, z - zz, 5.0, .1, .045, .02))
for xx in (0, 2.75, 5.0): F = mn(F, cut(rbox(ax - xx, y - .92, z, .045, .1, 2.4, .02), ln(ax - SX, z - SZ) - 1.36))
G.mesh(F, 'frame', 'frame', 9000, root)
P = 99
for a, b in screws: q = ln(ax - a, z - b); P = mn(P, cut(mx(q - .42 + .03 * (y - 1), mx(.5 - y, y - 1.9)), mx(q - .15, 1.2 - y))); P = mn(P, mx(mx(mn(rbox(ax - a, y - 1, z - b, .62, .5, .035, .01), rbox(ax - a, y - 1, z - b, .035, .5, .62, .01)), B + .15), q * 0 - 1))
P = mn(P, mx(mx(mn(abs(z + 3.05) - .04, mn(abs(ax - 7.1) - .04, 99)), abs(y - 1.1) - .35), B + .15)); G.mesh(mx(P, B + .1), 'posts', 'white', 9000, root)
mem = ext(rrect(ax - DX, z - DZ, 1.35, 1.35, .3), y - .78, .035, .02); mem = mn(mem, cyl(ax - DX - .92, y - .86, z - DZ, .4, .13)); mem = mn(mem, cyl(ax - DX + .92, y - .86, z - DZ, .4, .13)); mem = mn(mem, cyl(ax - DX, y - .86, z - DZ - .92, .4, .13)); mem = mn(mem, cyl(ax - DX, y - .86, z - DZ + .92, .4, .13)); G.mesh(mem, 'membranes', 'rubber', 4000, root)
mo = lambda r, h, cx: ext(ln(y - 1.42, z - 3.7) - r, ax - cx, h, .05)
G.mesh(mn(mo(.66, .42, 6.45), mo(.2, .5, 6.45)), 'motors', 'steel', 3600, root); G.mesh(mx(mo(.6, .16, 5.72), .2 * (z - 3.7) - (y - 1.42)), 'weights', 'brass', 1400, root); G.mesh(mx(cut(rbox(ax - 6.45, y - 1.1, z - 3.7, .36, .6, .85, .08), mo(.69, 1, 6.45)), B + .1), 'cradles', 'frame', 1600, root)
lev = mn(rbox(ax - 5.2, y - 1.75, z + 3.35, 1.05, .32, .1, .05), mn(rbox(ax - 4.25, y - 1.75, z + 3.1, .07, .42, .42, .05), rbox(ax - 6.15, y - 1.75, z + 3.1, .07, .42, .42, .05))); G.mesh(lev, 'levers', 'frame', 1800, root); G.mesh(ext(ln(y - 1.8, z + 2.95) - .09, ax - 5.2, 1.1, .02), 'axles', 'steel', 600, root)
turn = 99
for i in range(9): turn = mn(turn, ln(ln(y - 1.8 + 0, z + 2.95) - .2, ax - 4.75 - i * .09) - .036)
G.mesh(turn, 'springs', 'steel', 5000, root)
# --- thumbsticks on a fine grid ---
S = Grid((-1.6, -2.0, -1.6), (1.6, 1.0, 1.6), .025); u, v, w = S.x, S.y, S.z; r = ln(u, w); an = np.arctan2(w, u)
cap = smin(ext(r - .92 + .012 * np.cos(an * 60) * (abs(v + 1.02) < .14), v + 1.02, .17, .07), ext(r - .42, v + .55, .45, .05), .28); cap = smax(cap, -(ln(u, v + 2.75, w) - 1.7), .1); cap = mn(cap, ln(r - .83, v + 1.15) - .055)
dome = mx(ln(u, v - .75, w) - 1.36, v - .15); dome = cut(dome, ln(u, v - .75, w) - 1.24)
rnd = ln(r - 1.36, v + .1) - .1
for sx in (-1, 1):
    e = empty(f'stick{"L" if sx < 0 else "R"}', root); e.location = (sx * SX, -SZ, .28 + .25)
    for d, n, m, f in ((cap, 'cap', 'rubber', 7000), (dome, 'dome', 'blackgloss', 1800), (rnd, 'ring', 'blackgloss', 1600)): S.mesh(d, f'{n}{sx}', m, f, e, .6)
export(A[0])
if len(A) > 1:
    C = dict(grip=((.72, .74, .76), .6), white=((.86, .87, .88), .42), black=((.012, .013, .015), .45), touch=((.86, .87, .88), .5), glow=((.1, .35, 1), .3, 0, 5), clear=((.62, .66, .7), .18), blackgloss=((.01, .01, .012), .2), rubber=((.02, .02, .022), .85), frame=((.12, .13, .14), .6), steel=((.6, .62, .64), .3, 1), brass=((.7, .5, .2), .3, 1))
    preview(A[1], [((-.25, -1, .55), 38, (0, 1.4, 0)), ((.35, 1, .75), 38, (0, 1.6, 0)), ((.1, .5, -1), 34, (0, 1.6, 0)), ((.2, 1, .6), 34, (0, 1.2, 0), ['cover'])], colors=C)
