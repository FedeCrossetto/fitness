"""Exercises added by Reset Fitness: what was still missing from the Hevy list, and two TalktoFit movements that turned to the wrong side."""
from sets.t_reset import *
from sets.t_reset import NEAR_L, NEAR_R
from sets.t_reset_b import FL
from sets.a_squat import smith
from sets.b_lunge import walking, M, BACK
from sets.d_hinge import thrust, bridge, GM, HB, LAPD, ID, flat_db, on_hips, rdl, HM
from sets.e_glutes import STANDR, FK1
from sets.f_bench import bar_press, db_press, CH
from sets.g_push import gripped
from sets.i_raise import steer, SW as SW_
from sets.j_arms import BI
from sets.k_rows import SEAL, high_bench
from sets.l_pulls import pullup, NEUT, PM, mpd, LAT
from sets.n_power import seq, STAND, sq, AIR, PL, LOWP, TAKE, UPJ, LAND, BU, BK, BM
from sets.q_mobility import SITF, SLOW
from sets.r_cardio import cycle, both, sin, cos
from sets.i_raise import R1, one_arm
# --- corrected: the elbow goes to the opposite knee, and the trunk turns over the front leg
bk = [dict(lean=-84, bend=46, twist=-42, hfL=174, kbL=120, haL=-3, hfR=108, kbR=10, **NEAR_R), dict(lean=-84, bend=46, twist=42, hfR=174, kbR=120, haR=-3, hfL=108, kbL=10, **NEAR_L)]
var('bicycle-crunches', 'bicycle-crunches', 'Bicycle Crunches', bk)
walking('Walking Lunge with Twist (over the front leg)', M + ' ob.6 co.5', dict(h=(-.13, -.16, .34), th=(.2, 1, 0), el=(.8, -1, 0)), twist=-38, prop='medball', arm='ik', af='c'); ours('walking-lunge-with-twist', 'walking-lunge-with-twist', 'Walking Lunge with Twist')
# --- hips
thrust('Hip Thrust (Dumbbell)', GM, LAPD, gear=flat_db, **ID); ours('hip-thrust-dumbbell', 'kettlebell-hip-thrust')
thrust('Hip Thrust (Smith Machine)', GM, HB, prop='bar-heavy', arm='bar', barf='hips', gear=lambda g: (on_hips(g), smith(g))); ours('hip-thrust-smith-machine', 'barbell-hip-thrust')
bridge('Partial Glute Bridge (Barbell)', GM, HB, lo=13, t=28, sec=2.2, prop='bar-heavy', arm='bar', barf='hips', gear=on_hips); ours('partial-glute-bridge-barbell', 'barbell-glute-bridge')
rdl('Romanian Deadlift (Smith Machine)', HM, gear=smith); ours('romanian-deadlift-smith-machine', 'barbell-romanian-deadlift')
ex('Hip Adduction (Cable)', 'ad g.3', [dict(haL=30, side=4, pside=3, hfL=6), dict(haL=-14, side=0, pside=0, hfL=20)], 3.0, None, {**STANDR, **HIPS, 'apL': -6}, gear=lambda g: g.cable(g.side_tower(-1.15, .16), g.cuff('L')), camera=(-.3, .2, 1), **FK1); ours('hip-adduction-cable', 'cable-hip-abduction')
def rear_kick(g):
    r = g.roller(.80, -.085, 'L'); x = -.31; ax = V(x, *g.at('hipL')[1:]) if 'hipL' in g.W[0] else V(x, *g.at('hips')[1:]); g.lever(ax, r, x); y, z = g.mid(0)[1:]
    g.beam([x - .05, 0, ax[2]], [x - .05, ax[1] + .06, ax[2]], .07); g.tube([x - .06, *ax[1:]], [x + .03, *ax[1:]], .035, DARK); g.box([x - .05, .03, ax[2] + .15], [.07, .06, 1.05]); g.box([-.02, .03, z + .06], [.72, .06, .08]); g.beam([0, .03, z + .06], [0, y, z + .06], .06); g.tube([-.24, y, z], [.24, y, z], .015); g.beam([0, y - .01, z + .06], [0, y - .01, z], .04); g.box([.135, .03, .05], [.20, .06 * g.S, .46], DARK)
