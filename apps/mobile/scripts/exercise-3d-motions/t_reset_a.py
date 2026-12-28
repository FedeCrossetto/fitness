"""Exercises added by Reset Fitness: chest and presses."""
from sets.t_reset import *
from sets.g_push import DIP, DK
from sets.f_bench import FLY, PRESS
from sets.h_press import DBO, two
from sets.n_power import seq, RACK, DIPJ, DRIVE, OH, JCATCH, OL, CB, JM, soh, SN
from sets.i_raise import SEATB
Q = V(0, 1, 0)
# --- push-ups
pushup('Push Up Close Grip', 'tr.9 ch fd.7 co.4', wide=.165, el=(.35, .1, -1), low=.21); ours('push-up-close-grip', 'push-up')
def back_plate(g):
    c = lambda i: g.bone('chest', g.b.p['waist'] + V(0, .27, -.02), i); n = lambda i: g.M[i][1][:, :3] @ -Z; p = g.lay(c, n, ('chest',), .10, .012); g.move(0, .40, .40, RUBBER, lambda i: p(i) + n(i) * .000, lambda i: p(i) + n(i) * .045); g.move(0, .10, .10, STEEL, lambda i: p(i) + n(i) * .044, lambda i: p(i) + n(i) * .049)
var('push-up', 'push-up-weighted', 'Push Up (Weighted)', gear=back_plate, muscle='ch tr.8 fd.8 co.6')
# the hands leave the floor and meet under the chest
a, bk, L = plank(0, arm=.50); a2, _, _ = plank(0, 0, .20, share=.3); af, _, _ = plank(.20, 0, .40); G_ = dict(fl=1, hw=(.26, 0, .02)); CLAP = dict(lean=90 - af, ap=af - 24, fl=0, h=(-.165, -.36, .05), th=(0, .1, 1), hw=(.26, 0, .02), el=(1, .2, -.5))
ex('Clap Push Ups', 'ch tr.9 fd.8 co.5', [dict(lean=90 - a, ap=a - 24, **G_), dict(lean=90 - a2, ap=a2 - 24, **G_), dict(lean=90 - a - 1, ap=a - 24, **G_), CLAP, dict(lean=90 - a - 1, ap=a - 24, **G_)], 2.4, [0, .34, .54, .67, .80], {'el': (.75, .1, -.75), 'pin': (0, 0, -bk - L), 'kb': 3, 'ha': 2.5, 'nod': -10, 'h': CLAP['h'], 'th': CLAP['th']}, root='pin', at='tips', leg='fk', arm='mix', palm=True, rig='palm-flat', fast=True, flow=True, camera=(1, .22, .5)); ours('clap-push-ups', 'plyometric-push-up-test')
# one hand on the floor, the other behind the back, feet wide
a, bk, L = plank(0); a2, _, _ = plank(0, 0, .20, share=.3)
ex('One Arm Push Up', 'ch tr.9 fd.8 co.8 ob.5', [dict(lean=90 - a, ap=a - 24, pturn=-2), dict(lean=90 - a2, ap=a2 - 24, pturn=-6)], 3.4, (.05, .46, .52, .93), {'hL': (.09, 0, 0), 'elL': (.55, -1, -.2), **{k + 'R': v for k, v in HIPS.items()}, 'pin': (0, .024, -bk - L), 'kb': 3, 'ha': 15, 'nod': -10}, root='pin', at='tips', leg='fk', arm='fk', armL='flat', af='c', rig='palm-flat', camera=(-1, .26, .55)); ours('one-arm-push-up', 'push-up')
# --- dips
def hung(g):      # a plate on a belt
    r = lambda s: (lambda i: g.at('hips', i) + g.M[i][0][:, :3] @ V(s * .125, .03, .135)); d = lambda i: g.at('hips', i) + g.M[i][0][:, :3] @ V(0, .02, .13) * V(1, 0, 1) + V(0, -.40, .10)
    for s in (-1, 1): g.move(0, .014, .014, STEEL, r(s), d)
    g.move(0, .34, .34, RUBBER, lambda i: d(i) + V(0, -.12, -.02), lambda i: d(i) + V(0, -.12, .025)); bars(g)
