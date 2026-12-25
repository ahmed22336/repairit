"""Games console standing upright: dark core between two sculpted white shells."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hard import *
out, prev = args()
m = Model('console'); H, D = 37.0, 25.0
def outer(u, v):
    z = (u - .5) * (D + 1.6 - 2.2 * (2 * v - 1) ** 2 * .5); y = 1.2 + v * H + (1.0 * (1 - (2 * u - 1) ** 2) if v > .5 else -.2 * (1 - (2 * u - 1) ** 2)); a, b = 2 * u - 1, 2 * v - 1; x = 4.2 + 1.5 * (a * a) ** 1.6 * .55 + 1.1 * (b * b) ** 2 - .35 * (1 - a * a) * (1 - b * b); return (x, y, z)
fin = sheet(outer, 40, 44, .42); m.mirror('white', fin); core = plate(6.6, H - 3.4, D - 1.6, .9, .4, 6, 3).at(0, H / 2 + 1.2); m.add('gloss', core.cut(box(4.4, 13.5, 1.0, .1).at(0, 27, D / 2 - .8), box(5.4, 24, 1, .1).at(0, 22, -D / 2 + .8), plate(.5, .2, 12.2, .2, 0).rot(pi / 2, 0, 0).at(1.7, 11, D / 2 - .8)))
m.add('dark', slots(26, .48, 4.3, .12, .9, 'y').at(0, 27, D / 2 - 1.2), *[box(.1, 13.2, .8, 0).at(x, 27, D / 2 - 1.2) for x in (-1.4, 0, 1.4)]); m.add('dark', slots(40, .55, 5.2, .14, .9, 'y').at(0, 23, -D / 2 + 1.3)); m.add('black', box(4.3, 13.4, .1, 0).at(0, 27, D / 2 - 1.9), box(5.3, 23.8, .1, 0).at(0, 22, -D / 2 + 1.9))
m.add('black', box(.34, 12, .2, 0).at(1.7, 11, D / 2 - 1.05)); m.add('glow', *[box(.09, 26, .12, .03).at(q * 3.18, 20, D / 2 - .84) for q in (-1, 1)])
F = D / 2 - .78; m.add('steel', plate(.62, .06, 1.7, .3, .02).rot(pi / 2).at(-1.5, 7.2, F), plate(.5, .06, .9, .24, .02).rot(pi / 2).at(-1.5, 9.4, F))
def usb(w, h, x, y, z): m.add('steel', plate(w, .5, h, h * .3, 0).cut(plate(w - .1, .7, h - .1, h * .25, 0)).rot(pi / 2).at(x, y, z)); m.add('black', box(w - .1, h - .1, .1, 0).at(x, y, z - .15), box(w * .75, h * .28, .3, 0).at(x, y, z - .02))
usb(1.45, .62, -1.2, 13.2, F); usb(.94, .34, -1.2, 15.0, F)
B = -D / 2 + .78
for i, (w, h) in enumerate(((1.5, .55), (1.5, .55), (1.45, .62), (1.6, 1.3), (1.6, .8))): m.add('steel', box(w + .15, h + .15, .3, .04).at(0, 3.6 + i * 1.5, B - .02)); m.add('black', box(w, h, .1, 0).at(0, 3.6 + i * 1.5, B - .16))
m.add('dark', lathe([(0, 0), (8.2, 0), (8.4, .25), (8.2, .8), (4.2, 1.2), (4.0, 2.4), (0, 2.4)], 56)); m.add('rubber', cyl(8.0, .1, 0, 48).at(0, .02)); m.add('steel', cyl(1.0, .1, .03, 28).at(0, 1.22, 5.6).cut(box(1.4, .3, .22, 0).at(0, 1.3, 5.6)))
m.add('grey', *[cyl(.05, .02, 0, 6).rot(0, 0, pi / 2).at(q * (outer(.5 + i * .02, .12 + j * .012)[0] + .0), outer(.5 + i * .02, .12 + j * .012)[1], outer(.5 + i * .02, .12 + j * .012)[2]) for q in (-1, 1) for i in range(-5, 6) for j in range(4)])
m.finish(out, prev, [((.8, .3, 1), 85, (0, 19, 0)), ((-.8, .3, -1), 85, (0, 19, 0)), ((.3, .1, 1), 34, (0, 10, 8)), ((.1, .3, 1), 45, (0, 28, 8))], COL)
