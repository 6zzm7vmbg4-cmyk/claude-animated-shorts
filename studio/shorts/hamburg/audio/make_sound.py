# Sound for "The Night the Sea Came to Hamburg" (16-17 February 1962): synthesized SFX (event table locked to the
# picture: words.json + the same time constants as src/videos/hamburg/story.ts) + an original, respectful score under the
# Kokoro voice. Reuses the bridge short's generators (dsp / sfx_gen / instruments). Mix standard: voice unchanged, music
# +3 dB (bed under the voice, ducked -3 dB while it speaks), SFX -6 dB; master ~-15/-16 LUFS, <= -1 dBTP, 48 kHz 24-bit.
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
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "hamburg", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.2) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
TBR = W(83) - 0.05
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("est", 13), ("funnel", 28), ("huts", 51), ("night", 64), ("spill", 72), ("break", 80), ("morning", 88),
        ("schmidt", 104), ("lucky", 111), ("unlucky", 116), ("calls", 126), ("heli", 140), ("angels", 151), ("memorial", 156), ("law", 170), ("end", 179)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)

R = rng(1962)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))

def rain(dur, r, level=1.0):
    n = ns(dur)
    y = hp(colored(n, r, 0.0), 1800, 2) * 0.5 * (0.8 + 0.2 * smooth_noise(n, r, 1.5))
    y += G.bubbles(dur, r, 60, 2500, 7000, (0.002, 0.006)) * 0.5
    return np.stack([y, np.roll(y, 311)]) * level
def surge(dur, r, level=1.0):
    """rushing water: low roar + white-water hiss with slow swells"""
    n = ns(dur)
    sw = 0.6 + 0.4 * smooth_noise(n, r, 0.6)
    y = lp(colored(n, r, 1.2), 220, 2) * 3.0 * sw + bp(colored(n, r, 0.5), 600, 4000, 2) * 0.7 * (0.6 + 0.4 * smooth_noise(n, r, 2.0))
    return np.stack([y * (1 + 0.2 * smooth_noise(n, r, 0.4)), y * (1 - 0.2 * smooth_noise(n, r, 0.4))]) * level
def boom(r, f=40, dur=2.2):
    t = np.arange(ns(dur)) / SR
    return (np.sin(2 * np.pi * f * (1 - 0.25 * t) * t) * np.exp(-t / 0.6) * (1 - np.exp(-t / 0.004))
            + lp(r.standard_normal(len(t)), 300, 2) * np.exp(-t / 0.25) * 1.5)
def rotor(dur, r, rate=4.6, level=1.0, doppler=0.0):
    """helicopter: blade slap pulses on a turbine whine"""
    n = ns(dur); t = np.arange(n) / SR
    rt = rate * (1 + doppler * np.tanh((t - dur / 2) * 2))
    ph = np.cumsum(rt) / SR
    pulse = np.exp(-((ph % 1.0) / 0.12)) 
    y = lp(colored(n, r, 0.8), 500, 2) * pulse * 3.0 + 0.04 * np.sin(2 * np.pi * 1450 * t * (1 - 0.03 * doppler * np.tanh(t - dur / 2)))
    return st(y) * level
def ring(r, dur=1.6):
    t = np.arange(ns(dur)) / SR
    g = ((t * 20).astype(int) % 2 == 0) * (t < 1.2)
    return (np.sin(2 * np.pi * 1200 * t) + 0.6 * np.sin(2 * np.pi * 1500 * t)) * g * 0.3
def dial(r, n=5):
    out = []
    for k in range(n):
        tk = np.arange(ns(0.06)) / SR
        out.append(lp(r.standard_normal(len(tk)), 2500) * 0.5); out.append(np.zeros(ns(0.05)))
    return np.concatenate(out)
def thud(r, f=70):
    t = np.arange(ns(0.4)) / SR
    return np.sin(2 * np.pi * f * t) * np.exp(-t / 0.08) + lp(r.standard_normal(len(t)), 600) * np.exp(-t / 0.03)

