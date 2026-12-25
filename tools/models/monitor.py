"""Desktop monitor on a height-adjustable stand."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hard import *
out, prev = args()
m = Model('monitor'); W, H = 54.0, 31.6; cyy = 27.5; m.node('screen', 0, cyy + .35, 1.02)
f = plate(W, 1.3, H, .7, .22, 6, 3).rot(pi / 2).at(0, cyy, .35); m.add('dark', f); m.add('gloss', plate(W - .3, .05, H - .3, .55, .02).rot(pi / 2).at(0, cyy, .985)); m.add('dark', box(W - .3, 1.15, .14, .04).at(0, cyy - H / 2 + .75, 1.02)); m.add('steel', prism(rpoly(1.2, .3, .1), .03).rot(pi / 2).at(0, cyy - H / 2 + .75, 1.1))
back = plate(38, 3.0, 20, 3, 1.4, 8, 5).rot(pi / 2).at(0, cyy - .5, -1.5); m.add('dark', back.cut(box(9, 9, 1, .3).at(0, cyy - .5, -3.0), box(24, 3.0, 2, .2).at(0, cyy - 9.0, -3.2))); m.add('black', slots(44, .62, .26, 2.6, .4).at(0, cyy + 6.6, -2.86), box(8.8, 8.8, .1, 0).at(0, cyy - .5, -2.55)); m.add('steel', *[screw(.3, .2).rot(-pi / 2).at(a * 3.75, cyy - .5 + b * 3.75, -2.65) for a in (-1, 1) for b in (-1, 1)])
for i, w in enumerate((1.6, 1.6, 1.75, .95, 1.4, 1.4, 1.0)): m.add('steel', box(w + .14, .75, .5, .04).at(-8 + i * 2.6, cyy - 9.0, -2.4)); m.add('black', box(w, .6, .1, 0).at(-8 + i * 2.6, cyy - 9.0, -2.68))
m.add('steel', prism(rpoly(5.2, 2.6, 1.2, 8), 26, .15).cut(prism(rpoly(2.4, 6, 1.1, 8), 5, 0).rot(pi / 2, 0, 0).at(0, -5, 0)).at(0, 14, -6.0)); m.add('dark', plate(8.4, 1.2, 8.4, .8, .2).rot(pi / 2).at(0, cyy - .5, -3.4), cx(1.5, 5, .2, 32).at(0, cyy - .5, -4.9), box(4.2, 3.4, 2.4, .4).at(0, cyy - .5, -5.0)); m.add('orange', torus(1.25, .1, 32).rot(pi / 2).at(0, 9, -6.0 + 1.3))
m.add('steel', prism([(-13, 8), (-11.6, 8.8), (11.6, 8.8), (13, 8), (6, -9.6), (4.6, -10.4), (-4.6, -10.4), (-6, -9.6)][::-1], .8, .2, 3).at(0, .55, -1.5)); m.add('rubber', *[cyl(.7, .2, .04).at(x, .1, z) for x, z in ((-11, 6), (11, 6), (-4, -10.4), (4, -10.4))])
m.add('black', tube([(3, 18.6, -2.6), (3.2, 17, -5), (2, 12, -7.6), (.8, 9, -7.2), (.6, 8.6, -4)], .28, 10, 8), tube([(-2, 18.6, -2.6), (-2.6, 16.5, -5.2), (-1.8, 12, -7.8), (-.4, 9, -7.2), (-.4, 8.6, -4)], .33, 10, 8)); m.add('black', cyl(.45, .3, .1, 20).at(22, cyy - H / 2 - .1, -.2)); m.add('glow', box(.5, .06, .06, 0).at(24.4, cyy - H / 2 + .5, 1.11))
m.finish(out, prev, [((.4, .3, 1), 95, (0, 20, 0)), ((-.6, .3, -1), 95, (0, 20, 0)), ((-.3, .2, -1), 40, (0, 24, 0))], COL)
