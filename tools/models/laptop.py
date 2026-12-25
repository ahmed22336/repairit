"""Workshop laptop: deck, keyboard, touchpad, ports and a lid on its own hinge node."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hard import *
out, prev = args(); m = Model('laptop'); W, D, T = 34.4, 24, 1.45; Y = .25 + T / 2; top = .25 + T; HZ = -D / 2 + .75; HY = top + .06
m.node('lid', 0, HY, HZ).node('screen', 0, HY + .02, HZ + 11.9, 'lid').node('keys', 0, top, -3.35)
body = plate(W, T, D, 1.3, .22, 8, 3)
KW, KD = 30.6, 10.7
cuts = [plate(KW, .4, KD, .45, 0).at(0, T / 2, -3.35), plate(13.4, .1, 7.9, .5, 0).at(0, T / 2, 7.0), plate(14.2, .6, 1.4, .3, 0).at(0, T / 2 + .1, HZ - .1), plate(5.2, .3, 1.0, .5, 0).at(0, T / 2, D / 2 + .05)]
port = lambda s, z, w, h, y=0: box(1.7, h, w, .05 if h > .3 else .02).at(s * W / 2, y, z)
P = [(-1, -8.6, .62, .62), (-1, -6.5, 1.5, .5), (-1, -4.0, 1.42, .52), (-1, -1.6, .92, .3), (1, -8.2, 1.62, .92), (1, -5.4, 1.42, .52), (1, -3.2, 1.42, .52), (1, .2, 2.5, .18)]
cuts += [port(*p) for p in P] + [cx(.18, 1.6, 0, 20).at(-W / 2, 0, .4)] + [box(6.4, .8, .8, .05).at(q * 11.2, 0, -D / 2) for q in (-1, 1)] + [box(.8, .7, 3.6, .05).at(q * W / 2, 0, -HZ * 0 - 1000) for q in ()]
m.add('alu', body.cut(*cuts).at(0, Y))
# ports: tongues, contacts and shells
for s, z, w, h in P:
    x = s * (W / 2 - .45)
    if w in (1.42,): m.add('blue' if s > 0 else 'black', box(.7, .16, w * .84, .01).at(x, Y + .1, z)); m.add('brass', slots(4, .28, .5, .02, .12, 'z').at(x, Y + .01, z)); m.add('steel', box(.9, .03, w - .04, 0).at(x, Y + h / 2 - .02, z), box(.9, .03, w - .04, 0).at(x, Y - h / 2 + .02, z))
    elif w == .92: m.add('black', box(.7, .07, w * .74, .01).at(x, Y, z)); m.add('steel', box(.8, .02, w - .1, 0).at(x, Y + h / 2 - .015, z), box(.8, .02, w - .1, 0).at(x, Y - h / 2 + .015, z))
    elif w == 1.62: m.add('black', box(.2, h, w, 0).at(x - .3, Y, z)); m.add('brass', slots(8, .13, .6, .02, .06, 'z').at(x, Y + .3, z))
    elif w == 1.5: m.add('black', box(.7, .12, 1.1, .01).at(x, Y, z))
    elif w == .62: m.add('black', cx(.3, .6, 0).at(x, Y, z)); m.add('brass', cx(.07, .8, .02, 12).at(x, Y, z))
    m.add('black', box(.05, h + .02, w + .02, 0).at(s * (W / 2 - .84), Y, z))
# exhaust fins, underside
for q in (-1, 1): m.add('copper', slots(32, .19, .04, .66, .5).at(q * 11.2, Y, -D / 2 + .35)); m.add('black', box(6.4, .7, .05, 0).at(q * 11.2, Y, -D / 2 + .75))
m.add('dark', plate(W - .5, .1, D - .5, 1.1, .03).at(0, .25)); m.add('black', *[plate(.22, .06, 5.2, .1, 0).at(q * 8.2 + (i - 12) * .42, .2, -5.4) for q in (-1, 1) for i in range(25)], *[plate(5.6, .06, .2, .1, 0).at(q * 12, .2, 9.4 + i * .36) for q in (-1, 1) for i in range(4)])
m.add('rubber', plate(24, .28, .9, .4, .08).at(0, .14, -10.2), *[plate(5, .26, .8, .38, .08).at(q * 11.5, .13, 10.6) for q in (-1, 1)])
m.add('steel', *[screw(.2, .1).rot(pi).at(q * x, .19, z) for q in (-1, 1) for x, z in ((15.7, -10.6), (15.7, 0), (15.7, 8.2), (5, 11.2), (5, -8.9))])
# keyboard bed, keycaps
m.add('dark', plate(KW - .02, .05, KD - .02, .45, 0).at(0, top - .19, -3.35))
def key(w, d): t = prism(rpoly(w, d, .14, 3), .2, .05, 2); up = t.v[:, 1] > 0; t.v[up, 0] *= (w - .16) / w; t.v[up, 2] *= (d - .16) / d; return t
ROWS = [[1] * 13 + [2], [1] * 13 + [2], [1.5] + [1] * 12 + [1.5], [1.75] + [1] * 11 + [2.25], [2.25] + [1] * 10 + [2.75], [1.25, 1, 1, 1.25, 5.5, 1.25, 1.25, 1, 1, 1.5]]
U = 2.0; RH = [1.15] + [1.84] * 5; zz = -3.35 - KD / 2 + .1; keys = []
for row, rh in zip(ROWS, RH):
    s = sum(row); k = KW - .3; x = -k / 2
    for w in row: ww = w * k / s; keys.append(key(ww - .22, rh - .22).at(x + ww / 2, top - .02, zz + rh / 2)); x += ww
    zz += rh
m.add('key', *keys)
m.add('touch', plate(13.32, .06, 7.82, .47, .015).at(0, top - .045, 7.0)); m.add('black', *[cyl(.035, .02, 0, 6).at(q * (15.75 + (i % 2) * .0) + (i % 4 - 1.5) * .17, top + .003, -8 + (i // 4) * .3) for q in (-1, 1) for i in range(128)])
m.add('steel', cyl(.62, .1, .04, 28).at(14.4, top + .02, -9.55)); m.add('glow', box(.5, .02, .05, 0).at(-14.4, top + .01, -9.5), *[box(.3, .06, .02, 0).at(-14 + i * .7, Y + .3, D / 2 + .0) for i in range(3)])
# hinges and lid (closed position, screen facing down)
for q in (-1, 1): m.add('dark', cx(.42, 3.4, .05, 24).at(q * 8.6, HY, HZ)); m.add('dark', box(3.0, .5, .8, .1).at(q * 8.6, HY - .1, HZ - .1))
m.add('dark', cx(.4, 13.5, .06, 24).at(0, HY, HZ), node='lid'); LD = 23.0; ly = HY + .37; lz = HZ + .3 + LD / 2
m.add('alu', plate(W, .5, LD, 1.3, .18, 8, 3).cut(plate(W - .5, .3, LD - .5, 1.1, 0).at(0, -.28)).at(0, ly, lz), node='lid')
m.add('gloss', plate(W - .56, .12, LD - .56, 1.05, .03).at(0, ly - .17, lz), node='lid'); m.add('black', plate(W - 1.0, .02, 1.5, .3, 0).at(0, ly - .235, HZ + 1.3), node='lid')
m.add('rubber', *[plate(.9, .07, .3, .14, .02).at(q * 12, ly - .25, lz + LD / 2 - .5) for q in (-1, 1)], *[plate(.3, .07, .9, .14, .02).at(q * (W / 2 - .5), ly - .25, lz) for q in (-1, 1)], node='lid')
m.add('glass', cyl(.2, .04, 0, 20).at(0, ly - .235, lz + LD / 2 - .62), node='lid'); m.add('blue', cyl(.1, .05, 0, 16).at(0, ly - .24, lz + LD / 2 - .62), node='lid'); m.add('black', *[cyl(.05, .04, 0, 8).at(q * 1.5, ly - .236, lz + LD / 2 - .62) for q in (-1, 1)], node='lid')
LG = [(-1.1, -1.3), (.9, -1.3), (1.2, -.9), (1.2, .2), (.7, .6), (1.3, 1.3), (.5, 1.3), (-.1, .65), (-.45, .65), (-.45, 1.3), (-1.1, 1.3)]
m.add('steel', prism([(a, b) for a, b in reversed(LG)], .03).cut(plate(1.0, .2, .62, .15, 0).at(.05, 0, -.4)).rot(0, pi).at(0, ly + .255, lz), node='lid')
bpy.data.objects['screen'].location = (0, -(lz + .25 - HZ), ly - .238 - HY)
if prev: bpy.data.objects['lid'].rotation_euler = (-1.92, 0, 0)
m.finish(out, prev, [((.45, .75, 1), 78, (0, 5, -2)), ((-1, .45, .5), 60, (-3, 4, 0)), ((.1, 1, .5), 48, (0, 0, 0)), ((-.4, .7, -1), 80, (0, 6, 0)), ((.3, -1, .6), 70, (0, 0, 0))], {**COL, 'touch': ((.28, .3, .32), .4, .5)})
