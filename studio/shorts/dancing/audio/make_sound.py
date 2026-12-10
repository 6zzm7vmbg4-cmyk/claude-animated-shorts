# Sound for "The Dancing Plague" (Strasbourg, 1518): synthesized SFX (event table locked to the picture: words.json +
# the same time constants as src/videos/dancing/story.ts / cast.ts) + an original score, mixed under the Kokoro voice.
# The score is mostly the band itself: a jig in D dorian (fife + pipe second voice + tabor drum + plucked bass) that
# plays wherever the hired musicians play, stops dead on "banned the music", and comes back for the last line.
# Reuses the bridge short's generators (dsp / sfx_gen / instruments). Mix standard: voice unchanged, music +3 dB
# (bed -13 LU under the voice, ducked -3 dB while it speaks), SFX -6 dB; master -16 LUFS, <= -1 dBTP, 48 kHz.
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
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "dancing", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.4) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("est", 13), ("troffea", 23), ("join", 37), ("doctor", 49), ("council", 54), ("stage", 59), ("advert", 73),
        ("collapse", 81), ("ban", 99), ("cart", 105), ("over", 115), ("ergot", 120), ("mind", 142), ("mpi", 172), ("band", 178)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)
T_OUT, T_DANCE = W(25) - 0.1, W(32) - 0.07
STOP = W(102) - 0.05  # the music is banned
yawnAt = lambda k: W(168) - 0.35 + 0.22 * k

R = rng(1518)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if t < 0 or t >= DUR: return
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))
def step(r, hard=0.6):
    """a shoe on cobbles: soft thump + grit"""
    t = np.arange(ns(0.16)) / SR
    nz = r.standard_normal(len(t))
    return (np.sin(2 * np.pi * r.uniform(70, 110) * t) * np.exp(-t / 0.03) * 0.8 + bp(nz, 600, 4000, 1) * np.exp(-t / 0.012) * 0.35 * hard)
def stomps(a, b, rate, g_db, name, n_people=1, spread=0.04):
    t = a
    while t < b:
        for _ in range(n_people): ev(t + R.uniform(0, spread), step(R, R.uniform(0.4, 1.0)), g_db - 4 * np.log10(max(1, n_people)), R.uniform(-0.7, 0.7), "")
        t += 1 / rate * R.uniform(0.9, 1.1)
    CUES.append((a, name))
def murmur(a, b, g_db, name, voices=4):
    x = sum(G.babble(b - a, R, 100 + 35 * k, 1.0) for k in range(voices))
    bed(a, b, st(x), g_db, 0.4, 0.4, name)

# ---------------- SFX event table ----------------
a, b = SHOT["hook"]
stomps(a, b, 7, -8, "hook: crowd dancing on cobbles", 3)
murmur(a, b, -20, "hook: crowd")
a, b = SHOT["est"]
murmur(a, b, -22, "est: market murmur", 3)
bed(a, SHOT["troffea"][1], G.bird_chirps(SHOT["troffea"][1] - a, R, 0.5), -18, 0.4, 0.4, "birds, July")
a, b = SHOT["troffea"]
ev(T_OUT - 0.15, G.creak(0.6, R, 60, 90, G.WOOD, [(0, 0), (0.2, 1), (1, 0)], 0.1, 0.02, 0.5), -10, 0.0, "her door creaks open")
t = T_OUT
while t < T_DANCE: ev(t, step(R, 0.4), -10, -0.1, "Troffea steps"); t += 0.5
t = T_DANCE
while t < b: ev(t, step(R, 1.0), -6, 0.0, "Troffea dancing alone (no music)"); t += 0.5 / 1.5 if int((t - T_DANCE) * 3) % 2 else 0.5 / 2
ev(T_DANCE + 0.2, G.oof(R, "oh", 220, 1.3), -16, 0.5, "neighbour gasps")
a, b = SHOT["join"]
t = a; k = 0
while t < W(44) - 0.1:
    np_ = 1 + min(6, int((t - a) * 1.6)); ev(t, step(R, 0.9), -6 + 1.2 * np.log2(np_), R.uniform(-0.6, 0.6), ""); t += 0.5 / max(1, np_ * 0.7); k += 1
