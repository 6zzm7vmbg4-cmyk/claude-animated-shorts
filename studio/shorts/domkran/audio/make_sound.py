# Sound for "The Crane That Waited 400 Years" (Cologne Cathedral): synthesized SFX (event table locked to the picture:
# words.json + the same time constants as src/videos/domkran/story.ts / cast.ts) + an original score, mixed under the
# Kokoro voice. Reuses the bridge short's generators (dsp / sfx_gen / instruments). Mix standard with this short's
# offsets: voice unchanged, music +3 dB, SFX -6 dB; master ~-16 LUFS, <= -1 dBTP, 48 kHz 24-bit.
import os, sys, json
import numpy as np
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__))
STUDIO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, os.path.join(STUDIO, "shorts", "bridge", "audio"))
from dsp import (SR, ns, rng, pan, place, fades, dbg, lp, hp, bp, colored, smooth_noise, make_ir, convolve_st, st,
                 read_wav, write_wav, integrated, true_peak)
import sfx_gen as G
import instruments as I

# ---------------- picture time constants (mirror of story.ts) ----------------
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "domkran", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.2) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("found", 19), ("climb", 34), ("stop", 48), ("stuck", 54), ("years1", 65), ("years2", 68), ("inspect", 71), ("jibdown", 82),
        ("lucky", 86), ("furious", 90), ("newjib", 96), ("bookmark", 111), ("attic", 122), ("paris", 133), ("restart", 138), ("dismantle", 145),
        ("souvenir", 153), ("done", 158), ("tallest", 171), ("four", 177), ("end", 180)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)
LEAD = 2 / FPS
JIB_LAND = W(82) + 1.2

R = rng(1248)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))
def bell(f, r, dur=4.0, vel=0.8):
    """a church bell: inharmonic partials (hum, prime, tierce, quint, nominal) with long decays"""
    t = np.arange(ns(dur)) / SR
    y = np.zeros_like(t)
    for ratio, amp, tau in [(0.5, 0.5, 2.5), (1.0, 1.0, 1.6), (1.19, 0.6, 1.2), (1.5, 0.35, 0.9), (2.0, 0.5, 0.8), (2.52, 0.25, 0.5), (3.0, 0.18, 0.35)]:
        y += amp * np.sin(2 * np.pi * f * ratio * t + r.uniform(0, 6)) * np.exp(-t / tau)
    return y * (1 - np.exp(-t / 0.002)) * vel * 0.4
def wood_knock(r, f=None):
    return G.clink(r, f or r.uniform(300, 520), 0.18, 0.3) * 1.5
def mallet(r):
    return G.hammer_hit(r, 0.8)

# ---------------- SFX event table ----------------
# hook: wind high over the city, the idle crane creaking now and then, gulls/birds far away
a, b = SHOT["hook"]
bed(a, b, G.breeze(b - a, R, 1.0, 0.25, 1100), -8, 0.1, 0.3, "hook: high wind")
for t in [1.2, 3.1, 4.6]: ev(t, G.creak(0.9, R, 40, 70, G.TIMBER, [(0, 0), (0.3, 1), (1, 0)], 0.15, 0.02, 0.5), -12, -0.3, "hook: crane creak")
bed(a, b, G.bird_chirps(b - a, R, 0.25), -22, 0.3, 0.3, "hook: far birds")
# 1248: chisels and mallets, priests' procession murmur, a bell
a, b = SHOT["found"]
bed(a, b, G.breeze(b - a, R, 0.4), -20, 0.2, 0.2, "found: air")
for k in range(3):
    n = 0
    while True:
        t = (n - k * 0.41 + 0.25) / 2.2; n += 1
        if t < a: continue
        if t >= b: break
        ev(t, G.clink(R, R.uniform(1800, 2600), 0.15, 0.9), -14 - 2 * k, [-0.4, 0.3, 0.6][k], "found: chisel / mallet")
