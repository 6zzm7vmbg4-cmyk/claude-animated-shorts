# Sound for "You Steal It" (the Mona Lisa theft, Paris 1911): synthesized SFX (event table locked to the picture:
# words.json + the same time constants as src/videos/monalisa/story.ts / cast.ts) + an original suspense score
# (tiptoe pizzicato bass, ticking, risers under the escalation, drum hits on the reveals, one beat of silence before
# each snap), mixed under the Kokoro voice. Reuses the bridge short's generators (dsp / sfx_gen / instruments).
# Mix standard: voice unchanged, music +3 dB (bed -10 LU under the voice, ducked -3 dB while it speaks), SFX -6 dB;
# master -16 LUFS, <= -1 dBTP, 48 kHz 24-bit.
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
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "monalisa", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.0) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("est", 11), ("gallery", 14), ("hide", 25), ("who", 37), ("theft", 45), ("frame", 57), ("stairs", 64), ("door", 86),
        ("news", 99), ("police", 106), ("trunk", 128), ("florence", 143), ("hooks", 151), ("famous", 168), ("wink", 180)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)
T_LIFT = W(52) - 0.1
T_DOOR_OPEN = W(95) - 0.05
T_KNOB = W(90)
T_LID = W(132) - 0.1
T_LID_F = W(147) - 0.1
T_HEADS = W(121) - 0.1
T_SMOCK = W(81) - 0.1
T_PEEK = W(30) - 0.1
hh = lambda i, s=0: (lambda v: v - math.floor(v))(math.sin(i * 127.1 + s * 311.7) * 43758.5453)

R = rng(1911)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))
def room(dur, r, rt=0.9):
    """big museum room tone: soft air + far murmur"""
    return st(lp(colored(ns(dur), r, 1.0), 700, 2) * 0.25)
def flash_pop(r):
    """1910s magnesium flash: a bright 'fwump' + crackle"""
    t = np.arange(ns(0.5)) / SR
    return hp(r.standard_normal(len(t)), 900) * np.exp(-t / 0.05) * 0.9 + lp(r.standard_normal(len(t)), 400, 2) * np.exp(-t / 0.12) * 1.4
def tick(r, hi=True):
    return G.clink(r, 2600 if hi else 2100, 0.05, 0.6) * 0.6
def steps(t0, t1, rate, g, p, name, scuff=0.35):
    t = t0
    while t < t1:
        ev(t, G.stroll_step(R, scuff), g + R.uniform(-2, 1), p, name); t += 1 / rate
def lid_creak(dur=0.7):
    return G.creak(dur, R, 60, 120, G.WOOD, [(0, 0), (0.2, 1), (0.8, 0.8), (1, 0)], 0.15, 0.03, 0.6)

# ---------------- SFX event table ----------------
# hook (1914): the packed gallery, murmur, flashes
a, b = SHOT["hook"]
bed(a, b + 0.3, st(sum(G.babble(b - a + 0.3, R, 120 + 35 * k, 1.0) for k in range(4))), -14, 0.1, 0.25, "hook: crowd murmur")
def flashes(a, b, name):
    for k in range(3):
        t0 = 0.4 + k * 1.1 + 0.3 * hh(k, 4)
        n = 0
        while True:
            t = t0 + n * 3.3; n += 1
            if t >= b: break
            if t >= a: ev(t, flash_pop(R), -12, [-0.4, 0.0, 0.4][k], name)
flashes(a, b, "hook: camera flash")
# Paris: river air, the city far off
a, b = SHOT["est"]
bed(a, b, G.breeze(b - a, R, 0.7), -12, 0.1, 0.2, "Paris: air")
bed(a, b, st(lp(G.water_bed(b - a, R, 0.4), 2500)), -18, 0.1, 0.2, "Seine water")
bed(a, b, G.bird_chirps(b - a, R, 0.5), -22, 0.2, 0.2, "Paris: birds")
# gallery 1911: echoing footsteps, light murmur
a, b = SHOT["gallery"]
bed(a, b, room(b - a, R), -16, 0.2, 0.2, "gallery room tone")
bed(a, b, st(sum(G.babble(b - a, R, 130 + 40 * k, 0.6, 3.5, 0.4) for k in range(2))), -24, 0.3, 0.3, "gallery: murmur")
steps(a + 0.1, b, 1.6, -14, -0.3, "gallery: footsteps")
# hide (night): a clock ticking in the dark, the storeroom door creaks open
a, b = SHOT["hide"]
t = a
while t < b:
    ev(t, tick(R, int(round((t - a) * 2)) % 2 == 0), -16, 0.5, "night: clock tick"); t += 0.5
