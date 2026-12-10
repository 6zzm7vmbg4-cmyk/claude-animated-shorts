# Sound for "The Air Under Lengede": synthesized SFX (event table locked to the picture: words.json + the same time
# constants as src/videos/lengede/story.ts / cast.ts) + an original score, mixed under the Kokoro voice.
# Reuses the bridge short's generators (dsp / sfx_gen / instruments). Mix standard: voice unchanged, music +3 dB
# (bed -13 LU under the voice +3, ducked -3 dB while it speaks), SFX -6 dB; master -16 LUFS, <= -1 dBTP, 48 kHz.
# Tone: respectful (29 men died): no comic stings; tension under the flood, warmth from the knocks on.
import os, sys, json, math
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
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "lengede", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.3) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("est", 19), ("brk", 34), ("pour", 43), ("men", 56), ("old", 66), ("why", 79), ("tub", 86), ("pocket", 97),
        ("wait", 105), ("insist", 116), ("drill", 123), ("tea", 131), ("bomb", 138), ("ride", 151), ("crowd", 161), ("lamps", 170), ("chile", 175)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)
TBR = W(41) - 0.08
TFALL = TBR + math.sqrt((70 - 4) / 4.9) / 1.25  # the falling column reaches the main level
TBREAK = W(125) - 0.05
TKNOCK = W(129) - 0.04
TCAGE = W(63) - 0.6
HOOK_SEC = cut(11)

R = rng(1963)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))

def rush(dur, r, level=1.0, bright=1400):
    """water and mud pouring: broad noise roar with surges and a low body"""
    n = ns(dur)
    sw = 0.7 + 0.3 * smooth_noise(n, r, 1.1)
    y = (lp(colored(n, r, 0.6), bright, 2) * 1.6 + lp(colored(n, r, 1.4), 160, 2) * 2.5) * sw
    return np.stack([y * (1 + 0.12 * smooth_noise(n, r, 0.6)), y * (1 - 0.12 * smooth_noise(n, r, 0.6))]) * level
def boom(r, f=40, dur=2.4):
    t = np.arange(ns(dur)) / SR
    return (np.sin(2 * np.pi * f * (1 - 0.25 * t) * t) * np.exp(-t / 0.7) * (1 - np.exp(-t / 0.004))
            + lp(r.standard_normal(len(t)), 260, 2) * np.exp(-t / 0.3) * 1.6)
def motor(dur, r, f0=48, level=1.0):
    """diesel / winch motor: low harmonic buzz with a little wobble"""
    n = ns(dur); t = np.arange(n) / SR
    f = f0 * (1 + 0.02 * smooth_noise(n, r, 0.8))
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = sum(np.sin(k * ph) / k ** 0.8 for k in range(1, 9)) * 0.4 + 0.25 * lp(colored(n, r, 1.0), 400, 2)
    return y * level
def drill(dur, r):
    """rotary drill in rock: grinding noise pulsed by the rotation, rising a little"""
    n = ns(dur); t = np.arange(n) / SR
    rot = 0.6 + 0.4 * np.sin(2 * np.pi * (5 + 2 * t / max(dur, 1e-3)) * t) ** 2
    return (bp(colored(n, r, 0.5), 300, 2400, 2) * rot * 1.2 + motor(dur, r, 55, 0.7)) * (0.6 + 0.4 * smooth_noise(n, r, 3))
def scrape(dur, r):
    """steel capsule rubbing rock on its way up"""
    n = ns(dur)
    return bp(colored(n, r, 0.9), 200, 1500, 2) * (0.4 + 0.6 * np.clip(smooth_noise(n, r, 4), 0, 1)) * 0.8
def knock(r):
    """hammer on a steel pipe: a low clang + ringing"""
    a = G.clink(r, r.uniform(520, 620), 0.6, 0.8) * 2.2; h = G.hammer_hit(r, 0.8)
    n = max(len(a), len(h)); y = np.zeros(n); y[: len(a)] += a; y[: len(h)] += 0.6 * h
    return y
def flash(r):
    """press camera: shutter click + flash-gun whine"""
    t = np.arange(ns(0.25)) / SR
    click = hp(r.standard_normal(len(t)), 2500) * np.exp(-t / 0.006)
    whine = np.sin(2 * np.pi * (3000 + 2500 * t) * t) * 0.05 * np.exp(-t / 0.12)
    return click * 0.8 + whine
