# Sound for "As Far As I Know" (Schabowski, 9 November 1989): synthesized SFX (event table locked to the picture:
# words.json + the same time constants as src/videos/schabowski/story.ts / cast.ts) + an original score, mixed under
# the Kokoro voice. Reuses the bridge short's generators (dsp / sfx_gen / instruments). Mix standard: voice unchanged,
# music +3 dB (bed -13 LU under the voice +3, ducked -3 dB while it speaks), SFX -6 dB; master -16 LUFS, <= -1.2 dBTP.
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
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "schabowski", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.2) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("memo", 8), ("est", 16), ("press", 32), ("yawn", 44), ("handoff", 49), ("read", 69), ("ask", 84), ("shuffle", 89),
        ("live", 101), ("guards", 108), ("westtv", 115), ("didnt", 127), ("check", 129), ("crowd", 134), ("jaeger", 144), ("stamp", 154),
        ("open", 168), ("end", 179)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)
T_OPEN = W(176) - 0.12

R = rng(1989)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))

def rustle(r, dur=0.35):
    """paper handled: bright crinkly noise bursts"""
    n = ns(dur); y = hp(colored(n, r, 0.3), 1800, 2) * (0.3 + 0.7 * np.abs(smooth_noise(n, r, 25)))
    return y * np.exp(-np.arange(n) / SR / (dur * 0.6)) * (1 - np.exp(-np.arange(n) / SR / 0.01))
def shutter(r):
    """camera shutter: two clicks"""
    a = G.clink(r, r.uniform(2600, 3400), 0.04, 1.4); b = G.clink(r, r.uniform(2200, 2800), 0.05, 1.2)
    y = np.zeros(ns(0.12)); y[: len(a)] += a[: len(y)]; i = ns(0.055); y[i: i + len(b)] += b[: len(y) - i]
    return hp(y, 1200)
def ring(dur=1.6):
    """old telephone bell: ~ 20 Hz hammer on two bells near 1 kHz"""
    t = np.arange(ns(dur)) / SR
    hammer = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 20 * t))
    y = (np.sin(2 * np.pi * 1020 * t) + 0.7 * np.sin(2 * np.pi * 1340 * t) + 0.3 * np.sin(2 * np.pi * 2680 * t)) * (0.4 + 0.6 * lp(hammer, 200))
    return y * fades(np.ones(len(t)), 0.01, 0.05) * 0.5
def chant(r, n_voices=16):
    """'Tor auf!': many voices, two syllables (TOR - AUF), short and loud"""
    out = np.zeros(ns(0.9))
    for k in range(n_voices):
        base, sc = r.uniform(95, 230), r.uniform(0.85, 1.2)
        h = G.hurrah(r, base, sc)
        for j, off in enumerate([0.0, 0.32]):
            s = h[: ns(0.28)] * fades(np.ones(min(len(h), ns(0.28))), 0.01, 0.08)
            i = ns(off + r.uniform(0, 0.04)); out[i: i + len(s)] += s[: len(out) - i] * (1.0 if j else 0.85)
    return lp(out, 3800) / n_voices * 3.0
def cheer_bed(dur, r, people=40, level=1.0):
    y = G.applause(dur, r, people) * 0.8
    v = sum(G.babble(dur, r, 120 + 40 * k, 1.0 + 0.1 * k, 5.0, 0.9) for k in range(4)) * 0.6
    y = st(y) + st(v)
    k = 0.2
    while k < dur - 1.0:
        h = G.hurrah(r, r.uniform(100, 240), r.uniform(0.9, 1.2)); i = ns(k)
        y[:, i: i + len(h)] += pan(h, r.uniform(-0.7, 0.7))[:, : max(0, min(len(h), y.shape[1] - i))] * 0.7
        k += r.uniform(0.25, 0.7)
    return y * level
def steps_bed(dur, r, rate=7.0):
    y = np.zeros(ns(dur)); k = 0.0
    while k < dur - 0.3:
        s = G.stroll_step(r, 0.5); i = ns(k); y[i: i + len(s)] += s[: max(0, min(len(s), len(y) - i))] * r.uniform(0.4, 1.0)
        k += r.exponential(1 / rate)
    return y
