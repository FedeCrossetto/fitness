"""Exercises added by Reset Fitness: whole body, the heart and sports."""
from sets.t_reset import *
from sets.n_power import seq, OL, CB, CM, FLOOR_, KNEE, HANGK, POWER, TALL, EXT, HIGH, RACK, LOWR, catch, OA, DS, onearm, D0, D1, D2, D3, D4, D5, DRS, thrown, BU, BK, sq, AIR, PL, LOWP, TAKE, STAND, jump, BM, UPJ
from sets.r_cardio import cycle, gait, run, RUNM, WALKM, WALK, WB, GB, both, sin, cos, mix, soft
from sets.i_raise import landmine
from sets.a_squat import FEET
from sets.c_legs import prone_bench
from shapes import Mesh, rounded_box, plate
import math, hashlib
from pathlib import Path
# --- the bar from the floor
SHR = 'tp g.9 h.7 q.8 ub.5 ca.5 lb.5'
seq('Clean', CM, [(0, FLOOR_), (.12, KNEE), (.20, POWER), (.25, EXT), (.30, HIGH), (.385, catch(.27, 16)), (.45, catch(.28, 16)), (.59, RACK), (.67, RACK), (.76, LOWR), (.83, TALL), (.915, KNEE)], 5.8, CB, **OL, quick=[(.20, .385)]); ours('clean', 'hang-clean')
seq('Clean Pull', SHR, [(0, FLOOR_), (.20, KNEE), (.34, POWER), (.42, EXT), (.50, {**EXT, 'bar': (-.56, .12)}), (.62, TALL), (.80, KNEE)], 3.8, CB, **OL, quick=[(.34, .50)]); ours('clean-pull', 'snatch-pull')
seq('Deadlift High Pull', 'tp g.9 sd.7 ub.7 h.7 q.7 ca.4', [(0, FLOOR_), (.18, KNEE), (.31, POWER), (.385, EXT), (.47, {**HIGH, 'bar': (-.10, .18)}), (.585, {**TALL, 'bar': (-.54, .13), 'el': (1, .2, -.3)}), (.68, TALL), (.83, KNEE)], 4.0, CB, **OL, quick=[(.31, .47)]); ours('deadlift-high-pull', 'snatch-grip-high-pull')
UPS = dict(sh=(0, .060, 0), el=(1, 0, -.3))
seq('Jump Shrug', SHR, [(0, TALL), (.12, TALL), (.32, HANGK), (.44, POWER), (.505, dict(drop=-.024, lean=-4, fp=28, bar=(-.645, .09), **UPS)), (.575, dict(drop=-.12 / 1.82 - .035, fy=.11, fp=32, lean=-2, bar=(-.65, .09), **UPS)), (.655, dict(drop=.055, lean=14, fp=8, bar=(-.655, .07))), (.80, TALL)], 3.0, CB, **OL, quick=[(.44, .655)]); ours('jump-shrug', 'snatch-pull')
# --- one kettlebell
KD = {**DS, 'fw': .13}; KA = {**OA, 'prop': 'kettlebell-rack', 'load': .15}; BACKSW = dict(drop=.055, lean=58, h=(-.15, -.50, -.30), nod=-14, th=(-.9, 0, .4)); LOWK = dict(drop=.012, lean=8, h=(-.10, -.60, .18), th=(-.9, 0, .4))
KRK = dict(h=(.0, .03, .22), el=(.45, -1, .35), th=(-.7, .1, -.7)); K5 = dict(drop=.004, h=(.0, .64, .0), el=(1, -.4, .3), th=(-.9, 0, -.45), sh=(-.004, .03, 0)); KUP = dict(drop=-.004, lean=-3, h=(-.02, -.30, .28), el=(1, -.2, -.5), th=(-.9, 0, .2))
seq('Kettlebell Clean', 'g h.8 q.7 tp.6 bi.4 fa.5 co.5', onearm([(0, BACKSW), (.16, LOWK), (.26, KUP), (.37, dict(drop=.03, lean=0, **KRK)), (.50, dict(drop=.004, lean=-1, **KRK)), (.66, dict(drop=.004, lean=-1, **KRK)), (.80, {**LOWK, 'h': (-.06, -.42, .32)}), (.89, LOWK)]), 3.4, KD, **KA); ours('kettlebell-clean', 'dumbbell-single-arm-clean-and-press')
seq('Kettlebell Snatch', 'g sd.8 tp.8 h.8 q.6 fd.6 co.5', onearm([(0, BACKSW), (.15, LOWK), (.25, {**KUP, 'h': (.0, -.10, .34)}), (.35, dict(drop=.02, lean=0, h=(.02, .36, .24), el=(1, -.2, .2), th=(-1, 0, -.1))), (.44, K5), (.62, K5), (.76, dict(drop=.004, h=(.02, .20, .36), el=(1, -.4, .1), th=(-1, 0, 0))), (.88, LOWK)]), 3.6, KD, **KA); ours('kettlebell-snatch', 'single-arm-dumbbell-snatch')
seq('Kettlebell High Pull', 'g tp.8 sd.7 h.8 ub.6 q.6', onearm([(0, BACKSW), (.24, LOWK), (.40, {**KUP, 'h': (.04, -.18, .34)}), (.52, dict(drop=-.004, lean=-4, h=(.10, .02, .22), el=(1, .35, -.45), th=(-1, 0, 0), sh=(0, .03, -.01))), (.66, {**KUP, 'h': (.02, -.20, .36)}), (.84, LOWK)]), 2.4, KD, **{**KA, 'prop': 'kettlebell'}); ours('kettlebell-high-pull', 'single-arm-dumbbell-snatch')
for e in ALL[-3:]: e['camera'] = (-.8, .20, 1)
def short_landmine(z):
    """The end of the bar stays in the hands, so it never reaches the head in the squat."""
    def g_(g):
        P = V(0, .06, z); d = lambda i: unit(g.mid(i) - P); at = lambda i, q: g.mid(i) + d(i) * q
        g.rod(lambda i: P, lambda i: at(i, -.30), .014); g.rod(lambda i: at(i, -.30), lambda i: at(i, .055), .025); g.move(0, .34, .34, RUBBER, lambda i: at(i, -.28), lambda i: at(i, -.23)); g.box([0, .015, z], [.5, .03, .5], DARK); g.tube([0, .02, z], [0, .09, z], .035, FRAME)
    return g_