bed(a, b, st(G.babble(b - a, R, 105, 0.9, 3.0, 0.5)), -26, 0.4, 0.4, "found: murmur")
for t in np.arange(a + 0.2, b, 0.62): ev(t, G.stroll_step(R, 0.2), -22, 0.1, "found: priests' steps")
ev(W(22), bell(196, R, 4.5), -12, -0.2, "found: bell")
# climb: treadwheel creaking rhythmically, rope, the stone reaching the top
a, b = SHOT["climb"]
bed(a, b, G.breeze(b - a, R, 0.8, 0.2, 1000), -14, 0.2, 0.2, "climb: tower wind")
for t in np.arange(a + 0.1, b, 0.45): ev(t, G.creak(0.35, R, 60, 90, G.TIMBER, [(0, 0), (0.4, 1), (1, 0)], 0.12, 0.02, 0.4), -16, 0.2, "climb: treadwheel creak")
ev(W(44) - 0.1, G.creak(1.6, R, 25, 45, G.TIMBER, [(0, 0), (0.2, 1), (0.9, 0.8), (1, 0)], 0.15, 0.02, 0.6), -10, -0.2, "climb: rope + jib strain")
ev(W(47), G.push_thump(R), -10, 0, "climb: stone arrives")
for t in np.arange(a + 0.3, b, 0.9): ev(t, wood_knock(R), -20, -0.4, "climb: ratchet")
# stop: hammering, then tools dropped, then wind only
a, b = SHOT["stop"]
t0 = W(52) - LEAD
for k in range(3):
    n = 0
    while True:
        t = (n - k * 0.37 + 0.25) / 2.2; n += 1
        if t < a: continue
        if t >= t0: break
        ev(t, mallet(R), -13 - 2 * k, [-0.3, 0.3, 0.0][k], "stop: hammering")
for k in range(3): ev(t0 + 0.15 + k * 0.13, G.clink(R, R.uniform(700, 1100), 0.3, 0.6), -12, [-0.3, 0.3, 0][k], "stop: tools dropped")
bed(t0, b, G.breeze(b - t0, R, 1.0, 0.3, 900), -12, 0.5, 0.3, "stop: wind takes over")
# stuck / the centuries: wind, the crane creaking, birds; a clock-like tick across the years
a, b = SHOT["stuck"][0], SHOT["years2"][1]
bed(a, b, G.breeze(b - a, R, 0.9, 0.3, 1000), -12, 0.3, 0.3, "centuries: wind")
for t in [W(62), W(64) + 0.2]: ev(t, G.creak(1.2, R, 30, 55, G.TIMBER, [(0, 0), (0.3, 1), (1, 0)], 0.15, 0.02, 0.5), -10, 0.2, "crane creaks")
bed(SHOT["years1"][0], b, G.bird_chirps(b - SHOT["years1"][0], R, 0.6), -16, 0.2, 0.4, "years: birds")
ev(W(65), bell(220, R, 3.0), -14, -0.3, "years: bell 1573"); ev(W(68), bell(196, R, 3.5), -14, 0.3, "years: bell 1773")
# 1816: footsteps on the boards, the poke, the crack of rotten wood
a, b = SHOT["inspect"]
bed(a, b, G.breeze(b - a, R, 0.8, 0.2, 1000), -14, 0.2, 0.2, "inspect: wind")
for k in range(4): ev(a + 0.2 + k * 0.9, wood_knock(R, 380 + 30 * k), -12, -0.2, "inspect: knock on the post")
tr = W(81) - LEAD
ev(tr, G.wood_crack(R), -4, -0.2, "ROTTEN: crack")
ev(tr + 0.03, G.timber_tear(R, 0.5), -10, -0.1, "rotten: crumbles")
ev(tr + 0.25, G.oof(R, "oh"), -14, 0.2, "inspector: oh")
# jib down: long creak + rope, whoosh, thump in the square
ev(W(82) - 0.05, G.creak(1.3, R, 20, 40, G.TIMBER, [(0, 0), (0.2, 1), (1, 0.6)], 0.2, 0.03, 0.6), -6, 0, "jib lowered: creak")
ev(W(82) + 0.4, G.whoosh(0.9, R, 0.6, 200, 1500), -10, 0, "jib: whoosh")
ev(JIB_LAND, G.push_thump(R), -2, 0, "JIB LANDS")
ev(JIB_LAND, G.wood_crack(R) * 0.5, -10, 0.1, "jib: wood knock")
a, b = SHOT["jibdown"]
bed(a, SHOT["lucky"][1], st(G.babble(SHOT["lucky"][1] - a, R, 120, 1.0, 4, 0.6)), -24, 0.2, 0.3, "square murmur")
ev(W(87), G.whoa(R), -16, 0.3, "lucky: phew")
# furious: angry crowd
a, b = SHOT["furious"]
bed(a, b, st(sum(G.babble(b - a, R, 120 + 25 * k, 1.1, 5.0, 0.85) for k in range(4))), -12, 0.1, 0.3, "furious crowd")
for k in range(5): ev(a + 0.2 + k * 0.45, G.oof(R, ["ugh", "oh", "oof", "ugh", "oh"][k]), -12, R.uniform(-0.6, 0.6), "furious: shouts")
# new jib: hoist creak, then emptiness (a lonely bird, wind)
a, b = SHOT["newjib"]
ev(a + 0.1, G.creak(1.4, R, 30, 60, G.TIMBER, [(0, 0), (0.3, 1), (1, 0)], 0.15, 0.02, 0.5), -10, 0.2, "new jib: creak")
ev(W(99) - 0.05, wood_knock(R, 420), -8, 0, "new jib: knock into place")
bed(W(103), b, G.breeze(b - W(103), R, 0.7, 0.3, 900), -12, 0.4, 0.3, "empty site: wind")
ev(W(108), G.bird_chirps(0.8, R, 1.0), -18, 0.5, "empty: a bird")
# bookmark: quiet square, page turn
a, b = SHOT["bookmark"]
bed(a, b, G.bird_chirps(b - a, R, 0.4, "blackbird"), -18, 0.3, 0.3, "bookmark: evening birds")
ev(a + 0.3, hp(G.whoosh(0.35, R, 0.1, 2000, 6000, 0.6, 0.1, 0.6), 1500), -14, 0.1, "page turn")
# plans: paper rustles; the halves meet
a, b = SHOT["attic"]
for t in [a + 0.3, W(128) - 0.1]: ev(t, hp(G.whoosh(0.5, R, 0.15, 1500, 5000, 0.7, 0.2, 0.7), 1200), -12, -0.1, "attic: parchment rustle")
ev(a + 0.1, G.creak(0.6, R, 50, 80, G.TIMBER, [(0, 0), (0.5, 1), (1, 0)], 0.1, 0.02, 0.4), -18, 0.4, "attic: floorboard")
a, b = SHOT["paris"]
ev(W(137) - LEAD - 0.5, G.whoosh(0.6, R, 0.45, 600, 3000), -10, -0.4, "plan half flies in")
ev(W(137) - LEAD, G.push_thump(R) * 0.5, -10, 0, "halves join")
# 1842: building again: many hammers, crowd cheer
a, b = SHOT["restart"]
for k in range(5):
    t = a + 0.1 + k * 0.13
    while t < b: ev(t, mallet(R), -18 - k, R.uniform(-0.7, 0.7), "1842: hammers"); t += R.uniform(0.35, 0.6)
