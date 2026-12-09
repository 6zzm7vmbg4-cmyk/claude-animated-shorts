# Sound for "The Great Molasses Flood": synthesized SFX (event table locked to the picture: words.json + the same
# time constants as src/videos/molasses/story.ts / cast.ts) + an original score, mixed under the Kokoro voice.
# Reuses the bridge short's generators (dsp / sfx_gen / instruments). Mix standard: voice unchanged, music +3 dB
# (bed -10 LU under the voice, ducked -3 dB while it speaks), SFX -6 dB; master -15 LUFS, <= -1 dBTP, 48 kHz 24-bit.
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
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "molasses", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.2) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
TB = W(103) - 0.05
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("est", 18), ("build", 41), ("paint", 56), ("cold", 71), ("mild", 76), ("groan", 83), ("burst", 96), ("run", 105),
        ("shed", 113), ("el", 129), ("frost", 137), ("stuck", 155), ("memorial", 174), ("company", 177), ("court", 181), ("stamp", 186), ("summer", 200)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)
RIVETS = [W(92), W(92) + 0.17, W(94), W(94) + 0.11, W(94) + 0.22, W(94) + 0.33, W(95), W(95) + 0.12, W(95) + 0.24]
Rf = lambda s: 0 if s <= 0 else 13.7 + 72 * (1 - math.exp(-s / 6.5))
front = lambda s: math.sqrt(max(0, Rf(s) ** 2 - 28 ** 2))

R = rng(1919)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))

def roar(dur, r, level=1.0):
    """the molasses wave: a low thick rumble + gloopy surging (lowpassed noise with slow swells) + wet slaps"""
    n = ns(dur); t = np.arange(n) / SR
    nz = colored(n, r, 1.2)
    sw = 0.65 + 0.35 * smooth_noise(n, r, 0.7)
    rum = lp(nz, 140, 2) * 3.5 * sw
    body = bp(colored(n, r, 0.8), 180, 900, 2) * 0.9 * (0.6 + 0.4 * smooth_noise(n, r, 2.3))
    y = rum + body
    k = 0.0
    while k < dur - 0.3:  # gloops
        g = G.bubbles(0.3, r, 6, 90, 420, (0.03, 0.09))
        i = ns(k); y[i:i + len(g)] += 0.9 * g[: max(0, min(len(g), n - i))]
        k += r.uniform(0.12, 0.35)
    return np.stack([y * (1 + 0.15 * smooth_noise(n, r, 0.5)), y * (1 - 0.15 * smooth_noise(n, r, 0.5))]) * level
def boom(r, f=42, dur=2.2):
    t = np.arange(ns(dur)) / SR
    return (np.sin(2 * np.pi * f * (1 - 0.25 * t) * t) * np.exp(-t / 0.6) * (1 - np.exp(-t / 0.004))
            + lp(r.standard_normal(len(t)), 300, 2) * np.exp(-t / 0.25) * 1.5)
def ping(r, f=None):  # rivet hammered: short metallic ring
    return G.clink(r, f or r.uniform(1400, 2100), 0.25, 1.2)
def plop(r):
    return lp(G.bubbles(0.5, r, 10, 120, 500, (0.05, 0.12)), 1500)

# ---------------- SFX event table ----------------
a, b = SHOT["hook"]
bed(a, b, roar(b - a, R, 1.0), -3, 0.05, 0.05, "hook: wave roar")
for k in range(5): ev(0.4 + k * 0.9 + R.uniform(0, 0.3), G.whoa(R), -14, R.uniform(-0.6, 0.6), "hook: running people whoa")
ev(0.0, G.whoosh(1.2, R, 0.2, 200, 1400), -8, 0, "hook: wave whoosh in")
a, b = SHOT["est"]
bed(a, SHOT["groan"][1], G.breeze(SHOT["groan"][1] - a, R, 0.8), -10, 0.2, 0.4, "January harbour wind")
bed(a, b, st(lp(G.water_bed(b - a, R, 0.4), 2500)), -16, 0.2, 0.3, "harbour water")
a, b = SHOT["build"]
for k in range(3):
    n = 0
    while True:
        t = (n + 0.2 - k * 0.37) / 2.6 + 0.0
        n += 1
        if t < a: continue
        if t >= b: break
        ev(t, ping(R), -11 - 3 * k, [-0.3, 0.4, 0.0][k], "build: rivet hammer")
