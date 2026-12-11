# Sound for "The Archive That Fell Into a Hole": synthesized SFX (event table locked to the picture: words.json + the
# same time constants as src/videos/archive/story.ts / cast.ts) + an original score, mixed under the Kokoro voice.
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
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "archive", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 1.8) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
CT = W(92) - 0.1
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("est", 13), ("pit", 22), ("section", 35), ("warn", 77), ("fall", 85), ("mourn", 101), ("sand", 108), ("ww2", 127),
        ("site", 136), ("dig", 142), ("freeze", 150), ("restore", 157), ("court", 164), ("pay", 175), ("end", 182), ("finale", 187)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)
HOOK_CT = (CT - 0.5 - (CT - 0.5)) / 0.62  # hook story time tau = CT - 0.5 + 0.62 t -> the fall starts at t = 0.5 / 0.62
HOOK_CT = 0.5 / 0.62

R = rng(2009)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))
def boom(r, f=40, dur=2.4):
    t = np.arange(ns(dur)) / SR
    return (np.sin(2 * np.pi * f * (1 - 0.25 * t) * t) * np.exp(-t / 0.7) * (1 - np.exp(-t / 0.004))
            + lp(r.standard_normal(len(t)), 300, 2) * np.exp(-t / 0.3) * 1.5)
def rumble(dur, r, level=1.0):
    """building coming down: low roar + debris rattle, swelling then dying"""
    n = ns(dur); t = np.arange(n) / SR
    env = np.minimum(1, t / 0.15) * np.exp(-np.maximum(0, t - 1.2) / 1.4)
    y = lp(colored(n, r, 1.3), 160, 2) * 4 * env + bp(colored(n, r, 0.9), 300, 2500, 2) * 1.2 * env * (0.6 + 0.4 * smooth_noise(n, r, 4))
    y[: len(G.rattle(dur, r, 40, None, True))] += 0.6 * G.rattle(dur, r, 40, None, True)[:n] * env[: len(G.rattle(dur, r, 40, None, True))]
    return st(y) * level
def hiss(dur, r, f0=2500, f1=7000):
    n = ns(dur); return bp(colored(n, r, 0.3), f0, f1, 2) * (0.6 + 0.4 * smooth_noise(n, r, 3))
def hum(dur, f=50):
    t = np.arange(ns(dur)) / SR
    return 0.5 * np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t) + 0.1 * np.sin(2 * np.pi * 3 * f * t)