def drip(r):
    return G.bubbles(0.3, r, 3, 700, 1500, (0.02, 0.05))
def crowd_cheer(dur, r, people=14):
    y = np.zeros((2, ns(dur)))
    for k in range(people):
        h = G.hurrah(r, r.uniform(110, 260), r.uniform(0.9, 1.3))
        place(y, pan(h, r.uniform(-0.8, 0.8)), r.uniform(0, max(0.1, dur - 0.8)), r.uniform(0.3, 0.7))
    return y

# ---------------- SFX event table ----------------
# hook: the floodlit rig at the shaft head, then the rock around the rising capsule
a, b = SHOT["hook"]
bed(a, HOOK_SEC, st(sum(G.babble(HOOK_SEC - a, R, 120 + 35 * k, 1.0) for k in range(5))), -22, 0.1, 0.2, "hook: crowd murmur")
bed(a, HOOK_SEC, motor(HOOK_SEC - a, R, 42), -16, 0.1, 0.2, "hook: winch motor")
for k in range(5): ev(0.6 + k * 0.7 + R.uniform(0, 0.3), flash(R), -12, R.uniform(-0.7, 0.7), "hook: press flash")
bed(HOOK_SEC, b, scrape(b - HOOK_SEC, R), -10, 0.1, 0.2, "hook: capsule scraping rock")
bed(HOOK_SEC, b, motor(b - HOOK_SEC, R, 38, 0.5), -20, 0.1, 0.2, "hook: winch far above")
# est: autumn fields
a, b = SHOT["est"]
bed(a, b, G.breeze(b - a, R, 0.7), -12, 0.3, 0.3, "est: autumn breeze")
bed(a, b, G.bird_chirps(b - a, R, 0.4), -20, 0.3, 0.3, "est: birds")
# the break, the night
a, b = SHOT["brk"]
bed(a, SHOT["men"][1], G.crickets(SHOT["men"][1] - a, R, 2), -30, 0.4, 0.4, "night: last crickets")
ev(TBR - 0.6, G.creak(0.8, R, 25, 45, G.TIMBER, [(0, 0), (0.5, 0.8), (1, 1)], 0.15, 0.02, 0.5), -10, 0, "pond floor groans")
ev(TBR, boom(R), 0, 0, "BREAK: the floor gives way")
ev(TBR, G.wood_crack(R), -6, 0.2, "BREAK: rock cracks")
ev(TBR + 0.05, G.splash_big(R), -4, 0, "BREAK: water drops")
bed(TBR + 0.1, SHOT["pour"][1], rush(SHOT["pour"][1] - TBR - 0.1, R, 1.0), -2, 0.3, 0.6, "pour: water and mud roar")
ev(TFALL, G.splash_big(R), -2, 0, "pour: the column hits the main level")
ev(TFALL, boom(R, 55, 1.5), -6, 0, "pour: impact")
a, b = SHOT["men"]
bed(a, b, st(lp(G.water_bed(b - a, R, 0.8), 2000)), -8, 0.2, 0.3, "men: water running along the level")
for k in range(int((b - a) * 3)): ev(a + 0.1 + k / 3 + R.uniform(0, 0.05), lp(G.bubbles(0.2, R, 8, 200, 900), 2500), -14, R.uniform(-0.5, 0.5), "men: splashing steps")
for k, t in enumerate([a + 0.4, a + 1.6, a + 2.8]): ev(t, G.whoa(R), -18, [-0.5, 0.3, -0.2][k], "men: shouts")
ev(TCAGE - 0.3, G.clink(R, 900, 0.8, 0.6), -10, 0.3, "cage bell")
ev(TCAGE - 0.05, G.clink(R, 900, 0.8, 0.6), -10, 0.3, "cage bell")
bed(TCAGE, b, motor(b - TCAGE, R, 36, 0.8), -12, 0.2, 0.3, "cage: winding engine")
bed(TCAGE, b, G.rattle(b - TCAGE, R, 18, None, True), -16, 0.1, 0.3, "cage: rattle up the shaft")
a, b = SHOT["old"]
bed(a, b, st(lp(G.water_bed(b - a, R, 0.6), 1500)), -10, 0.2, 0.3, "old: rising water")
for k in range(int((b - a) * 2.6)): ev(a + 0.1 + k / 2.6, G.stroll_step(R, 0.6), -14, R.uniform(-0.4, 0.4), "old: climbing steps")
for k, t in enumerate([a + 1.0, a + 2.6]): ev(t, G.oof(R, "ugh"), -20, 0.2 - 0.4 * k, "old: breathing")
a, b = SHOT["why"]
bed(a, b, st(lp(G.water_bed(b - a, R, 0.4), 1200)), -14, 0.2, 0.3, "why: water lapping")
for k in range(4): ev(a + 0.3 + k * 0.5, drip(R), -16, R.uniform(-0.6, 0.6), "why: drips")
# the bathtub insert
a, b = SHOT["tub"]
bed(a, b, st(G.bubbles(b - a, R, 1.0, 900, 2000)), -26, 0.2, 0.2, "tub: tap drips")
ev(W(86) + 0.1, G.clink(R, 2400, 0.4, 1.2), -16, 0, "tub: glass clink")
ev(W(86) + 0.6, lp(G.bubbles(0.9, R, 14, 200, 800, (0.03, 0.08)), 1800), -10, 0, "tub: glass goes under (gloop)")
ev(W(94), lp(G.whoosh(0.8, R, 0.3, 200, 900, 0.6, 0.2, 0.1), 1500), -14, 0, "tub: water rises")
a, b = SHOT["pocket"]
bed(a, b, st(lp(colored(ns(b - a), R, 1.6), 120)) * 0.6, -14, 0.4, 0.4, "pocket: deep hush")
for k in range(5): ev(a + 0.3 + k * 0.55 + R.uniform(0, 0.2), drip(R), -14, R.uniform(-0.6, 0.6), "pocket: drips")
# ten days later
a, b = SHOT["wait"]
bed(a, SHOT["tea"][1], G.breeze(SHOT["tea"][1] - a, R, 0.6), -14, 0.4, 0.3, "surface: breeze")
bed(a, b, st(sum(G.babble(b - a, R, 130 + 40 * k, 0.9, 3.0, 0.5) for k in range(3))), -28, 0.4, 0.3, "wait: hushed voices")
a, b = SHOT["insist"]
bed(a, b, st(sum(G.babble(b - a, R, 115 + 25 * k, 1.1, 4.8, 0.85) for k in range(2))), -22, 0.2, 0.2, "insist: argument")
ev(W(121), motor(SHOT["insist"][1] - W(121) + 0.2, R, 50, 0.8), -14, 0.3, "insist: drill engine starts")
a, b = SHOT["drill"]
bed(a, TBREAK, drill(TBREAK - a, R), -6, 0.15, 0.05, "drill: grinding through rock")
ev(TBREAK, G.wood_crack(R), -4, 0, "drill: breaks through")
ev(TBREAK + 0.03, G.rattle(0.6, R, 60, None, True), -10, 0.2, "drill: rock chips fall")
for k in range(3): ev(TKNOCK + 0.28 * k, knock(R), -2, 0.1, "KNOCK")
for k in range(3): ev(TKNOCK + 1.0 + 0.28 * k, knock(R) * 0.6, -6, -0.1, "knock (answer)")
a, b = SHOT["tea"]
ev(a + 0.2, lp(G.bubbles(b - a - 0.4, R, 25, 300, 1200, (0.01, 0.03)), 3000), -12, 0, "tea: pouring")
# the capsule
a, b = SHOT["bomb"]
bed(a, b, G.breeze(b - a, R, 0.5), -16, 0.3, 0.3, "bomb: breeze")
bed(W(141), min(b, W(141) + 3.5), G.rattle(min(b, W(141) + 3.5) - W(141), R, 14), -12, 0.1, 0.3, "bomb: winch ratchet")
ev(W(141) - 0.1, G.clink(R, 700, 0.9, 0.7), -10, 0, "bomb: steel clank")
a, b = SHOT["ride"]
bed(a, b, scrape(b - a, R), -8, 0.1, 0.2, "ride: capsule scraping up")
bed(a, b, motor(b - a, R, 40, 0.6), -16, 0.1, 0.2, "ride: winch")
a, b = SHOT["crowd"]
bed(a, b, st(sum(G.babble(b - a, R, 120 + 30 * k, 1.0) for k in range(6))), -18, 0.1, 0.3, "crowd: murmur")
for k in range(11):
    t = W(161) - 0.3 + k * (W(169) - W(161)) / 10
    if t < b: ev(t, crowd_cheer(1.2, R, 5), -12, 0, "crowd: cheer for each man")
