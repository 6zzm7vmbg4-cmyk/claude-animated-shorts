# Sound for the Apollo 13 short: synthesized SFX (event table locked to the picture: words.json + the same time
# constants as src/videos/apollo13/story.ts / cast.ts) + an original SUSPENSE score: a low drone and a ticking pulse
# that tighten under the escalation, noise risers into every reveal, timpani/boom hits ON the reveal words, and a
# one-beat music drop-out right before each snap ("Then, / a bang", "Unluckily, / they're square", "And a sock",
# the last line). Reuses the bridge short's generators (dsp / sfx_gen / instruments).
# Mix: voice unchanged, music +3 dB (bed -10 LU under the voice, ducked -3 dB while it speaks), SFX -6 dB;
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
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "apollo13", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.0) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
TB = W(20) - 0.05
TSPLASH = W(145) - 0.04
BONK = W(97) - 0.05
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("sock", 6), ("est", 9), ("bang", 18), ("problem", 26), ("hide", 31), ("cold", 53), ("breath", 68), ("spare", 76),
        ("square", 91), ("houston", 98), ("table", 112), ("build", 132), ("splash", 140), ("record", 148), ("end", 166)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)

R = rng(1970)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))
def tone(f, dur, amp=1.0, att=0.004, rel=0.02, kind="sine"):
    t = np.arange(ns(dur)) / SR
    y = np.sin(2 * np.pi * f * t) if kind == "sine" else np.sign(np.sin(2 * np.pi * f * t)) * 0.6
    env = np.minimum(1, t / att) * np.minimum(1, (dur - t) / rel)
    return y * env * amp
def quindar(start=True):  # Apollo radio "beep": 2525 Hz intro / 2475 Hz release tone, 250 ms
    return lp(tone(2525 if start else 2475, 0.25, 0.5), 6000)
def boom(r, f=42, dur=2.2):
    t = np.arange(ns(dur)) / SR
    return (np.sin(2 * np.pi * f * (1 - 0.25 * t) * t) * np.exp(-t / 0.6) * (1 - np.exp(-t / 0.004))
            + lp(r.standard_normal(len(t)), 300, 2) * np.exp(-t / 0.25) * 1.5)
def hiss(dur, r, decay=2.0):
    n = ns(dur); t = np.arange(n) / SR
    return bp(colored(n, r, 0.3), 1200, 7000, 2) * np.exp(-t / decay) * (0.8 + 0.2 * smooth_noise(n, r, 6))
def hum(dur, r, f=60):
    n = ns(dur); t = np.arange(n) / SR
    return (0.6 * np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t) + 0.3 * lp(colored(n, r, 1.0), 400)) * 0.5
def rustle(r, dur=0.35):
    n = ns(dur); t = np.arange(n) / SR
    return hp(colored(n, r, 0.2), 2500) * (np.exp(-t / 0.12)) * (0.5 + 0.5 * smooth_noise(n, r, 25))
def tape_rip(r, dur=0.45):
    n = ns(dur); t = np.arange(n) / SR
    return bp(r.standard_normal(n), 800, 5000) * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 70 * t))) * np.minimum(1, t / 0.02) * np.exp(-t / 0.3)
def flop(r):
    return lp(G.push_thump(r), 900)
def boing(r, f0=180, dur=0.5):
    t = np.arange(ns(dur)) / SR
    f = f0 * (1 + 0.6 * np.exp(-t / 0.08) * np.sin(2 * np.pi * 14 * t))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.18)

# ---------------- SFX event table ----------------
# space: a faint low "presence" so space is never dead silence
for nm in ("hook", "est", "hide", "record"):
    a, b = SHOT[nm]; bed(a, b, lp(colored(ns(b - a), R, 1.6), 160) * 0.6, -22, 0.3, 0.3, f"{nm}: space rumble")