ex('Rear Kick (Machine)', 'g h.7', [dict(hfL=26, kbL=16, lean=10), dict(hfL=-30, kbL=10, lean=18, bend=-4)], 3.0, REP, {**STANDR, 'fyR': .06, 'drop': .012 - .06 / 1.82, 'h': (.17, 1.12, .50), 'th': (-1, 0, 0), 'el': (.7, -1, 0), 'apL': 0}, arm='ik', hand='w', rig='grip', gear=rear_kick, camera=(-1, .2, .45), **FK1); ours('rear-kick-machine', 'cable-kickback')
def sandbag(g):
    c = lambda i, x: g.bars[i] + g.M[i][1][:, :3] @ V(0, .055, -.085) + X * x; C = 0x6B5B45
    g.move(0, .19, .19, C, lambda i: c(i, -.40), lambda i: c(i, .40)); [g.move(0, .20, .20, DARK, lambda i, x=x: c(i, x - .012), lambda i, x=x: c(i, x + .012)) for x in (-.30, .30)]; [g.move(2, .19, .19, C, lambda i, x=x: c(i, x - .07), lambda i, x=x: c(i, x + .07)) for x in (-.40, .40)]
walking('Walking Lunge (Sandbag)', M + ' co.3', back_bar(gw=.23), arm='bar', barf='back', rig='grip', gear=sandbag); ours('walking-lunge-sandbag', 'barbell-walking-lunge')
# --- burpee with a jump ahead, and three steps back to the start
D = 1.15
def at_z(k, z):
    b = {**BU, **k}; c = k.get('hip', (0, 0, 0)); q = {n: v for n, v in k.items()}; w = b['hw']
    return {**q, 'hip': (c[0], c[1], c[2] + z), 'fz': k.get('fz', 0) + z, 'hw': (w[0], w[1], w[2] + z)}
A_, B_ = -D / 2, D / 2
def back_step(j, mid):
    q = [B_ - D * n / 3 for n in range(4)]; k, o = ('L', 'R') if j % 2 else ('R', 'L'); a, b = q[j], q[j + 1]; prev = q[max(0, j - 1)]
    z = {f'fz{o}': a} ; m = (prev + b) / 2
    return {**STAND, 'h': (.10, -.56, .08), f'fz{k}': m if mid else b, f'fy{k}': .07 if mid else 0, f'fp{k}': 20 if mid else 0, f'fz{o}': a, f'fy{o}': 0, f'fp{o}': 0, 'hip': (0, .945, (a if mid else (a + b) / 2) - .015)}
two = lambda k: {**{n: v for n, v in k.items() if n not in ('fz', 'fy', 'fp')}, **{n + s: k.get(n, 0) for n in ('fz', 'fy', 'fp') for s in 'LR'}}
S = [(0, at_z(STAND, A_)), (.09, at_z(sq(), A_)), (.15, at_z(AIR, A_)), (.205, at_z(PL, A_)), (.275, at_z(LOWP, A_)), (.35, at_z(PL, A_)), (.395, at_z(AIR, A_)), (.44, at_z(sq(), A_)), (.505, at_z(TAKE, A_)), (.56, at_z({**TAKE, 'h': (.16, -.50, -.20), 'lean': 36}, A_)),
     (.60, at_z({**UPJ, 'hip': (0, 1.02, .16), 'fy': .02, 'fp': 32, 'lean': 20, 'h': (.10, .05, .45)}, A_)), (.645, at_z({**UPJ, 'hip': (0, 1.13, 0), 'fy': .24, 'fp': 24, 'lean': 10, 'h': (.10, .20, .45)}, 0)), (.69, at_z({**LAND, 'hip': (0, .86, -.20), 'th': (-1, .1, 0), 'lean': 26, 'fp': -6}, B_)), (.73, at_z({**LAND, 'th': (-1, .1, 0)}, B_)), (.785, at_z({**STAND, 'h': (.10, -.56, .08)}, B_))]