def knee_pad(g):      # the platform that carries the knees
    bars(g); k = lambda i: (g.at('kneeL', i) + g.at('kneeR', i)) / 2 + V(0, -.075, -.10); z = g.grip('R', 0)[2] - .78; g.move(1, .40, .30, PAD, lambda i: k(i) + V(0, -.07, 0), k); g.move(1, .06, .06, FRAME, lambda i: k(i) + V(0, -.10, 0), lambda i: V(0, k(i)[1] - .10, z)); g.beam([0, 0, z - .02], [0, 1.75, z - .02], .08); g.box([0, .03, z + .24], [.62, .06, .9]); g.tower(z - .10, .5, height=1.75)
TOPD, LOWC = dict(hip=(0, 1.295, -.005), lean=4), dict(hip=(0, 1.02, -.17), lean=30, hf=2, nod=-6); LOWT = dict(hip=(0, 1.04, -.075), lean=11, hf=2, nod=-4); TRI = 'tr ch.6 fd.6'
KNEES = dict(hf=0, kb=88, ap=50); LW = dict(lf='w')
var('parallel-bar-dips', 'chest-dip-weighted', 'Chest Dip (Weighted)', gear=hung); var('parallel-bar-dips', 'triceps-dip-weighted', 'Triceps Dip (Weighted)', [TOPD, LOWT], muscle=TRI, gear=hung)
var('parallel-bar-dips', 'chest-dip-assisted', 'Chest Dip (Assisted)', [TOPD, {**LOWC, 'hf': 0}], base=KNEES, modes=LW, gear=knee_pad); var('parallel-bar-dips', 'triceps-dip-assisted', 'Triceps Dip (Assisted)', [TOPD, {**LOWT, 'hf': 0}], base=KNEES, modes=LW, muscle=TRI, gear=knee_pad)
def rings(g):
    for s, k in SIDES_:
        c = g.grip(k, 0) + V(s * .085, .053, 0); q = [c + .10 * (V(s * .85, .53, 0) * np.sin(t) + V(0, 0, 1) * np.cos(t)) for t in np.linspace(0, 2 * np.pi, 17)]; [g.tube(p, r, .014, WOOD) for p, r in zip(q, q[1:])]; top = V(c[0] + s * .22, 2.62, c[2]); g.beam(c + V(s * .085, .053, 0), top, .028, .006, STRAP)
    z = g.grip('L', 0)[2]; g.beam([-.80, 2.65, z], [.80, 2.65, z], .07); [(g.beam([s * .80, 0, z], [s * .80, 2.68, z], .07), g.box([s * .80, .025, z], [.08, .05, 1.0])) for s in (-1, 1)]
var('parallel-bar-dips', 'ring-dips', 'Ring Dips', gear=rings, base=dict(h=(.255, 1.20, 0)), muscle='ch tr.9 fd.7 co.4')
ex('Floor Triceps Dip', 'tr fd.5', [dict(hip=(0, .255, .10), lean=-46), dict(hip=(0, .135, .06), lean=-44)], 2.8, LOWER, {'h': (.22, 0, -.33), 'hy': 0, 'el': (.2, .3, -1), 'fw': .075, 'fo': 6, 'fz': .66, 'kn': (.08, 1, .2), 'nod': 8}, root='fix', arm='flat', gear=lambda g: g.mat(-.65, .95), camera=(1, .22, .5)); ours('floor-triceps-dip', 'bench-dips')
# --- on the bench
ARC_ = [dict(u=(.24, -1, .10), el=(.3, 0, -1)), dict(u=(1, .0, .02), el=(0, -.05, -1)), dict(u=(.22, 1, .06), el=(-.3, 0, -1)), dict(u=(1, .0, .02), el=(0, -.05, -1))]
var('dumbbell-chest-fly', 'around-the-world', 'Around the World', ARC_, base=dict(eb=14, tw=4), times=[0, .25, .5, .75], flow=True, seconds=4.4, muscle='ch sd.5 fd.5 la.4')
SQZ = [dict(h=(-.105, .0, .62), el=(1, -.7, -.2)), dict(h=(-.105, -.09, .215), el=(1, -.7, -.3))]
for i, n in (('hex-press-dumbbell', 'Hex Press (Dumbbell)'), ('dumbbell-squeeze-press', 'Dumbbell Squeeze Press')): var('neutral-grip-dumbbell-bench-press', i, n, SQZ, base=dict(th=(0, 1, 0)), muscle='ch tr.8 fd.6')
var('neutral-grip-dumbbell-bench-press', 'plate-press', 'Plate Press', [dict(h=(.0, .0, .60), el=(1, -.7, -.2)), dict(h=(.0, -.10, .17), el=(1, -.8, -.3))], base=dict(th=(0, 1, 0)), prop='plate-front', held=None, muscle='ch tr.8 fd.6')
ex('Plate Squeeze (Svend Press)', 'ch fd.6 tr.4', [dict(h=(-.150, -.14, .20)), dict(h=(-.150, -.08, .57))], 3.2, REP, {**SW, 'th': (0, 1, .1), 'el': (.8, -1, -.2)}, prop='plate-side', arm='ik', rig='palm', camera=(.8, .22, 1)); ours('plate-squeeze-svend-press', 'cable-chest-press')
# --- bands and cables
def band_back(y, x=.42):
    def g_(g):
        z = g.at('hips')[2] - 1.15; g.beam([-x - .12, y, z], [x + .12, y, z], .05)
        for s, k in SIDES_: g.beam([s * (x + .12), 0, z], [s * (x + .12), y + .25, z], .06); g.box([s * (x + .12), .025, z], [.08, .05, .7]); g.wrap(V(s * x, y, z + .03), lambda i, k=k: g.grip(k, i), V(s, 0, 0)); g.handle(k, .05, BAND)
    return g_