# ---------------- SFX event table ----------------
a, b = SHOT["hook"]
bed(a, b, G.breeze(b - a, R, 1.4, 0.3, 1400), -6, 0.05, 0.2, "hook: storm wind")
bed(a, b, rain(b - a, R), -10, 0.05, 0.2, "hook: rain")
bed(a, b, st(G.water_bed(b - a, R, 0.6)), -12, 0.05, 0.2, "hook: water lapping at the roofs")
a, b = SHOT["est"]
bed(a, b, G.breeze(b - a, R, 1.3, 0.35, 1200), -6, 0.2, 0.3, "est: gale")
bed(a, b, surge(b - a, R, 0.5), -10, 0.3, 0.3, "est: river surge")
bed(a, b, rain(b - a, R, 0.6), -14, 0.3, 0.3, "est: rain")
a, b = SHOT["funnel"]
bed(a, b, st(sum(G.babble(b - a, R, 110 + 25 * k, 1.0) for k in range(2))), -28, 0.4, 0.4, "ops room murmur")
bed(W(34), b, st(G.water_bed(b - W(34), R, 0.3)), -18, 0.4, 0.3, "table water")
a, b = SHOT["huts"]
bed(a, b, G.breeze(b - a, R, 0.9, 0.25, 1000), -9, 0.3, 0.3, "huts: wind")
bed(a, b, rain(b - a, R, 0.4), -16, 0.3, 0.3, "huts: drizzle")
a, b = SHOT["night"]
bed(a, b, rain(b - a, R, 1.0), -9, 0.4, 0.2, "night: rain on tar paper")
bed(a, b, G.breeze(b - a, R, 1.0, 0.3, 900), -10, 0.4, 0.2, "night: wind")
a, b = SHOT["spill"]
bed(a, b, rain(b - a, R, 1.0), -10, 0.1, 0.2, "spill: rain")
bed(W(74), b, surge(b - W(74), R, 1.0), -4, 0.8, 0.1, "spill: water pouring over the crest")
a, b = SHOT["break"]
bed(a, b, rain(b - a, R, 0.8), -12, 0.1, 0.4, "break: rain")
ev(TBR, boom(R), 0, 0, "BREAK: dike gives way")
ev(TBR, G.timber_tear(R, 1.2), -6, 0.2, "BREAK: earth tearing")
ev(TBR + 0.05, G.whoosh(1.5, R, 0.35, 120, 1000, 0.9, 0.5), -4, 0, "BREAK: rush")
bed(TBR + 0.1, b, surge(b - TBR - 0.1, R, 1.3), -1, 0.3, 0.4, "BREAK: torrent")
for k, t in enumerate([W(86), W(86) + 0.4, W(87)]): ev(t, boom(R, 48, 1.2), -10 - 2 * k, [-0.5, 0.5, 0.0][k], "more breaches, distant")
a, b = SHOT["morning"]
bed(a, b, G.breeze(b - a, R, 0.9, 0.25, 1100), -9, 0.5, 0.3, "morning: cold wind")
bed(a, b, st(G.water_bed(b - a, R, 0.5)), -12, 0.5, 0.3, "morning: flood water")
ev(W(99), rotor(4.0, R, 4.2, 0.4), -22, -0.6, "far helicopter")
for k in range(3): ev(W(102) + k * 0.6, G.oof(R, "oh"), -24, 0.2, "shivering")
a = SHOT["schmidt"][0]; b = SHOT["calls"][1]
bed(a, b, st(sum(G.babble(b - a, R, 105 + 30 * k, 1.0) for k in range(3))), -26, 0.4, 0.4, "police HQ murmur")
ev(W(105), ring(R), -16, 0.3, "phones ringing")
ev(W(111) - 0.3, lp(G.whoosh(0.3, R, 0.1, 300, 1500), 2000), -18, 0.2, "receiver lifted")
ev(W(116) + 0.1, thud(R, 90), -12, 0, "book on desk")
ev(W(127) - 0.1, dial(R, 6), -12, 0.2, "dialling")
ev(W(127) + 0.65, thud(R, 110), -8, 0.1, "phone slammed down")
a, b = SHOT["heli"]
bed(a, SHOT["angels"][1], rotor(SHOT["angels"][1] - a, R, 4.6, 1.0), -4, 0.3, 0.4, "helicopter overhead")
bed(a, b, G.breeze(b - a, R, 1.4, 0.4, 1600), -12, 0.3, 0.3, "rotor wash")
ev(W(143), G.chain_groan(2.5, R, 0.2, 0.6), -20, 0.3, "winch")
ev(W(146), G.hurrah(R, 160, 1.0), -18, -0.2, "a cheer from the roofs")
a, b = SHOT["angels"]
ev(a + 0.2, G.whoosh(2.0, R, 0.5, 200, 1400, 0.9, 0.6), -10, 0.4, "helicopter passes")
ev(W(154), G.hurrah(R, 280, 0.9, kid=True), -16, 0.3, "kid cheers")
a, b = SHOT["memorial"]
bed(a, b, G.breeze(b - a, R, 0.4), -18, 0.8, 0.8, "memorial: quiet wind")
bed(a, b, st(G.water_bed(b - a, R, 0.2)), -20, 0.8, 0.8, "memorial: still water")
a, b = SHOT["law"]
bed(a, b, G.breeze(b - a, R, 0.6), -16, 0.4, 0.3, "law: breeze")
for t in np.arange(a + 0.4, b - 0.2, 0.55): ev(t, thud(R, 60), -12, R.uniform(-0.4, 0.4), "sandbag thump")
a, b = SHOT["end"]
bed(a, b, G.breeze(b - a, R, 1.1, 0.3, 1200), -9, 0.4, 1.5, "1976 gale")
bed(a, b, surge(b - a, R, 0.6), -10, 0.4, 1.5, "1976 river at the crest")