CUES.append((a, "join: more and more feet"))
stomps(W(44) - 0.1, b, 9, -6, "August: hundreds of feet", 5)
murmur(W(44) - 0.1, b, -18, "August: crowd", 6)
a, b = SHOT["doctor"]
stomps(a, b, 6, -14, "doctor: dancers behind", 2)
ev(W(51) - 0.2, G.clink(R, 2400, 0.4, 0.8), -14, -0.3, "flask clink")
a, b = SHOT["council"]
stomps(a, b, 4, -20, "council: dancers far off", 1)
a, b = SHOT["stage"]
for k in range(10): ev(a + 0.1 + k * 0.3, G.hammer_hit(R, 0.8), -14, R.uniform(-0.5, 0.5), "stage: hammering")
stomps(a, b, 8, -8, "stage: dancers", 3)
a, b = SHOT["advert"]
stomps(a, b, 10, -5, "advert: the whole square dancing", 6)
murmur(a, b, -16, "advert: crowd", 6)
for k in range(4): ev(a + 0.3 + k * 0.7, G.whoa(R), -18, R.uniform(-0.7, 0.7), "newcomers")
a, b = SHOT["collapse"]
stomps(a, b, 4, -14, "collapse: few still dancing", 2)
for k, t in enumerate([W(83) - 0.3, W(83) + 0.1]): ev(t, G.oof(R, "ugh"), -12, [-0.3, 0.4][k], "collapse: falls"); ev(t + 0.05, G.push_thump(R), -10, 0, "body on cobbles")
bed(a, b, G.breeze(b - a, R, 0.4), -20, 0.5, 0.5, "evening air")
a, b = SHOT["ban"]
stomps(a, STOP, 6, -12, "ban: still dancing until the ban", 2)
ev(STOP, G.hammer_hit(R, 1.2), -4, 0.2, "decree nailed up"); ev(STOP + 0.28, G.hammer_hit(R, 1.0), -7, 0.2, "nail 2")
ev(STOP + 0.02, hp(G.whoosh(0.35, R, 0.05, 1500, 5000, 0.5, 0.1, 0.6), 1200), -10, 0, "needle-stop swish")
t = STOP + 0.6
while t < b: ev(t, step(R, 0.3), -14, -0.4, "musicians walk off"); t += 0.45
a, b = SHOT["cart"]
bed(a, b, G.creak(b - a, R, 7, 9, G.WOOD, None, 0.15, 0.03, 0.45), -12, 0.3, 0.4, "cart wheels creak")
t = a
while t < W(111) - 0.1: ev(t, step(R, 0.5), -12, 0.3, "carters' steps"); t += 0.36
bed(a, SHOT["over"][1], G.bird_chirps(SHOT["over"][1] - a, R, 0.6, "blackbird"), -16, 0.5, 0.5, "hills: evening birds")
bed(a, SHOT["over"][1], G.breeze(SHOT["over"][1] - a, R, 0.5), -18, 0.5, 0.5, "hills: breeze")
a, b = SHOT["ergot"]
bed(a, b, G.breeze(b - a, R, 0.9, 0.25, 1800), -12, 0.3, 0.4, "rye field wind")
ev(W(136) + 0.4, G.oof(R, "ugh"), -12, -0.2, "peasant can't get up")
ev(W(136) + 0.7, G.push_thump(R), -12, -0.2, "sits back down")
a, b = SHOT["mind"]
bed(a, b, G.breeze(b - a, R, 0.4), -20, 0.5, 0.5, "dusk air")
murmur(a, W(164) - 0.1, -24, "mind: low murmur", 2)
for k in range(6):
    t = yawnAt(k)
    if t < b: ev(t, lp(G.oof(R, "oh", 170 + 12 * k, 0.8), 2500), -16, -0.5 + 0.2 * k, "yawn ripple")