a, b = SHOT["bang"]; bed(a, TB, lp(colored(ns(TB - a), R, 1.6), 160) * 0.6, -22, 0.3, 0.05, "bang: space rumble")
# sock shot: cabin fans
a, b = SHOT["sock"]; bed(a, b, hum(b - a, R), -24, 0.1, 0.1, "cabin fans")
ev(W(7) - 0.2, G.whoosh(0.6, R, 0.2, 600, 2400, 0.5, 0.2, 0.3), -18, -0.3, "sock floats past")
# THE BANG
ev(TB, boom(R, 38, 2.6), 0, 0, "BANG: deep thud")
ev(TB, G.bolt_snap(R), -3, 0.2, "BANG: metal bang")
ev(TB + 0.03, G.timber_tear(R, 0.8), -9, -0.2, "BANG: panel tears off")
ev(TB + 0.05, hiss(SHOT["bang"][1] - TB - 0.05, R, 2.5), -6, 0.1, "oxygen venting hiss")
for k in range(10): ev(TB + 0.2 + k * 0.17 + R.uniform(0, 0.1), G.clink(R, R.uniform(1500, 3200), 0.12, 0.8), -20, R.uniform(-0.7, 0.7), "debris tinkles")
# problem: Quindar beep, master alarm, radio static
a, b = SHOT["problem"]
ev(W(26) - 0.42, quindar(True), -10, 0, "Quindar beep (intro)")
for k in range(int((b - a) / 0.5) + 1): ev(a + k * 0.5, lp(tone(750 if k % 2 == 0 else 1000, 0.22, 0.5, kind="square"), 3000), -18, -0.2, "master alarm")
bed(a, b, bp(colored(ns(b - a), R, 0.0), 1500, 4500) * 0.35, -26, 0.05, 0.1, "radio static")
ev(W(30) + 0.45, quindar(False), -12, 0, "Quindar beep (release)")
# hide: venting fades
a, b = SHOT["hide"]; bed(a, b, hiss(b - a, R, 6.0), -12, 0.05, 0.6, "venting, fading")
# cold cabin: no fans any more, creaks, breath puffs, teeth chatter
for nm in ("cold", "breath", "spare", "square", "build", "end"):
    a, b = SHOT[nm]; bed(a, b, G.breeze(b - a, R, 0.25, 0.1, 600), -30, 0.2, 0.2, f"{nm}: cold room tone")