# ---------------- music: D minor, slow and respectful; a warm turn for the rescue and the ending ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
# hook: low pad + timpani heartbeats
ha, hb = SHOT["hook"]
note(I.pad([m(38), m(50), m(53), m(57)], hb - ha + 0.4, 0.45, R, 0.3, 0.4, 700), ha, 0.6)
for t in np.arange(0.2, hb, 1.0): note(I.timpani(m(38), 0.5, R, 1.6), t, 0.45)
note(I.cymbal(0.5, R, 2.0, 0.6), hb, 0.35)
# setting: plucked ostinato over Dm - Bb - Gm - A, 0.55 s beats, until the dike breaks; glock motif from the huts on
beat = 0.55
prog = [[50, 57, 62, 65], [46, 58, 62, 65], [43, 58, 62, 67], [45, 57, 61, 64]]
mot = [69, None, 67, 65, 64, None, 65, 62]
t0, t1 = SHOT["est"][0], TBR - 0.1
k = 0
while t0 + k * beat < t1:
    t = t0 + k * beat; ch = prog[(k // 8) % 4]
    note(I.pluck(m(ch[0] - 12 if k % 2 == 0 else ch[0]), 0.55, R, 0.6), t, 0.6, -0.2)
    note(I.pluck(m(ch[1 + k % 3]), 0.4, R, 0.4, 0.7), t + beat / 2, 0.4, 0.25)
    nt = mot[k % 8]
    if nt and SHOT["huts"][0] <= t < SHOT["spill"][0]: note(I.glock(m(nt), 0.35, R, 1.2), t, 0.3, 0.1)
    k += 1
# spill: rising tension pad + accelerating tick into the break
note(I.pad([m(38), m(50), m(51)], TBR - SHOT["spill"][0], 0.5, R, 1.2, 0.05), SHOT["spill"][0], 0.55)
t = SHOT["spill"][0]; d = 0.45
while t < TBR - 0.05:
    note(I.pluck(m(62), 0.45, R, 0.25, 0.8), t, 0.35, 0.3); t += d; d = max(0.12, d * 0.92)
note(I.timpani(m(38), 1.0, R, 3.0), TBR, 0.9); note(I.cymbal(1.0, R, 3.0), TBR, 0.5)
# night of the flood -> morning: low drone, slow timpani
fa, fb = TBR + 0.2, SHOT["morning"][1]
note(I.pad([m(38), m(45), m(50)], fb - fa, 0.45, R, 1.0, 1.0, 600), fa, 0.55)
for t in np.arange(SHOT["morning"][0], fb, 1.4): note(I.timpani(m(38), 0.35, R, 1.6), t, 0.35)
# Schmidt: a determined march figure in D minor (brass + snare), the comic beat on "Luckily/Unluckily"
sa, sb = SHOT["schmidt"][0], SHOT["calls"][1]
k = 0
while sa + k * 0.5 < sb:
    t = sa + k * 0.5
    note(I.pluck(m([50, 50, 46, 45][(k // 4) % 4] - 12), 0.5, R, 0.5), t, 0.5, -0.2)
    if k % 2 == 1: note(I.snare(0.35, R, 0.2), t, 0.25, 0.2)
    k += 1
for k, nt in enumerate([62, 65, 69]): note(I.brass(m(nt - 12), 0.25, 0.6, R, "horn"), W(111) + k * 0.18, 0.35, 0.2)
for k, nt in enumerate([62, 61, 60, 59]): note(I.pluck(m(nt), 0.5, R, 0.35), W(116) + k * 0.2, 0.45, -0.3)
note(I.brass(m(38), 0.6, 0.8, R, "tuba"), W(127), 0.5)
# rescue: warm F major lift
ra, rb = SHOT["heli"][0], SHOT["angels"][1]
note(I.pad([m(41), m(53), m(57), m(60)], rb - ra + 0.5, 0.45, R, 0.8, 0.8, 900), ra, 0.55)
for k, nt in enumerate([72, 74, 77, 76, 74, 72, 69, 72, 77, 79, 81]): note(I.glock(m(nt), 0.4, R, 1.4), ra + 0.3 + k * 0.5, 0.35, 0.1)
# memorial: somber pad + three slow glock notes
ma, mb = SHOT["memorial"]
note(I.pad([m(50), m(53), m(57)], mb - ma + 0.6, 0.4, R, 0.8, 0.9, 700), ma, 0.6)
for k, nt in enumerate([69, 65, 62]): note(I.glock(m(nt), 0.33, R, 2.0), ma + 0.4 + k * 0.9, 0.4)
# law -> end: hopeful D major, the motif resolved; final chord on "held"
ea = SHOT["law"][0]
endc = [[50, 62, 66, 69], [43, 62, 67, 71], [45, 61, 64, 69], [50, 62, 66, 69]]
k = 0
while ea + k * 0.55 < W(192) - 0.1:
    t = ea + k * 0.55; ch = endc[(k // 6) % 4]
    note(I.pluck(m(ch[0] - (12 if k % 2 == 0 else 0)), 0.5, R, 0.6), t, 0.5, -0.2)
    note(I.pluck(m(ch[1 + k % 3]), 0.35, R, 0.4, 0.7), t + 0.275, 0.35, 0.2)
    k += 1
note(I.pad([m(50), m(57), m(62), m(66), m(69)], DUR - W(192), 0.5, R, 0.1, 1.5), W(192), 0.7)
note(I.glock(m(74), 0.5, R, 2.5), W(192), 0.5)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "hamburg", "voice", "voice.wav"))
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
    f.write(f"# Hamburg short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