Q_ = .665; W_ = (1 - Q_) / 6; S = [(t / .785 * Q_, two(k)) for t, k in S] + [(Q_ + W_ * (2 * j + 1), back_step(j, True)) for j in range(3)] + [(Q_ + W_ * (2 * j + 2), back_step(j, False)) for j in range(2)]
seq('Burpee Broad Jumps', BM + ' h.5', S, 7.4, {k: v for k, v in BU.items()}, **{**BK, 'camera': (1, .20, .35)}); ours('burpee-broad-jumps', 'burpee')
# --- back
ex('Seal Row (Dumbbell)', 'ub la.8 rd.7 tp.5 bi.5', [dict(h=(.02, .0, .60), el=(1, -.3, -.2)), dict(h=(.05, -.26, .12), el=(.35, -.5, -1))], 3.2, REP, {**SEAL, 'th': (0, 1, 0)}, prop='dumbbell', held='LR', arm='ik', af='c', root='fix', leg='fk', gear=high_bench, camera=(1, .22, .5)); ours('seal-row-dumbbell', 'seal-row')
def hung_rings(top, wide=.80, out=0.):
    """Two rings through the fists, on straps from a beam at `top`."""
    def g_(g):
        for s, k in SIDES_:
            u = g.across(k, 0) * V(1, 0, 1); u = unit(u); v = unit(V(s * out, 1, 0)); c = g.grip(k, 0) + v * .10; q = [c + .10 * (v * np.sin(t) + u * np.cos(t)) for t in np.linspace(0, 2 * np.pi, 17)]; [g.tube(p, r, .0145, WOOD) for p, r in zip(q, q[1:])]; g.beam(c + v * .10, V(c[0] + s * out * .16, top, c[2]), .028, .006, STRAP)
        z = g.grip('L', 0)[2]; g.beam([-wide, top + .03, z], [wide, top + .03, z], .07); [(g.beam([s * wide, 0, z], [s * wide, top + .06, z], .07), g.box([s * wide, .025, z], [.08, .05, 1.0])) for s in (-1, 1)]
    return g_
pullup('Ring Pull Up', 'la bi.8 ub.8 fa.7 co.3', **{**NEUT, 'gear': hung_rings(2.80)}, base=dict(kb=72, ap=40)); ours('ring-pull-up', 'neutral-grip-pull-up')
mpd('Vertical Traction (Machine)', 'la ub.8 bi.6 rd.4', (.13, .57, .10), (.18, -.01, .13), (-1, 0, 0), (1, -.7, -.1), axle=(.42, .70), x=.46); ours('vertical-traction-machine', 'machine-pulldown')
# --- chest
bar_press('Feet Up Bench Press (Barbell)', CH + ' co.4', floor=dict(hf=180, kb=96, ha=4, ap=10), leg='fk', lf='w'); ours('feet-up-bench-press-barbell', 'barbell-bench-press')
gripped('Ring Push Up', 'ch tr.8 fd.8 co.6', .16, .20, (-.1, 0, 1), (.15, .1, -1), prop=None, held=None, gear=hung_rings(2.05, out=.8)); ours('ring-push-up', 'push-up')
# --- shoulders
PA = [dict(h=(.025, -.52, .30), th=(0, .85, .6)), dict(h=(.025, .04, .60), th=(0, 1, -.1)), dict(h=(.025, .56, .10), th=(0, .2, -1)), dict(h=(.025, .04, .60), th=(0, 1, -.1))]
ex('Overhead Plate Raise', 'fd sd.7 tp.6 tr.3 co.3', PA, 4.4, [0, .27, .50, .74], {**SW, 'el': (1, -.5, -.3)}, rig='grip', arm='ik', gear=steer, flow=True, camera=(.9, .22, 1)); ours('overhead-plate-raise', 'plate-front-raise')
def two_low(g):
    for s, k in SIDES_: p = g.tower(1.05, .18, x=s * .30, wide=.22, back=1); g.cable(p, g.d_handle(k, p))