var('cable-pec-fly', 'chest-fly-band', 'Chest Fly (Band)', gear=band_back(1.40, .62)); var('cable-chest-press', 'chest-press-band', 'Chest Press (Band)', gear=band_back(1.32, .46))
def seat_two(g): 
    g.rest_on() if g.piece else 0; two(1.30)(g)
var('dumbbell-seated-lateral-raises', 'seated-chest-flys-cable', 'Seated Chest Flys (Cable)', [dict(u=(1, .02, .02), el=(0, -.8, -.9), eb=28, tw=20), dict(u=(.03, -.12, 1), el=(1, -.3, -.3), eb=16, tw=20)], base=dict(lean=2), gear=seat_two, prop=None, held=None, rig='grip', muscle='ch fd.5', seconds=3.4, camera=(.7, .25, 1)); LIKE['rf-seated-chest-flys-cable'] = 'cable-pec-fly'
# --- overhead
PJ = {**OL, 'shy': False}
seq('Push Press', JM, [(0, RACK), (.14, RACK), (.28, DIPJ), (.38, DRIVE), (.50, OH), (.68, OH), (.86, {**RACK, 'drop': .02})], 3.6, CB, **PJ, quick=[(.28, .50)]); ours('push-press', 'push-jerk')
UNDER = {**OH, 'drop': .175, 'lean': 11, 'bar': (.61, -.06)}
seq('Press Under', JM, [(0, RACK), (.14, RACK), (.26, DIPJ), (.34, {**DRIVE, 'drop': .0, 'fp': 10}), (.44, UNDER), (.54, UNDER), (.68, OH), (.76, OH), (.88, {**RACK, 'drop': .02})], 4.0, {**CB, 'fw': .10}, **PJ, quick=[(.26, .44)]); ours('press-under', 'push-jerk')
seq('Overhead Squat', 'q g.9 sd.7 co.6 ub.6 tr.4 h.35', [(0, soh()), (.06, soh()), (.44, soh(.265, 20, -.12)), (.52, soh(.27, 20, -.12)), (.90, soh())], 4.6, SN, **PJ); ours('overhead-squat', 'dumbbell-overhead-squat')
# upside down: the heels rest on the wall
HSB = {'lean': 180, 'hf': 0, 'kb': 3, 'ha': 2, 'ap': 34, 'h': (.20, 0, .0), 'el': (.6, 0, -1), 'nod': -14}
def heel_wall(g): q = g.skin(('footL', 'footR', 'pelvis', 'shinL', 'shinR')); z = q[:, 2].max() + .012; g.box([0, 1.15, z + .03], [1.5, 2.3, .06], 0xDDE3E6, .01)
HS = dict(root='fix', leg='fk', arm='flat', gear=heel_wall, camera=(1, .16, -.75))
ex('Handstand Hold', 'fd sd.8 tr.6 co.8 tp.7', [dict(hip=(0, 1.075, .02), bend=0), dict(hip=(0, 1.078, .02), bend=2)], 4.0, HOLD, {**HSB, 'sh': (0, .03, 0)}, **HS); ours('handstand-hold', 'overhead-hold-with-load')
ex('Handstand Push Up', 'fd sd.8 tr.9 tp.5 co.5', [dict(hip=(0, 1.065, .02)), dict(hip=(0, .875, .02), nod=-4)], 3.6, (.05, .46, .52, .93), HSB, **HS); ours('handstand-push-up', 'pike-push-up')
