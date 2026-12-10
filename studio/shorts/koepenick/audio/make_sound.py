# Sound for "The Captain of Köpenick": synthesized SFX (event table locked to the picture: words.json + the same
# time constants as src/videos/koepenick/story.ts / cast.ts) + an original Prussian-march score (fife, snare, tuba,
# brass), mixed under the Kokoro voice. Reuses the bridge short's generators (dsp / sfx_gen / instruments).
# Mix standard: voice unchanged, music +3 dB, SFX -6 dB; master -16 LUFS, <= -1 dBTP, 48 kHz 24-bit.
import os, sys, json, math
import numpy as np
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__))
STUDIO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, os.path.join(STUDIO, "shorts", "bridge", "audio"))
from dsp import (SR, ns, rng, pan, place, fades, dbg, lp, hp, bp, colored, smooth_noise, make_ir, convolve_st, st,
                 read_wav, write_wav, integrated, true_peak, momentary_max)
import sfx_gen as G
import instruments as I

# ---------------- picture time constants (mirror of story.ts) ----------------
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "koepenick", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.4) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("voigt", 16), ("junk", 30), ("squad", 41), ("train", 56), ("hall", 69), ("cash", 81), ("order", 96), ("nopass", 102),
        ("vest", 112), ("prussia", 127), ("station", 136), ("caught", 144), ("prison", 156), ("laugh", 160), ("wax", 170), ("lux", 185)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)
LEAD = 2 / FPS

R = rng(1906)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))

def laugh(r, base=None, n=None, kind="ha"):
    """one person laughing: a run of short 'ha' bursts, falling in pitch"""
    base = base or r.uniform(110, 260); n = n or r.integers(4, 8)
    out = []
    for k in range(n):
        d = r.uniform(0.09, 0.13); m = ns(d + 0.04); t = np.arange(m) / SR
        f0 = base * (1.25 - 0.05 * k) * G._track(m, [(0, 1.08), (d, 0.92)], t)
        forms = G.vowel_track(m, [(0, "A" if kind == "ha" else "e"), (d, "a")])
        amp = np.clip(t / 0.008, 0, 1) * np.clip((d - t) / 0.03, 0, 1)
        y = G.vox(f0, forms, amp, r, r.uniform(0.95, 1.1), tilt=1.0, breath=0.45)
        out.append(y); out.append(np.zeros(ns(r.uniform(0.03, 0.06))))
    return fades(np.concatenate(out), 0.002, 0.03)
def steam(dur, r):
    n = ns(dur); return hp(colored(n, r, 0.3), 1800) * (0.6 + 0.4 * smooth_noise(n, r, 1.5))
def train_whistle(dur, r):
    t = np.arange(ns(dur)) / SR
    env = np.clip(t / 0.08, 0, 1) * np.clip((dur - t) / 0.2, 0, 1)
    y = sum(np.sin(2 * np.pi * f * t * (1 + 0.003 * np.sin(2 * np.pi * 5 * t))) / (i + 1) for i, f in enumerate([523, 659, 784, 1046]))
    return (y + 0.25 * bp(r.standard_normal(len(t)), 600, 2500, 1)) * env
def police_whistle(dur, r):
    t = np.arange(ns(dur)) / SR
    f = 2900 + 180 * np.sign(np.sin(2 * np.pi * 22 * t))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.clip(t / 0.02, 0, 1) * np.clip((dur - t) / 0.05, 0, 1) * 0.5 + 0.1 * hp(r.standard_normal(len(t)), 3000)
def coin(r): return G.clink(r, r.uniform(2600, 4200), 0.18, 1.3)
def clang(r):
    t = np.arange(ns(1.4)) / SR
    y = sum(np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, d in [(180, 0.5), (433, 0.35), (771, 0.25), (1210, 0.18)])
    return y * 0.4 + G.hammer_hit(r, 1.4)[: len(t)] if len(G.hammer_hit(r, 1.4)) >= len(t) else y * 0.4
def stomp(t, *a, g=-6, p=0.0, name="boots", **kw):
    o, pre = G.column_stomp(R, *a, **kw); ev(max(0.0, t - pre), o, g, p, name)
def poof(r): return lp(G.whoosh(0.6, r, 0.08, 300, 2500, 0.7, 0.1, 0.4), 4000)