LQ = [dict(drop=.004, lean=6, h=(-.14, -.10, .27), el=(.5, -1, -.2)), dict(drop=.225, lean=14, h=(-.14, -.13, .37), el=(.5, -1, -.2)), dict(drop=.02, lean=8, h=(-.14, -.06, .34), el=(.6, -1, -.2)), dict(drop=.004, lean=12, h=(-.14, .30, .48), el=(.9, -.6, .1)), dict(drop=.004, lean=12, h=(-.14, .30, .48), el=(.9, -.6, .1))]
ex('Landmine Squat and Press', 'q g.9 fd.8 tr.6 ch.4 co.5 h.4', LQ, 4.2, [0, .36, .58, .74, .82], {**FEET, 'fw': .12, 'th': (.2, 1, .3)}, arm='ik', root='high', rig='grip', gear=short_landmine(1.80), flow=True, camera=(1, .2, .7)); ours('landmine-squat-and-press', 'barbell-thruster')
# --- the ball goes into the floor
BH = dict(th=(-.35, 1, 0), el=(.7, -1, .1)); TOPB = dict(drop=-.022, lean=-5, fp=20, h=(-.055, .50, .10), el=(1, .1, .5)); SLAM = dict(drop=.075, lean=52, bend=16, h=(-.055, -.38, .40), nod=-6); PICK = dict(drop=.235, lean=58, bend=8, h=(-.055, -.42, .40), nod=-14)
def floor_ball(g): return V(0, .02, g.mid(int(.33 * (g.n - 1)))[2] + .02)
seq('Ball Slams', 'co g.8 la.8 sd.6 q.6 h.5', [(0, TOPB), (.10, TOPB), (.22, dict(drop=.03, lean=22, bend=8, h=(-.055, .10, .50))), (.30, SLAM), (.46, PICK), (.54, PICK), (.72, dict(drop=.05, lean=16, h=(-.055, -.30, .34))), (.86, dict(drop=.004, lean=-2, h=(-.055, .16, .36)))], 3.0, dict(fw=.115, fo=16, kn=(.4, 0, 1), **BH), arm='ik', far=.94, root='bal', fast=True, gear=thrown((.28, .50), floor_ball), camera=(1, .16, .75)); ours('ball-slams', 'wall-ball')
# --- burpee, and over the bar to the other side and back
def at_x(k, x):
    b = {**BU, **k}; w, (hx, hy, hz) = b['fw'], b['hw']; q = {n: v for n, v in k.items() if n not in ('fw', 'hw')}; c = k.get('hip', (0, 0, 0))
    return {**q, 'hip': (x, c[1], c[2]), 'fwR': w + x / 1.82, 'fwL': w - x / 1.82, 'hwR': (hx + x, hy, hz), 'hwL': (hx - x, hy, hz)}