ev(T_PEEK, G.creak(0.9, R, 40, 80, G.WOOD, [(0, 0), (0.2, 1), (0.9, 0.6), (1, 0)], 0.2, 0.02, 0.7), -4, 0.3, "storeroom door creak")
# who (1910): glass taps
a, b = SHOT["who"]
bed(a, b, room(b - a, R), -16, 0.3, 0.2, "who: room tone")
for t in [a + 0.5, a + 0.9, W(43) - 0.05]: ev(t, G.clink(R, R.uniform(2800, 3400), 0.3, 1.4), -10, 0.2, "glass tap")
# theft: empty gallery; tiptoe steps; the panel lifted off its hooks
a, b = SHOT["theft"]
bed(a, b, room(b - a, R), -14, 0.3, 0.2, "Monday: empty gallery")
steps(W(48), W(51) - 0.1, 2.2, -16, 0.3, "tiptoe steps", 0.15)
ev(T_LIFT + 0.05, G.creak(0.6, R, 120, 200, G.WOOD, [(0, 0), (0.3, 1), (1, 0)], 0.2, 0.02, 0.5), -8, 0.0, "lift: frame scrapes off the hooks")
ev(T_LIFT + 0.1, G.clink(R, 1500, 0.4, 0.8), -10, 0.1, "lift: hook ring")
# frame left on the stairs
a, b = SHOT["frame"]
bed(a, SHOT["door"][1], st(lp(colored(ns(SHOT["door"][1] - a), R, 1.0), 500, 2) * 0.2), -16, 0.2, 0.2, "stairwell tone")
ev(W(60), G.push_thump(R), -6, 0.3, "frame set down on the step")
ev(W(60) + 0.08, G.clink(R, 2400, 0.25, 1.0), -14, 0.3, "glass case rattle")
# stairs: quick steps down, the smock rustle
a, b = SHOT["stairs"]
steps(a + 0.2, W(76) - 0.2, 3.2, -12, -0.1, "stairs: footsteps down")
ev(T_SMOCK, G.whoosh(0.5, R, 0.2, 1500, 5000, 0.5, 0.2, 0.6), -10, 0.0, "smock rustle")
# door: rattle, the knob comes off, plumber's steps, door opens to the courtyard
ev(W(88) - 0.1, G.rattle(0.7, R, 35), -6, 0.0, "locked door rattles")
ev(T_KNOB, G.swing_squeak(R, 0.8), -8, 0.1, "knob unscrewed")
ev(T_KNOB + 0.25, G.clink(R, 1800, 0.2, 0.8), -12, 0.1, "knob clink")
steps(W(93) - 0.4, W(93) + 0.8, 2.5, -10, -0.4, "plumber steps", 0.5)
ev(T_DOOR_OPEN - 0.2, G.clink(R, 1200, 0.3, 0.6), -10, -0.2, "pliers on the latch")
ev(T_DOOR_OPEN, G.creak(1.0, R, 50, 90, G.WOOD, [(0, 0), (0.2, 1), (0.8, 0.7), (1, 0)], 0.15, 0.02, 0.8), -4, 0.0, "door swings open")
bed(T_DOOR_OPEN, SHOT["door"][1], G.bird_chirps(SHOT["door"][1] - T_DOOR_OPEN, R, 0.8), -14, 0.4, 0.2, "courtyard birds")
# news: the quay, papers flapping, gasps
a, b = SHOT["news"]
bed(a, b, st(sum(G.babble(b - a, R, 120 + 40 * k, 1.1) for k in range(3))), -14, 0.15, 0.2, "news: street crowd")
for k in range(5): ev(a + 0.15 + k * 0.33, G.whoosh(0.35, R, 0.15, 1200, 4000, 0.6, 0.1, 0.5), -14, R.uniform(-0.6, 0.6), "paper flaps")
ev(W(100), G.whoa(R), -12, -0.3, "news: gasp")
# police: room, the stone heads land on the desk
a, b = SHOT["police"]
bed(a, b, room(b - a, R), -18, 0.2, 0.2, "office room tone")
t = a
while t < b:
    ev(t, tick(R, int(round((t - a))) % 2 == 0), -22, -0.5, "office clock"); t += 1.0
