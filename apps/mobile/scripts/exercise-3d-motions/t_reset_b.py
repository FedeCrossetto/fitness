"""Exercises added by Reset Fitness: back, shoulders and arms."""
from sets.t_reset import *
from sets.j_arms import curl, c, U, BI, HM, two_, HI, FT, straight, CAM, push, wrist, over
from sets.l_pulls import pullup, CHIN, PM, LOW, UPP, weight, assisted, H, LEGSP
from sets.k_rows import OV, UN, ptower, SR
from sets.i_raise import R1, one_arm, front, shrug, low_front, band_between, PRONEI, PIK, Y_, DOWN, steer, landmine
from sets.g_push import gripped
from sets.h_press import under
# --- arms
a, b = c(*U, (0, 0, -1), (0, 0, -1), tw=(2, 2)); m = dict(u=(.03, -1, .08), el=(0, 0, -1), eb=74, tw=2)
curl('21s Bicep Curl', keys=[a, m, a, m, b, m, b, a, b], sec=9.9, times=[0, .10, .20, .30, .42, .52, .62, .76, .88], flow=True); ours('21s-bicep-curl', 'barbell-curl')
curl('Hammer Curl (Band)', HM, c(tw=(88, 88)), prop=None, gear=under); ours('hammer-curl-band', 'band-curl')
curl('Reverse Curl (Dumbbell)', 'fa bi.7', c(tw=(176, 176), eb=(9, 122)), **two_); ours('reverse-curl-dumbbell', 'reverse-grip-barbell-curl')
curl('Spider Curl (Dumbbell)', keys=c((.06, -1, .06), (.04, -1, .16), tw=(10, 4), eb=(8, 124)), base=PRONEI, **two_, **{**PIK, 'af': 'w'}); ours('spider-curl-dumbbell', 'spider-curl')
curl('Single Arm Curl (Cable)', keys=[R1(k) for k in c(tw=(20, 4))], base=one_arm, prop=None, gear=lambda g: (lambda p: g.cable(p, g.d_handle('L', p)))(g.tower(.78, .18, x=-.2, back=1)), camera=(-1, .24, .6)); ours('single-arm-curl-cable', 'cable-bar-curl')
curl('Overhead Curl (Cable)', 'bi fa.4', [dict(u=(1, .08, .06), el=(0, -1, -.1), eb=14, tw=2), dict(u=(1, .10, .06), el=(0, -1, -.1), eb=124, tw=2)], prop=None, gear=lambda g: [(lambda p, k: g.cable(p, g.d_handle(k, p)))(g.side_tower(s * 1.30, 1.95, .02), k) for s, k in SIDES_], camera=(.2, .16, 1)); ours('overhead-curl-cable', 'cable-bar-curl')
ex('Plate Curl', 'bi fa.8', [dict(h=(.025, -.47, .33), th=(0, .75, .7)), dict(h=(.025, -.36, .42), th=(0, 1, .3)), dict(h=(.025, -.07, .33), th=(0, .8, -.7)), dict(h=(.025, -.36, .42), th=(0, 1, .3))], 3.4, [0, .26, .5, .76], {**SW, 'el': (.35, -1, -.5)}, rig='grip', arm='ik', gear=steer, flow=True, camera=(.9, .22, 1)); ours('plate-curl', 'kettlebell-goblet-curl')
var('ez-bar-preacher-curl', 'preacher-curl-barbell', 'Preacher Curl (Barbell)', base=dict(tw=2), prop='bar-light')
var('dumbbell-concentration-curl', 'reverse-grip-concentration-curl', 'Reverse Grip Concentration Curl', [dict(uL=(-.10, -1, .10), elL=(.30, 0, -1), ebL=10, twL=170), dict(uL=(-.10, -1, .16), elL=(.42, 0, -1), ebL=116, twL=172)], muscle='fa bi.7')
wrist('Seated Wrist Extension (Barbell)', 'fa', 176, 'bar-empty', None, keys=[dict(wr=42), dict(wr=-40)]); ours('seated-wrist-extension-barbell', 'dumbbell-wrist-extension')
ex('Behind the Back Wrist Curl (Barbell)', 'fa', [dict(wr=-22), dict(wr=48)], 2.6, REP, {**SW, 'lean': 5, 'u': (.12, -1, -.20), 'el': (.4, 0, -1), 'eb': 7, 'tw': 178}, prop='bar-empty', rig='grip', camera=(1, .18, -.6)); ours('behind-the-back-bicep-wrist-curl-barbell', 'barbell-wrist-curl')
push('Single Arm Triceps Pushdown (Cable)', None, lambda g: (lambda p: g.cable(p, g.d_handle('L', p)))(g.tower(.56, 1.98, x=-.2, back=1)), keys=[dict(ebL=102), dict(ebL=8)], base={**HIPS, 'uL': (.04, -1, .10), 'elL': (0, 0, -1), 'twL': 176, 'tw': 40}); ours('single-arm-triceps-pushdown-cable', 'cable-single-arm-rope-pushdown')
over('Triceps Extension (Barbell)', None, 172, base={**SW, 'lean': 0, 'u': (.0, 1, .10), 'nod': 0}, keys=[dict(eb=116), dict(eb=8)], prop='bar-light'); ours('triceps-extension-barbell', 'single-arm-tricep-extension')
# --- shoulders
front('Front Raise (Band)', prop=None, gear=under); ours('front-raise-band', 'dumbbell-front-raise')
ex('Band Pull Aparts', 'rd ub.9 tp.5', [dict(u=(.10, -.03, 1), el=(1, -.5, 0), eb=8, tw=176), dict(u=(1, -.02, .0), el=(0, -.4, -1), eb=7, tw=176)], 3.0, REP, SW, rig='grip', gear=lambda g: (g.wrap(lambda i: g.grip('L', i), lambda i: g.grip('R', i), V(0, 0, 1), .026), [g.handle(k, .045, BAND) for k in 'LR']), camera=(.7, .24, 1)); ours('band-pullaparts', 'cable-crossover-rear-delt-fly')
ex('Chest Supported Y Raise (Dumbbell)', 'tp rd.8 ub.7 fd.4', [DOWN, Y_], 3.2, REP, PRONEI, prop='dumbbell-small', held='LR', **PIK); ours('chest-supported-y-raise-dumbbell', 'prone-y-t-raises')
shrug('Shrug (Cable)', dict(u=(-.02, -1, .10), el=(1, 0, -.4), eb=6, tw=176), gear=low_front(straight)); ours('shrug-cable', 'barbell-shrug')
ex('Cable Standing Single Arm Reverse Fly', 'rd ub.6 tp.4', [dict(uL=(-.95, -.04, 1), elL=(1, -.5, .3), ebL=26, twL=60), dict(uL=(1, -.04, -.12), elL=(0, -.5, -1), ebL=16, twL=70)], 3.4, REP,
   {**SW, 'uR': HIPS['u'], 'elR': HIPS['el'], 'ebR': 92, 'twR': 120}, rig='grip', gear=lambda g: (lambda p: g.cable(p, g.d_handle('L', p)))(g.side_tower(.95, 1.38, .30)), camera=(-.55, .24, -1)); ours('reverse-fly-single-arm-cable', 'cable-crossover-rear-delt-fly')