# ---------------- SFX event table ----------------
a, b = SHOT["hook"]
t0 = HOOK_CT
ev(t0, G.wood_crack(R), -6, 0.1, "hook: crack")
bed(t0, b, rumble(b - t0 + 1, R, 1.0), -2, 0.05, 0.1, "hook: collapse rumble (slowed)")
ev(t0 + 0.3, lp(boom(R, 34, 3.0), 400), -2, 0, "hook: low boom")
a, b = SHOT["est"]
bed(a, SHOT["pit"][1], G.breeze(SHOT["pit"][1] - a, R, 0.6), -14, 0.2, 0.4, "town air")
bed(a, cut(18), st(sum(G.babble(cut(18) - a, R, 120 + 40 * k, 1.0) for k in range(2))), -30, 0.3, 0.3, "distant street murmur")
bed(cut(18), b, st(hum(b - cut(18), 100) * 0.05), -24, 0.2, 0.2, "stacks: light hum")
ev(W(19), G.stroll_step(R, 0.2), -18, 0, "archivist steps")
for k in range(4): ev(W(19) + 0.55 * (k + 1), G.stroll_step(R, 0.2), -18 - k, 0, "steps")
a, b = SHOT["pit"]
for k in range(int((b - a) * 2.2)): ev(a + 0.2 + k / 2.2 + R.uniform(0, 0.05), G.hammer_hit(R, 0.5), -22, 0.2, "pit: hammer far below")
bed(a, b, st(hum(b - a, 48) * 0.3), -20, 0.2, 0.3, "pit: pumps")
a, b = SHOT["section"]
bed(a, b, st(lp(colored(ns(b - a), R, 1.5), 120, 2)), -18, 0.5, 0.4, "underground: deep rumble")
ta = W(51) - 0.1
bed(ta, b, st(lp(G.water_bed(b - ta, R, 1.0, 1.6), 3000)), -10, 0.6, 0.4, "water pushing through")
bed(ta, b, st(G.bubbles(b - ta, R, 6, 400, 1600)), -20, 0.4, 0.4, "gurgles")
ts = W(55)
bed(ts, b, st(hiss(b - ts, R, 1500, 5000)), -20, 0.8, 0.4, "sand hiss")
ev(W(60) + 0.3, G.creak(1.5, R, 20, 32, G.TIMBER, None, 0.15, 0.02, 0.4), -14, 0.3, "archive settling")
a, b = SHOT["warn"]
bed(a, b, G.breeze(b - a, R, 0.6), -16, 0.2, 0.2, "street air")
ev(W(79) - 0.05, G.creak(1.1, R, 26, 40, G.TIMBER, None, 0.2, 0.03, 0.5), -6, -0.2, "CRACKING")
ev(W(80) + 0.05, G.wood_crack(R), -8, 0.3, "crack")
ev(W(81) - 0.05, G.whoa(R), -6, -0.2, "worker shouts")
for k in range(16): ev(W(82) + 0.15 * k + R.uniform(0, 0.05), G.stroll_step(R, 0.5), -12, R.uniform(-0.4, 0.4), "hurried steps")
a, b = SHOT["fall"]
bed(a, CT, st(hum(CT - a, 1) * 0) , -40, 0.1, 0.1, "")
ev(a + 0.05, G.clink(R, 1800, 0.08, 0.5), -18, 0, "clock tick")
ev(a + 1.05, G.clink(R, 1800, 0.08, 0.5), -18, 0, "clock tick")
ev(CT, G.wood_crack(R), -2, 0, "FALL: crack")
ev(CT + 0.2, G.timber_tear(R, 1.5), -4, -0.2, "FALL: tear")
ev(CT + 0.3, boom(R), 0, 0, "FALL: boom")
bed(CT + 0.2, b + 1.0, rumble(b - CT + 0.8, R, 1.0), -1, 0.05, 0.6, "FALL: rumble")
ev(CT + 1.2, boom(R, 48, 1.6), -5, 0.3, "houses go")
ev(CT + 1.25, G.timber_tear(R, 1.0), -6, 0.4, "houses tear")
a, b = SHOT["mourn"]
bed(a, b, G.breeze(b - a, R, 0.5), -12, 0.6, 0.6, "quiet wind")
bed(a, b, st(lp(G.rattle(b - a, R, 2, None, False), 3000)), -30, 0.5, 0.5, "settling debris")
a, b = SHOT["sand"]
bed(a, b, st(lp(G.water_bed(b - a, R, 0.8, 0.4), 4000)), -10, 0.5, 0.4, "beach: surf")
ev(W(115) - 0.2, G.whoosh(1.2, R, 0.4, 300, 2500, 0.9, 0.4, 0.4), -10, 0, "wave rushes in")
ev(W(117), lp(G.whoosh(1.2, R, 0.5, 200, 1800, 0.8, 0.4, 0.5), 2500), -12, 0, "wave drains back")
ev(W(124) + 0.05, lp(G.push_thump(R), 800), -4, 0, "castle drops")
ev(W(124) + 0.08, hp(st(hiss(0.5, R, 2000, 6000))[0] * np.exp(-np.arange(ns(0.5)) / SR / 0.15), 1500), -14, 0, "sand pours")
a, b = SHOT["ww2"]
bed(a, b, G.breeze(b - a, R, 0.4), -18, 0.4, 0.2, "wind over rubble")
a, b = SHOT["site"]
bed(a, b, G.breeze(b - a, R, 0.7), -14, 0.2, 0.2, "site wind")
ev(a + 0.3, G.chain_groan(1.4, R, 0.1, 0.4), -20, 0.4, "crane cable")
a, b = SHOT["dig"]
for k in range(int((b - a) * 1.4)): ev(a + 0.3 + k / 1.4, G.push_thump(R), -16, R.uniform(-0.4, 0.4), "boxes passed along")
bed(W(146) - 0.1, b, st(G.water_bed(b - W(146) + 0.1, R, 1.0, 0.6)), -12, 0.2, 0.2, "pit water sloshing")
a, b = SHOT["freeze"]
bed(a, b, st(hum(b - a, 60) * 0.6 + 0.2 * hiss(b - a, R, 800, 3000)), -16, 0.2, 0.2, "freezer compressor")
for k in range(3): ev(a + 0.5 + k * 1.1, G.stroll_step(R, 0.3), -16, 0.2, "steps")
a, b = SHOT["restore"]
for k in range(int((b - a) * 2)): ev(a + 0.2 + k * 0.5, I.brush(0.4, R, 0.3, True), -14, 0.1, "brush on paper")
a, b = SHOT["court"]
bed(a, b, st(sum(G.babble(b - a, R, 110 + 30 * k, 1.0) for k in range(3))), -26, 0.3, 0.3, "murmur")
ev(W(169) + 0.1, G.hammer_hit(R, 1.2), -6, 0, "gavel")
ev(W(169) + 0.4, G.hammer_hit(R, 1.0), -9, 0, "gavel")
a, b = SHOT["pay"]
bed(a, b, G.breeze(b - a, R, 0.5), -18, 0.2, 0.2, "site air")
ev(W(177) + 0.1, G.oof(R, "oh"), -18, 0.2, "manager sighs")
a, b = SHOT["end"]
bed(a, SHOT["finale"][1], G.breeze(DUR - a, R, 0.4), -18, 0.6, 1.2, "evening air")
a, b = SHOT["finale"]
for k in range(4): ev(W(189) + 0.9 * k, hp(G.whoosh(0.4, R, 0.15, 2500, 6000, 0.5, 0.15, 0.6), 1800), -18, 0, "paper pieces slide")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
# 1) hook: low tense pad on A + timpani pulses, a hit on the fall
ha, hb = SHOT["hook"]
note(I.pad([m(33), m(45), m(48)], hb - ha + 0.3, 0.5, R, 0.3, 0.3, 500), ha, 0.6)
for t in np.arange(0, hb, 0.75): note(I.timpani(m(33), 0.5, R, 1.4), t, 0.5)
note(I.timpani(m(33), 1.0, R, 2.5), HOOK_CT + 0.3, 0.8); note(I.cymbal(0.7, R, 2.4), hb - 0.05, 0.4)
# 2) setting (est .. pit): calm plucked ostinato in A minor, 96 bpm, vibes melody
beat = 0.625
prog = [("Am", [45, 57, 60, 64]), ("F", [41, 57, 60, 65]), ("C", [48, 55, 60, 64]), ("E", [40, 56, 59, 64])]
tune = [76, None, 72, 74, 76, None, 79, 77, 76, None, 72, 71, 69, None, None, None]
t0, t1 = SHOT["est"][0], SHOT["section"][0]
k = 0
while t0 + k * beat < t1:
    t = t0 + k * beat; ch = prog[(k // 8) % 4][1]
    note(I.pluck(m(ch[0] if k % 2 == 0 else ch[0] + 12), 0.55, R, 0.6), t, 0.6, -0.2)
    note(I.pluck(m(ch[1 + k % 3]), 0.4, R, 0.4, 0.6), t + beat / 2, 0.4, 0.25)
    nt = tune[k % 16]
    if nt: note(I.vibes(m(nt), 0.45, R, 1.4), t, 0.35, 0.1)
    k += 1
# 3) section: drone that slowly opens up, ticking pluck accelerating to the warning and the fall
sa, sb = SHOT["section"][0], CT
note(I.pad([m(33), m(45), m(46)], sb - sa, 0.45, R, 1.5, 0.05, 600), sa, 0.6)
t = sa; d = 0.7
while t < CT - 0.05:
    note(I.pluck(m(69), 0.45, R, 0.25, 0.8), t, 0.35, 0.3); t += d; d = max(0.14, d * 0.965)
note(I.timpani(m(33), 1.0, R, 3.0), CT + 0.3, 0.9); note(I.cymbal(0.9, R, 3.0), CT + 0.3, 0.5)
# 4) mourn: somber pad + three slow vibes notes
ma, mb = SHOT["mourn"]
note(I.pad([m(45), m(48), m(52)], mb - ma + 0.5, 0.4, R, 1.0, 0.8, 700), ma, 0.6)
for k, nt in enumerate([76, 72, 69, 64]): note(I.vibes(m(nt), 0.4, R, 2.2), ma + 0.6 + k * 1.1, 0.4)
# 5) sandcastle: music box, light
ba, bb = SHOT["sand"]
for k, nt in enumerate([81, 76, 79, 76, 81, 84, 83, 79, 76, None, None, 74]):
    if nt: note(I.musicbox(m(nt), 0.45, R, 1.2), ba + 0.3 + k * 0.42, 0.35, 0.2)
note(I.pluck(m(57), 0.6, R, 0.5), W(124) + 0.05, 0.6)  # the drop: one low note, then nothing
# 6) ww2 .. site: low pad
wa, wb = SHOT["ww2"][0], SHOT["dig"][0]
note(I.pad([m(40), m(47), m(52)], wb - wa, 0.4, R, 0.8, 0.5, 600), wa, 0.55)
# 7) recovery (dig .. restore): hopeful ostinato, A minor -> C major, 100 bpm
beat = 0.6
prog = [("Am", [45, 60, 64, 69]), ("F", [41, 60, 65, 69]), ("C", [48, 60, 64, 67]), ("G", [43, 59, 62, 67])]
t0, t1 = SHOT["dig"][0], SHOT["court"][0]
k = 0
while t0 + k * beat < t1:
    t = t0 + k * beat; ch = prog[(k // 4) % 4][1]
    note(I.pluck(m(ch[0]), 0.55, R, 0.6), t, 0.55, -0.2)
    note(I.pluck(m(ch[1 + k % 3]), 0.4, R, 0.4, 0.6), t + beat / 2, 0.4, 0.25)
    if t >= SHOT["freeze"][0] and k % 2 == 0: note(I.glock(m(ch[3] + 12), 0.35, R, 1.2), t, 0.3, 0.1)
    k += 1
# 8) court / pay: two low horn answers
for k, nt in enumerate([45, 52, 57]): note(I.brass(m(nt), 0.4, 0.55, R, "horn"), W(169) + k * 0.3, 0.35, 0.2)
note(I.pad([m(41), m(48), m(57)], SHOT["pay"][1] - SHOT["court"][0], 0.35, R, 0.5, 0.5, 600), SHOT["court"][0], 0.45)
# 9) end + finale: warm C major, slow vibes tune, final chord on the last word
ea = SHOT["end"][0]
note(I.pad([m(48), m(55), m(60), m(64)], W(187) - ea + 0.5, 0.4, R, 0.8, 0.6, 800), ea, 0.55)
note(I.pad([m(41), m(53), m(57), m(64)], W(195) - W(187) + 0.3, 0.4, R, 0.6, 0.6, 800), W(187) - 0.2, 0.55)
for k, nt in enumerate([72, 76, 79, 77, 76, 72, 74, None, 72]):
    if nt: note(I.vibes(m(nt), 0.45, R, 1.6), ea + 0.4 + k * 0.6, 0.35, 0.1)
note(I.pad([m(48), m(55), m(60), m(64), m(67)], DUR - W(195), 0.5, R, 0.1, 1.5, 900), W(195), 0.7)
note(I.vibes(m(72), 0.5, R, 3.0), W(195) + 0.1, 0.5)

# 10) suspense: a riser (swelling noise sweep + rising pad) into each reveal, and the music drops out in the beat
def riser(dur, r, f0=300, f1=3000):
    n = ns(dur); t = np.arange(n) / SR; u = t / dur
    nz = colored(n, r, 0.6)
    y = np.zeros(n)
    for k in range(8):  # stepped band sweep
        a, b = k * n // 8, (k + 1) * n // 8
        fc = f0 * (f1 / f0) ** ((k + 0.5) / 8)
        y[a:b] = bp(nz, fc * 0.7, fc * 1.4, 2)[a:b]
    tone = np.sin(2 * np.pi * (110 * t + 110 * t * u)) * 0.3
    return st((y + tone) * u ** 2.2)
REVEALS = [(W(65), W(76), "Nothing"), (W(85), CT + 0.3, "the drop"), (W(157), W(161), "ninety-five percent"), (W(41), W(44), "not quite")]
for a, b, nm in REVEALS:
    note(riser(b - a - 0.05, R), a, 0.55)
    CUES.append((a, f"riser into '{nm}'"))
DROPS = []  # beats before the reveals: music falls away, then comes back with the answer
for i in [75, 43, 160, 100, 107]:
    e = WD[i]["e"]; nxt = WD[i + 1]["s"]
    if nxt - e > 0.45: DROPS.append((e + 0.05, nxt - 0.02))

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "archive", "voice", "voice.wav"))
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
for a, b in DROPS:  # drop-outs: -24 dB over the beat, 60 ms ramps
    g = np.ones(N); i0, i1, rmp = ns(a), ns(b), ns(0.06)
    g[i0:i1] = dbg(-24)
    g[i0:i0 + rmp] = np.linspace(1, dbg(-24), rmp)[: len(g[i0:i0 + rmp])]
    g[max(0, i1 - rmp):i1] = np.linspace(dbg(-24), 1, rmp)[: len(g[max(0, i1 - rmp):i1])]
    mus *= g[None, :]; CUES.append((a, f"music drop-out ({b - a:.2f} s)"))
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
    f.write(f"# Archive short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
