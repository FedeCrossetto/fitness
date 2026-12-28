"""Exercises added by Reset Fitness: legs and glutes."""
from sets.t_reset import *
from sets.a_squat import FEET, WIDE, UP, LOW, smith, wall
from sets.b_lunge import lunge, M, back, split, curtsy, STEP, ON, DB, BB, S0
from sets.c_legs import SIS
from sets.d_hinge import dumb, rdl, single, HM, NEAR, AT_LEGS, MUSCLE, pull, TOP, LAPS, flat_db
from sets.e_glutes import FM, calf, ONE1, POLE, ON1, calf_machine, RACKH, loop, CHEST
from sets.n_power import jump, JM_, LO_, MID_, LN, SD, fly, JK, JB, seq
Q = 'q g.9 ad.5 lb.4 h.35'
# --- squats
ex('Full Squat', Q, [UP, dict(drop=.288, lean=33)], 4.2, LOWER, {**FEET, **back_bar(), 'kn': (.30, 0, 1), 'fo': 20}, prop='bar-heavy', arm='bar', barf='back', load=.7); ours('full-squat', 'barbell-squat')
SQ = [UP, dict(drop=.215, lean=20)]; SW_ = {**WIDE, 'fw': .19}; SM_ = 'ad g.95 q.85 h.4'
ex('Sumo Squat', SM_, [{**UP, **CHEST}, {**SQ[1], **CHEST}], 4.0, LOWER, SW_, af='c'); ours('sumo-squat', 'dumbbell-sumo-squat')
ex('Sumo Squat (Barbell)', SM_ + ' lb.3', [UP, dict(drop=.215, lean=27)], 4.0, LOWER, {**SW_, **back_bar()}, prop='bar-heavy', arm='bar', barf='back', load=.7); ours('sumo-squat-barbell', 'dumbbell-sumo-squat')
var('dumbbell-sumo-squat', 'sumo-squat-kettlebell', 'Sumo Squat (Kettlebell)', prop='goblet-kettlebell')
def sissy_plate(g): pass
ex('Sissy Squat (Weighted)', 'q hf.4 co.35', SIS, 3.8, LOWER, {'h': (.0, -.19, .185), 'th': (0, 1, 0), 'el': (1, -.7, -.2), 'fw': .055, 'fo': 4, 'kn': (.08, 0, 1)}, prop='plate-front', arm='ik', root='fix', af='c'); ours('sissy-squat-weighted', 'sissy-squat')
# side to side on wide feet
def side_sit(k): s = -1 if k == 'L' else 1; return dict(hip=(s * .245, 0, -.07), drop=.195, lean=34, pside=-s * 2)
ex('Lateral Squat', 'q g.9 ad.8 h.4', alt(dict(drop=.075, lean=6, hip=(0, 0, 0)), side_sit('L')), 5.4, ALT, {'fw': .272, 'fo': 10, 'kn': (.14, 0, 1), **CHEST}, root='high', af='c'); ours('lateral-squat', 'bodyweight-alternating-lateral-lunge')
# --- lunges
lunge('Curtsy Lunge (Dumbbell)', 'g q.85 ab.7 ad.5', {}, curtsy(), {**HANG, 'u': (.22, -1, .04)}, **DB); ours('curtsy-lunge-dumbbell', 'dumbbell-goblet-alternating-curtsy-lunge')
OVH = dict(u=(.10, 1, .02), el=(1, 0, .2), eb=6, tw=100)
lunge('Overhead Dumbbell Lunge', M + ' sd.6 co.6 tr.3', {}, back(lean=3), OVH, **DB, rig='overhead'); ours('overhead-dumbbell-lunge', 'dumbbell-reverse-lunge')
split('Split Squat (Dumbbell)', M + ' fa.3', HANG, **DB); ours('split-squat-dumbbell', 'dumbbell-goblet-split-squat')
# the feet change places in the air
SP_ = dict(fzR=.33, fzL=-.33, fpL=50, knL=(.05, -.3, 1), hip=(0, 0, 0)); ARM = lambda f, b: {'uR': (.10, -.8, b), 'uL': (.10, -.8, f), 'el': (.3, -.3, -1), 'eb': 84, 'tw': 90}
LJ = [{**SP_, 'drop': .205, 'lean': 8, **ARM(.75, -.5)}, {**SP_, 'drop': .02, 'lean': 4, 'fpL': 62, 'fpR': 18, **ARM(.5, -.2)}, {'drop': -.155, 'lean': 2, 'fzR': .04, 'fzL': -.04, 'fy': .20, 'fp': 32, 'hip': (0, 0, 0), **ARM(.2, .2)}, {**mirror(SP_), 'drop': .06, 'lean': 5, 'fpR': 48, **ARM(-.2, .5)}]
ex('Jumping Lunge', 'q g.9 ca.7 h.5 hf.3', LJ + [mirror(k) for k in LJ], 2.7, [0, .13, .25, .37, .5, .63, .75, .87], {**ON, 'fw': .062}, root='high', flow=True, fast=True, stepping=True, camera=(1, .2, .5)); ours('jumping-lunge', 'jump-squats')
# --- hinges
dumb('Romanian Deadlift (Dumbbell)', HM, 66, .055, low=NEAR(.24)); ours('romanian-deadlift-dumbbell', 'dumbbell-stiff-leg-deadlift')
rdl('Deadlift (Smith Machine)', MUSCLE, 54, .18, gear=smith); ours('deadlift-smith-machine', 'barbell-deadlift')
rdl('Deadlift (Band)', MUSCLE, 50, .175, {}, prop=None, rig='grip', load=0, gear=lambda g: (g.bar(.05, .012, BAND), [g.wrap(g.underfoot(k), lambda i, k=k: g.grip(k, i), V(s, 0, .25)) for s, k in SIDES_])); ours('deadlift-band', 'barbell-deadlift')
single('Single Leg Romanian Deadlift (Barbell)', HM + ' ab.4', dict(u=(.10, -1, .12), el=(.6, 0, -1), eb=6, tw=176), low=dict(u=(.10, -.96, .62)), prop='bar', load=.4); ours('single-leg-romanian-deadlift-barbell', 'single-leg-dumbbell-romanian-deadlift')
var('frog-pump', 'frog-pumps-dumbbell', 'Frog Pumps (Dumbbell)', gear=lambda g: (g.mat(-1.3, .75), flat_db(g)))
# --- glutes on the floor
ex('Glute Kickback on Floor', 'g h.6 lb.3', [dict(hfL=90), dict(hfL=34, kbL=92, apL=30), dict(hfL=-14, kbL=6, apL=30), dict(hfL=34, kbL=92, apL=30)], 3.0, [0, .20, .48, .78], QUAD, flow=True, gear=lambda g: g.mat(-1.25, .85), **FOURS); ours('glute-kickback-on-floor', 'quadruped-bent-knee-hip-extension')
var('banded-clamshell', 'clamshell', 'Clamshell', gear=sidemat)
# steps to the side in a half squat, against the band; the ground moves back under the body
W0, W1 = .085, .185; N_ = dict(drop=.115, lean=26, kn=(.32, 0, 1), fo=5, **CHEST)
LS = [dict(fwL=W0, fwR=W0, hip=(0, 0, 0)), dict(fwL=W0 + .025, fwR=W1 - .03, fyR=.055, hip=(.01, 0, 0)), dict(fwL=W0 + .05, fwR=W1 - .05, hip=(0, 0, 0)), dict(fwL=W1 - .06, fyL=.05, fwR=W0 + .025, hip=(-.01, 0, 0))]
ex('Lateral Band Walks', 'ab g.9 q.5', [dict(fwL=W0, fwR=W0, hip=(0, 0, 0)), dict(fwL=W0, fwR=.15, fyR=.055, hip=(.04, 0, 0)), dict(fwL=W0, fwR=.21, hip=(.115, 0, 0)), dict(fwL=-.02, fyL=.055, fwR=.21, hip=(.19, 0, 0)), dict(fwL=-.04, fwR=.21, hip=(.23, 0, 0)), dict(fwL=.02, fyL=.055, fwR=.21, hip=(.19, 0, 0)), dict(fwL=W0, fwR=.21, hip=(.115, 0, 0)), dict(fwL=W0, fwR=.15, fyR=.055, hip=(.04, 0, 0))], 4.6, [0, .12, .25, .38, .5, .62, .75, .88], N_, flow=True, root='high', lift=0, af='c', gear=lambda g: loop(g, 'shin', .10, .085, .04), camera=(.25, .2, 1)); ours('lateral-band-walks', 'banded-monster-walk')
# --- machines
var('machine-leg-extension', 'single-leg-extensions', 'Single Leg Extensions', [dict(kbL=80, kbR=80, ap=-5), dict(kbL=12, kbR=80, apL=-12, apR=-5)])
def ghd(g):      # the feet between plate and rollers, the knees on a round pad
    k = (g.at('kneeL') + g.at('kneeR')) / 2; c = V(0, k[1] - .125, k[2] + .06); g.tube(c - X * .27, c + X * .27, .085, PAD); r = g.limb('R', .90, -.05, 0); [g.tube([-.26, r[1] + s, r[2]], [.26, r[1] + s, r[2]], .042, PAD) for s in (.035, -.135)]
    z = r[2] - .20; g.slab([0, r[1] - .02, z], -Z, (.52, .34, .03), FRAME, .008)
    for s in (-1, 1): g.beam([s * .29, .03, z], [s * .29, r[1] + .12, z], .05); g.beam([s * .29, c[1], z], [s * .29, c[1], c[2]], .05); g.beam([s * .29, .03, c[2]], [s * .29, c[1], c[2]], .05); g.box([s * .29, .03, (z + c[2]) / 2], [.06, .05, c[2] - z + .5]); [g.beam([s * .26, r[1] + q, r[2]], [s * .29, r[1] + q, z], .03) for q in (.035, -.135)]
    g.box([0, .03, c[2] + .2], [.62, .05, .06])