ex('Standing Y Raise (Cable)', 'tp sd.8 rd.7 ub.6', [dict(u=(.02, -.80, .62), el=(1, 0, -.1), eb=10, tw=80), dict(u=(.42, .92, .16), el=(1, .3, -.3), eb=8, tw=88)], 3.4, REP, {**SW, 'lean': 4}, rig='grip', gear=two_low, camera=(-.9, .22, -.7)); ours('standing-y-raise-cable', 'dumbbell-lateral-raise')
# the bell goes round the hips: the hands meet in front and behind, one carries it on each side
F0, S0_, K0 = dict(h=(.045, -.02, .245), th=(-1, 0, 0), el=(1, -.2, -.3)), dict(h=(.32, .0, .02), th=(0, 0, 1), el=(.6, 0, -1)), dict(h=(.045, .0, -.235), th=(-1, 0, .1), el=(1, .3, -.6))
F0, K0 = {**F0, 'h': (.045, -.01, .285)}, {**K0, 'h': (.045, .01, -.27)}; DF = dict(h=(.26, -.01, .235), th=(-.7, 0, .7), el=(.9, -.1, -.7)); DB_ = dict(h=(.265, .0, -.19), th=(-.6, 0, .8), el=(.8, .1, -.9))
def passed(g):
    N = g.n - 1
    def at(i):
        t = i / N; a = min(max((t - .0) / .06 + .5, 0), 1); w = a if t < .25 else 1 - min(max((t - .5) / .06 + .5, 0), 1) if t < .75 else min(max((t - 1.) / .06 + .5, 0), 1); w = w * w * (3 - 2 * w); return g.grip('R', i) * w + g.grip('L', i) * (1 - w), w
    def d(i): p, w = at(i); r = p - g.at('hips', i); u = unit(np.cross(Y, r * V(1, 0, 1))); return p, u
    g.move(2, .185, .185, 0x3A3F45, lambda i: d(i)[0] - V(0, .235, 0), lambda i: d(i)[0] - V(0, .055, 0)); g.move(0, .028, .028, 0x3A3F45, lambda i: d(i)[0] - d(i)[1] * .055, lambda i: d(i)[0] + d(i)[1] * .055)
    for s in (-1, 1): g.move(0, .024, .024, 0x3A3F45, lambda i, s=s: d(i)[0] + d(i)[1] * s * .055, lambda i, s=s: d(i)[0] + d(i)[1] * s * .045 - V(0, .085, 0))
ex('Kettlebell Around the World', 'co ob.8 fd.5 fa.6 g.4', [{**F0, 'hip': (0, 0, -.03)}, {**DF, 'hip': (-.02, 0, -.02)}, {**S0_, 'hip': (-.03, 0, 0)}, {**DB_, 'hip': (-.02, 0, .02)}, {**K0, 'hip': (0, 0, .03)}, {**DB_, 'hip': (.02, 0, .02)}, {**S0_, 'hip': (.03, 0, 0)}, {**DF, 'hip': (.02, 0, -.02)}], 2.8, [j / 8 for j in range(8)], {**SW, 'fw': .105, 'drop': .012}, arm='ik', hand='hip', root='high', rig='grip', gear=passed, flow=True, camera=(.9, .22, 1)); ours('kettlebell-around-the-world', 'kettlebell-halo')
# --- arms
var('kettlebell-goblet-curl', 'waiter-curl-dumbbell', 'Waiter Curl (Dumbbell)', prop='goblet-dumbbell', base=dict(el=(.7, -1, -.4)))
db_press('Wide-Elbow Triceps Press (Dumbbell)', 'tr ch.4 fd.3', keys=[dict(h=(.0, .0, .635), th=(-1, 0, 0), el=(1, -.2, -.1)), dict(h=(-.070, -.05, .295), th=(-.25, 0, -1), el=(1, -.1, .25))]); ours('wide-elbow-triceps-press-dumbbell', 'dumbbell-skullcrusher')
ex('Behind the Back Curl (Cable)', BI, [R1(dict(u=(.10, -1, -.62), el=(.05, 0, -1), eb=8, tw=4)), R1(dict(u=(.10, -1, -.40), el=(-.05, 0, -1), eb=122, tw=4))], 3.4, REP, {**one_arm, 'lean': 4}, rig='grip', gear=lambda g: (lambda p: g.cable(p, g.d_handle('L', p)))(g.tower(-1.15, .18, x=-.24)), camera=(-1, .22, .5)); ours('behind-the-back-curl-cable', 'cable-bar-curl')
# --- sitting low, the pedals ahead
def recumbent():
    BB = V(0, .40, .60); CR = .16; HP = (.50, -.24)
    def f(p):
        ft = lambda q: dict(fz=float(BB[2] - .02 + CR * sin(q)), fy=float(BB[1] - .10 + CR * cos(q)), fp=-52 + 10 * sin(q)); return {**both(ft(p), ft(p + .5)), 'hip': (0, HP[0], HP[1])}
    def g_(g):
        S = g.S; bb = BB * V(0, S, S); c = g.pad(('pelvis', 'thigh'), UP_, (.38, .34, .08), centre=g.at('hips') * V(0, 1, 1) + V(0, 0, .02)); n = unit(g.M[0][1][:, :3] @ Z * V(0, 1, 1)); b = g.pad(('chest',), n, (.36, .52, .07), centre=g.at('waist') + g.M[0][1][:, :3] @ Y * .16)
        g.box([0, .03, -.62], [.56, .06, .08]); g.box([0, .03, 1.02 * S], [.56, .06, .08]); g.beam([0, .08, -.62], [0, .08, 1.02 * S], .09); g.beam([0, .08, c[2]], [0, c[1] - .05, c[2]], .08); g.beam([0, c[1] - .07, c[2]], [0, c[1] - .07, b[2] - .10], .05); g.beam([0, c[1] - .07, b[2] - .10], b - n * .06, .05)
        g.beam([0, .08, bb[2] + .10], bb + V(0, 0, .04), .09); g.fix(0, .50, .50, DARK, bb + V(-.03, -.04, .16), bb + V(.03, -.04, .16)); g.fix(0, .24, .24, FRAME, bb - V(.036, 0, 0), bb + V(.036, 0, 0)); g.beam(bb + V(0, 0, .16), [0, 1.10 * S, bb[2] + .02], .06); g.box([0, 1.14 * S, bb[2] - .0], [.32, .22, .05], DARK, .02); g.box([0, 1.145 * S, bb[2] - .028], [.22, .13, .012], 0x6FA8C9, .004)
        for s, k, q in ((-1, 'L', 0.), (1, 'R', .5)):
            h = g.grip(k, 0); g.handle(k); g.tube([h[0], h[1], h[2] + .08], [h[0], h[1], h[2] - .08], .016, RUBBER); g.beam([h[0], h[1] - .015, h[2] - .05], [s * .17, c[1] - .07, c[2] - .02], .03)
            pd = lambda i, k=k: g.sole(k, i, .018, .045); ce = lambda i, s=s: bb + V(s * .055, 0, 0); g.move(1, .030, .018, STEEL, ce, lambda i, s=s, p=pd: V(s * .055, *p(i)[1:])); g.rod(lambda i, s=s, p=pd: V(s * .055, *p(i)[1:]), pd, .009, STEEL); w = lambda i, z, k=k: g.sole(k, i, .012, .045 + z); g.move(1, .10, .020, DARK, lambda i, w=w: w(i, -.045), lambda i, w=w: w(i, .045))
    cycle('Recumbent Bike', 'q g.8 h.7 ca.6', f, 1.0, base=dict(fw=.068, fo=3, kn=(.08, 1, .3), lean=-24, nod=10, h=(.27, .52, -.12), th=(0, .1, 1), el=(.6, -.2, -1)), root='fix', arm='ik', hand='w', soft=True, rig='grip', gear=g_, camera=(1, .16, .35))
