# Sound for "Lighter Than Air" (the Hindenburg, 1937): synthesized SFX (event table locked to the picture: words.json +
# the same time constants as src/videos/hindenburg/story.ts / cast.ts) + an original score, mixed under the Kokoro voice.
# Reuses the bridge short's generators (dsp / sfx_gen / instruments). Mix standard: voice unchanged, music +3 dB
# (bed -10 LU under the voice, ducked -3 dB while it speaks), SFX -6 dB; master -16 LUFS, <= -1 dBTP, 48 kHz 24-bit.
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
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "hindenburg", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
WE = lambda i: WD[max(0, min(i, len(WD) - 1))]["e"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.2) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("hook2", 13), ("est", 21), ("balloon", 37), ("helium", 60), ("depot", 68), ("hydrogen", 80), ("smoke", 90), ("ropes", 106),
        ("flame", 114), ("fire", 120), ("escape", 140), ("memorial", 166), ("newsreel", 176), ("today", 185)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)
T_FLAME = W(119) - 0.08

R = rng(1937)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))

def fire_roar(dur, r, level=1.0, crackle=1.0):
    """a big gas fire: low turbulent roar with slow surges, a hissing top, and crackles/pops"""
    n = ns(dur)
    sw = 0.6 + 0.4 * smooth_noise(n, r, 0.9)
    rum = lp(colored(n, r, 1.3), 220, 2) * 3.0 * sw
    hiss = bp(colored(n, r, 0.3), 1200, 6000, 2) * 0.35 * (0.6 + 0.4 * smooth_noise(n, r, 3.0))
    y = rum + hiss
    k = 0.0
    while k < dur - 0.05:
        i = ns(k); m = ns(0.02)
        pop = hp(r.standard_normal(m), 1500) * np.exp(-np.arange(m) / (0.003 * SR)) * r.uniform(0.6, 2.0) * crackle
        y[i:i + m] += pop[: max(0, min(m, n - i))]
        k += r.exponential(0.06)
    return np.stack([y * (1 + 0.12 * smooth_noise(n, r, 0.4)), y * (1 - 0.12 * smooth_noise(n, r, 0.4))]) * level
def boom(r, f=40, dur=2.6):
    t = np.arange(ns(dur)) / SR
    return (np.sin(2 * np.pi * f * (1 - 0.25 * t) * t) * np.exp(-t / 0.7) * (1 - np.exp(-t / 0.004))
            + lp(r.standard_normal(len(t)), 400, 2) * np.exp(-t / 0.35) * 1.8)
def engines(dur, r, level=1.0):
    """four diesel engine cars heard from the ground: a low throb with propeller beating"""
    n = ns(dur); t = np.arange(n) / SR
    y = np.zeros(n)
    for f, ph in [(38, 0), (39.3, 1.0), (41.1, 2.0), (37.2, 3.0)]:
        y += np.sin(2 * np.pi * f * t + ph) * (0.6 + 0.4 * np.sin(2 * np.pi * (f / 6.3) * t))
    y = lp(y + 0.6 * lp(colored(n, r, 1.0), 300), 500) * (0.8 + 0.2 * smooth_noise(n, r, 0.3))
    return st(y) * level
def thunder(r, dur=3.5):
    n = ns(dur); t = np.arange(n) / SR
    return lp(colored(n, r, 1.5), 180, 2) * 3.0 * np.exp(-t / 1.2) * (1 - np.exp(-t / 0.3)) * (0.6 + 0.4 * smooth_noise(n, r, 4))
def rain(dur, r):
    n = ns(dur)
    return st(bp(colored(n, r, 0.2), 800, 7000, 2) * 0.25) + st(G.bubbles(dur, r, 30, 2500, 6000, (0.002, 0.006)) * 0.4)
def click(r, f=2400):
    t = np.arange(ns(0.05)) / SR
    return np.sin(2 * np.pi * f * t) * np.exp(-t / 0.004) + hp(r.standard_normal(len(t)), 3000) * np.exp(-t / 0.002) * 0.5