XB = .46; G4 = lambda x: [(0, at_x(STAND, x)), (.14, at_x(sq(), x)), (.23, at_x(AIR, x)), (.31, at_x(PL, x)), (.41, at_x(LOWP, x)), (.52, at_x(PL, x)), (.60, at_x(AIR, x)), (.68, at_x(sq(), x)), (.77, at_x({**TAKE, 'hip': (0, .76, -.13)}, x)),
    (.865, at_x({**UPJ, 'hip': (0, 1.10, -.03), 'fy': .42, 'fp': 26, 'lean': 12, 'h': (.18, -.20, .34), 'kn': (.2, .3, 1)}, 0)), (.94, at_x(dict(hip=(0, .84, -.09), lean=20, h=(.14, -.36, .30), th=(-1, .1, 0)), -x))]
half = G4(-XB); other = G4(XB)
def floor_bar(g):
    y = .225; g.tube([0, y, -1.10], [0, y, 1.10], .014, STEEL)
    for s in (-1, 1): plate(g.mesh, V(0, y, s * .72), V(0, 0, 1), .45, .05); g.tube([0, y, s * .66], [0, y, s * 1.10], .025, STEEL)
seq('Burpee Over the Bar', BM, [(t / 2, k) for t, k in half] + [(.5 + t / 2, k) for t, k in other], 8.6, BU, gear=floor_bar, **{**BK, 'camera': (.8, .26, 1)}); ours('burpee-over-the-bar', 'burpee')
# --- the neck, with a plate
def on_head(g, p, i): return g.at('neck', i) + g.M[i][g.J.index('head')][:, :3] @ (p * g.S)
def plate_at(p, n): return lambda g: g.move(0, .24, .24, RUBBER, lambda i: on_head(g, p, i), lambda i: on_head(g, p + unit(n) * .028, i))
def neck_up(g): g.flat_bench(1.06, .36); plate_at(V(0, .225, .118), V(0, .30, .95))(g)
ex('Lying Neck Curls (Weighted)', 'ne', [dict(nod=-24), dict(nod=32)], 3.0, REP, {**lying(0), 'hd': (.125, .235, .150), 'el': (1, -.4, .3)}, gear=neck_up, rig='palm', **LIE(0)); ours('lying-neck-curls-weighted', 'neck-curl')
def neck_down(g):
    c = g.pad(('pelvis', 'chest', 'thigh'), UP_, (.36, 1.30, .08), centre=g.at('neck') * V(0, 1, 1) - V(0, 0, .76)); g.feet(c, c[2] - .46, c[2] + .46, .6); plate_at(V(0, .20, -.098), V(0, .20, -.98))(g)
