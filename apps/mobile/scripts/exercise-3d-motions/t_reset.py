"""Exercises added by Reset Fitness: the tools, the abdominals and the chest.

Every id starts with `rf-`. var() makes a new exercise out of a finished one; ex_() one from nothing. Both say which exercise the new one resembles, and the
common mistakes come from there.
"""
from lib import *
import numpy as np
import mistakes
from sets.a_squat import UP_, SIDES_
from sets.e_glutes import SIDE, sidemat
from sets.i_raise import SW
from sets.g_push import pushup, plank, bars
from sets.m_core import floor, LEGF, FEET, SIDEARM, PALMS, OVER, matf, climber, L_
from sets.h_press import SPLIT
from gear import FRAME, STEEL, PAD, DARK, RUBBER, WOOD, BAND, STRAP, BLUE

# mistakes of the source that say nothing about our exercise
NOT = {'squat-row': ('lean',), 'downward-dog': ('half',), 'yoga': ('half',), 'behind-the-back-bicep-wrist-curl-barbell': ('lift',), 'kipping-pull-up': ('kick',), 'handstand-hold': ('tempo',), 'skiing': ('stiff',), 'skating': ('stiff',), 'snowboarding': ('stiff',)}
LIKE = {}      # our id -> the id whose mistakes fit
by_id = lambda i: next(e for e in ALL if e['id'] == i)
_of = mistakes.of
def of(e):
    if e['id'] not in LIKE: return _of(e)
    o = by_id(LIKE[e['id']]); return [m for m in _of({**e, 'id': o['id'], 'set': o['set']}) if m[0] not in NOT.get(e['id'][3:], ())]
if not getattr(mistakes, 'reset', False): mistakes.of, mistakes.reset = of, True

def var(src, id, name, keys=None, base={}, modes={}, muscle=None, drop=(), **kw):
    """A copy of `src` with other keys, and with these angles, modes and pieces of equipment. drop: angles that go."""
    o = by_id(src); s = o['spec']; b = {k: v for k, v in s['base'].items() if k not in drop}; t = kw.pop('times', s['times'])
    if isinstance(t, tuple) and len(t) == 4 and not isinstance(t[0], tuple): t = rep(t)
    ALL.append({**o, 'id': 'rf-' + id, 'name': name, **({'muscles': muscles(muscle)} if muscle else {}), 'spec': dict(base={**b, **base}, keys=[dict(k) for k in (keys or s['keys'])], times=t, flow=kw.pop('flow', s['flow']), modes={**s['modes'], **modes}), **kw})
    ALL[-1].pop('set', None); LIKE['rf-' + id] = src
def ours(id, like, name=None):
    """The exercise just written gets its id and its mistakes."""
    e = ALL[-1]; e['id'] = 'rf-' + id; e['name'] = name or e['name']; LIKE[e['id']] = like; return e