def projector(dur, r):
    """newsreel cameras cranking: a fast mechanical clatter (24 fps shutter) with a motor whine"""
    n = ns(dur); t = np.arange(n) / SR
    y = np.zeros(n); per = 1 / 24.0; k = 0.0
    while k < dur:
        i = ns(k); m = ns(0.012)
        y[i:i + m] += (hp(r.standard_normal(m), 2000) * np.exp(-np.arange(m) / (0.002 * SR)))[: max(0, min(m, n - i))]
        k += per
    y += 0.08 * np.sin(2 * np.pi * 420 * t)
    return st(y)

# ---------------- SFX event table ----------------
# hook: the fire, gasps
a, b = SHOT["hook"]
bed(a, SHOT["hook2"][1], fire_roar(SHOT["hook2"][1] - a, R, 1.0), -2, 0.05, 0.1, "hook: fire roar")
ev(0.05, boom(R, 36, 3.0), -4, 0, "hook: whoomp")
for k in range(4): ev(0.6 + k * 0.8 + R.uniform(0, 0.3), G.whoa(R), -12, R.uniform(-0.6, 0.6), "hook: crowd gasps")
a, b = SHOT["hook2"]
for k in range(10): ev(a + 0.2 + k * 0.27, G.stroll_step(R, 0.4), -12, R.uniform(-0.4, 0.4), "hook2: running feet")
# afternoon: engines overhead, crowd murmur, breeze
a, b = SHOT["est"][0], SHOT["hydrogen"][1]
bed(a, b, engines(b - a, R), -6, 0.6, 0.4, "airship engines overhead")
bed(a, SHOT["helium"][1], st(sum(G.babble(SHOT["helium"][1] - a, R, 110 + 40 * k, 1.0) for k in range(3))), -20, 0.5, 0.4, "crowd murmur")
bed(a, b, G.breeze(b - a, R, 0.6), -16, 0.5, 0.4, "breeze over the field")
ev(W(57) - 0.05, G.swing_squeak(R, 0.5), -16, 0.3, "balloon rubber squeak (tug up)")
ev(W(77) - 0.05, G.whoosh(0.4, R, 0.1, 600, 2400, 0.6, 0.1, 0.3), -16, 0, "head shake")
ev(W(89) - 0.05, lp(G.whoosh(0.9, R, 0.12, 150, 1200), 1500) * 2.5, -6, 0, "it burns: whoomp")
# smoking room: muffled, door, lighter
a, b = SHOT["smoke"]
bed(a, b, lp(engines(b - a, R), 300), -12, 0.3, 0.3, "smoke: engines through the hull")
ev(W(100) - 0.1, G.push_thump(R), -10, -0.3, "airlock door")
ev(W(104) - 0.08, click(R), -10, 0.1, "lighter click")
ev(W(104), bp(colored(ns(0.6), R, 0.2), 2000, 5000) * np.exp(-np.arange(ns(0.6)) / (0.25 * SR)) * 0.4, -14, 0.1, "lighter coil hiss")
# landing: drizzle, distant thunder, ropes
a, b = SHOT["ropes"][0], SHOT["flame"][1]
bed(a, b, rain(b - a, R), -14, 0.4, 0.3, "drizzle")
bed(a, b, engines(b - a, R, 0.7), -10, 0.4, 0.2, "engines idling")
ev(a + 0.3, thunder(R), -6, -0.4, "distant thunder")
ev(W(112) + 0.75, G.push_thump(R), -8, 0.2, "rope hits the sand")
ev(W(112) + 0.85, G.push_thump(R), -10, -0.2, "second rope")
ev(T_FLAME, lp(G.whoosh(0.6, R, 0.15, 200, 1400), 2000), -8, 0, "the first flame (small whump)")
# the fire
a, b = SHOT["fire"]
bed(W(120) - 0.1, SHOT["escape"][1], fire_roar(SHOT["escape"][1] - W(120) + 0.1, R, 1.0), -1, 0.4, 1.2, "fire roar")
ev(W(130) - 0.03, boom(R, 34, 3.5), 0, 0, "FIREBALL whoomp")
ev(W(130) - 0.03, G.whoosh(1.6, R, 0.3, 120, 1500, 0.9, 0.6), -3, 0, "fireball rush")
for k in range(6): ev(W(130) + 0.2 + k * 0.45 + R.uniform(0, 0.2), G.whoa(R), -11, R.uniform(-0.7, 0.7), "crowd screams")
ev(W(133) - 0.1, G.creak(1.6, R, 18, 30, G.CHAIN, [(0, 0), (0.1, 1), (0.8, 0.7), (1, 0)], 0.2, 0.03, 0.45), -4, -0.2, "frame groans as the tail sinks")
ev(W(133) + 0.2, boom(R, 48, 1.4), -6, -0.2, "tail hits the sand")
ev(W(137) - 0.03, boom(R, 40, 2.6), -1, 0.1, "NOSE HITS THE GROUND")
ev(W(137) + 0.05, G.timber_tear(R, 1.2), -6, 0.2, "frame crumples")
# escape: jumpers land, crew runs in
for k in range(6): ev(W(151) - 0.1 + k * 0.38 + 0.9, G.push_thump(R), -12, R.uniform(-0.5, 0.5), "jumper lands")
for k in range(12): ev(W(158) + k * 0.2, G.stroll_step(R, 0.5), -10, 0.3, "crew running in")
ev(W(158), G.oof(R, "oh"), -14, 0.4, "crew shout")
# memorial: wind + embers
a, b = SHOT["memorial"]
bed(a, b, G.breeze(b - a, R, 0.6), -14, 0.6, 0.6, "dusk wind")
bed(a, b, fire_roar(b - a, R, 0.25, 0.5), -12, 0.6, 0.6, "embers")
# newsreel
a, b = SHOT["newsreel"]
bed(a, b, projector(b - a, R), -14, 0.2, 0.3, "newsreel cameras cranking")
bed(a, b, fire_roar(b - a, R, 0.6), -8, 0.2, 0.5, "fire beyond")
# today
a, b = SHOT["today"]
bed(a, b, G.bird_chirps(b - a, R, 0.6, "blackbird"), -14, 0.6, 1.2, "birds today")
bed(a, b, G.breeze(b - a, R, 0.4), -20, 0.6, 1.2, "breeze")
bed(a, b, engines(b - a, R, 0.4), -18, 0.8, 1.2, "blimp engine hum")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
# 1) hook: low tense pad + slow timpani, A minor; snare roll into the flash
ha, hb = 0.0, SHOT["est"][0]
note(I.pad([m(45), m(52), m(57), m(60)], hb, 0.5, R, 0.3, 0.4, 700), 0.0, 0.7)
for t in np.arange(0.0, hb - 0.5, 1.4): note(I.timpani(m(33), 0.6, R, 2.0), t, 0.6)
for tv, v in I.snare_roll(hb - 1.2, hb, 0.2, 0.8, R): note(I.snare(v, R, 0.2, buzz=True), tv, 0.3)
note(I.cymbal(0.7, R), hb, 0.45)
# 2) the afternoon: a gentle 1930s waltz in F major (3/4, 0.55 s beats), glock tune, from est to the smoking room
beat = 0.55
wal = [("F", [41, 60, 65, 69]), ("Dm", [38, 62, 65, 69]), ("Bb", [46, 62, 65, 70]), ("C", [48, 60, 64, 67])]
tune = [72, 74, 76, 77, None, 76, 74, 72, 69, None, 70, 72]
t0, t1 = SHOT["est"][0], SHOT["ropes"][0]
k = 0
while t0 + k * beat < t1 - 0.3:
    t = t0 + k * beat; ch = wal[(k // 3) % 4][1]
    if k % 3 == 0: note(I.pluck(m(ch[0]), 0.6, R, 0.8), t, 0.6, -0.2)
    else: note(I.pluck(m(ch[1 + k % 3]), 0.4, R, 0.4, 0.7), t, 0.4, 0.2)
    nt = tune[k % 12]
    if nt and k % 1 == 0 and SHOT["balloon"][0] <= t < SHOT["depot"][0]: note(I.glock(m(nt), 0.35, R, 1.0), t, 0.3, 0.1)
    if nt and SHOT["smoke"][0] <= t: note(I.vibes(m(nt), 0.4, R, 1.2), t, 0.3, 0.1)
    k += 1
# depot "no": two low plucks
for k2, nt in enumerate([50, 45]): note(I.pluck(m(nt), 0.7, R, 0.6), W(77) + k2 * 0.3, 0.5, -0.2)
# 3) landing: suspense, low pad + ticking pluck that stops dead on the flame
note(I.pad([m(40), m(47), m(52), m(55)], T_FLAME - SHOT["ropes"][0], 0.45, R, 0.8, 0.05, 600), SHOT["ropes"][0], 0.6)
t = SHOT["ropes"][0]; d = 0.55
while t < T_FLAME - 0.05:
    note(I.pluck(m(64), 0.45, R, 0.25, 0.8), t, 0.35, 0.3); t += d; d = max(0.18, d * 0.95)
# 4) the fire: timpani hits on the big moments, low drone, brass on the fireball
note(I.timpani(m(33), 1.0, R, 3.0), W(130) - 0.03, 0.9); note(I.cymbal(1.0, R, 3.0), W(130) - 0.03, 0.5)
note(I.brass(m(45), 1.6, 0.9, R, "horn"), W(130), 0.5, -0.2); note(I.brass(m(52), 1.6, 0.8, R, "horn"), W(130), 0.4, 0.2)
note(I.timpani(m(33), 0.9, R, 2.5), W(137) - 0.03, 0.8)
fa, fb = SHOT["fire"][0], SHOT["escape"][1]
note(I.pad([m(33), m(40), m(45)], fb - fa, 0.45, R, 1.0, 1.0, 500), fa, 0.55)
# 5) memorial + newsreel: somber, slow glock over a pad in A minor
ma, mb = SHOT["memorial"][0], SHOT["newsreel"][1]
note(I.pad([m(45), m(48), m(52), m(57)], mb - ma + 0.5, 0.4, R, 0.8, 0.8, 700), ma, 0.6)
for k2, nt in enumerate([69, 64, 60, 62, 64]): note(I.glock(m(nt), 0.35, R, 2.0), ma + 0.4 + k2 * 0.85, 0.35)
# 6) today: the waltz returns in F major, brighter, ending on a full chord
ta, tb = SHOT["today"][0], DUR
k = 0
while ta + k * beat < WE(196) - 0.2:
    t = ta + k * beat; ch = wal[(k // 3) % 4][1]
    if k % 3 == 0: note(I.pluck(m(ch[0]), 0.6, R, 0.8), t, 0.6, -0.2)
    else: note(I.pluck(m(ch[1 + k % 3]), 0.4, R, 0.4, 0.7), t, 0.4, 0.2)
    nt = tune[k % 12]
    if nt: note(I.glock(m(nt), 0.35, R, 1.2), t, 0.35)
    k += 1
note(I.pad([m(41), m(53), m(60), m(65), m(69)], DUR - WE(196) + 0.2, 0.5, R, 0.1, 1.5), WE(196) - 0.2, 0.7)
note(I.glock(m(77), 0.5, R, 2.5), WE(196) - 0.2, 0.5)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "hindenburg", "voice", "voice.wav"))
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
    f.write(f"# Hindenburg short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