recumbent(); ours('recumbent-bike', 'upright-stationary-bike')
# --- one leg straight, the other sole at the thigh: reach for the foot, both sides
def reach(k): o = 'R' if k == 'L' else 'L'; return {f'ft{k}': (.05, .0, .83), f'kn{k}': (.05, 1, 0), f'ap{k}': 0, f'ft{o}': (-.03, -.005, .34), f'kn{o}': (1, .25, .2), f'ap{o}': 24, 'hip': (0, .110, 0)}
def on_leg(k, y, z): s = -1 if k == 'L' else 1; return dict(hL=(.085 - s * .10, y, z), hR=(.085 + s * .10, y, z))
UPR = lambda k: {**reach(k), 'lean': 4, 'bend': 6, **on_leg(k, .25, .36), 'nod': 4}; OUTR = lambda k: {**reach(k), 'lean': 44, 'bend': 26, **on_leg(k, .19, .66), 'nod': 4}
ch = {**reach('L'), **{n: tuple((np.array(reach('L')[n]) + np.array(reach('R')[n])) / 2) for n in ('ftL', 'ftR')}, 'knL': (.6, .8, .1), 'knR': (.6, .8, .1), 'lean': 2, 'bend': 4, 'hL': (.24, .30, .26), 'hR': (.24, .30, .26)}
ex('Stretching', 'h lb.5 ca.5 ad.4', [ch, UPR('L'), OUTR('L'), OUTR('L'), UPR('L'), ch, UPR('R'), OUTR('R'), OUTR('R'), UPR('R')], 9.0, [0, .06, .17, .34, .44, .5, .56, .67, .84, .94], dict(th=(0, 1, .25), el=(.8, -.8, -.3)), flow=True, root='fix', leg='follow', arm='ik', hand='w', rig='palm', gear=matf(-.55, 1.15), camera=(.9, .26, .8)); ours('stretching', 'suspension-hamstring-stretch')
NOT.update({'stretching': ('neck',), 'ring-pull-up': ('neck',), 'overhead-plate-raise': ('high',), 'standing-y-raise-cable': ('high',), 'wide-elbow-triceps-press-dumbbell': ('flare',)})