# --- abdominals, on the back
# The legs pedal in the air: one knee comes in to the opposite elbow while the other leg goes out, never lower than halfway.
NEAR_L, NEAR_R = dict(elL=(.35, .35, 1), elR=(1, -.1, .1)), dict(elR=(.35, .35, 1), elL=(1, -.1, .1))      # the elbow that goes to the knee comes to the front, the other one opens
RIDE = [dict(hfL=176, kbL=122, haL=-4, hfR=122, kbR=8, twist=-44, bend=48, **NEAR_R), dict(hfL=156, kbL=60, hfR=150, kbR=92, twist=-6, bend=40), dict(hfR=176, kbR=122, haR=-4, hfL=122, kbL=8, twist=44, bend=48, **NEAR_L), dict(hfR=156, kbR=60, hfL=150, kbL=92, twist=6, bend=40)]
floor('Bicycle Crunch Raised Legs', 'co ob.9 hf.6', RIDE, 2.4, None, {'lean': -84, 'bend': 40, 'nod': 12, 'ha': 1, 'ap': 22, **HEAD}, flow=True, **LEGF); ours('bicycle-crunch-raised-legs', 'bicycle-crunches')
floor('Ab Scissors', 'co hf.8', [dict(hfL=170, hfR=106), dict(hfL=106, hfR=170)], 2.6, REP, {'lean': -88.5, 'kb': 5, 'ha': 1, 'ap': 26, **PALMS}, rig='palm-flat', **LEGF); ours('ab-scissors', 'lying-straight-leg-raise')
floor('Flutter Kicks', 'co hf.9 h.3', [dict(hfL=118, hfR=101), dict(hfL=101, hfR=118)], .9, None, {'lean': -87, 'kb': 6, 'ha': 1, 'ap': 34, **PALMS}, rig='palm-flat', flow=True, **LEGF); ours('flutter-kicks', 'lying-straight-leg-raise')
TWO = dict(hf=138, kb=96, ap=42)
def cross(k): o = 'R' if k == 'L' else 'L'; return {'bend': 48, 'lean': -84, 'twist': -40 if k == 'L' else 40, 'nod': 12, f'hf{k}': 178, f'kb{k}': 118, f'ha{k}': -4, f'ap{k}': 14, **(NEAR_R if k == 'L' else NEAR_L)}
floor('Elbow to Knee', 'co ob.9 hf.4', alt(dict(bend=2, lean=-87), cross('L')), 4.6, ALT, {**TWO, 'ha': 2, **HEAD}, **LEGF); ours('elbow-to-knee', 'bicycle-crunches')
floor('Heel Taps', 'ob co.8', [dict(side=17), dict(side=-17)], 2.4, REP, {**FEET, 'lean': -86, 'bend': 22, 'nod': 12, 'u': (.16, -1, .42), 'el': (1, 0, -.2), 'eb': 6, 'tw': 90}); ours('heel-taps', 'crunches')
HR = lambda a: dict(lean=-88 + a, hf=108 + a)
floor('Hollow Rock', 'co hf.6', [HR(-13), HR(15)], 1.8, None, {'bend': 24, 'kb': 4, 'ha': 1, 'ap': 28, 'nod': 8, 'u': (.10, 1, .24), 'el': (1, 0, .2), 'eb': 8, 'tw': 90}, flow=True, **LEGF); ours('hollow-rock', 'hollow-body-hold')
JK_ = lambda k: {'lean': -52, 'bend': 30, 'nod': 6, 'hf': 95, f'hf{k}': 150, 'u': (.04, .05, 1), 'el': (1, -.3, 0), 'eb': 6, 'tw': 120}
floor('Jackknife Sit-Up', 'co hf.7 ob.3', alt(dict(hf=93, **OVER), JK_('L')), 5.0, ALT, dict(kb=5, ha=1, ap=26), **LEGF); ours('jackknife-sit-up', 'v-up')
floor('Lying Knee Raise', 'co hf.8', [dict(hf=97, kb=8, lean=-88.5), dict(hf=196, kb=126, lean=-96, bend=10, u=(.22, -1, -.05))], 3.2, REP, {'ha': 1, 'ap': 12, **PALMS}, rig='palm-flat', **LEGF); ours('lying-knee-raise', 'lying-straight-leg-raise')
floor('Toe Touch', 'co hf.3', [dict(bend=4, lean=-87, u=(.06, .10, 1)), dict(bend=42, lean=-80, nod=10, u=(.02, .30, 1))], 2.6, REP, {'hf': 176, 'kb': 5, 'ha': 1, 'ap': 4, 'el': (1, -.3, 0), 'eb': 6, 'tw': 110}, **LEGF); ours('toe-touch', 'crunches')
floor('Crunch (Weighted)', 'co ob.3', [dict(bend=0, lean=-87), dict(bend=40, lean=-86, nod=12)], 2.8, REP, {**FEET, 'h': (.0, -.15, .185), 'th': (0, 1, 0), 'el': (1, -.7, -.2)}, prop='plate-front', arm='ik'); ours('crunch-weighted', 'crunches')
# The hundred: legs at 45 degrees, chest up, the arms beat next to the hips.
floor('Pilates Hundred', 'co hf.6 ob.3', [dict(u=(.20, -1, .52)), dict(u=(.20, -1, .84))], .8, None, {'lean': -85, 'bend': 34, 'nod': 14, 'hf': 130, 'kb': 4, 'ha': 1, 'ap': 34, 'el': (1, 0, -.2), 'eb': 4, 'tw': 176}, flow=True, **LEGF); ours('pilates', 'hollow-body-hold')
# --- on the side: the ribs come to the hip
UPHAND = {'hdR': HEAD['hd'], 'elR': HEAD['el']}
ex('Oblique Crunch', 'ob co.6', [dict(side=-5, pside=90), dict(side=-34, pside=87, tilt=-8)], 2.8, REP,
   {**{k: v for k, v in SIDELIE.items() if k not in ('uR', 'elR', 'ebR', 'twR', 'sideR')}, 'floor': .019, 'hf': 48, 'kb': 78, 'ha': 0, 'uL': (-.70, .1, 1), 'elL': (.8, .2, 1), 'ebL': 55, 'twL': 90, **UPHAND}, **{**SIDE, 'on': ('pelvis', 'thigh', 'shin'), 'gear': sidemat}, leg='fk'); ours('oblique-crunch', 'roman-chair-45-degree-side-bend')
