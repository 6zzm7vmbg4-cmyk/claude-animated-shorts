# Sound for "The War Against Birds" (the Great Emu War, 1932): synthesized SFX locked to the picture (words.json + the
# same time constants as src/videos/emuwar/story.ts / cast.ts) + an original score built for suspense: a comic
# military march for the setting, risers under every escalation, drum hits on the reveals, and the music dropping out
# for one beat before each snap. Mixed under the Kokoro voice. Mix standard: voice unchanged, music +3 dB, SFX -6 dB;
# master about -16 LUFS, <= -1 dBTP, 48 kHz 24-bit. Reuses the bridge short's generators (dsp / sfx_gen / instruments).
import os, sys, json, math
import numpy as np
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__))
STUDIO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, os.path.join(STUDIO, "shorts", "bridge", "audio"))
from dsp import (SR, ns, rng, pan, place, fades, dbg, lp, hp, bp, colored, smooth_noise, make_ir, convolve_st, st, phase,
                 read_wav, write_wav, integrated, true_peak)
import sfx_gen as G
import instruments as I

# ---------------- picture time constants (mirror of story.ts) ----------------
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "emuwar", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.2) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("invade", 8), ("fence", 22), ("farmers", 30), ("arrive", 51), ("bullets", 61), ("ambush", 70), ("chase", 85),
        ("aim", 106), ("lookout", 115), ("count", 132), ("again", 154), ("tank", 163), ("home", 181)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)
POST_FALL = W(27) - 0.05
FIRE0, JAM = W(81) - 0.05, W(84) - 0.04
SHOTS_AT = [FIRE0 + k / 9 for k in range(int((JAM - FIRE0) * 9))]
CHASE_SHOTS = [W(87), W(87) + 0.12, W(93), W(93) + 0.1, W(93) + 0.2, W(99), W(99) + 0.1]
FIRST_SHOT = W(122) - 0.1

R = rng(1932)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))

# ---------------- generators for this short ----------------
def gunshot(r, dist=1.0):
    """Lewis-gun round: sharp crack + low thump + short slap-back tail; dist > 1 darkens and softens it"""
    n = ns(0.5); t = np.arange(n) / SR
    crack = bp(r.standard_normal(n), 700, 9000 / dist, 2) * np.exp(-t / (0.004 * dist)) * 2.4
    thump = np.sin(phase(90 * (1 - 0.5 * t))) * np.exp(-t / 0.05) * 1.4
    tail = lp(r.standard_normal(n), 2500 / dist, 2) * np.exp(-t / 0.09) * 0.5
    y = crack + thump + tail
    if dist > 1.2: y = lp(y, 4000 / dist) * 1.3
    return fades(y, 0.0, 0.05)
def jam_clunk(r):
    """the jam: a dry mechanical clack, a spring twang and nothing else"""
    n = ns(0.6); t = np.arange(n) / SR
    clack = bp(r.standard_normal(n), 1200, 6000, 2) * np.exp(-t / 0.006) * 1.6
    twang = np.sin(phase(420 * (1 - 0.15 * t))) * np.exp(-t / 0.18) * 0.35
    return clack + twang + 0.4 * G.clink(r, 2300, 0.15, 1.0)[: n] if len(G.clink(r, 2300, 0.15, 1.0)) >= n else clack + twang
def engine(dur, r, rpm=1.0, rough=0.0):
    """1930s four-cylinder truck: low putter (firing pulses), exhaust noise, body rattle when rough"""
    n = ns(dur); t = np.arange(n) / SR
    f = 26 * rpm * (1 + 0.04 * smooth_noise(n, r, 1.5))
    ph = phase(f)
    puls = np.maximum(0, np.sin(ph)) ** 6
    y = lp(puls * (1 + 0.6 * lp(r.standard_normal(n), 300, 1)), 600, 2) * 2.0 + lp(colored(n, r, 1.0), 220, 2) * 0.8
    y += 0.25 * np.sin(2 * ph) + 0.15 * np.sin(3 * ph + 1)
    if rough: y += rough * G.rattle(dur, r, 24, None, heavy=True)[:n] * 0.5
    return y