bed(a, b, G.bird_chirps(b - a, R, 0.4), -18, 0.3, 0.3, "build: summer birds 1915")
ev(W(47) - 0.05, ping(R, 900), -14, -0.2, "bucket tap")
a, b = SHOT["paint"]
for k in range(int((b - a) * 1.5)): ev(a + 0.3 + k / 1.5 + R.uniform(0, 0.1), plop(R), -20, 0.2, "paint: drips")
for k in range(4): ev(W(65) - 0.1 + k * 0.35, G.whoosh(0.3, R, 0.12, 900, 3000, 0.6, 0.1, 0.4), -18, -0.2, "paint: brush strokes")
a, b = SHOT["cold"]
bed(a, b, G.breeze(b - a, R, 1.4, 0.35, 1400), -8, 0.2, 0.4, "cold: biting wind")
a, b = SHOT["mild"]
bed(a, b, G.bird_chirps(b - a, R, 0.7), -16, 0.3, 0.3, "mild: birds")
bed(a, b, st(G.bubbles(b - a, R, 5, 1500, 3500)), -26, 0.3, 0.3, "mild: snowmelt drips")
a, b = SHOT["groan"]
gr = G.creak(TB - W(84), R, 30, 55, G.TIMBER, [(0, 0), (0.3, 0.6), (0.85, 1), (1, 0.6)], 0.15, 0.02, 0.5)
ev(W(84) - 0.1, gr, -4, 0.0, "groan: tank wall groans")
ev(W(84) + 0.4, G.chain_groan(min(4.0, TB - W(84) - 0.4), R, 0.2, 1.0), -10, 0.2, "groan: steel strain")
for k, t in enumerate(RIVETS): ev(t, G.bolt_snap(R)[: ns(0.6)], -6, R.uniform(-0.5, 0.5), "rivet pops")
# burst
ev(TB, G.bolt_snap(R), 0, 0.0, "BURST: steel tears")
ev(TB, boom(R), 0, 0.0, "BURST: boom")
ev(TB + 0.05, G.timber_tear(R, 1.2), -4, 0.3, "BURST: plates rip")
ev(TB + 0.1, G.whoosh(1.5, R, 0.35, 150, 1200, 0.9, 0.5), -4, 0, "BURST: release whoosh")
bed(TB + 0.2, SHOT["el"][1], roar(SHOT["el"][1] - TB - 0.2, R, 1.0), -2, 0.4, 0.5, "flood roar")
# runner footsteps until the wave takes him (same loop as cast.ts)
t0 = SHOT["run"][0]; x = 29.5 + 3.6 * (t0 - W(105)); tc = None; tt = t0
while tt < SHOT["run"][1]:
    if front(tt - TB) > x - 2.2: tc = tt; break
    x = 29.5 + 3.6 * (tt - W(105)); tt += 1 / FPS
t = t0
while t < (tc or SHOT["run"][1]):
    ev(t, G.stroll_step(R, 0.3), -8, 0.1, "runner steps"); t += 1 / 4.5
if tc:
    ev(tc, plop(R) * 3, -2, 0, "runner swallowed: gloop"); ev(tc, lp(G.whoosh(0.8, R, 0.1, 100, 600), 900), -4, 0, "swallow whoosh")