ev(a + 0.1, G.hurrah(R, 120, 1.0), -14, 0, "1842: hurrah")
bed(a, b, G.applause(b - a, R, 30), -20, 0.2, 0.4, "1842: applause")
# 1868: dismantling: mallets, creaks, pieces lowered
a, b = SHOT["dismantle"]
for t in np.arange(a + 0.1, b, 0.5): ev(t, mallet(R), -14, R.uniform(-0.4, 0.4), "1868: mallets")
for t in [W(149) + 0.2, W(150) + 0.4, W(151) + 0.5]: ev(t, G.creak(0.8, R, 25, 45, G.TIMBER, [(0, 0), (0.3, 1), (1, 0)], 0.2, 0.03, 0.6), -10, 0.2, "1868: timber lowered")
a, b = SHOT["souvenir"]
bed(a, b, st(G.babble(b - a, R, 115, 1.0, 4, 0.5)), -24, 0.2, 0.3, "souvenir: square")
ev(a + 0.2, wood_knock(R, 600), -10, 0.1, "souvenir: box tap")
# 1880: bells, crowd, applause
a, b = SHOT["done"]
for k, t in enumerate(np.arange(a + 0.1, SHOT["end"][0] + 1.0, 0.75)): ev(t, bell([196, 247, 294, 330][k % 4], R, 4.0, 0.7), -12, [-0.4, 0.3, -0.1, 0.5][k % 4], "1880: bells")
bed(a, SHOT["tallest"][1], G.applause(SHOT["tallest"][1] - a, R, 60), -14, 0.4, 0.8, "1880: applause")
ev(a + 0.4, G.hurrah(R, 120, 1.0), -12, -0.2, "1880: hurrah"); ev(a + 1.6, G.hurrah(R, 160, 1.1), -14, 0.3, "1880: hurrah")
a, b = SHOT["tallest"][0], SHOT["four"][1]
bed(a, b, G.breeze(b - a, R, 1.1, 0.3, 1300), -12, 0.3, 0.3, "spire: high wind")
a, b = SHOT["end"]
bed(a, b, G.bird_chirps(b - a, R, 0.5, "blackbird"), -18, 0.4, 1.2, "end: birds")
ev(W(184) - LEAD, hp(G.whoosh(0.3, R, 0.1, 2000, 6000, 0.6, 0.1, 0.6), 1500), -14, 0.1, "bookmark pulled out")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
# 1) hook: a warm horn line in D dorian over a pad; rolls into the flash
ha, hb = SHOT["hook"]
note(I.pad([m(50), m(57), m(62), m(65)], hb - ha, 0.4, R, 0.8, 0.4), ha, 0.6)
for k, nt in enumerate([62, 64, 65, 69, 67, 65, 64, 62]):
    note(I.brass(m(nt - 12), 0.5, 0.55, R, "horn"), 0.3 + k * 0.6, 0.35, -0.1)