for k in range(int((b - a) * 2.5)): ev(a + 0.2 + k / 2.5 + R.uniform(0, 0.2), flash(R), -12, R.uniform(-0.8, 0.8), "crowd: press flashes")
bed(W(167), b, G.applause(b - W(167), R, 40), -12, 0.3, 0.3, "crowd: applause")
a, b = SHOT["lamps"]
bed(a, b, G.breeze(b - a, R, 0.4), -18, 0.5, 0.5, "lamps: evening air")
a, b = SHOT["chile"]
bed(a, b, G.breeze(b - a, R, 0.6, 0.2, 1400), -16, 0.4, 1.2, "chile: desert wind")
ev(a + 0.6, crowd_cheer(2.5, R, 16), -8, 0, "chile: cheering")
bed(a + 0.6, b, G.applause(b - a - 0.6, R, 50), -12, 0.3, 1.5, "chile: applause")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
# 1) hook: held D minor pad, soft timpani heartbeat, swell into the flash
ha, hb = SHOT["hook"]
note(I.pad([m(38), m(50), m(53), m(57)], hb - ha + 0.3, 0.5, R, 0.8, 0.4), ha, 0.6)
for t in np.arange(0.3, hb - 0.3, 1.0): note(I.timpani(m(38), 0.45, R, 1.4), t, 0.45)
for tv, v in I.snare_roll(hb - 1.4, hb, 0.1, 0.6, R): note(I.snare(v, R, 0.2, buzz=True), tv, 0.25)
note(I.cymbal(0.7, R), hb, 0.45)
# 2) setting: a calm plucked ostinato in D minor, 0.6 s beats, glock line on top
beat = 0.6
prog = [("Dm", [50, 57, 62, 65]), ("Bb", [46, 58, 62, 65]), ("Gm", [43, 55, 62, 67]), ("A", [45, 57, 61, 64])]
tune = [74, None, 72, 74, 69, None, 65, None, 67, None, 69, 70, 69, None, None, None]
t0, t1 = SHOT["est"][0], TBR - 0.4
k = 0
while t0 + k * beat < t1:
    t = t0 + k * beat; ch = prog[(k // 4) % 4][1]
    note(I.pluck(m(ch[0] - 12 if k % 2 == 0 else ch[0]), 0.5, R, 0.6), t, 0.6, -0.2)
    note(I.pluck(m(ch[1 + k % 3]), 0.35, R, 0.4, 0.7), t + beat / 2, 0.4, 0.25)
    nt = tune[k % 16]
    if nt: note(I.glock(m(nt), 0.3, R, 1.0), t, 0.3, 0.1)
    k += 1
# 3) the flood: silence on the break, then a low drone with timpani pulses until the water stops
fa, fb = TBR + 0.6, SHOT["why"][1]
note(I.timpani(m(38), 1.0, R, 3.0), TBR, 0.8)
note(I.pad([m(38), m(45), m(50), m(51)], fb - fa, 0.45, R, 1.2, 1.0, 600), fa, 0.6)
t = fa; d = 1.1
while t < SHOT["old"][1]:
    note(I.timpani(m(38), 0.5, R, 1.4), t, 0.45); t += d; d = max(0.55, d * 0.97)
# 4) the analogy: light curious plucks + glock (A minor, plain)
ta, tb2 = SHOT["tub"]
for k, nt in enumerate([69, 72, 76, 74, 72, 76, 79, 77]):
    if ta + k * 0.4 < tb2: note(I.glock(m(nt), 0.35, R, 1.2), ta + k * 0.4, 0.4, 0.2 * (-1) ** k)
note(I.pad([m(45), m(57), m(60), m(64)], tb2 - ta, 0.35, R, 0.3, 0.6), ta, 0.45)
# 5) pocket + waiting: sparse, somber; a soft heartbeat
pa, pb = SHOT["pocket"][0], SHOT["insist"][0]
note(I.pad([m(38), m(50), m(53)], pb - pa + 0.6, 0.35, R, 0.8, 1.0, 700), pa, 0.5)
for t in np.arange(pa + 0.4, pb, 1.3): note(I.timpani(m(38), 0.25, R, 1.0), t, 0.3); note(I.timpani(m(38), 0.18, R, 1.0), t + 0.28, 0.25)
for k, nt in enumerate([69, 65, 62]): note(I.glock(m(nt), 0.3, R, 2.0), SHOT["wait"][0] + 0.5 + k * 0.8, 0.35)
# 6) insist -> drill: a rising pulse (pluck 8ths climbing), cut to silence at the breakthrough, knocks alone
ia = SHOT["insist"][0]
k = 0
while ia + k * 0.3 < TBREAK - 0.1:
    t = ia + k * 0.3
    note(I.pluck(m(50 + (k // 8) % 4 * 2), 0.4 + 0.02 * k, R, 0.35, 0.6), t, 0.45, 0.2 * (-1) ** k)
    k += 1
note(I.pad([m(38), m(50), m(52)], TBREAK - ia, 0.3, R, 1.5, 0.05), ia, 0.45)
# 7) hope: from the tea on, D major opens up; brass swell under the rescue; a hymn-like line
ha2 = TKNOCK + 1.0
prog2 = [[50, 57, 62, 66], [43, 59, 62, 67], [45, 57, 61, 64], [50, 57, 62, 66], [47, 59, 62, 66], [43, 55, 62, 67], [45, 57, 61, 64], [50, 57, 62, 66]]
hymn = [74, 74, 76, 78, 78, 76, 74, 73, 71, 71, 73, 74, 74, 73, 73, None]
hb2 = SHOT["lamps"][0]
k = 0; bt = 0.75
while ha2 + k * bt < hb2:
    t = ha2 + k * bt; ch = prog2[(k // 2) % 8]
    if k % 2 == 0: note(I.pad([m(x) for x in ch], 2 * bt + 0.2, 0.32 + 0.1 * (t > SHOT["ride"][0]), R, 0.2, 0.4), t, 0.5)
    note(I.pluck(m(ch[0] - 12), 0.45, R, 0.7), t, 0.5, -0.2)
    nt = hymn[k % 16]
    if nt and t > SHOT["bomb"][0]: note(I.glock(m(nt), 0.35, R, 1.4), t, 0.35, 0.1)
    k += 1
for k, nt in enumerate([62, 66, 69]): note(I.brass(m(nt - 12), 2.4, 0.5, R, "horn"), SHOT["crowd"][0] + 0.2 + k * 0.05, 0.3, -0.3 + 0.3 * k)
note(I.cymbal(0.4, R, 3.0), SHOT["crowd"][0], 0.3)
# 8) lamps: quiet minor, three falling glock notes
la, lb = SHOT["lamps"]
note(I.pad([m(50), m(53), m(57)], lb - la + 0.8, 0.35, R, 0.6, 1.0, 700), la, 0.5)
for k, nt in enumerate([69, 65, 62]): note(I.glock(m(nt), 0.3, R, 2.2), la + 0.3 + k * 0.6, 0.35)
# 9) Chile: warm D major resolve, final chord on the last word
ca = SHOT["chile"][0]
k = 0
while ca + k * bt < W(189):
    t = ca + k * bt; ch = prog2[(k // 2) % 8]
    if k % 2 == 0: note(I.pad([m(x) for x in ch], 2 * bt + 0.2, 0.4, R, 0.2, 0.4), t, 0.5)
    note(I.pluck(m(ch[0] - 12), 0.5, R, 0.7), t, 0.5, -0.2)
    note(I.glock(m(hymn[k % 16] or 74), 0.3, R, 1.2), t, 0.3, 0.1)
    k += 1
note(I.pad([m(50), m(57), m(62), m(66), m(69)], DUR - W(189), 0.5, R, 0.1, 1.5), W(189), 0.7)
note(I.glock(m(74), 0.5, R, 2.5), W(189) + 0.3, 0.5)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "lengede", "voice", "voice.wav"))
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
    f.write(f"# Lengede short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