# ---------------- SFX event table ----------------
# hook: the squad marching past the town hall, boots in step (2 steps/s), a crowd murmur
a, b = SHOT["hook"]
for k, t in enumerate(np.arange(0.1, b, 0.5)): stomp(t, 0.45, k % 2, boots=11, boom_gain=0.2, g=-6, name="hook: boots in step")
bed(a, b, G.breeze(b - a, R, 0.4), -18, 0.1, 0.2, "hook: autumn air")
# voigt / junk: a Berlin street
a, b = SHOT["voigt"]
bed(a, SHOT["junk"][1], st(sum(G.babble(SHOT["junk"][1] - a, R, 110 + 35 * k, 1.0) for k in range(3))), -28, 0.3, 0.3, "Berlin street murmur")
ev(W(25) - 0.05, G.hammer_hit(R, 0.5), -14, 0.2, "clerk slaps the counter")
ev(W(32) + 0.1, coin(R), -10, -0.2, "coins"); ev(W(32) + 0.25, coin(R), -12, -0.2, "coins"); ev(W(32) + 0.38, coin(R), -12, -0.1, "coins")
ev(W(36) - 0.1, G.whoosh(0.4, R, 0.1, 400, 2500, 0.6, 0.1, 0.4), -14, 0.2, "uniform off the rail")
# squad: marching in, the halt, heels click, salute
a, b = SHOT["squad"]
for k, t in enumerate(np.arange(a, W(42) + 0.1, 0.43)): stomp(t, 0.4, k % 2, boots=6, boom_gain=0.1, g=-6, p=0.2, name="squad: boots")
stomp(W(42) + 0.12, 0.9, 0, boots=6, boom_gain=0.3, g=-2, name="HALT stomp")
stomp(W(49) + 0.05, 0.7, 1, boots=6, spread=0.004, boom_gain=0.1, g=-6, name="heels click")
# train: steam, the whistle, beer clinks
a, b = SHOT["train"]
bed(a, b, steam(b - a, R), -20, 0.2, 0.3, "steam hiss")
ev(a + 0.3, train_whistle(1.1, R), -14, 0.4, "train whistle")
for k in range(5): ev(W(64) + 0.2 + 0.13 * k, G.clink(R, R.uniform(1500, 2200), 0.3, 0.8), -10, R.uniform(-0.5, 0.5), "beer mugs clink")
ev(W(66), laugh(R, 120, 4), -16, -0.3, "soldier laughs")
# hall: guards' rifles grounded, the mayor's gasp
a, b = SHOT["hall"]
for k in range(3): ev(W(74) + 0.12 * k, G.boot(R, 0.8), -8, -0.4 + 0.4 * k, "rifle butts on stone")
ev(W(78) - 0.05, G.oof(R, "oh", 150), -6, 0, "mayor gasps")
ev(W(77) - 0.1, G.creak(0.7, R, 60, 110, G.TIMBER, [(0, 0), (0.3, 1), (1, 0)], 0.2, 0.02, 0.5), -12, 0.2, "door creaks")
# cash: money counted out, the pen, the receipt
a, b = SHOT["cash"]
for k in range(12): ev(W(86) + 0.09 * k + R.uniform(0, 0.03), coin(R), -10, R.uniform(-0.3, 0.3), "coins counted")
for k in range(3): ev(W(84) + 0.3 * k, hp(G.whoosh(0.25, R, 0.08, 2000, 5000, 0.5, 0.1, 0.4), 1500), -16, 0.1, "banknotes")
ev(W(93) + 0.05, hp(G.whoosh(0.8, R, 0.2, 2500, 6000, 0.5, 0.2, 0.5), 2000), -14, 0.1, "pen scratch")
ev(W(93) + 0.75, G.push_thump(R), -6, 0, "receipt done (thump)")
# nopass: silence but for a fly of a breeze
a, b = SHOT["nopass"]
bed(a, b, G.breeze(b - a, R, 0.3), -20, 0.2, 0.2, "nopass: quiet")
# vest: footsteps of the hi-vis man, porter's heel click
a, b = SHOT["vest"]
for t in np.arange(a + 0.2, a + 3.6, 0.5): ev(t, G.stroll_step(R, 0.3), -10, 0.1, "vest: steps")
ev(a + 3.0, G.boot(R, 0.6), -10, 0.2, "porter clicks heels")
# prussia: steps, the policeman's and the soldier's salute clicks
a, b = SHOT["prussia"]
for t in np.arange(a + 0.1, b, 0.55): ev(t, G.stroll_step(R, 0.25), -10, 0, "captain steps")
for t in [a + 1.4, a + 2.4]: ev(t, G.boot(R, 0.7), -9, 0.3, "salute heel click")
# station: poofs, train whistle as he vanishes
a, b = SHOT["station"]
bed(a, b, steam(b - a, R), -22, 0.2, 0.2, "station steam")
ev(W(140) - LEAD - 0.1, poof(R), -6, 0, "poof: change of clothes")
ev(W(143) - LEAD - 0.1, poof(R), -4, 0.2, "poof: vanished")
ev(W(143) + 0.1, train_whistle(0.8, R), -16, -0.4, "departing whistle")
# caught: police whistle, grab
a, b = SHOT["caught"]
bed(a, b, st(sum(G.babble(b - a, R, 120 + 30 * k, 1.0) for k in range(2))), -28, 0.3, 0.3, "street murmur")
ev(W(150) - 0.15, police_whistle(0.7, R), -12, 0.3, "police whistle")
ev(W(150), G.oof(R, "ugh", 120), -8, -0.1, "Voigt: ugh")
ev(W(153), coin(R), -12, -0.4, "reward coin")
# prison: cell door clang
a, b = SHOT["prison"]
ev(a + 0.05, clang(R), -4, 0, "cell door clang")
# laugh: the whole square laughs, then the Kaiser
a, b = SHOT["laugh"]
for k in range(9): ev(a + 0.05 + R.uniform(0, 1.2), laugh(R), -10 - R.uniform(0, 6), R.uniform(-0.7, 0.7), "crowd laughs")
ev(W(164) - 0.1, laugh(R, 95, 7), -6, 0, "the Kaiser laughs")
ev(W(168) - 0.05, hp(G.whoosh(0.5, R, 0.1, 1500, 5000, 0.5, 0.1, 0.4), 1200), -14, 0.1, "scroll unrolled")
# wax: camera flash pops, pen
a, b = SHOT["wax"]
bed(a, b, st(sum(G.babble(b - a, R, 140 + 40 * k, 1.1) for k in range(3))), -28, 0.3, 0.3, "museum murmur")
ev(W(178) + 0.1, hp(G.whoosh(0.6, R, 0.2, 2500, 6000, 0.5, 0.2, 0.5), 2000), -14, 0.1, "signing")
ev(W(180), coin(R), -12, 0.3, "sold: coin")
# lux: birds, a warm evening
a, b = SHOT["lux"]
bed(a, b, G.bird_chirps(b - a, R, 0.6, "blackbird"), -16, 0.5, 1.2, "Luxembourg evening birds")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
BEAT = 0.5  # 120 bpm march
MARCH = [("Bb", [46, 58, 62, 65]), ("F", [41, 57, 60, 65]), ("F", [41, 57, 60, 63]), ("Bb", [46, 58, 62, 65]),
         ("Eb", [51, 58, 63, 67]), ("Bb", [46, 58, 62, 65]), ("F", [41, 57, 60, 63]), ("Bb", [46, 58, 62, 65])]