ex('Lying Neck Extension (Weighted)', 'ne tp.6 ub.3', [dict(nod=36), dict(nod=-26)], 3.0, REP, dict(hip=(0, .60, 0), lean=90, hf=0, kb=4, ha=3, ap=60, hd=(.125, .20, -.13), el=(1, .1, .6)), root='fix', leg='fk', af='c', rig='palm', gear=neck_down, camera=(1, .26, .6)); ours('lying-neck-extension-weighted', 'neck-extension')
# --- hands and feet on the floor
HF = dict(root='fix', arm='mix', palm=True, rig='palm-flat', camera=(1, .20, .45)); MATY = lambda g: g.mat(-1.30, .75); FY = dict(fw=.075, fo=2, kn=(.1, -.2, 1), fl=1, hw=(.19, 0, .30), el=(.6, 0, -.9), fz=-1.0, h=(0, -.5, 0), th=(0, .2, 1))
DOG = dict(hip=(0, .765, -.475), lean=136, fp=16, nod=6, kn=(.05, .1, 1), el=(.8, .2, -.4)); KNEEL_ = dict(hip=(0, .495, -.505), lean=93, fp=66, nod=-10, kn=(.05, -1, .35))
ex('Downward Dog', 'h ca.8 fd.7 la.6 ub.5 co.4', [KNEEL_, DOG], 5.4, (.06, .34, .70, .95), FY, gear=MATY, **HF); ours('downward-dog', 'cat-camel')
PLY = dict(hip=(0, .405, -.17), lean=78, fp=60, nod=-10, kn=(.05, -.3, 1)); LOY = dict(hip=(0, .225, -.13), lean=91, fp=64, nod=-14, kn=(.05, -.3, 1), el=(.4, .1, -1)); COB = dict(hip=(0, .175, -.085), lean=44, bend=-16, fp=72, nod=-16, kn=(.05, -.4, 1), el=(.4, 0, -1))
seq('Yoga Flow', 'co h.8 fd.7 lb.6 tr.6 g.5 la.5', [(0, DOG), (.16, DOG), (.29, PLY), (.36, PLY), (.46, LOY), (.58, COB), (.70, COB), (.82, {**PLY, 'hip': (0, .47, -.24), 'lean': 88})], 9.0, FY, gear=MATY, **HF); ours('yoga', 'cat-camel')
# --- on the feet
run('Walking', 1.16, WALKM, None, WB, **WALK); ours('walking', 'incline-treadmill-walk')
run('Sprints', .50, RUNM, L=.31, B=.50, duty=.27, lift=.46, heel=60, lean=17, arms=56, bounce=.024, low=.030, eb=92); ours('sprints', 'running-intervals')
def skip(p):
    s = p * 2 % 1; A, B_ = ('R', 'L') if p < .5 else ('L', 'R'); u = max(0., math.sin(math.pi * (s - .22) / .60)) if .22 < s < .82 else 0.; k = math.sin(math.pi * min(1, s / .92)) ** .8 if s < .92 else 0.
    a = .9 * k; return {f'fy{A}': .15 * u, f'fp{A}': 8 + 30 * min(1, u * 1.6), f'fz{A}': .02 - .06 * s, f'fy{B_}': .47 * k, f'fz{B_}': -.04 + .30 * k, f'fp{B_}': 10 + 14 * k, f'kn{B_}': (.08, .8, 1), 'drop': .030 - .115 * u, 'lean': 3, f'u{A}': (.2, -1, .15 + a), f'u{B_}': (.2, -1, .15 - a), 'eb': 88, 'twist': (4 if A == 'L' else -4) * k}
cycle('High Knee Skips', 'hf q.8 ca.9 g.7 co.4', skip, 1.15, N=20, base=GB, rig='palm'); ours('high-knee-skips', 'high-knees-running')
def touch(k):      # a step to the side, the other foot comes after it; the arms go up and come down
    x = .20; down = dict(uL=(.35, -1, .30), uR=(.35, -1, .30), eb=92); up = dict(uL=(.30, 1, .10), uR=(.30, 1, .10), eb=14)
    a = [dict(hip=(-x, 0, 0), fwL=.055 + .11, fwR=.055 - .11 + .03, fpR=26, drop=.030, **down), dict(hip=(-.06, 0, 0), fwL=.165, fwR=.11, fyR=.07, fpR=14, drop=.020, uL=(1, .0, .2), uR=(1, 0, .2), eb=40), dict(hip=(.07, 0, 0), fwL=.165, fwR=.165, drop=.045, **up), dict(hip=(.16, 0, 0), fwL=.02, fyL=.06, fpL=20, fwR=.165, drop=.022, uL=(1, .0, .2), uR=(1, 0, .2), eb=40)]
    return a + [mirror(q) for q in a]