def room_tone(dur, r):
    return lp(colored(ns(dur), r, 1.5), 400) * 0.3

# ---------------- SFX event table ----------------
a, b = SHOT["hook"]
bed(a, b + 0.3, cheer_bed(b - a + 0.3, R, 40, 1.0), -6, 0.05, 0.2, "hook: crowd cheering on the bridge")
bed(a, b, st(steps_bed(b - a, R, 9)), -10, 0.05, 0.2, "hook: many footsteps")
a, b = SHOT["memo"]
ev(a + 0.1, rustle(R, 0.5), -10, 0.1, "memo: paper")
bed(a, b, st(room_tone(b - a, R)), -16, 0.05, 0.1, "memo: room tone")
a, b = SHOT["est"]
bed(a, b, G.breeze(b - a, R, 0.6), -12, 0.2, 0.3, "est: evening wind over the city")
bed(a, b, st(lp(colored(ns(b - a), R, 1.8), 250)), -18, 0.3, 0.3, "est: distant city rumble")
ev(a + 1.5, lp(G.chain_groan(3.0, R, 0.2, 0.5), 700), -24, -0.4, "est: distant S-Bahn")
pa, pb = SHOT["press"][0], SHOT["live"][1]
bed(pa, pb, st(sum(G.babble(pb - pa, R, 110 + 35 * k, 1.0, 3.0, 0.4) for k in range(3))) * 0.6 + st(room_tone(pb - pa, R)), -18, 0.3, 0.3, "press room murmur + tone")
for t in [pa + 0.6, pa + 1.9, pa + 2.4, W(40), W(79), W(87) + 0.3, W(98) + 0.05, W(98) + 0.4, W(99)]:
    ev(t, shutter(R), -14, R.uniform(-0.6, 0.6), "camera shutter")
ev(W(44) + 0.1, G.oof(R, "oh"), -16, -0.3, "yawn")
a, b = SHOT["handoff"]
bed(a, b, st(room_tone(b - a, R)), -14, 0.3, 0.3, "corridor tone")
for k in range(3): ev(a + 0.2 + k * 0.45, G.stroll_step(R, 0.3), -16, 0.2, "corridor steps")
ev(W(54) - 0.08, rustle(R, 0.45), -8, 0.0, "handoff: the paper")
ev(W(73), rustle(R, 0.4), -10, 0.0, "reads it out: paper")
ev(W(76) + 0.4, st(sum(G.babble(1.6, R, 120 + 30 * k, 1.0, 5, 0.9) for k in range(4))), -16, 0, "reporters stir")
ev(W(86) - 0.2, st(G.babble(0.6, R, 140, 1.1, 5, 1.0)), -12, 0.4, "the question")
for k in range(6): ev(W(89) + k * 0.36 + R.uniform(0, 0.08), rustle(R, 0.3), -7, R.uniform(-0.3, 0.3), "shuffling papers")
a, b = SHOT["live"]
bed(a, b, st(bp(colored(ns(b - a), R, 0.4), 4000, 9000) * 0.05 + 0.03 * np.sin(2 * np.pi * 50 * np.arange(ns(b - a)) / SR)), -16, 0.1, 0.1, "TV camera hum")
a, b = SHOT["guards"]
bed(a, b, G.breeze(b - a, R, 0.5, 0.2, 700), -10, 0.3, 0.2, "night wind at the checkpoint")
bed(a, b, st(lp(colored(ns(b - a), R, 1.4), 120)), -18, 0.3, 0.2, "floodlight hum")
a, b = SHOT["westtv"]
tvv = lp(hp(sum(G.babble(b - a, R, 105, 1.0, 4.0, 0.85) for _ in range(1)), 300), 3000)
bed(a, b, st(tvv), -12, 0.1, 0.2, "TV newsreader (no words)")
ev(W(125) - 0.05, G.oof(R, "oh"), -10, -0.2, "family gasps")
a, b = SHOT["didnt"]
bed(a, b, G.breeze(b - a, R, 0.6, 0.2, 700), -10, 0.05, 0.1, "wind")
a, b = SHOT["check"]
bed(a, b, st(steps_bed(b - a, R, 6)), -9, 0.2, 0.2, "people walking to the crossing")
bed(a, b, st(sum(G.babble(b - a, R, 120 + 40 * k, 1.0, 4, 0.7) for k in range(3))), -16, 0.2, 0.2, "voices")
ca, cb = SHOT["crowd"][0], T_OPEN
bed(ca, cb, st(sum(G.babble(cb - ca, R, 110 + 30 * k, 1.0, 5, 0.95) for k in range(5))) * 0.8, -10, 0.3, 0.2, "the crowd at the gate")
t = SHOT["crowd"][0] + 0.25
while t < T_OPEN - 0.6:
    ev(t, chant(R), -6 if t < SHOT["jaeger"][0] else -12, R.uniform(-0.2, 0.2), "chant: Tor auf!")
    t += 1 / 1.1