a, b = SHOT["mpi"]
stomps(a, b, 8, -10, "mpi: crowd", 4)
a, b = SHOT["band"]
stomps(a, b, 9, -8, "band: crowd dancing", 4)
murmur(a, b, -20, "band: crowd")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    if t < 0 or t >= DUR: return
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
# the jig: 6/8, dotted quarter = 0.5 s, eighth = 1/6 s; D dorian, 4 bars repeating (A A' B B')
E8 = 1 / 6
TUNE = [[74, 77, 81, 79, 77, 76, 74, 76, 77, 76, 72, 69], [74, 77, 81, 84, 81, 77, 79, 76, 72, 74, None, None],
        [81, 83, 84, 83, 81, 79, 77, 79, 81, 79, 76, 72], [74, 77, 76, 72, 76, 79, 77, 76, 72, 74, None, None]]
BASS = [50, 48, 50, 45]
def jig(t0, t1, g=1.0, full=True, phase=0):
    k = 0
    while True:
        t = t0 + k * E8
        if t >= t1 - 0.02: break
        bar = (k // 6 + phase) % 4; i = (k % 6) + (6 if (k // 6) % 2 else 0)
        row = TUNE[bar]; nt = row[(k % 12)] if (k % 12) < len(row) else None
        nt = TUNE[((k // 12) + phase) % 4][k % 12]
        if nt: note(I.fife(m(nt), E8 * 0.9, 0.55, R), t, 0.55 * g, 0.15)
        if full and nt and k % 3 == 0: note(I.fife(m(nt - 5), E8 * 2.6, 0.35, R), t, 0.3 * g, -0.25)   # second pipe a fourth below
        if k % 3 == 0:   # tabor on the beats, accent on 1
            note(I.timpani(m(45), 0.6 if k % 6 == 0 else 0.4, R, 0.5), t, 0.55 * g, 0.0)
            note(I.snare(0.35 if k % 6 else 0.5, R, 0.18, tune=0.8), t, 0.35 * g, 0.05)
        elif full and k % 3 == 2: note(I.snare(0.2, R, 0.12, tune=0.8), t, 0.25 * g, 0.05)
        if k % 6 == 0: note(I.pluck(m(BASS[((k // 6) // 2) % 4] - 12), 0.7, R, 0.9, 0.6), t, 0.6 * g, -0.1)
        if k % 6 == 3: note(I.pluck(m(BASS[((k // 6) // 2) % 4] - 5), 0.5, R, 0.5, 0.6), t, 0.45 * g, -0.1)
        k += 1
    return t
# 1) hook: the band in full, a cymbal into the flash
jig(0.0, SHOT["hook"][1], 1.0)
note(I.cymbal(0.7, R), SHOT["hook"][1] - 0.02, 0.45)
# 2) est: a calm plucked market tune (no band yet)
ea, eb = SHOT["est"]
for k in range(int((eb - ea) / 0.4)):
    ch = [50, 57, 62, 65] if (k // 8) % 2 == 0 else [48, 55, 60, 64]
    note(I.pluck(m(ch[k % 4] + (12 if k % 4 == 3 else 0)), 0.45, R, 0.7, 0.55), ea + k * 0.4, 0.5, -0.15 + 0.1 * (k % 3))
# 3) Troffea: no music; a thin uneasy pad under her lone steps, then a slow heartbeat drum through "join"
ta = SHOT["troffea"][0]
note(I.pad([m(50), m(57), m(63)], SHOT["join"][0] - ta, 0.3, R, 1.2, 0.6, 700), ta, 0.45)
for t in np.arange(SHOT["join"][0], W(44) - 0.1, 0.5): note(I.timpani(m(38), 0.5, R, 0.8), t, 0.5)
# 4) August: the drum doubles, the pipe joins
jig(W(44) - 0.1, SHOT["join"][1], 0.7, full=False)
# 5) doctor + council: comic stings
note(I.timpani(m(38), 1.0, R, 1.5), W(52) - 0.03, 0.7)
note(I.brass(m(50), 0.3, 0.7, R, "horn"), W(52) + 0.05, 0.4)
for k, nt in enumerate([62, 66, 69, 74]): note(I.brass(m(nt), 0.18 if k < 3 else 0.6, 0.7, R, "horn"), W(57) - 0.05 + k * 0.13, 0.45, 0.1)
# 6) stage through ban: the band plays until the ban, then stops dead
sa = SHOT["stage"][0]
jig(sa, STOP, 1.0)
note(I.timpani(m(38), 0.9, R, 0.6), STOP, 0.7)
# collapse: the band plays on but we hear it thinned and darker (lowpass on the music stem for that stretch)
ca, cb = SHOT["collapse"]
seg = mus[:, ns(ca): ns(cb)]
mus[:, ns(ca): ns(cb)] = 0.55 * np.stack([lp(seg[0], 900, 2), lp(seg[1], 900, 2)])
# 7) cart + over: a slow walking pluck and a warm pad; the chapel bell
ra, rb = SHOT["cart"][0], SHOT["over"][1]
note(I.pad([m(50), m(57), m(62), m(66)], rb - ra, 0.35, R, 1.0, 1.0, 900), ra, 0.5)
for k in range(int((rb - ra) / 0.6)): note(I.pluck(m([50, 57, 54, 57][k % 4]), 0.4, R, 0.8, 0.5), ra + k * 0.6, 0.4, -0.2)
for k in range(3): note(I.vibes(m(62), 0.7, R, 3.0, trem_depth=0.0), W(116) + k * 1.1, 0.5, 0.3)
# 8) ergot: ominous low pluck pulse
ga, gb = SHOT["ergot"]
note(I.pad([m(38), m(45), m(51)], gb - ga, 0.35, R, 0.8, 0.8, 600), ga, 0.5)
for t in np.arange(ga, gb, 0.75): note(I.pluck(m(38), 0.6, R, 0.7, 0.3), t, 0.5)
# 9) mind: somber pad, glock motif
ma, mb = SHOT["mind"]
note(I.pad([m(50), m(53), m(57), m(60)], mb - ma, 0.4, R, 0.8, 0.8, 800), ma, 0.55)
for k, nt in enumerate([69, 65, 62, 64, 65, 62]): note(I.glock(m(nt), 0.3, R, 1.6), ma + 0.5 + k * 0.8, 0.35)
# 10) mpi: heartbeat drum building
pa, pb = SHOT["mpi"]
for k, t in enumerate(np.arange(pa, pb, 0.5)): note(I.timpani(m(38), 0.4 + 0.08 * k, R, 0.8), t, 0.5)
note(I.pad([m(50), m(57), m(62)], pb - pa, 0.35, R, 0.5, 0.3, 800), pa, 0.5)
# 11) band: the jig back in full; final chord and cymbal on "band"
ba = SHOT["band"][0]
jig(ba, W(192) - 0.02, 1.0)
note(I.pad([m(50), m(57), m(62), m(65), m(69)], DUR - W(192), 0.5, R, 0.05, 1.5), W(192) - 0.02, 0.6)
note(I.timpani(m(38), 1.0, R, 2.0), W(192) - 0.02, 0.8); note(I.cymbal(0.8, R, 2.5), W(192) - 0.02, 0.5)
for k, nt in enumerate([74, 77, 81, 86]): note(I.fife(m(nt), 0.15 if k < 3 else 1.0, 0.6, R), W(192) - 0.02 + k * 0.08, 0.5, 0.15)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "dancing", "voice", "voice.wav"))
v = signal.resample_poly(v, SR, vsr, axis=-1) if vsr != SR else v
voice = np.zeros((2, N)); vv = st(v)[:, :N]; voice[:, : vv.shape[1]] = vv
ir = make_ir(1.4, 7)
mus = mus + 0.18 * convolve_st(mus, ir)
sfx = sfx + 0.10 * convolve_st(sfx, make_ir(0.9, 8))
LV = integrated(voice)
key = np.zeros(N)
for w in WD: key[ns(w["s"] - 0.08): ns(w["e"] + 0.3)] = 1
key = np.convolve(key, np.ones(ns(0.08)) / ns(0.08), "same")
mus *= dbg(-3.0 * key)[None, :]
mus *= dbg((LV - 13 + 3) - integrated(mus))       # bed -13 LU, +3 dB standard
sfx *= dbg((LV - 6 - 6) - integrated(sfx))        # effects stem, -6 dB standard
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
    f.write(f"# Dancing plague short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES):
        if nm: f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