ex('Aerobics Step Touch', 'ca q.8 ab.6 sd.7 g.5', touch(0), 2.4, None, dict(fo=8, kn=(.15, 0, 1), lean=3, el=(.2, -.2, -1), tw=90), flow=True, root='high', fast=True, stepping=True, rig='palm', camera=(.35, .16, 1)); ours('aerobics', 'jumping-jack')
# --- on the wall
def holds(g):
    n = g.n; S = g.S; z = max(max(g.grip(k, i)[2] for k in 'LR') for i in range(0, n, 4)) + .075; g.box([0, 1.45, z + .05], [1.7, 2.9, .10], 0xB9A78C, .01); r = np.random.RandomState(7); cs = (0xC2553F, 0x3F7D6E, 0xD7A33B, 0x46617F)
    for x in np.linspace(-.72, .72, 6):
        for y in np.linspace(.28, 2.72, 7):
            if min(abs(x - s * q) for s in (-1, 1) for q in (.17, .33)) < .10 and .3 < y < 2.3: continue
            w = r.uniform(.05, .09); g.box([x + r.uniform(-.05, .05), y + r.uniform(-.09, .09), z - .015], [w * 1.4, w, .06], cs[r.randint(4)], .02)
    for j, (s, k) in enumerate(SIDES_):
        g.move(1, .055, .060, cs[j], lambda i, k=k: V(g.grip(k, i)[0] - .055, g.grip(k, i)[1] - .012, z - .035), lambda i, k=k: V(g.grip(k, i)[0] + .055, g.grip(k, i)[1] - .012, z - .035))
        t = lambda i, k=k: g.sole(k, i, .02, .10); g.move(1, .05, .09, cs[j + 2], lambda i, t=t: V(t(i)[0] - .06, t(i)[1] - .012, z - .045), lambda i, t=t: V(t(i)[0] + .06, t(i)[1] - .012, z - .045))
var('versaclimber', 'climbing', 'Climbing', gear=holds, muscle='la fa.9 bi.7 q.8 co.7 g.6 ca.6', seconds=2.6, base=dict(fw=.115), camera=(1, .16, -.8)); E = ALL[-1]; E['spec']['keys'] = [{**k, 'hL': (.20, *k['hL'][1:]), 'hR': (.20, *k['hR'][1:])} for k in E['spec']['keys']]
# --- ice and snow
def part(m):
    """A mesh of ours as a file of the equipment, under the name of what is in it."""
    d = Path(__file__).resolve().parents[2] / 'data/equipment'; v = np.concatenate(m.v); name = 'rf-' + hashlib.sha256(np.round(v, 5).astype('<f4').tobytes() + repr(m.colors).encode()).hexdigest()[:12]
    if not (d / (name + '.json')).exists(): m.save(d, name)
    return name
def board_mesh(L, w, h, color, tip=.10, z0=0.):
    m = Mesh(); rounded_box(m, V(0, 0, z0), V(w, h, L), h / 2, color, 3)
    for s in ((1,) if tip > 0 else (1, -1)):
        for j in range(8): q = (j + 1) / 8; rounded_box(m, V(0, abs(tip) * .55 * q * q, z0 + s * (L / 2 + .022 * j + .006)), V(w * (1 - .55 * q ** 3), h, .034), h / 2, color, 3)
    return m