# --- the wheel, on the knees
def wheel(g):
    r = lambda i: g.mid(i); R = 2 * r(0)[1]; g.mat(-.65, .30); g.rod(lambda i: g.grip('L', i) - X * .05, lambda i: g.grip('R', i) + X * .05, .014, DARK); g.move(0, R, R, RUBBER, lambda i: r(i) - X * .03, lambda i: r(i) + X * .03); g.move(0, R * .62, R * .62, STEEL, lambda i: r(i) - X * .034, lambda i: r(i) + X * .034)
AW = lambda lean, hf, bend, z: dict(lean=lean, hf=hf, kb=90 - lean + hf, bend=bend, h=(.115, .10, z))
ex('Ab Wheel', 'co la.6 ob.5 tr.4 fd.4', [AW(76, 74, 14, .74), AW(79, 30, 8, 1.12), AW(77, 5, 4, 1.42)], 4.2, [(0, 0), (.04, 0), (.27, 1), (.50, 2), (.54, 2), (.74, 1), (.96, 0), (1, 0)], {'pin': (0, .062, 0), 'ha': 3, 'ap': 72, 'th': (-1, 0, 0), 'el': (1, -.3, -.3), 'nod': -4}, root='pin', at='knees', leg='fk', arm='ik', hand='w', soft=True, rig='grip', gear=wheel, camera=(1, .22, .45)); ours('ab-wheel', 'body-saw')
ALL[-1]['spec'].update(flow=True, times=[0, .26, .52, .77], keys=[*ALL[-1]['spec']['keys'], ALL[-1]['spec']['keys'][1]])
# --- on the hands
a, bk_, L = plank(0); HP = {'h': (.19, 0, 0), 'el': (.6, .1, -.8), 'kb': 3, 'ha': 2.5, 'nod': -8}
def spider(k): return {f'hf{k}': 72, f'ha{k}': 66, f'hr{k}': 2, f'kb{k}': 112, f'ap{k}': 40}
def clear(k): return {f'hf{k}': 34, f'ha{k}': 46, f'hr{k}': 8, f'kb{k}': 78, f'ap{k}': 30}
ex('Spiderman Plank', 'co ob.9 hf.6 fd.4', [dict(), clear('L'), spider('L'), clear('L'), dict(), clear('R'), spider('R'), clear('R')], 4.6, [0, .11, .24, .38, .5, .61, .74, .88], {**HP, 'h': (.19, 0, bk_), 'lean': 90 - a, 'ap': a - 24, 'pin': (0, L_ * np.sin(np.radians(a)) + .245, 0)}, flow=True, root='pin', at='shoulders', leg='fk', arm='flat', gear=matf(-1.7, .35), camera=(.85, .30, .75)); ours('spiderman', 'mountain-climber')
FL_ = dict(fl=1, hw=(.19, 0, .0)); TAP = dict(flL=0, hL=(-.355, -.12, .02), thL=(-.2, 0, 1), elL=(.9, -.7, .1), pin=(.035, 0, -bk_ - L))
ex('Shoulder Taps', 'co fd.8 sd.4 tr.4', alt(dict(pin=(0, 0, -bk_ - L)), TAP), 4.6, ALT, {**{k: v for k, v in HP.items() if k != 'h'}, 'ha': 7, 'lean': 90 - a, 'ap': a - 24, **FL_, 'h': (-.355, -.12, .02), 'th': (-.2, 0, 1)}, root='pin', at='tips', leg='fk', arm='mix', palm=True, rig='palm-flat', gear=matf(-1.7, .35), camera=(.8, .24, .85)); ours('shoulder-taps', 'hand-plank')
# up from the elbows to the hands, one arm at a time
am, bm, Lm = plank(0, 0, .39, share=.3); al, bl, Ll = plank(0, 0, .275, share=.3); Z_ = -L
hi_ = lambda k: {f'h{k}': (.19, 0, .02)}; lo_ = lambda k: {f'h{k}': (.17, 0, .235)}; B_ = lambda q: dict(lean=90 - q, ap=q - 24); lift_ = lambda k, z: {f'h{k}': (.19, .10, z)}
PP = [(0, {**B_(al), **lo_('L'), **lo_('R')}), (.07, {**B_(al), **lo_('L'), **lo_('R')}), (.14, {**B_(al + .8), **lift_('L', .13), **lo_('R'), 'side': 3}), (.21, {**B_(am - 1), **hi_('L'), **lo_('R'), 'side': 5}), (.30, {**B_(am + 1), **hi_('L'), **lift_('R', .12), 'side': 3}), (.38, {**B_(a - .5), **hi_('L'), **hi_('R')}), (.52, {**B_(a - .5), **hi_('L'), **hi_('R')}), (.61, {**B_(am + 1), **lift_('L', .12), **hi_('R'), 'side': -3}), (.70, {**B_(am - 1), **lo_('L'), **hi_('R'), 'side': -5}), (.79, {**B_(al + .8), **lo_('L'), **lift_('R', .13), 'side': -3}), (.88, {**B_(al), **lo_('L'), **lo_('R')})]
ex('Plank Pushup', 'ch.8 co tr.9 fd.7', [k for _, k in PP], 4.8, [t for t, _ in PP], {**HP, 'el': (.35, -.2, -1), 'pin': (0, 0, Z_)}, root='pin', at='tips', leg='fk', arm='flat', flow=True, gear=matf(-1.7, .45), camera=(1, .25, .45)); ours('plank-pushup', 'hand-plank')
# --- sitting with the hands behind
RP = dict(h=(.21, 0, -.45), el=(.4, .2, -1), hy=180, fw=.05)
ex('Reverse Plank', 'co.8 g h.7 tr.5 fd.4', [dict(hip=(0, .125, -.02), lean=-34, hf=93, bend=4), dict(hip=(0, .385, .03), lean=-67, hf=71.5, nod=2)], 4.4, (.05, .32, .66, .94), {'kb': 4, 'ha': 2, 'ap': 14, 'nod': 8, **RP}, root='fix', leg='fk', lf='w', arm='flat', gear=matf(-.8, 1.1), camera=(1, .22, .45)); ours('reverse-plank', 'glute-bridge')
# --- standing
var('dumbbell-side-bend', 'side-bend', 'Side Bend', [dict(side=0, pside=0, uL=(.12, -1, .02)), dict(side=26, pside=3, uL=(.02, -1, .04))], prop=None, held=None, rig='palm')
# --- bars
def bare_bars(g): bars(g)
var('weighted-parallel-bar-straight-leg-raise', 'leg-raise-parallel-bars', 'Leg Raise Parallel Bars', gear=bare_bars)
