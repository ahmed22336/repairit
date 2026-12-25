"""Smartphone lying on its back, screen up."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hard import *
out, prev = args()
m = Model('phone'); W, T, D = 7.25, .82, 15.3; m.node('screen', 0, T + .012, 0)
port = [plate(.92, .5, .34, .16, 0).rot(pi / 2).at(0, 0, D / 2)] + [cz(.085, .6, 0, 12).at(q * (1.15 + i * .3), 0, D / 2) for q in (-1, 1) for i in range(6 if True else 0)] + [cz(.05, .6, 0, 10).at(-2.2, 0, -D / 2)]
fr = plate(W, T - .06, D, 1.15, .2, 10, 4).cut(plate(W - .3, T, D - .3, 1.02, 0, 8), *port); m.add('steel', fr.at(0, T / 2))
m.add('black', plate(W - .28, T - .2, D - .28, 1.0, 0, 8).at(0, T / 2))
m.add('gloss', plate(W - .2, .1, D - .2, 1.06, .045, 10, 3).at(0, T - .035)); m.add('backglass', plate(W - .2, .1, D - .2, 1.06, .045, 10, 3).at(0, .035))
m.add('dark', plate(W - .52, .012, D - .52, .92, 0, 10).at(0, T + .017)); m.add('black', plate(1.5, .012, .4, .2, 0, 8).at(0, T + .026, -6.85)); m.add('blue', cyl(.09, .014, 0, 20).at(.45, T + .03, -6.85)); m.add('grey', plate(1.3, .02, .05, .02, 0).at(0, T + .02, -D / 2 + .16))
for z in (-4.3, 4.6): m.add('grey', *[box(.05, T - .3, .12, 0).at(q * (W / 2 - .02), T / 2, z) for q in (-1, 1)])
for x in (-2.4, 2.4): m.add('grey', *[box(.12, T - .3, .05, 0).at(x, T / 2, q * (D / 2 - .02)) for q in (-1, 1)])
m.add('steel', plate(.12, .3, 1.9, .06, .03).at(W / 2 + .02, .42, -1.6), plate(.12, .3, 1.0, .06, .03).at(-W / 2 - .02, .42, -3.4), plate(.12, .3, 1.0, .06, .03).at(-W / 2 - .02, .42, -2.1)); m.add('brass', box(.5, .05, .1, 0).at(0, .4, D / 2 - .3))
m.add('dark', *[plate(.02, .26, 1.5, .01, 0).at(W / 2 + .0, .42, 1.9)])
cam = lambda *a: m.add(*a)
cam('backglass', plate(3.5, .16, 3.5, .8, .07, 8, 3).at(-1.62, -.04, -5.6))
for x, z in ((-2.45, -6.4), (-2.45, -4.8), (-.85, -5.6)):
    m.add('steel', lathe([(.44, 0), (.44, -.12), (.5, -.17), (.66, -.17), (.7, -.12), (.7, .05)], 36).at(x, -.09, z)); m.add('gloss', cyl(.45, .02, 0, 32).at(x, -.2, z)); m.add('blue', torus(.2, .03, 24).at(x, -.205, z)); m.add('glass', sph(.16, 20, -1, 0).scale(1, .3, 1).at(x, -.2, z))
m.add('white', cyl(.17, .05, .02, 20).at(-.65, -.12, -6.75)); m.add('black', cyl(.05, .05, 0, 12).at(-.65, -.12, -4.45))
m.add('steel', torus(.62, .045, 32).scale(1, .3, 1).at(0, -.012, 1.0), box(.09, .02, .75, 0).at(0, -.015, .5))
m.finish(out, prev, [((.3, 1, .8), 26, (0, 0, 0)), ((-.5, -1, -.5), 26, (0, 0, 0)), ((.2, .3, 1), 13, (0, .4, 6)), ((-.3, -1, -.3), 12, (-1, 0, -5))], {**COL, 'backglass': ((.03, .07, .13), .18, .2)})