def emu_drum(r, dur=0.9):
    """emus 'drum': a low hollow booming thrum (AM pulses around 70 Hz)"""
    n = ns(dur); t = np.arange(n) / SR
    am = 0.5 + 0.5 * np.sin(2 * np.pi * 9 * t)
    y = np.sin(phase(68 * (1 + 0.05 * np.sin(2 * np.pi * 3 * t)))) * am ** 2 + 0.3 * np.sin(phase(136)) * am
    return fades(lp(y, 400) * np.minimum(1, t / 0.08) * np.exp(-t / (dur * 0.6)), 0.01, 0.1)
def emu_steps(dur, r, rate, level=1.0):
    """many birds' feet on dry ground: soft scuffs at `rate` per second"""
    y = np.zeros(ns(dur))
    t = 0.0
    while t < dur - 0.2:
        s = G.stroll_step(r, 0.7)
        s = lp(s, 2500) * r.uniform(0.3, 1.0)
        i = ns(t); y[i:i + len(s)] += s[: max(0, min(len(s), len(y) - i))]
        t += r.exponential(1 / rate)
    return y * level
def ricochet(r):
    """bullet whizz + puff into dirt"""
    n = ns(0.45); t = np.arange(n) / SR
    wz = np.sin(phase(2400 * (1 - 0.6 * t / 0.45))) * np.exp(-((t - 0.1) / 0.08) ** 2) * 0.35
    thud = lp(r.standard_normal(n), 900, 2) * np.exp(-np.maximum(0, t - 0.16) / 0.05) * (t > 0.16) * 1.2
    return wz + thud
def riser(dur, r, f0=200, f1=2400, level=1.0):
    """noise + tone sweep for the build-ups (ends at full level, cut hard)"""
    n = ns(dur); t = np.arange(n) / SR; u = t / dur
    fc = f0 * (f1 / f0) ** u
    nz = colored(n, r, 0.5)
    y = np.zeros(n)
    for k in range(6):  # bank of resonant bands sliding up
        a, b = int(k * n / 6), int((k + 1) * n / 6)
        y[a:b] = bp(nz, max(60, fc[a] * 0.7), min(18000, fc[b - 1] * 1.4), 2)[a:b]
    y = lp(y, 16000)
    tone = np.sin(phase(fc * 0.25)) * 0.3
    return st((y * 0.8 + tone) * u ** 2.2 * level)