ev(W(112), G.whoa(R), -12, 0.3, "Picasso gasps")
ev(T_HEADS, G.push_thump(R), -2, 0.0, "stone heads THUD on the desk")
ev(T_HEADS + 0.12, G.push_thump(R), -6, 0.1, "second head")
# trunk: lid creaks open
ev(T_LID, lid_creak(), -4, 0.0, "trunk lid creak (Paris)")
bed(SHOT["trunk"][0], SHOT["trunk"][1], st(lp(colored(ns(SHOT["trunk"][1] - SHOT["trunk"][0]), R, 1.0), 600, 2) * 0.2), -18, 0.3, 0.3, "room tone")
# Florence: street outside, lid, dealer's gasp
a, b = SHOT["florence"]
bed(a, b, G.bird_chirps(b - a, R, 0.6), -18, 0.3, 0.2, "Florence birds")
ev(T_LID_F, lid_creak(0.6), -6, 0.0, "trunk lid creak (Florence)")
ev(T_LID_F + 0.3, G.whoa(R), -10, 0.3, "dealer gasps")
# hooks: the crowd at the empty wall
a, b = SHOT["hooks"]
bed(a, b, st(sum(G.babble(b - a, R, 115 + 35 * k, 1.0, 3.8, 0.6) for k in range(4))), -15, 0.4, 0.3, "reopening: crowd murmur")
ev(W(165), G.clink(R, 1600, 0.5, 0.6), -12, 0.0, "hooks: a ring")
# famous (1914) and the wink
a, b = SHOT["famous"]
bed(a, b, st(sum(G.babble(b - a, R, 125 + 35 * k, 1.1) for k in range(4))), -14, 0.4, 0.2, "1914 crowd")
flashes(a, b, "1914: camera flash")
a, b = SHOT["wink"]
bed(a, b, G.bird_chirps(b - a, R, 0.7), -16, 0.2, 0.8, "wink: courtyard birds")
ev(W(181) + 0.05, I.glock(I.m2f(93), 0.7, R, 1.2), -6, 0.3, "wink: ding")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
def riser(t0, t1, g=0.5, lo=300, hi=3000):
    """noise riser + rising pad: tension building toward a hit at t1"""
    d = t1 - t0
    if d <= 0.2: return
    n = ns(d); u = np.linspace(0, 1, n)
    x = colored(n, R, 0.5)
    sos = signal.butter(2, [lo / (SR / 2), min(0.95, hi / (SR / 2))], "band", output="sos")
    y = signal.sosfilt(sos, x) * (u ** 2.2)
    note(st(y) * 0.6, t0, g)
def hit(t, g=0.8, big=True):
    note(I.timpani(m(38), 1.0 if big else 0.7, R, 2.2), t, g)
    if big: note(I.cymbal(0.7, R, 2.0), t, 0.35 * g)
    note(st(lp(colored(ns(0.6), R, 1.0), 120, 2) * np.exp(-np.arange(ns(0.6)) / SR / 0.15)) * 2.0, t, 0.7 * g)
def silence(t0, t1, fade=0.06):
    """cut the score for one beat before a snap"""
    i0, i1 = ns(t0), ns(t1); f = ns(fade)
    g = np.ones(N); g[i0:i1] = 0
    g[max(0, i0 - f):i0] = np.linspace(1, 0, min(f, i0))
    mus[:, :] *= g[None, :]