def ghr(L, hf=2): return dict(lean=L, kb=max(4, 90 - L + hf), hf=hf)
ex('Glute Ham Raise', 'h g.7 ca.5 lb.4', [ghr(4), ghr(86)], 4.6, (.05, .48, .54, .93), {'pin': (0, .70, 0), 'ha': 3, 'ap': 4, **CHEST}, root='pin', at='knees', leg='fk', af='c', gear=ghd, camera=(1, .2, .55)); ours('glute-ham-raise', 'nordic-hamstring-curl')
# --- calves
calf('Standing Calf Raise', base={**{k + 'R': None for k in ()}, **HIPS}); ours('standing-calf-raise', 'single-leg-standing-calf-raise')
calf('Standing Calf Raise (Barbell)', base=back_bar(), prop='bar-heavy', arm='bar', barf='back', root='high'); ours('standing-calf-raise-barbell', 'smith-machine-calf-raise')
calf('Standing Calf Raise (Dumbbell)', base=HANG, prop='dumbbell', held='LR'); ours('standing-calf-raise-dumbbell', 'kettlebell-calf-raise')
ONE2 = {k: v for k, v in ONE1.items() if k[:-1] not in ('u', 'el', 'eb', 'tw')}; L1 = dict(legL='fk', lf='w', stand='R')
calf('Single Leg Standing Calf Raise (Barbell)', base={**ONE2, **back_bar()}, prop='bar', arm='bar', barf='back', root='high', **L1); ours('single-leg-standing-calf-raise-barbell', 'single-leg-standing-calf-raise')
calf('Single Leg Standing Calf Raise (Machine)', base={**ONE2, **RACKH}, rig='grip', gear=calf_machine, root='high', **L1); ours('single-leg-standing-calf-raise-machine', 'standing-calf-raise-machine')
# --- jumps
FJ = dict(drop=.285, lean=57, bend=12, u=(-.06, -1, .74), el=(1, 0, -.3), eb=8, tw=150, fp=6, nod=-14)
jump('Frog Jumps', [(0, FJ), (.10, FJ), (.27, MID_), (.42, fly(.30, u=(.24, 1, .25), eb=12)), (.57, {**LN, 'fp': 10}), (.74, FJ)], 2.3, 'q g.95 ad.6 ca.7 h.4', dict(fw=.13, fo=26, kn=(.6, 0, 1))); ours('frog-jumps', 'jump-squats')
BH = .42
def over(x, h, d, **m): return {'hip': (x, 0, 0), 'fwR': .08 + x / 1.82, 'fwL': .08 - x / 1.82, 'fy': h, 'drop': d - h / 1.82, **m}
D_ = .56; TOPB = over(D_, BH, .006, u=(.20, -1, .05))
jump('Lateral Box Jump', [(0, {**SD, **over(0, 0, .006)}), (.07, {**SD, **over(0, 0, .006)}), (.19, {**LO_, **over(0, 0, .155)}), (.255, {**MID_, **over(.05, 0, -.016)}), (.325, over(.30, .54, .20, fp=18, lean=14, u=(.3, .1, 1), eb=30, kn=(.15, .4, 1))), (.40, over(D_, BH, .125, lean=28, u=(.25, -.5, 1), eb=30)), (.52, TOPB), (.62, TOPB),
      (.71, {**over(.36, BH, .03), 'fwL': .08 - .10 / 1.82, 'fyL': .26, 'fwR': .08 + D_ / 1.82, 'lean': 8, 'drop': .06 - BH / 1.82}), (.80, {'hip': (.12, 0, 0), 'fwL': .08, 'fyL': 0, 'fwR': .08 + .46 / 1.82, 'fyR': BH + .02, 'fpR': 10, 'drop': .035, 'lean': 10, 'u': (.28, -1, .1)}), (.90, {**over(0, 0, .012), 'fyR': .10, 'fwR': .11})], 4.6, 'q g.9 ab.6 ca.8 h.4', gear=lambda g: g.box([(D_ + .03) * g.S, BH * g.S / 2, .03], [.62, BH * g.S, .62], WOOD, .015), root='high', stepping=True, camera=(.55, .2, 1)); ours('lateral-box-jump', 'box-jump')