a, b = SHOT["jaeger"]
t = a
while t < b:
    if (t * 1.1) % 1 < 0.05: ev(t, ring(0.5), -10, 0.3, "phone rings")
    t += 1 / FPS
ev(W(150), G.clink(R, 600, 0.15, 0.6), -14, 0.2, "receiver slammed")
ev(W(162) - 0.07, G.push_thump(R), -2, 0, "STAMP")
ev(W(157), rustle(R, 0.3), -12, 0, "passport handed over")
ev(T_OPEN, G.creak(0.9, R, 40, 70, G.TIMBER, [(0, 0), (0.2, 1), (1, 0.2)], 0.15, 0.03, 0.4), -4, -0.3, "barrier swings up")
ev(T_OPEN + 0.15, G.whoosh(0.8, R, 0.3, 250, 1500), -8, 0, "boom whoosh")
ea, eb = T_OPEN + 0.2, DUR
bed(ea, eb, cheer_bed(eb - ea, R, 60, 1.0), -2, 0.4, 1.6, "the crowd bursts through: cheering")
bed(ea + 0.5, eb, st(steps_bed(eb - ea - 0.5, R, 14)), -8, 0.5, 1.4, "thousands of footsteps")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
# 1) hook: bright triumphant brass chord + timpani, cut to silence for the flash
ha, hb = SHOT["hook"][0], SHOT["est"][0]
note(I.pad([m(48), m(55), m(60), m(64)], hb - ha, 0.45, R, 0.3, 0.4), ha, 0.6)
for k, (nt, tt) in enumerate([(60, 0.3), (64, 0.6), (67, 0.9), (72, 1.5)]): note(I.brass(m(nt), 0.5, 0.7, R, "horn"), tt, 0.45)
note(I.timpani(m(36), 0.8, R), 0.3, 0.6)
for tv, v in I.snare_roll(hb - 1.4, hb, 0.2, 0.8, R): note(I.snare(v, R, 0.2, buzz=True), tv, 0.3)
note(I.cymbal(0.8, R), hb, 0.45)
# 2) est: slow minor pad (dusk over the Wall), a lonely glock line
ea_, eb_ = SHOT["est"]
note(I.pad([m(45), m(52), m(57), m(60)], eb_ - ea_ + 0.6, 0.4, R, 0.8, 0.8, 700), ea_, 0.6)
for k, nt in enumerate([69, 72, 71, 67, 69]): note(I.glock(m(nt), 0.35, R, 1.8), ea_ + 0.5 + k * 0.9, 0.35, 0.1)
# 3) press room: a dry, deadpan plucked ostinato (A minor, 96 bpm) that keeps going and going; it stalls on the question
beat = 0.625
prog = [[45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 62], [40, 56, 59, 64]]
t0, t1 = SHOT["press"][0], W(86)
k = 0
while t0 + k * beat < t1:
    t = t0 + k * beat; ch = prog[(k // 4) % 4]
    note(I.pluck(m(ch[0]), 0.55, R, 0.6, 0.4), t, 0.6, -0.2)
    note(I.pluck(m(ch[1 + k % 3]), 0.35, R, 0.35, 0.6), t + beat / 2, 0.35, 0.25)
    if SHOT["handoff"][0] <= t < SHOT["read"][0] and k % 2 == 0: note(I.glock(m(ch[2] + 12), 0.3, R, 1.0), t, 0.3)
    k += 1
# the question hangs: one high held note; the shuffle ticks; "immediately" lands a sting
note(I.pad([m(76)], W(93) - W(86), 0.25, R, 0.2, 0.2, 2000), W(86), 0.4)
for k in range(8): note(I.pluck(m(81 if k % 2 else 76), 0.3, R, 0.3, 0.8), W(89) + k * 0.3, 0.3, 0.3)
note(I.brass(m(45), 0.6, 0.8, R, "tuba"), W(98) - 0.03, 0.55); note(I.timpani(m(45), 0.7, R), W(98) - 0.03, 0.5)
note(I.brass(m(52), 0.5, 0.7, R, "tuba"), W(100) - 0.03, 0.45)
# 4) "Luckily... unluckily": two answers (up / down)
for k, nt in enumerate([60, 64, 67]): note(I.pluck(m(nt), 0.5, R, 0.4), W(101) + k * 0.12, 0.45, -0.2)
for k, nt in enumerate([55, 52, 48]): note(I.pluck(m(nt), 0.5, R, 0.4), W(108) + k * 0.16, 0.5, 0.2)
# 5) night: a low pulse that builds from the guards to the gate (D minor), heartbeat timpani accelerating into T_OPEN
na, nb = SHOT["guards"][0], T_OPEN
note(I.pad([m(38), m(45), m(50)], nb - na, 0.35, R, 1.2, 0.3, 600), na, 0.55)
t = SHOT["check"][0]; d = 0.9
while t < T_OPEN - 0.1:
    note(I.timpani(m(38), 0.45 + 0.4 * (t - SHOT["check"][0]) / (T_OPEN - SHOT["check"][0]), R, 1.2), t, 0.45)
    t += d; d = max(0.36, d * 0.97)
note(I.pad([m(62), m(65), m(69)], T_OPEN - SHOT["jaeger"][0], 0.25, R, 2.0, 0.2, 1500), SHOT["jaeger"][0], 0.35)
for tv, v in I.snare_roll(T_OPEN - 1.6, T_OPEN, 0.15, 0.9, R): note(I.snare(v, R, 0.2, buzz=True), tv, 0.35)
# 6) the gate opens: release into D major, march-like brass + glock tune to the end; final chord on "know"
note(I.cymbal(1.0, R, 3.0), T_OPEN, 0.6); note(I.timpani(m(38), 1.0, R, 3.0), T_OPEN, 0.8)
oa = T_OPEN
mar = [[50, 62, 66, 69], [55, 62, 67, 71], [57, 61, 64, 69], [50, 62, 66, 69]]
tune = [74, 76, 78, 81, 79, 78, 76, None, 74, 76, 78, 79, 81, 83, 81, None]
k = 0; bt = 0.5
while oa + k * bt < W(191) - 0.1:
    t = oa + k * bt; ch = mar[(k // 4) % 4]
    note(I.brass(m(ch[0] - 12), 0.32, 0.6, R, "tuba"), t, 0.45, -0.1) if k % 2 == 0 else note(I.brass(m(ch[1]), 0.22, 0.5, R, "horn"), t, 0.3, 0.2)
    note(I.snare(0.35 if k % 2 else 0.5, R, 0.2), t, 0.25)
    nt = tune[k % 16]
    if nt: note(I.glock(m(nt), 0.45, R, 1.2), t, 0.35, 0.1)
    k += 1
note(I.pad([m(50), m(57), m(62), m(66), m(69)], DUR - W(191), 0.5, R, 0.1, 1.6), W(191), 0.7)
note(I.brass(m(62), 1.4, 0.7, R, "horn"), W(191), 0.4); note(I.glock(m(74), 0.6, R, 2.5), W(191), 0.5)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "schabowski", "voice", "voice.wav"))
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
OUT = HERE
write_wav(os.path.join(OUT, "mix.wav"), mix)
write_wav(os.path.join(OUT, "stem_music.wav"), mus); write_wav(os.path.join(OUT, "stem_sfx.wav"), sfx)
with open(os.path.join(OUT, "cues.md"), "w") as f:
    f.write(f"# Schabowski short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