FIFE = [70, 72, 74, 70, 77, 75, 74, 72, 74, 72, 70, 69, 70, None, 65, None,
        75, 74, 72, 75, 74, 72, 70, 74, 72, 70, 69, 72, 70, None, None, None]
def march(t0, t1, fife=True, snare=True, gain=1.0, start=0):
    k = 0
    while t0 + k * BEAT < t1 - 0.05:
        t = t0 + k * BEAT; kk = k + start; ch = MARCH[(kk // 4) % 8][1]
        if kk % 2 == 0: note(I.brass(m(ch[0] - 12), 0.32, 0.8, R, "tuba"), t, 0.6 * gain, -0.1)
        else: note(I.brass(m(ch[1 + kk % 3] - 12), 0.22, 0.6, R, "horn"), t, 0.35 * gain, 0.2)
        if snare:
            note(I.snare(0.6 if kk % 2 == 0 else 0.4, R), t, 0.32 * gain, 0.1)
            if kk % 4 == 3: note(I.snare(0.35, R), t + BEAT / 2, 0.25 * gain, 0.1)
        if fife:
            f1 = FIFE[(kk * 2) % 32]; f2 = FIFE[(kk * 2 + 1) % 32]
            if f1: note(I.fife(m(f1 + 12), BEAT * 0.45, 0.6, R), t, 0.22 * gain, -0.25)
            if f2: note(I.fife(m(f2 + 12), BEAT * 0.45, 0.55, R), t + BEAT / 2, 0.2 * gain, -0.25)
        k += 1
    return k
def pizz(t0, t1, chords, beat=0.6, gain=1.0, glock=None):
    k = 0
    while t0 + k * beat < t1 - 0.05:
        t = t0 + k * beat; ch = chords[(k // 4) % len(chords)]
        note(I.pluck(m(ch[0] - 12 if k % 2 == 0 else ch[0]), 0.6, R, 0.6), t, 0.6 * gain, -0.2)
        note(I.pluck(m(ch[1 + k % 3]), 0.45, R, 0.4, 0.7), t + beat / 2, 0.4 * gain, 0.25)
        if glock and glock[k % len(glock)]: note(I.glock(m(glock[k % len(glock)]), 0.4, R, 1.0), t, 0.3 * gain, 0.1)
        k += 1
# 1) hook: the march, full
march(0, SHOT["hook"][1])
note(I.cymbal(0.8, R), SHOT["hook"][1], 0.45)
# 2) voigt + junk: a hard-up shoemaker, D minor plucks; brightens to F when he buys the uniform
DM = [[50, 57, 62, 65], [46, 58, 62, 65], [45, 57, 61, 64], [50, 57, 62, 65]]
pizz(SHOT["voigt"][0], W(36), DM, 0.6, 0.8)
note(I.brass(m(58), 0.25, 0.7, R, "stab"), W(36) - LEAD, 0.4, 0.2); note(I.brass(m(62), 0.25, 0.7, R, "stab"), W(36) - LEAD, 0.35, -0.2)
pizz(W(36), SHOT["junk"][1], [[53, 57, 60, 65], [46, 58, 62, 65]], 0.5, 0.8, [77, None, 74, None, 72, 74, 77, None])
# 3) squad: snare-only march until the halt, then a brass stab on "takes command"
k0 = 0
t = SHOT["squad"][0]
while t < W(42) + 0.1:
    note(I.snare(0.5, R), t, 0.3); t += BEAT / 2 if int((t - SHOT["squad"][0]) / (BEAT / 2)) % 4 == 3 else BEAT
for nt, g in [(58, 0.5), (62, 0.4), (65, 0.4), (70, 0.35)]: note(I.brass(m(nt - 12), 0.5, 0.9, R, "stab"), W(49) - LEAD, g, R.uniform(-0.3, 0.3))
march(W(51) - 0.1, SHOT["train"][1], fife=True, snare=False, gain=0.7)
# 4) hall + cash: march with snare, tense; a brass hit on the arrest; a happy flourish on the money
march(SHOT["hall"][0], SHOT["cash"][1], fife=False, gain=0.8, start=8)
note(I.timpani(m(34), 0.9, R, 1.5), W(78) - LEAD, 0.8); note(I.cymbal(0.7, R), W(78) - LEAD, 0.35)
for k, nt in enumerate([70, 74, 77, 82]): note(I.glock(m(nt), 0.3, R, 1.0), W(86) + 0.12 * k, 0.4)
# 5) order: a prim fife fanfare; then the sad trombone on "passport office"
for k, nt in enumerate([70, 74, 77, 74, 82]): note(I.fife(m(nt + 12), 0.22 if k < 4 else 0.6, 0.6, R), SHOT["order"][0] + 0.15 + 0.22 * k, 0.25)
for k, nt in enumerate([55, 54, 53, 50]): note(I.brass(m(nt), 0.45 if k < 3 else 1.1, 0.7, R, "horn", fall=-60 if k == 3 else 0), W(110) - LEAD + 0.42 * k, 0.5)
# 6) vest: jaunty plucks; prussia: the full march again, grand
pizz(SHOT["vest"][0] + 0.2, SHOT["vest"][1], [[46, 58, 62, 65], [51, 58, 63, 67], [41, 57, 60, 63], [46, 58, 62, 65]], 0.5, 0.8, [74, None, 77, None, 75, 74, 72, None])
march(SHOT["prussia"][0], SHOT["prussia"][1], gain=1.0, start=0)
# 7) station: tiptoe plucks into the vanishing; caught: tense low; prison: sad
for k in range(int((SHOT["station"][1] - SHOT["station"][0]) / 0.3)): note(I.pluck(m([62, 65, 69, 65][k % 4]), 0.25, R, 0.25, 0.8), SHOT["station"][0] + 0.3 * k, 0.35, 0.3)
note(I.glock(m(86), 0.5, R, 1.5), W(143) - LEAD, 0.4)
note(I.pad([m(38), m(45), m(50), m(53)], SHOT["caught"][1] - SHOT["caught"][0] + 0.3, 0.45, R, 0.3, 0.4, 700), SHOT["caught"][0], 0.5)
for t in np.arange(SHOT["caught"][0], SHOT["caught"][1], 0.5): note(I.timpani(m(38), 0.35, R, 0.8), t, 0.35)
note(I.pad([m(50), m(53), m(57)], SHOT["prison"][1] - SHOT["prison"][0] + 0.4, 0.4, R, 0.2, 0.5, 700), SHOT["prison"][0], 0.5)
for k, nt in enumerate([69, 65, 62]): note(I.glock(m(nt), 0.35, R, 1.5), SHOT["prison"][0] + 0.2 + 0.45 * k, 0.35)
# 8) laugh: oom-pah comedy; a fanfare for the Kaiser's pardon
march(SHOT["laugh"][0], W(168) - 0.1, fife=True, gain=0.7, start=16)
for k, nt in enumerate([70, 74, 77, 82]): note(I.brass(m(nt - 12), 0.28 if k < 3 else 0.9, 0.9, R, "stab"), W(168) - LEAD + 0.18 * k, 0.45)
# 9) wax: a music-box waltz
wt = [77, 74, 70, 74, 77, 82, 81, 77, 75, 72, 74, 70]
for k, t in enumerate(np.arange(SHOT["wax"][0], SHOT["wax"][1] - 0.1, 0.36)): note(I.musicbox(m(wt[k % 12]), 0.6, R) if hasattr(I, "musicbox") else I.glock(m(wt[k % 12]), 0.3, R, 1.0), t, 0.4, 0.1)
# 10) lux: the march theme, slower and warm, and a final chord on "Luxembourg"
BEAT = 0.6
march(SHOT["lux"][0], W(194) - 0.05, fife=True, snare=False, gain=0.75, start=0)
note(I.pad([m(46), m(53), m(58), m(62), m(65)], DUR - W(194), 0.5, R, 0.1, 1.5), W(194), 0.7)
for nt in [58, 62, 65]: note(I.brass(m(nt - 12), 1.6, 0.7, R, "horn"), W(194), 0.35)
note(I.glock(m(82), 0.5, R, 2.5), W(194), 0.45)
note(I.timpani(m(34), 0.8, R, 2.5), W(194), 0.6)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "koepenick", "voice", "voice.wav"))
v = signal.resample_poly(v, SR, vsr, axis=-1) if vsr != SR else v
voice = np.zeros((2, N)); vv = st(v)[:, :N]; voice[:, : vv.shape[1]] = vv
ir = make_ir(1.4, 7)
mus = mus + 0.18 * convolve_st(mus, ir)
sfx = sfx + 0.10 * convolve_st(sfx, make_ir(0.9, 8))
LV = integrated(voice)
# speech key from words.json: duck music -3 dB while the voice speaks (80 ms attack, 300 ms release)
key = np.zeros(N)
for w in WD: key[ns(w["s"] - 0.08): ns(w["e"] + 0.3)] = 1
key = np.convolve(key, np.ones(ns(0.08)) / ns(0.08), "same")
mus *= dbg(-3.0 * key)[None, :]
mus *= dbg((LV - 13 + 3) - integrated(mus))       # bed -13 LU, +3 dB standard
sfx *= dbg((LV - 6 - 4) - integrated(sfx))        # effects stem, -6 dB standard
mix = voice + mus + sfx
mix *= dbg(-16.0 - integrated(mix))
# simple look-ahead peak limiter to -1.2 dBTP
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
OUT = HERE
write_wav(os.path.join(OUT, "mix.wav"), mix)
write_wav(os.path.join(OUT, "stem_music.wav"), mus); write_wav(os.path.join(OUT, "stem_sfx.wav"), sfx)
with open(os.path.join(OUT, "cues.md"), "w") as f:
    f.write(f"# Köpenick short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