ev(W(128) - 0.03, G.wood_crack(R), 0, 0.3, "shed smashed")
ev(W(128), G.timber_tear(R, 0.9), -4, 0.4, "shed splinters")
ev(W(128) - 0.03, boom(R, 55, 1.2), -6, 0, "wave hits like a wall")
ev(W(130), G.creak(1.6, R, 18, 30, G.CHAIN, [(0, 0), (0.1, 1), (0.8, 0.7), (1, 0)], 0.2, 0.03, 0.45), -2, -0.2, "el steel bends")
ev(W(130) + 0.5, G.bolt_snap(R), -8, -0.3, "el bolt shears")
a, b = SHOT["frost"]
bed(a, b, G.breeze(b - a, R, 0.6), -14, 0.4, 0.4, "frost: quiet wind")
for k in range(14): ev(a + 0.4 + k * (b - a - 0.8) / 14, I.glock(I.m2f(96 + (k * 5) % 12), 0.25, R, 0.6), -24, R.uniform(-0.7, 0.7), "frost glints")
a, b = SHOT["stuck"]
bed(a, b, st(lp(G.bubbles(b - a, R, 3, 80, 300, (0.05, 0.15)), 900)), -8, 0.3, 0.3, "stuck: thick gloops")
for k, t in enumerate([a + 0.5, a + 1.3, a + 2.4, a + 3.6]): ev(t, G.oof(R, ["ugh", "oh", "oof", "ugh"][k]), -12, R.uniform(-0.5, 0.5), "stuck: struggling")
for t in np.arange(W(169) - 0.1, b, 0.8): ev(t, plop(R) * 2, -10, 0.3, "rescuers: boots sucked in")
a, b = SHOT["memorial"]
bed(a, b, G.breeze(b - a, R, 0.5), -16, 0.6, 0.6, "memorial: wind")
a, b = SHOT["company"]
bed(a, SHOT["court"][1], st(sum(G.babble(SHOT["court"][1] - a, R, 110 + 30 * k, 1.0) for k in range(3))), -24, 0.4, 0.4, "murmur")
ev(W(184) - 0.05, G.hammer_hit(R, 1.2), -6, 0, "gavel")
ev(W(184) + 0.3, G.hammer_hit(R, 1.0), -9, 0, "gavel")
a, b = SHOT["stamp"]
bed(a, b, G.breeze(b - a, R, 0.5), -18, 0.3, 0.3, "wharf breeze")
ev(W(191), hp(G.whoosh(0.7, R, 0.2, 2500, 6000, 0.5, 0.2, 0.5), 2000), -16, 0.1, "pen scratch")
ev(W(193) - 0.07, G.push_thump(R), -2, 0, "STAMP")
a, b = SHOT["summer"]
bed(a, b, G.bird_chirps(b - a, R, 0.8, "blackbird"), -14, 0.5, 1.2, "summer birds")
bed(a, b, G.breeze(b - a, R, 0.4), -20, 0.5, 1.2, "summer air")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
# 1) hook: tense brass stabs + timpani on D, 120 bpm, rolls into the flash
for k in range(int(SHOT["hook"][1] / 0.5)):
    t = k * 0.5
    if k % 2 == 0: note(I.timpani(m(38), 0.7, R), t, 0.7)
    if k % 4 == 0: note(I.brass(m(50), 0.35, 0.8, R, "stab"), t, 0.5, -0.2); note(I.brass(m(53), 0.35, 0.7, R, "stab"), t, 0.4, 0.2)