# ---------------- SFX event table ----------------
a, b = SHOT["hook"]
bed(0, SHOT["farmers"][1], G.breeze(SHOT["farmers"][1], R, 0.7, 0.2, 1100), -14, 0.4, 0.5, "dry wind")
bed(0, b, G.crickets(b, R, 2), -24, 0.2, 0.2, "hook: insects")
ev(0.15, G.clink(R, 700, 0.2, 0.8), -10, -0.3, "hook: gun bolt cocked")
ev(0.35, G.clink(R, 520, 0.2, 0.6), -12, -0.3, "hook: bolt back")
ev(W(6) - 0.05, emu_drum(R, 1.0), -4, 0.1, "hook: emu thrum on 'against birds'")
a, b = SHOT["invade"]
bed(a, b, emu_steps(b - a, R, 22, 0.8), -10, 0.3, 0.3, "invade: hundreds of feet")
for k in range(4): ev(a + 0.5 + k * 0.9, emu_drum(R, 0.7), -12, R.uniform(-0.6, 0.6), "invade: emu thrums")
a, b = SHOT["fence"]
bed(a, b, emu_steps(b - a, R, 8, 1.0), -8, 0.1, 0.2, "fence: feet")
for k in range(int((b - a) * 3)): ev(a + 0.2 + k / 3 + R.uniform(0, 0.1), hp(G.stroll_step(R, 0.2), 1500) * 0.5, -18, R.uniform(-0.5, 0.5), "fence: pecking")
ev(POST_FALL - 0.3, G.creak(0.4, R, 40, 70, G.TIMBER, [(0, 0), (0.6, 1), (1, 0.5)], 0.15, 0.02, 0.6), -8, 0.2, "fence: post creaks")
ev(POST_FALL + 0.4, G.wood_crack(R), -6, 0.2, "fence: post hits the ground")
ev(POST_FALL + 0.42, G.clink(R, 330, 0.6, 0.5), -10, 0.2, "fence: wire twang")
a, b = SHOT["farmers"]
bed(a, b, G.bird_chirps(b - a, R, 0.35, "sparrow"), -20, 0.3, 0.3, "farmers: birds")
a, b = SHOT["arrive"]
bed(a - 0.6, b, engine(b - a + 0.6, R, 1.1), -6, 0.6, 0.3, "arrive: truck engine")
ev(W(56) - 0.7, G.swing_squeak(R, 0.8), -10, -0.2, "arrive: brakes squeal")
ev(W(56), G.push_thump(R), -10, -0.2, "arrive: truck settles")
a, b = SHOT["bullets"]
bed(a, b, engine(b - a, R, 0.7) * 0.4, -14, 0.1, 0.4, "bullets: idling")
ev(a + 0.5, G.hammer_hit(R, 0.6), -12, 0.1, "bullets: crate set down")
ev(W(66), G.clink(R, 900, 0.25, 0.9), -14, 0.2, "bullets: rounds rattle")
a, b = SHOT["ambush"]
bed(a, FIRE0 + 0.5, emu_steps(FIRE0 + 0.5 - a, R, 30, 0.9), -9, 0.4, 0.2, "ambush: a thousand birds walking in")
bed(a, b, st(lp(G.water_bed(b - a, R, 0.3), 2000)), -24, 0.3, 0.3, "ambush: dam water")
for k, t in enumerate(SHOTS_AT): ev(t, gunshot(R), -1, 0.1, "ambush: Lewis gun rounds")
for k, t in enumerate(SHOTS_AT): ev(t + 0.25, G.clink(R, R.uniform(2500, 3500), 0.1, 0.6), -20, -0.3, "cases tinkle")
ev(FIRE0 + 0.5, emu_steps(2.5, R, 60, 1.2), -6, 0.3, "ambush: emus scatter")
ev(JAM, jam_clunk(R), 0, 0.1, "ambush: JAM clack")
a, b = SHOT["chase"]
bed(a, b, engine(b - a, R, 1.8, 0.8), -12, 0.2, 0.3, "chase: engine flat out, rattling")
bed(a, b, emu_steps(b - a, R, 40, 1.0), -13, 0.2, 0.3, "chase: emus running")
for k in range(int((b - a) * 2.5)): ev(a + 0.2 + k / 2.5 + R.uniform(0, 0.15), G.hammer_hit(R, 0.4), -18, 0.0, "chase: truck bangs on ruts")
for t in CHASE_SHOTS: ev(t, gunshot(R), -4, 0.1, "chase: shots"); ev(t + 0.15, ricochet(R), -14, 0.5, "chase: misses")
a, b = SHOT["aim"]
bed(a, b, G.breeze(b - a, R, 0.6), -14, 0.2, 0.3, "aim: wind")
ev(a + 0.4, G.clink(R, 650, 0.2, 0.8), -12, -0.2, "aim: bolt")
ev(W(113) - 0.05, emu_drum(R, 0.8), -6, 0.3, "aim: emu thrum")
a, b = SHOT["lookout"]
bed(a, b, G.breeze(b - a, R, 0.6), -14, 0.2, 0.3, "lookout: wind")
bed(a, FIRST_SHOT, G.bird_chirps(FIRST_SHOT - a, R, 0.3), -22, 0.2, 0.05, "lookout: birds (stop at the shot)")
ev(FIRST_SHOT, gunshot(R, 2.2), 0, -0.4, "lookout: the first shot, far off")
ev(FIRST_SHOT + 0.25, lp(gunshot(R, 3.0), 900), -10, 0.4, "lookout: echo")
ev(FIRST_SHOT + 0.15, emu_steps(b - FIRST_SHOT, R, 70, 1.0), -6, 0, "lookout: the flock scatters")
a, b = SHOT["count"]
bed(a, b, G.crickets(b - a, R, 3), -18, 0.6, 0.4, "count: evening crickets")
ev(a + 0.3, hp(G.whoosh(2.4, R, 1.2, 2500, 6000, 0.5, 0.5, 0.5), 2000), -20, 0.1, "count: pencil scratching")
ev(W(152) - 1.0, emu_steps(2.0, R, 2.0, 0.8), -10, -0.4, "count: one emu strolls past")
a, b = SHOT["again"]
bed(a, b, emu_steps(b - a, R, 18, 0.7), -12, 0.3, 0.3, "again: feet everywhere")
bed(a, SHOT["tank"][1], G.breeze(SHOT["tank"][1] - a, R, 0.7), -14, 0.3, 0.3, "again/tank: wind")
a, b = SHOT["tank"]
t = a + 0.1
while t < b: ev(t, lp(G.stroll_step(R, 0.3), 1800), -6, 0, "tank: heavy calm emu steps"); t += 0.45
for k in range(14):
    s0 = a + 0.2 + k * 0.28 + 0.1 * (math.sin(k * 127.1 + 311.7) * 43758.5453 % 1)
    ev(s0 - 0.12, ricochet(R), -6, R.uniform(-0.6, 0.6), "tank: bullets kick up dirt")