a, b = SHOT["cold"]
for t in np.arange(a + 0.4, b, 1.6): ev(t, lp(G.whoosh(0.5, R, 0.15, 300, 1500, 0.5, 0.2, 0.6), 2500), -22, R.uniform(-0.4, 0.4), "breath puff")
for t in np.arange(a + 0.2, b, 2.3): ev(t, G.rattle(0.5, R, 40), -26, R.uniform(-0.3, 0.3), "teeth chatter")
ev(a + 1.0, G.creak(0.8, R, 60, 90), -24, 0.5, "hull creak")
# breath: one big exhale, CO2 warning beeps from "dioxide"
ev(W(68) + 0.1, lp(G.whoosh(0.9, R, 0.3, 200, 1400, 0.6, 0.3, 0.8), 2200), -12, 0.1, "big exhale")
for t in np.arange(W(75) - 0.1, SHOT["square"][1], 1.1): ev(t, lp(tone(1250, 0.12, 0.4), 4000), -26, 0.3, "CO2 warning beep")
# spare / square: canister handling, the pile, the bonk
ev(W(77), G.clink(R, 420, 0.3, 0.6), -14, 0.2, "canister clunk")
ev(W(87) - 0.08, G.rattle(0.6, R, 35, heavy=True), -10, 0, "canister pile clatter")
ev(W(92) + 0.05, G.swing_squeak(R, 0.6), -18, 0.3, "canister wiggle")
ev(BONK, G.hammer_hit(R, 0.9), -4, 0.4, "BONK: square into round")
ev(BONK, boing(R, 160), -10, 0.4, "bonk boing")
# Mission Control: murmur, teletype, Quindar
a, b = SHOT["houston"]
bed(a, b, st(sum(G.babble(b - a, R, 105 + 25 * k, 1.0) for k in range(4))), -26, 0.2, 0.2, "control room murmur")
for t in np.arange(a + 0.3, b, 0.09): ev(t, G.clink(R, R.uniform(2500, 3500), 0.03, 0.5), -34, -0.5, "teletype")
# table: box tipped, each item lands on its word, the sock lands soft
a, b = SHOT["table"]
bed(a, b, st(sum(G.babble(b - a, R, 110 + 30 * k, 1.0) for k in range(2))), -32, 0.2, 0.2, "engineers murmur")
ev(W(113) - 0.1, G.whoosh(0.5, R, 0.15, 300, 1800), -16, -0.3, "box tipped")
ev(W(113) + 0.15, G.rattle(0.6, R, 30), -16, -0.3, "things tumble out")
ev(W(121) - 0.04, rustle(R), -12, -0.3, "plastic bag")
ev(W(123) - 0.04, flop(R), -10, -0.1, "cardboard slap")
ev(W(124) - 0.04, flop(R) * 0.8, -12, 0.1, "hose flop")
ev(W(127) - 0.04, G.hammer_hit(R, 0.4), -14, 0.3, "tape roll thunk")
ev(W(127) + 0.25, tape_rip(R), -14, 0.3, "tape rip")
ev(W(131) - 0.05, lp(flop(R), 600) * 0.6, -14, 0.1, "the sock lands, softly")
# build: Quindar, tape, the warning stops, relief
a, b = SHOT["build"]
ev(a + 0.05, quindar(True), -14, 0, "Quindar beep")
ev(a + 0.3, tape_rip(R), -16, 0.3, "taping the mailbox")
ev(W(138) - 0.05, G.clink(R, 900, 0.05, 0.5), -16, 0, "lamp click off")
# splash: chute flutter, wind, the big splash, waves
a, b = SHOT["splash"]
bed(a, b, G.breeze(b - a, R, 0.9), -14, 0.4, 0.4, "wind over the ocean")
bed(a, TSPLASH, G.flag_flutter(TSPLASH - a, R), -18, 0.3, 0.1, "parachutes flutter")
ev(TSPLASH, G.splash_big(R), -2, 0, "SPLASHDOWN")
bed(TSPLASH, b, G.water_bed(b - TSPLASH, R, 0.8), -12, 0.05, 0.4, "waves")
# end: Quindar and the crew's "okay"
ev(SHOT["end"][0] + 0.1, quindar(False), -16, 0, "Quindar beep")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
def riser(t0, t1, g=0.5, f0=250, f1=3500):
    """filtered-noise swell sweeping up into a hit at t1"""
    dur = t1 - t0; n = ns(dur); nz = colored(n, R, 0.4); out = np.zeros(n); K = 24
    for k in range(K):
        a0, a1 = int(n * k / K), int(n * (k + 1) / K)
        fc = f0 * (f1 / f0) ** (k / (K - 1)); seg = bp(nz, fc * 0.7, min(fc * 1.4, 20000), 2)[a0:a1]
        out[a0:a1] = seg
    env = (np.arange(n) / n) ** 2.2
    note(st(out * env) * 1.0, t0, g)
def hit(t, big=1.0):
    note(I.timpani(m(38), 0.95, R, 2.6), t, 0.9 * big)
    note(st(boom(R, 45, 1.8)), t, 0.5 * big)
    note(I.cymbal(0.7, R, 2.0), t, 0.35 * big)
def drone(t0, t1, notes, g=0.5, warm=500):
    note(I.pad([m(x) for x in notes], t1 - t0, 0.45, R, 0.8, 0.8, warm), t0, g)
def pulse(t0, t1, f, d0, d1, g=0.35, p=0.25):
    """ticking pluck, its interval tightening from d0 to d1 seconds"""
    t = t0
    while t < t1 - 0.05:
        u = (t - t0) / max(1e-3, t1 - t0); note(I.pluck(m(f), 0.5, R, 0.25, 0.8), t, g, p); t += d0 + (d1 - d0) * u
def heartbeat(t0, t1, period, g=0.45):
    t = t0
    while t < t1 - 0.1:
        note(I.timpani(m(33), 0.55, R, 0.8), t, g); note(I.timpani(m(33), 0.35, R, 0.6), t + 0.22, g * 0.7); t += period