for tv, v in I.snare_roll(SHOT["hook"][1] - 1.5, SHOT["hook"][1], 0.2, 0.8, R): note(I.snare(v, R, 0.2, buzz=True), tv, 0.35)
note(I.cymbal(0.8, R), SHOT["hook"][1], 0.5)
# 2) setting (est .. paint): a jaunty plucked ostinato in D minor / F, 100 bpm, glock tune on top
beat = 0.6
prog = [("Dm", [50, 57, 62, 65]), ("Bb", [46, 58, 62, 65]), ("F", [53, 57, 60, 65]), ("A", [45, 57, 61, 64])]
tune = [74, 77, 76, 74, 72, 74, 69, None, 74, 77, 79, 77, 76, 74, 73, None]
t0, t1 = SHOT["est"][0], SHOT["cold"][0]
k = 0
while t0 + k * beat < t1:
    t = t0 + k * beat; ch = prog[(k // 8) % 4][1]
    note(I.pluck(m(ch[0] - 12 if k % 2 == 0 else ch[0]), 0.6, R, 0.6), t, 0.7, -0.2)
    note(I.pluck(m(ch[1 + k % 3]), 0.45, R, 0.4, 0.7), t + beat / 2, 0.45, 0.25)
    nt = tune[k % 16]
    if nt and SHOT["build"][0] <= t: note(I.glock(m(nt), 0.4, R, 1.0), t, 0.35, 0.1)
    k += 1
# 3) cold -> mild: sparse; mild turns warm (pad D major)
note(I.pad([m(50), m(57), m(62), m(65)], SHOT["cold"][1] - SHOT["cold"][0], 0.35, R, 0.4, 0.6), SHOT["cold"][0], 0.5)
note(I.pad([m(50), m(57), m(62), m(66)], SHOT["mild"][1] - SHOT["mild"][0], 0.4, R, 0.6, 0.6), SHOT["mild"][0], 0.55)
# 4) groan: rising tension, ticking pluck accelerating into the burst, then silence
note(I.pad([m(38), m(50), m(51)], TB - SHOT["groan"][0], 0.5, R, 1.5, 0.05), SHOT["groan"][0], 0.6)
t = SHOT["groan"][0]; d = 0.5
while t < TB - 0.05:
    note(I.pluck(m(62), 0.5, R, 0.25, 0.8), t, 0.4, 0.3); t += d; d = max(0.12, d * 0.93)
note(I.timpani(m(38), 1.0, R, 3.0), TB, 0.9); note(I.cymbal(1.0, R, 3.0), TB, 0.6)
# 5) the flood: low drone + slow timpani pulse from the shed through stuck
fa, fb = SHOT["shed"][0], SHOT["stuck"][1]
note(I.pad([m(38), m(45), m(50)], fb - fa, 0.45, R, 1.0, 1.0, 600), fa, 0.6)
for t in np.arange(fa, fb, 1.2): note(I.timpani(m(38), 0.4, R, 1.6), t, 0.4)
note(I.timpani(m(38), 0.9, R, 2.5), W(128) - 0.03, 0.8)
# 6) memorial: somber, slow glock over a pad
ma, mb = SHOT["memorial"]
note(I.pad([m(50), m(53), m(57)], mb - ma + 0.5, 0.4, R, 0.8, 0.8, 700), ma, 0.6)
for k, nt in enumerate([69, 65, 62]): note(I.glock(m(nt), 0.35, R, 2.0), ma + 0.4 + k * 0.7, 0.4)
# 7) blame: comic plucks, two answers
for k, nt in enumerate([62, 61, 60, 59]): note(I.pluck(m(nt), 0.6, R, 0.35), W(178) + k * 0.25, 0.5, -0.3)
for k, nt in enumerate([55, 62, 67]): note(I.brass(m(nt - 12), 0.3, 0.6, R, "horn"), W(184) + k * 0.25, 0.4, 0.3)
# 8) stamp -> summer: warm major waltz (D major, 3/4, 0.5 s beats), glock tune, final chord on the last word
sa, sb = SHOT["stamp"][0], DUR
wal = [("D", [50, 62, 66, 69]), ("G", [43, 62, 67, 71]), ("A", [45, 61, 64, 69]), ("D", [50, 62, 66, 69])]
wt = [78, 76, 74, 76, 78, 81, 79, 78, 76, 74, 73, 74]
k = 0
while sa + k * 0.5 < W(212) - 0.1:
    t = sa + k * 0.5; ch = wal[(k // 6) % 4][1]
    if k % 3 == 0: note(I.pluck(m(ch[0]), 0.6, R, 0.8), t, 0.6, -0.2)
    else: note(I.pluck(m(ch[1 + k % 3]), 0.4, R, 0.4, 0.7), t, 0.4, 0.2)
    if t >= SHOT["summer"][0] and k % 2 == 0: note(I.glock(m(wt[(k // 2) % 12]), 0.35, R, 1.2), t, 0.35)
    k += 1
note(I.pad([m(50), m(57), m(62), m(66), m(69)], DUR - W(212), 0.5, R, 0.1, 1.5), W(212), 0.7)
note(I.glock(m(74), 0.5, R, 2.5), W(212), 0.5)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "molasses", "voice", "voice.wav"))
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
mix *= dbg(-15.0 - integrated(mix))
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
    f.write(f"# Molasses short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