def skates(g):
    for k in 'LR':
        F = lambda i, k=k: g.M[i][g.J.index('foot' + k)][:, :3]; p = lambda i, k=k: g.sole(k, i, .0, .0); m = Mesh(); rounded_box(m, V(0, -.012, .0), V(.085, .024, .27), .010, DARK, 3); rounded_box(m, V(0, -.035, .0), V(.022, .030, .22), .008, FRAME, 3)
        g.carry(part(m), lambda i, F=F, p=p: (F(i), p(i))); [g.move(0, .056, .056, 0xC2553F, lambda i, z=z, F=F, p=p: p(i) + F(i) @ V(-.012, -.050, z), lambda i, z=z, F=F, p=p: p(i) + F(i) @ V(.012, -.050, z)) for z in (-.105, -.035, .035, .105)]
def glide_(s0=1):
    H = .078; a = dict(hip=(.20, 0, -.02), fwR=.105, fzR=.02, fyR=H, drop=.135 - H / 1.82, lean=44, fwL=.225, fzL=-.34, fyL=H + .035, fpL=24, foL=34, knL=(.25, -.1, 1), uL=(.15, -.55, .85), uR=(.35, -.7, -.75), eb=46, twist=9, pside=2)
    b = dict(hip=(.16, 0, -.02), fwR=.10, fzR=.0, fyR=H, drop=.115 - H / 1.82, lean=42, fwL=.04, fzL=-.22, fyL=H + .10, fpL=34, foL=8, knL=(.1, -.1, 1), uL=(.25, -.8, .3), uR=(.3, -.8, -.3), eb=50, twist=4)
    c = dict(hip=(.03, 0, -.02), fwR=.135, fzR=-.10, fyR=H, foR=22, fpR=4, drop=.12 - H / 1.82, lean=42, fwL=.06, fzL=.04, fyL=H + .012, fpL=2, uL=(.25, -.9, -.1), uR=(.25, -.9, .1), eb=50, twist=0); return [a, b, c] + [mirror(q) for q in (a, b, c)]
ex('Skating', 'g ab.9 q.9 ad.7 h.6 ca.5 lb.4', glide_(), 2.8, [0, .21, .37, .5, .71, .87], dict(fo=6, kn=(.12, 0, 1), el=(.4, 0, -1), tw=90, nod=-14), flow=True, root='high', fast=True, rig='palm', gear=skates, camera=(.55, .18, 1)); ours('skating', 'skater-bound')
SNOW = 0xE8EEF2
def skis(g):
    g.box([0, -.004 + .010, .15], [1.9, .012, 3.0], SNOW, .004)
    for (s, k), col in zip(SIDES_, (0x46617F, 0x46617F)):
        F = lambda i, k=k: g.M[i][g.J.index('foot' + k)][:, :3]; m = board_mesh(1.55, .085, .016, col, .10, .06); rounded_box(m, V(0, .020, -.01), V(.088, .026, .30), .010, DARK, 3); g.carry(part(m), lambda i, F=F, k=k: (F(i), g.sole(k, i, .036, .0)))
        tip = lambda i, k=k, s=s: g.grip(k, i) + V(s * .10, -.80 * g.S, -.52); g.rod(lambda i, k=k, t=tip: t(i) * V(1, 0, 1) + V(0, max(.03, t(i)[1]), 0), lambda i, k=k, t=tip: g.grip(k, i) + unit(g.grip(k, i) - t(i)) * .07, .008, 0xC2553F); g.rod(lambda i, k=k: g.grip(k, i), lambda i, k=k, t=tip: g.grip(k, i) + unit(g.grip(k, i) - t(i)) * .07, .016, RUBBER)
def carve(k):
    H = .052; x = .20; w = .062; a = dict(hip=(-.05, 0, -.03), fwR=w + x / 1.82, fwL=w - x / 1.82, foR=16, foL=-16, fzR=-.03, fzL=.05, pturn=8, twist=-9, pside=-9, side=9, drop=.125 - H / 1.82, lean=30, h=(.10, -.32, .36)); b = dict(hip=(0, 0, -.02), drop=.060 - H / 1.82, lean=22, h=(.12, -.28, .40)); return [a, b, mirror(a), mirror(b)]