# 1) hook: an open question: low drone, space glock pings, a sly pluck on "sock?"
drone(0, SHOT["est"][0] + 0.2, [38, 45, 52, 57], 0.55)
for k, nt in enumerate([81, 76, 74, 81, 79]): note(I.glock(m(nt), 0.35, R, 2.2), 0.5 + k * 0.75, 0.3, 0.3 * (-1) ** k)
for k, nt in enumerate([62, 66, 69]): note(I.pluck(m(nt), 0.6, R, 0.4), W(8) + k * 0.09, 0.45, 0.2)
note(I.cymbal(0.6, R, 2.5), SHOT["est"][0], 0.4)
# 2) est: the coast to the Moon, a gentle arpeggio in D minor, vibes on top
beat = 0.45
arp = [50, 57, 62, 65, 69, 65, 62, 57]
t = SHOT["est"][0]; k = 0
while t < W(18) - 0.6:
    note(I.vibes(m(arp[k % 8] + 12), 0.45, R, 1.2), t, 0.3, 0.3 * math.sin(k)); t += beat; k += 1
drone(SHOT["est"][0], W(18) - 0.3, [38, 50, 57], 0.45)
riser(W(16), W(18) - 0.15, 0.35)
# "Then," -> silence -> "a bang": music drops out from just before "Then" until the blast
hit(TB, 1.3)
# 3) after the bang: low drone + heartbeat under the radio call
drone(TB + 0.3, SHOT["hide"][0] + 0.5, [37, 44, 49], 0.5, 400)
heartbeat(TB + 1.2, SHOT["hide"][0], 1.05)
# 4) hide: ticking pulse that tightens into "In the lunar module" (hit), then into "four"
pulse(SHOT["hide"][0], W(37) - 0.15, 62, 0.55, 0.22)
riser(W(35) - 0.6, W(37) - 0.05, 0.3)
hit(W(37) - 0.03, 0.7)
drone(W(37), W(53), [38, 45, 50, 53], 0.45)
pulse(W(41), W(48) - 0.35, 62, 0.5, 0.3, 0.3)
hit(W(52) - 0.03, 0.6)  # "four"
# 5) cold: thin, glassy, high pad; ticking; riser into "So what will?", drop-out, hit on "Their own breath"
drone(SHOT["cold"][0], W(67) + 0.3, [74, 81, 86], 0.3, 2500)
drone(SHOT["cold"][0], W(67) + 0.3, [38, 45], 0.4, 300)
pulse(SHOT["cold"][0] + 0.3, W(65), 69, 0.6, 0.35, 0.22)
riser(W(63), W(67) + 0.2, 0.3)
hit(W(68) - 0.03, 0.9)
# 6) breath -> spare: heartbeat speeding up, minor drone
drone(W(68), W(91), [38, 45, 50, 51], 0.45, 450)
heartbeat(W(68) + 0.5, W(87) - 0.2, 0.9)
for k, nt in enumerate([62, 66, 69, 74]): note(I.pluck(m(nt), 0.6, R, 0.5), W(88) + k * 0.1, 0.45, 0.2)  # "plenty": a hopeful flourish
# "Unluckily," -> drop-out -> "they're square": hit
hit(W(92) - 0.03, 0.8)
for k, nt in enumerate([50, 49, 48]): note(I.brass(m(nt), 0.28, 0.6, R, "tuba"), W(93) + 0.1 + k * 0.22, 0.5)  # sad trombone-ish
note(I.timpani(m(38), 0.7, R, 1.5), BONK, 0.5)
# 7) Houston + table: driving ostinato (problem solving), riser across the list of items
t0, t1 = SHOT["houston"][0], W(129) - 0.5
k = 0; t = t0
while t < t1:
    nt = [50, 50, 57, 50, 53, 50, 57, 55][k % 8]
    note(I.pluck(m(nt - 12), 0.6, R, 0.5, 0.6), t, 0.55, -0.2)
    if k % 2 == 0: note(I.snare(0.25, R, 0.2), t, 0.18)
    t += 0.25 if t > W(112) else 0.3; k += 1