BPM = 104; beat = 60 / BPM
# tiptoe theme in D minor: pizzicato walking bass (D A F A / C A Bb A ...) + a sneaky clarinet-ish pluck line
bass = [38, 45, 41, 45, 36, 45, 34, 45, 38, 45, 41, 45, 40, 45, 37, 45]
mel = [62, None, 65, 64, None, 62, 61, None, 62, None, 69, 67, 65, None, 64, None]
def tiptoe(t0, t1, gb=0.7, gm=0.35, mel_on=True):
    k = 0
    while t0 + k * beat / 2 < t1:
        t = t0 + k * beat / 2
        nt = bass[k % 16]
        note(I.pluck(m(nt), 0.75, R, 0.5, 0.35), t, gb * (1.0 if k % 2 == 0 else 0.7), -0.15)
        if mel_on and mel[k % 16]: note(I.pluck(m(mel[k % 16] + 12), 0.45, R, 0.5, 0.8), t, gm, 0.25)
        if k % 2 == 1: note(I.brush(0.35, R, 0.2), t, 0.25, 0.1)
        k += 1
# 1) hook: a held minor pad, a heartbeat timpani, a question chord into the flash
a, b = SHOT["hook"]
note(I.pad([m(50), m(53), m(57)], b - a + 0.3, 0.45, R, 0.4, 0.4, 700), a, 0.6)
for t in np.arange(a + 0.2, b - 0.3, 0.9): note(I.timpani(m(38), 0.45, R, 1.2), t, 0.35)
riser(b - 1.2, b, 0.7)
silence(b - 0.25, b)
hit(b, 0.9)
# 2) Paris / gallery: the tiptoe theme, light
tiptoe(SHOT["est"][0] + 0.1, SHOT["hide"][0] - 0.1, 0.6, 0.3)
# 3) hide (night): only the bass on D, slow, a high trembling pad; a hit on "hiding" (the peek)
a, b = SHOT["hide"]
note(I.pad([m(62), m(63), m(74)], b - a, 0.25, R, 0.8, 0.5, 1800), a, 0.35)
for t in np.arange(a, b, beat): note(I.pluck(m(38), 0.7, R, 0.5, 0.3), t, 0.55, -0.1)
silence(T_PEEK - 0.35, T_PEEK)
hit(T_PEEK, 0.6, False)
# 4) who (1910 flashback): soft music box over a pad
a, b = SHOT["who"]
note(I.pad([m(50), m(57), m(62), m(65)], b - a, 0.35, R, 0.5, 0.5, 900), a, 0.45)
for k, nt in enumerate([74, 77, 76, 74, 72, 74]): note(I.musicbox(m(nt), 0.5, R, 1.4), a + 0.3 + k * 0.42, 0.35)
# 5) theft .. door: the tiptoe theme returns, faster bass and a riser into the lift; tension under the stairs
a = SHOT["theft"][0]
tiptoe(a + 0.1, T_LIFT - 0.3, 0.7, 0.32)
riser(W(48), T_LIFT, 0.5)
silence(T_LIFT - 0.3, T_LIFT)
hit(T_LIFT, 0.7, False)
tiptoe(T_LIFT + 0.4, SHOT["stairs"][0] + 0.2, 0.7, 0.32)
# question on the stairs: suspended pad, ticking
a, b = SHOT["stairs"]
note(I.pad([m(50), m(55), m(57)], b - a, 0.4, R, 0.3, 0.4, 900), a, 0.5)
t = a
while t < b:
    note(I.pluck(m(74), 0.4, R, 0.25, 0.9), t, 0.25, 0.4); t += beat / 2
hit(W(76), 0.45, False)  # "She's painted on wood"
# the locked door: riser, then silence on "Then," and a hit on "opens"
a, b = SHOT["door"]
for t in np.arange(a, W(91) - 0.6, beat / 2): note(I.pluck(m(38), 0.8, R, 0.4, 0.3), t, 0.6, -0.1)
riser(W(86), W(91) - 0.5, 0.6)
silence(W(91) - 0.5, T_DOOR_OPEN)
note(I.pad([m(62), m(65), m(69)], 0.01 + T_DOOR_OPEN - W(91) + 0.1, 0.0, R, 0.1, 0.1), W(91), 0.0)
hit(T_DOOR_OPEN, 0.9)
note(I.pad([m(50), m(54), m(57), m(62)], b - T_DOOR_OPEN, 0.45, R, 0.1, 0.4, 1200), T_DOOR_OPEN, 0.55)  # relief: D major
# 6) news + police: fast escalation (riser), silence before "Pablo", hit; comic plucks for Luckily / Unluckily
a = SHOT["news"][0]
k = 0
while a + k * beat / 2 < W(112) - 0.6:
    t = a + k * beat / 2
    note(I.pluck(m(bass[k % 16]), 0.85, R, 0.4, 0.35), t, 0.7, -0.15)
    note(I.snare(0.25 + 0.4 * (t - a) / (W(112) - a), R, 0.15), t + beat / 4, 0.25, 0.1)
    k += 1