a, b = SHOT["home"]
bed(a, b, engine(b - a, R, 1.0) * np.linspace(1, 0.05, ns(b - a)), -8, 0.2, 0.8, "home: truck drives away")
bed(a, b, G.crickets(b - a, R, 3), -20, 0.6, 1.5, "home: dusk crickets")
ev(W(186) - 0.1, emu_steps(0.8, R, 4, 1.0), -8, 0.3, "home: emu steps in")
ev(W(187) + 0.2, emu_drum(R, 1.2), -2, 0.2, "home: final emu thrum")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
def hit(t, g=1.0):
    """drum hit on a reveal: timpani + bass drum thump + cymbal splash"""
    note(I.timpani(m(38), 1.0, R, 2.2), t, 0.9 * g); note(I.cymbal(0.7, R, 2.0), t, 0.45 * g)
def rise(a, b, g=0.6):
    place(mus, riser(b - a, R), a, g)
# 1) hook: a low drone, a slow heartbeat timpani, a riser into "against birds?", out for the pause, hit on the flash
ha, hb = SHOT["hook"]
note(I.pad([m(38), m(45), m(50)], W(5) - 0.05, 0.4, R, 0.8, 0.1, 500), 0.0, 0.6)
for t in [0.2, 1.0, 1.8]: note(I.timpani(m(38), 0.45, R, 1.2), t, 0.5)
rise(0.4, W(6) - 0.2, 0.45)
hit(W(6) - 0.02, 0.7)
note(I.cymbal(0.6, R, 1.2), hb - 0.4, 0.15)  # swell into the flash
hit(hb, 1.0)
# 2) the setting: a comic military march in D minor (snare + tuba oom-pah + fife tune), 112 bpm, from the flash to Meredith
beat = 60 / 112
tune = [62, 65, 69, 74, 72, 70, 69, None, 67, 69, 70, 69, 67, 65, 64, None]
bass = [38, 45, 38, 45, 34, 41, 33, 40]
ma, mb = hb, SHOT["arrive"][0]
k = 0
while ma + k * beat < mb - 0.1:
    t = ma + k * beat
    q_ = W(30) - 0.6 < t < W(39) - 0.3  # hush under the question "but why would anyone send an army after birds?"
    note(I.brass(m(bass[(k // 2) % 8]), beat * 0.45, 0.7, R, "tuba"), t, 0.45 if q_ else 0.7, -0.15)
    note(I.snare(0.35 if k % 2 else 0.55, R, 0.2), t, 0.12 if q_ else 0.28, 0.2)
    note(I.snare(0.25, R, 0.15), t + beat / 2, 0.08 if q_ else 0.18, 0.2)
    nt = tune[k % 16]
    if nt and not q_: note(I.fife(m(nt + 12), beat * 0.9, 0.6, R), t, 0.32, 0.1)
    k += 1
note(I.timpani(m(38), 0.6, R, 1.2), POST_FALL + 0.4, 0.5)  # the post goes down on the beat
rise(W(45) - 1.6, W(49) - 0.1, 0.35)  # "...and they asked for machine guns"
hit(W(49), 0.7)
# 3) Meredith arrives: a brass fanfare (D major for a moment)
fa = W(51) - 0.1
for k, (nt, d) in enumerate([(62, 0.18), (62, 0.18), (66, 0.18), (69, 0.5), (66, 0.2), (69, 0.7)]):
    tt0 = fa + [0, 0.2, 0.4, 0.6, 1.15, 1.4][k]
    note(I.brass(m(nt), d, 0.8, R, "horn"), tt0, 0.55, -0.1); note(I.brass(m(nt - 12), d, 0.7, R, "tuba"), tt0, 0.35, 0.1)
note(I.snare(0.7, R, 0.3), fa + 0.6, 0.35); note(I.cymbal(0.5, R, 1.6), fa + 0.6, 0.25)
# 4) "so how many birds can 10,000 bullets stop?" tension pad + riser, then out for one beat before "On day three"
qa, qb = SHOT["bullets"]
note(I.pad([m(38), m(50), m(51)], qb - qa, 0.45, R, 0.5, 0.2, 600), qa, 0.6)
rise(qa + 0.3, W(70) - 0.45, 0.5)
# 5) the ambush: snare roll building while the birds walk in, silence, then hits with the gun, a sad trombone fall on the jam
aa = SHOT["ambush"][0]
note(I.pad([m(38), m(45), m(51)], FIRE0 - aa - 0.4, 0.4, R, 0.6, 0.05, 500), aa, 0.55)
for tv, v in I.snare_roll(aa + 0.4, FIRE0 - 0.45, 0.1, 0.8, R): note(I.snare(v, R, 0.2, buzz=True), tv, 0.3)
rise(aa + 0.6, FIRE0 - 0.45, 0.45)
hit(FIRE0, 1.0)
for t in SHOTS_AT[::3]: note(I.timpani(m(38), 0.5, R, 0.6), t, 0.35)
for k, nt in enumerate([58, 57, 56, 55]):  # wah-wah-wah-waaah on the jam
    note(I.brass(m(nt - 12), 0.42 if k < 3 else 1.1, 0.7, R, "horn", fall=(-1.5 if k == 3 else 0)), JAM + 0.15 + k * 0.42, 0.55, -0.1)
# 6) the chase: a fast galop (150 bpm, oom-pah + snare 8ths), a riser under "unluckily...", hit on "aim"
ca, cb = SHOT["chase"]
gb = 60 / 150
k = 0
while ca + k * gb < cb - 0.1:
    t = ca + k * gb
    note(I.brass(m([38, 45][k % 2]), gb * 0.4, 0.7, R, "tuba"), t, 0.6, -0.1)
    note(I.snare(0.5 if k % 2 else 0.7, R, 0.16), t, 0.25, 0.2); note(I.snare(0.3, R, 0.12), t + gb / 2, 0.15, 0.2)
    if k % 4 == 0: note(I.brass(m([62, 65, 69, 67][(k // 4) % 4]), gb * 1.6, 0.7, R, "stab"), t, 0.3, 0.15)
    k += 1
rise(W(91) - 0.2, W(105) - 0.15, 0.4)
hit(W(105), 0.8)
# 7) "why can't trained gunners hit a six-foot bird?" ticking pluck, accelerating; out before "every flock"
ga_, gb_ = SHOT["aim"]
note(I.pad([m(38), m(45), m(50), m(51)], gb_ - ga_ - 0.3, 0.4, R, 0.4, 0.1, 600), ga_, 0.5)
t = ga_; d = 0.45
while t < W(115) - 0.5: note(I.pluck(m(74), 0.5, R, 0.25, 0.8), t, 0.35, 0.3); t += d; d = max(0.14, d * 0.9)
# 8) the lookout: sneaky pizzicato until the shot (music out for a beat before it), then scurrying plucks + hit
la, lb = SHOT["lookout"]
k = 0; sneak = [50, None, 53, None, 57, 56, 55, None]
while la + 0.2 + k * 0.3 < FIRST_SHOT - 0.4:
    nt = sneak[k % 8]
    if nt: note(I.pluck(m(nt), 0.55, R, 0.3, 0.6), la + 0.2 + k * 0.3, 0.45, -0.2)
    k += 1
hit(FIRST_SHOT, 0.9)
for k in range(int((lb - FIRST_SHOT - 0.3) / 0.09)): note(I.pluck(m(74 + (k * 5) % 12), 0.4, R, 0.15, 0.9), FIRST_SHOT + 0.25 + k * 0.09, 0.2, R.uniform(-0.7, 0.7))
# 9) the count (golden): a slow funeral-march pulse; a drum hit on each number, a riser into "ten bullets",
#    the music drops out for the beat before "per bird", then a comic button
ka, kb = SHOT["count"]
note(I.pad([m(38), m(45), m(50)], W(150) - ka - 0.6, 0.35, R, 0.8, 0.3, 600), ka, 0.5)
for t in np.arange(ka + 0.3, W(150) - 0.6, 1.2): note(I.timpani(m(38), 0.35, R, 1.0), t, 0.35)
hit(W(138) - 0.02, 0.8); hit(W(145) - 0.02, 0.9)
rise(W(145) + 0.8, W(150) - 0.05, 0.5)
hit(W(150) - 0.02, 1.0)
for k, nt in enumerate([50, 49]): note(I.brass(m(nt - 12), 0.35, 0.8, R, "tuba"), W(152) + 0.02 + k * 0.4, 0.6)  # "per bird." bwomp-bwomp
note(I.glock(m(86), 0.5, R, 1.2), W(153) + 0.25, 0.3)
# 10) the question again: the hook's drone returns with a riser, out for one beat before the answer
qa2 = SHOT["again"][0]
note(I.pad([m(38), m(45), m(50)], W(162) + 0.6 - qa2, 0.4, R, 0.5, 0.2, 500), qa2, 0.55)
rise(qa2 + 0.2, W(163) - 0.4, 0.45)
# 11) the answer: an ironic heroic march in D major under the "tank" emu, building; hit on "tanks"
ta, tb = SHOT["tank"]
prog = [[50, 62, 66, 69], [55, 62, 67, 71], [57, 61, 64, 69], [50, 62, 66, 69]]
k = 0
while ta + k * beat < tb + 0.2:
    t = ta + k * beat; ch = prog[(k // 4) % 4]
    note(I.brass(m(ch[0] - 12), beat * 0.5, 0.7, R, "tuba"), t, 0.6, -0.1)
    note(I.snare(0.5, R, 0.2), t, 0.22, 0.2)
    if k % 2 == 0: note(I.brass(m(ch[2]), beat * 1.8, 0.6 + 0.02 * k, R, "horn"), t, 0.35, 0.15)
    k += 1
hit(W(180) - 0.02, 1.0)
# 12) home: a slow, warm brass chord, the music drops out before "the emus stayed", then the final button
ea = SHOT["home"][0]
note(I.pad([m(50), m(57), m(62), m(66)], W(185) - 0.55 - ea, 0.4, R, 0.6, 0.25, 800), ea, 0.55)
note(I.brass(m(62), W(185) - 0.6 - ea, 0.5, R, "soft"), ea, 0.4)
note(I.brass(m(38), 0.5, 0.9, R, "tuba"), W(186) + 0.05, 0.75)
note(I.brass(m(45), 0.9, 0.8, R, "tuba", fall=-0.5), W(187) + 0.25, 0.7)
note(I.glock(m(74), 0.6, R, 2.5), W(187) + 0.25, 0.4); note(I.cymbal(0.4, R, 2.5), W(187) + 0.25, 0.2)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "emuwar", "voice", "voice.wav"))
v = signal.resample_poly(v, SR, vsr, axis=-1) if vsr != SR else v
voice = np.zeros((2, N)); vv = st(v)[:, :N]; voice[:, : vv.shape[1]] = vv
mus = mus + 0.18 * convolve_st(mus, make_ir(1.4, 7))
sfx = sfx + 0.10 * convolve_st(sfx, make_ir(0.9, 8))
LV = integrated(voice)
key = np.zeros(N)
for w in WD: key[ns(w["s"] - 0.08): ns(w["e"] + 0.3)] = 1
key = np.convolve(key, np.ones(ns(0.08)) / ns(0.08), "same")
mus *= dbg(-3.0 * key)[None, :]
mus *= dbg((LV - 13 + 3) - integrated(mus))       # bed -13 LU, +3 dB standard
sfx *= dbg((LV - 6 - 4) - integrated(sfx))        # effects stem, -6 dB standard
mix = voice + mus + sfx
mix *= dbg(-16.0 - integrated(mix))
ceil = dbg(-2.0)
pk = np.abs(mix).max(axis=0)
g = np.minimum(1.0, ceil / np.maximum(pk, 1e-9))
win = ns(0.005)
gmin = np.array([g[max(0, i - win): i + win].min() for i in range(0, N, 64)])
g = np.interp(np.arange(N), np.arange(0, N, 64), gmin)
g = np.convolve(g, np.ones(win) / win, "same")
mix *= np.minimum(1.0, g)[None, :]
mix = fades(mix, 0.0, 0.8)
for _ in range(4):
    tp = true_peak(mix)
    if tp <= -1.2: break
    mix *= dbg(-1.25 - tp)
write_wav(os.path.join(HERE, "mix.wav"), mix)
write_wav(os.path.join(HERE, "stem_music.wav"), mus); write_wav(os.path.join(HERE, "stem_sfx.wav"), sfx)
with open(os.path.join(HERE, "cues.md"), "w") as f:
    f.write(f"# Emu war short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