drone(t0, t1 + 0.3, [38, 50, 57], 0.4, 600)
for i in (121, 123, 124, 127): note(I.glock(m(86 + (i % 5)), 0.5, R, 1.2), W(i) - 0.03, 0.4, 0.3)
riser(W(126), W(129) - 0.4, 0.3)
# "Duct tape." -> drop-out -> "And a sock." comic-heroic hit on "sock"
hit(W(131) - 0.03, 0.8)
for k, nt in enumerate([62, 66, 69, 74]): note(I.brass(m(nt - 12), 0.22, 0.7, R, "horn"), W(131) + k * 0.14, 0.45, 0.1)
# 8) build: the air clears -> first warm chord
drone(SHOT["build"][0], W(139), [38, 45, 50], 0.35, 500)
note(I.pad([m(50), m(57), m(62), m(66)], SHOT["splash"][0] - W(139) + 0.5, 0.5, R, 0.2, 0.8), W(139) - 0.05, 0.6)
note(I.glock(m(78), 0.5, R, 2.0), W(139) - 0.03, 0.4)
# 9) splash: brass fanfare on the splash, D major
riser(SHOT["splash"][0], TSPLASH - 0.05, 0.25, 300, 2500)
for k, (nt, d) in enumerate([(50, 0.0), (57, 0.0), (62, 0.0), (66, 0.0), (69, 0.35), (74, 0.7)]):
    note(I.brass(m(nt), 0.9 if k < 4 else 0.5, 0.8, R, "horn"), TSPLASH + d, 0.4, 0.15 * (k - 2))
hit(TSPLASH, 0.8)
note(I.pad([m(50), m(57), m(62), m(66)], SHOT["record"][0] - TSPLASH + 0.6, 0.5, R, 0.3, 0.8), TSPLASH, 0.5)
# 10) record: wonder; a rising glock line over a major pad, building to the last line; drop-out before "held"; final chord on "sock"
drone(SHOT["record"][0], W(166) - 0.35, [43, 50, 59, 62, 66], 0.5, 900)
line = [74, 76, 78, 81, 83, 81, 78, 86, 85, 83, 81, 78, 76]
for k, nt in enumerate(line):
    tt = SHOT["record"][0] + 0.3 + k * 0.42
    if tt < W(166) - 0.4: note(I.glock(m(nt), 0.45, R, 1.6), tt, 0.32, 0.25 * math.sin(k))
riser(W(160), W(166) - 0.3, 0.25, 300, 2500)
note(I.pad([m(50), m(57), m(62), m(66), m(69)], DUR - W(170) + 0.2, 0.55, R, 0.15, 1.6), W(170) - 0.03, 0.8)
note(I.glock(m(74), 0.6, R, 2.5), W(170), 0.5); note(I.glock(m(81), 0.45, R, 2.5), W(170) + 0.25, 0.35); note(I.glock(m(86), 0.35, R, 2.5), W(170) + 0.5, 0.3)
note(I.timpani(m(38), 0.6, R, 2.5), W(170) - 0.03, 0.5); note(I.cymbal(0.5, R, 3.0), W(170) - 0.03, 0.3)

# drop-outs: one beat of silence before each snap (music only; 30 ms fades)
DROPS = [(W(18) - 0.12, TB - 0.01), (W(67) + 0.25, W(68) - 0.04), (W(91) + 0.5, W(92) - 0.04), (W(129) - 0.4, W(131) - 0.04), (W(166) - 0.32, W(170) - 0.04)]
mask = np.ones(N)
for a, b in DROPS: mask[ns(a): ns(b)] = 0
mask = np.convolve(mask, np.ones(ns(0.03)) / ns(0.03), "same")

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "apollo13", "voice", "voice.wav"))
v = signal.resample_poly(v, SR, vsr, axis=-1) if vsr != SR else v
voice = np.zeros((2, N)); vv = st(v)[:, :N]; voice[:, : vv.shape[1]] = vv
mus = mus + 0.2 * convolve_st(mus, make_ir(1.6, 7))
mus *= mask[None, :]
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
write_wav(os.path.join(HERE, "mix.wav"), mix)
write_wav(os.path.join(HERE, "stem_music.wav"), mus); write_wav(os.path.join(HERE, "stem_sfx.wav"), sfx)
with open(os.path.join(HERE, "cues.md"), "w") as f:
    f.write(f"# Apollo 13 short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    f.write("Music drop-outs: " + ", ".join(f"{a:.2f}-{b:.2f}" for a, b in DROPS) + "\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