# --- pull-ups and levers
pullup('Chin Up (Assisted)', 'la bi.9 ub.7 fa.5 ch.2', **CHIN, gear=assisted, base=dict(hf=0, kb=88, ha=1, ap=50)); ours('chin-up-assisted', 'machine-assisted-pull-up')
pullup('Chin Up (Weighted)', 'la bi.9 ub.7 fa.5 ch.2', **CHIN, gear=weight); ours('chin-up-weighted', 'weighted-pull-ups')
pullup('Negative Pull Up', sec=6.4, times=(.02, .17, .24, .95)); ours('negative-pull-up', 'pull-ups')
KP = dict(pin=(0, H, 0), gw=.165, th=OV, el=(1, -.7, -.1), ha=2, ap=30)
ex('Kipping Pull Up', PM + ' co.6 hf.4', [dict(bar=(.735, -.13), lean=13, hf=-16, kb=44, bend=-8), dict(bar=(.74, .11), lean=-14, hf=26, kb=8, bend=10), dict(bar=(.42, .22), lean=-24, hf=42, kb=40, bend=6), {**UPP, 'lean': -8, 'hf': 8, 'kb': 40}, dict(bar=(.40, .20), lean=-12, hf=16, kb=24)], 2.3, [0, .26, .44, .60, .80], KP, arm='bar', barf='sh', root='pin', at='hands', leg='fk', rig='grip', gear=lambda g: __import__('sets.l_pulls').l_pulls.rack(g), flow=True, camera=(1, .10, .8)); ours('kipping-pull-up', 'pull-ups')
pullup('Sternum Pull Up (Gironda)', 'la ub.9 bi.7 rd.5 fa.5', gw=.105, th=UN, el=(.3, -1, .3), low=dict(lean=-8), top=dict(bar=(.03, .37), lean=-52, bend=-10, hf=12, nod=-20), sec=3.8); ours('sternum-pull-up-gironda', 'chin-ups')
FL = 'la co.9 ub.6 rd.5 tr.3 lb.3'; LV = {**KP, 'hf': 0, 'kb': 3, 'el': (1, -.3, 0)}; LK = dict(arm='bar', barf='sh', root='pin', at='hands', leg='fk', rig='grip', gear=lambda g: __import__('sets.l_pulls').l_pulls.rack(g), camera=(1, .10, .55))
ex('Front Lever Hold', FL, [dict(lean=-89, bar=(.66, .30)), dict(lean=-91, bar=(.66, .31))], 4.0, HOLD, LV, **LK); ours('front-lever-hold', 'dead-hang')
ex('Front Lever Raise', FL, [dict(lean=0, bar=(.75, .0)), dict(lean=-45, bar=(.70, .22)), dict(lean=-89, bar=(.66, .30)), dict(lean=-45, bar=(.70, .22))], 4.4, [0, .25, .5, .75], LV, flow=True, **LK); ours('front-lever-raise', 'hanging-leg-raise')
# --- rows
gripped('Renegade Row (Dumbbell)', 'ub la.9 co.9 tr.4 bi.5 rd.5', .15, .062, (0, 0, 1), (.3, .2, -1)); E = ours('renegade-row-dumbbell', 'kettlebell-renegade-rows'); up_ = E['spec']['keys'][0]
E['spec'].update(keys=[dict(up_), {**up_, 'hL': (.20, .42, -.17), 'twist': -7}, {**up_, 'hR': (.20, .42, -.17), 'twist': 7}], times=ALT); E['spec']['base'].update(ha=9); E['seconds'] = 5.0; E['camera'] = (.9, .25, .7)
SQR = dict(th=OV, el=(.5, -.4, -1), fw=.125, fo=16, kn=(.35, 0, 1))
ex('Squat Row', 'q ub.9 g.8 la.7 bi.5 rd.4', [dict(h=(.06, -.30, .10), lean=-3), dict(h=(.0, -.16, .60), lean=4), dict(h=(.0, -.14, .62), lean=22, drop=.25), dict(h=(.0, -.16, .60), lean=6, drop=.03)], 4.2, [0, .22, .52, .80], SQR, arm='ik', rig='grip', flow=True, gear=ptower(.62, straight, 1.25), camera=(1, .22, .55)); ours('squat-row', 'suspension-squat-row')
# --- the bar in the corner swings over from hip to hip
def lm(x, y, z, **k): return dict(hL=(-(x - .045) - .185, y, z), hR=(x + .045 - .185, y, z), **k)
MID_ = lm(0, .08, .50, twist=0)
ex('Landmine 180', 'ob co.9 fd.6 sd.4', [MID_, lm(.24, -.40, .40, twist=26, pturn=8), MID_, lm(-.24, -.40, .40, twist=-26, pturn=-8)], 4.0, [0, .25, .5, .75], {**SW, 'fw': .14, 'fo': 10, 'drop': .04, 'lean': 8, 'th': (0, 1, .1), 'el': (1, -.8, -.2)}, arm='ik', rig='grip', gear=landmine(z=1.40), flow=True, camera=(.8, .24, 1)); ours('landmine-180', 'cable-wood-chopper')