ex('Skiing', 'q g.9 h.6 ad.6 ab.6 co.6 ca.4', carve(0), 3.0, [0, .25, .5, .75], dict(fw=.062, fo=0, fy=.052, kn=(.05, 0, 1), th=(-.2, 1, .4), el=(.7, -.5, -.8), nod=-8), flow=True, root='high', fast=True, stepping=True, arm='ik', rig='grip', gear=skis, camera=(.55, .20, 1)); ours('skiing', 'timed-side-hop-test')
def snowboard(g):
    g.box([.0, .006, 0], [3.0, .012, 1.9], SNOW, .004)
    m = board_mesh(1.18, .255, .018, 0x3F7D6E, -.10); [rounded_box(m, V(0, .022, z), V(.27, .024, .12), .010, DARK, 3) for z in (-.29 * g.S, .29 * g.S)]
    def way(i): a, b = g.sole('L', i, .034, .0), g.sole('R', i, .034, .0); z = unit(b - a); up = g.M[i][g.J.index('footL')][:, 1] + g.M[i][g.J.index('footR')][:, 1]; x = unit(np.cross(up, z)); return np.stack([x, np.cross(z, x), z], 1), (a + b) / 2
    g.carry(part(m), way)
HE = dict(hip=(0, 0, -.14), fp=-13, fy=.075, drop=.140 - .075 / 1.82, lean=20, uR=(1, -.12, .45), uL=(1, -.30, .30), twist=20, pside=4); MI = dict(hip=(0, 0, -.02), fp=0, fy=.052, drop=.075 - .052 / 1.82, lean=16, uR=(1, -.35, .25), uL=(1, -.35, .10), twist=24); TO = dict(hip=(0, 0, .10), fp=14, fy=.060, drop=.120 - .06 / 1.82, lean=4, uR=(1, -.18, .15), uL=(1, -.10, -.10), twist=28, pside=-4, kn=(.25, -.2, 1))
ex('Snowboarding', 'q g.9 ca.8 co.7 h.6 ab.5', [HE, MI, TO, MI], 3.4, [0, .25, .5, .75], dict(fw=.29 / 1.82, fo=12, kn=(.3, 0, 1), el=(0, -.6, -1), eb=28, tw=150, turn=0, look=48), flow=True, root='high', fast=True, rig='palm', gear=snowboard, camera=(.75, .20, 1)); ours('snowboarding', 'timed-side-hop-test')
# --- before and between: a warm-up that goes through the joints, and a circuit
def warm(p):
    q = p % 1; a = 2 * math.pi * (2 * q); k = lambda x: max(0., math.sin(2 * math.pi * x)) ** 1.2; L_K, R_K = k(q), k(q - .5); arm = lambda f: (.75, .95 * math.cos(a + f), .55 * math.sin(a + f) + .12)
    out = dict(drop=.012 + .010 * math.cos(2 * a), uL=arm(0), uR=arm(0), twist=5 * math.sin(2 * math.pi * q))
    for s, v in (('L', L_K), ('R', R_K)): out.update({f'fy{s}': .44 * v, f'fz{s}': .30 * v, f'fp{s}': 16 * v, f'kn{s}': (.10, .8 * v, 1)})
    return out
cycle('Warm Up', 'sd hf.8 q.7 rd.6 fd.7 g.5 co.4', warm, 4.4, N=24, base=dict(fw=.060, fo=6, el=(.0, -.3, -1), eb=8, tw=90, lean=1), rig='palm', camera=(.7, .16, 1)); ours('warm-up', 'jumping-jack')
HI = [(0, dict(fw=.045, hip=(0, .945, -.02), lean=2, h=(.05, -.60, .02), th=(0, .1, 1), fl=0, el=(.3, 0, -1)))]
seq('HIIT Mountain Climber Burpee', BM, [(0, STAND), (.09, sq()), (.16, AIR), (.23, PL), (.31, {**PL, 'fzL': -.36, 'fyL': .10, 'knL': (.1, -.2, 1)}), (.39, PL), (.47, {**PL, 'fzR': -.36, 'fyR': .10, 'knR': (.1, -.2, 1)}), (.55, PL), (.63, AIR), (.70, sq()), (.79, TAKE), (.86, UPJ), (.93, TAKE)], 5.4, BU, **BK); ours('hiit', 'burpee')