for tv, v in I.snare_roll(hb - 1.2, hb, 0.2, 0.7, R): note(I.snare(v, R, 0.2, buzz=True), tv, 0.3)
note(I.cymbal(0.7, R), hb, 0.45)
# 2) the building years (found .. stop): jaunty plucked ostinato in D dorian, 100 bpm, fife-ish glock tune
beat = 0.6
prog = [("Dm", [50, 57, 62, 65]), ("C", [48, 55, 60, 64]), ("Dm", [50, 57, 62, 65]), ("Am", [45, 57, 60, 64])]
tune = [74, 76, 77, 76, 74, 72, 74, None, 69, 72, 74, 72, 71, 69, 67, None]
t0, t1 = SHOT["found"][0], W(52) - LEAD
k = 0
while t0 + k * beat < t1:
    t = t0 + k * beat; ch = prog[(k // 8) % 4][1]
    note(I.pluck(m(ch[0] - 12 if k % 2 == 0 else ch[0]), 0.6, R, 0.6), t, 0.7, -0.2)
    note(I.pluck(m(ch[1 + k % 3]), 0.45, R, 0.4, 0.7), t + beat / 2, 0.45, 0.25)
    nt = tune[k % 16]
    if nt: note(I.glock(m(nt), 0.4, R, 1.0), t, 0.3, 0.1)
    if k % 4 == 0: note(I.timpani(m(38), 0.35, R, 1.0), t, 0.3)
    k += 1
# the music stops dead with the work (one low pluck), then a long sustained drone for the centuries
note(I.pluck(m(38), 0.8, R, 1.5), t1 + 0.05, 0.6)
sa, sb = SHOT["stuck"][0], SHOT["years2"][1]
note(I.pad([m(50), m(57), m(64)], sb - sa, 0.35, R, 1.0, 0.8, 700), sa, 0.55)
for k, t in enumerate(np.arange(sa + 0.3, sb, 1.0)): note(I.musicbox(m([74, 69, 72, 67][k % 4]), 0.4, R, 1.8), t, 0.3, 0.3)
# 3) 1816: official brass, then comic descent on "Down comes the jib", a deadpan tuba on "nobody gets hurt"
ia, ib = SHOT["inspect"]
for k, (nt, d) in enumerate([(50, 0.4), (55, 0.4), (59, 0.8)]): note(I.brass(m(nt), d, 0.7, R, "horn"), ia + 0.15 + k * 0.45, 0.4)
note(I.pad([m(43), m(50), m(55)], ib - ia, 0.3, R, 0.5, 0.3), ia, 0.4)
for k, nt in enumerate([67, 65, 64, 62, 60, 59, 57, 55]): note(I.pluck(m(nt), 0.6, R, 0.3), W(82) + k * 0.14, 0.5, -0.2 + 0.05 * k)
note(I.timpani(m(36), 0.8, R, 2.0), JIB_LAND, 0.6)
note(I.brass(m(38), 0.5, 0.7, R, "tuba"), W(87), 0.5); note(I.brass(m(45), 0.5, 0.7, R, "tuba"), W(89), 0.5)
# furious: agitated brass stabs
fa, fb = SHOT["furious"]
for k in range(int((fb - fa) / 0.3)):
    if k % 2 == 0: note(I.brass(m(50 + (k % 4)), 0.18, 0.75, R, "stab"), fa + k * 0.3, 0.35, -0.2 if k % 4 else 0.2)
note(I.timpani(m(38), 0.7, R, 1.5), W(95), 0.6)
# new jib: a proud little fanfare that peters out to one lonely note on "nobody is building anything"
na, nb = SHOT["newjib"]
for k, nt in enumerate([62, 66, 69, 74]): note(I.brass(m(nt), 0.35, 0.6, R, "horn"), na + 0.1 + k * 0.25, 0.35)
note(I.glock(m(74), 0.3, R, 2.0), W(107), 0.4)
# 4) bookmark + plans: gentle, curious (music box over a warm pad)
ba, bb = SHOT["bookmark"][0], SHOT["paris"][1]
note(I.pad([m(50), m(57), m(62), m(66)], bb - ba, 0.35, R, 0.8, 0.8, 800), ba, 0.55)
mel = [74, 73, 71, 69, 71, 73, 74, 78, 76, 74, 73, 71, 69, 66, 67, 69]
for k, t in enumerate(np.arange(ba + 0.2, bb, 0.5)): note(I.musicbox(m(mel[k % 16]), 0.5, R, 1.6), t, 0.32, 0.15)
note(I.glock(m(81), 0.6, R, 2.0), W(137) - LEAD, 0.45)
# 5) 1842 -> 1868: a brisk march in D major (110 bpm), snare and plucks
ma, mb = SHOT["restart"][0], SHOT["souvenir"][1]
beat = 60 / 110; marchm = [74, 74, 76, 78, 76, 74, 73, 71, 69, 71, 73, 74, 76, 73, 69, None]
k = 0
while ma + k * beat < mb:
    t = ma + k * beat
    note(I.pluck(m([50, 57][k % 2]), 0.6, R, 0.5), t, 0.6, -0.2)
    note(I.snare(0.35 + 0.25 * (k % 2 == 0), R, 0.2), t, 0.25, 0.2)
    if marchm[k % 16]: note(I.fife(m(marchm[k % 16]), beat * 0.9, 0.5, R), t, 0.22, 0.1)
    k += 1
# 6) 1880: full brass chorale + timpani; "for four years": the brass stops, one deadpan tuba note
da, db = SHOT["done"][0], SHOT["four"][0]
chords = [[50, 57, 62, 66], [55, 59, 62, 67], [57, 61, 64, 69], [50, 57, 62, 66]]
for k, t in enumerate(np.arange(da, db - 0.2, 1.4)):
    ch = chords[k % 4]
    note(I.pad([m(x) for x in ch], 1.4, 0.45, R, 0.15, 0.4, 1400), t, 0.5)
    for j, x in enumerate(ch[1:]): note(I.brass(m(x), 1.2, 0.6, R, "horn"), t + 0.02 * j, 0.22, -0.3 + 0.3 * j)
    note(I.timpani(m(38), 0.6, R, 1.6), t, 0.45)
note(I.cymbal(0.8, R), da, 0.4)
note(I.brass(m(33), 0.9, 0.7, R, "tuba", fall=-3.0), W(178), 0.55)
# 7) the end: the music-box theme returns, final warm chord
ea = SHOT["end"][0]
for k, t in enumerate(np.arange(ea + 0.1, DUR - 1.6, 0.5)): note(I.musicbox(m(mel[k % 16]), 0.5, R, 1.6), t, 0.3, 0.15)
note(I.pad([m(50), m(57), m(62), m(66), m(69)], DUR - W(184), 0.5, R, 0.2, 1.5), W(184), 0.6)
note(I.glock(m(74), 0.5, R, 2.5), W(185), 0.45)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "domkran", "voice", "voice.wav"))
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
sfx *= dbg((LV - 4 - 6) - integrated(sfx))        # effects stem, -6 dB standard
mix = voice + mus + sfx
mix *= dbg(-15.2 - integrated(mix))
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
    f.write(f"# Domkran short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