riser(W(106), W(112) - 0.6, 0.7)
silence(W(112) - 0.6, W(112) - 0.05)
hit(W(112) - 0.05, 0.9)
for k, nt in enumerate([67, 71, 74]): note(I.pluck(m(nt), 0.6, R, 0.5, 0.7), W(114) + k * 0.15, 0.45, 0.2)      # Luckily: up
silence(W(119) - 0.25, W(119))
for k, nt in enumerate([62, 61, 60, 59]): note(I.pluck(m(nt), 0.6, R, 0.6, 0.5), W(119) + k * 0.22, 0.5, -0.2)  # Unluckily: down
hit(T_HEADS, 0.7, False)
# 7) trunk / Florence: low pad + heartbeat; hit on the lid; a little Italian mandolin tremolo in Florence
a, b = SHOT["trunk"]
note(I.pad([m(38), m(45), m(50)], b - a, 0.45, R, 0.6, 0.4, 600), a, 0.55)
silence(T_LID - 0.35, T_LID)
hit(T_LID, 0.8)
for t in np.arange(T_LID + 0.6, b, 0.9): note(I.timpani(m(38), 0.35, R, 1.0), t, 0.3)
a, b = SHOT["florence"]
for k in range(int((b - a) / 0.07)):
    t = a + k * 0.07; nt = [62, 66, 69][(k // 6) % 3]
    note(I.pluck(m(nt + 12), 0.35, R, 0.15, 0.9), t, 0.22, 0.3)
riser(a, T_LID_F, 0.5)
hit(T_LID_F, 0.6, False)
# 8) the strangest part: silence on the question, a building riser under the crowd, a hit on "four empty hooks"
a, b = SHOT["hooks"]
silence(W(151) - 0.2, W(154) + 0.4)
note(I.pad([m(50), m(53), m(56)], b - W(155), 0.4, R, 1.2, 0.3, 900), W(155), 0.55)
for t in np.arange(W(155), W(164) - 0.4, beat / 2): note(I.pluck(m(74), 0.5, R, 0.25, 0.9), t, 0.3, 0.3)
riser(W(158), W(164) - 0.35, 0.8)
silence(W(164) - 0.35, W(165) - 0.05)
hit(W(165) - 0.05, 0.9)
# 9) the answer: the question again over a slow build, one beat of silence, then the punchline chord + theme
a = SHOT["famous"][0]
note(I.pad([m(50), m(53), m(57), m(62)], W(180) - a, 0.4, R, 0.6, 0.2, 900), a, 0.55)
for t in np.arange(a + 0.2, W(179), 0.6): note(I.timpani(m(38), 0.4, R, 1.0), t, 0.32)
riser(W(172), W(179) + 0.3, 0.6)
silence(W(179) + 0.3, W(181) - 0.05)
hit(W(181) - 0.05, 0.8)
note(I.pad([m(50), m(54), m(57), m(62), m(66)], DUR - W(181), 0.5, R, 0.05, 1.4, 1400), W(181) - 0.05, 0.7)  # D major
for k, nt in enumerate([62, 66, 69, 74]): note(I.pluck(m(nt), 0.6, R, 0.6, 0.6), W(181) + 0.35 + k * 0.14, 0.45, 0.1)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "monalisa", "voice", "voice.wav"))
v = signal.resample_poly(v, SR, vsr, axis=-1) if vsr != SR else v
voice = np.zeros((2, N)); vv = st(v)[:, :N]; voice[:, : vv.shape[1]] = vv
mus = mus + 0.18 * convolve_st(mus, make_ir(1.4, 7))
sfx = sfx + 0.14 * convolve_st(sfx, make_ir(1.2, 8))  # big stone rooms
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
    f.write(f"# Mona Lisa short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
