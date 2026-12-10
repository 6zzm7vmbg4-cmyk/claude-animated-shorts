# Sound for "Tuffi's Jump" (Wuppertal, 1950): synthesized SFX (event table locked to the picture: words.json + the same
# time constants as src/videos/tuffi/story.ts / cast.ts) + an original circus-flavoured score, mixed under the Kokoro
# voice. Reuses the bridge short's generators (dsp / sfx_gen / instruments). Mix: voice unchanged, music +3 dB
# (bed -13 LU + 3), SFX -6 dB; master -16 LUFS, <= -1.2 dBTP, 48 kHz.
import os, sys, json, math
import numpy as np
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__))
STUDIO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, os.path.join(STUDIO, "shorts", "bridge", "audio"))
from dsp import (SR, ns, rng, pan, place, fades, dbg, lp, hp, bp, colored, smooth_noise, make_ir, convolve_st, st,
                 read_wav, write_wav, integrated, true_peak, momentary_max, phase)
import sfx_gen as G
import instruments as I

# ---------------- picture time constants (mirror of story.ts) ----------------
WD = json.load(open(os.path.join(STUDIO, "src", "videos", "tuffi", "words.json")))
W = lambda i: WD[max(0, min(i, len(WD) - 1))]["s"]
FPS = 30
TOTAL = round((WD[-1]["e"] + 2.6) * FPS)
DUR = TOTAL / FPS
N = ns(DUR)
TD = W(67) - 0.3; TC = W(91) - 0.05; TL = W(103) - 0.04; TDROP = W(99) - 0.12
cut = lambda i: (round(W(i) * FPS) - 3) / FPS
CUTS = [("hook", 0), ("away", 14), ("est", 17), ("circus", 32), ("tuffi", 47), ("board", 58), ("sway", 67), ("panic", 77), ("crash", 87),
        ("lucky", 104), ("photog", 110), ("montage", 118), ("physics", 128), ("wade", 139), ("hurt", 148), ("fined", 155), ("later", 167),
        ("milk", 171), ("dives", 179)]
SHOT = {}
for k, (n, i) in enumerate(CUTS):
    a = 0 if k == 0 else cut(i)
    b = cut(CUTS[k + 1][1]) if k + 1 < len(CUTS) else DUR
    SHOT[n] = (a, b)

R = rng(1950)
sfx = np.zeros((2, N)); mus = np.zeros((2, N))
CUES = []
def ev(t, x, g_db=0.0, p=0.0, name=""):
    if x.ndim == 1: x = pan(x, p)
    place(sfx, x, t, dbg(g_db)); CUES.append((t, name))
def bed(a, b, x, g_db, fin=0.3, fout=0.3, name=""):
    x = st(x)[:, : ns(b - a)]
    x = fades(x, fin, fout)
    place(sfx, x, a, dbg(g_db)); CUES.append((a, name + f" ({b - a:.1f} s)"))

def trumpet(r, dur=1.1, f0=330.0, big=1.0):
    """elephant trumpet: a brassy, rough, rising-then-falling blare with growl and a breathy edge"""
    n = ns(dur); t = np.arange(n) / SR
    glide = f0 * (1 + 0.55 * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.7) * (1 + 0.025 * np.sin(2 * np.pi * 7 * t))
    ph = phase(glide)
    y = np.zeros(n)
    for k in range(1, 26):
        y += (k ** -0.65) * np.sin(k * ph + r.uniform(0, 6.28)) * (1 + 0.6 * np.exp(-((k * glide - 1400) / 700) ** 2))
    y *= 1 + 0.5 * np.sin(2 * np.pi * 31 * t)  # growl
    y += 0.5 * bp(r.standard_normal(n), 900, 4000, 2) * (0.4 + 0.6 * np.abs(np.sin(2 * np.pi * 31 * t)))
    env = np.minimum(1, t / 0.04) * np.minimum(1, (dur - t) / 0.18) ** 1.3
    return np.tanh(1.6 * y * env / 3) * big
def rumble(r, dur=0.8):
    n = ns(dur); t = np.arange(n) / SR
    return lp(colored(n, r, 1.5), 160, 2) * 3 * np.sin(np.pi * t / dur)
def car_hum(dur, r, speed=1.0):
    """the hanging car: electric whine + wheel clack on the rail joints + a low rumble"""
    n = ns(dur); t = np.arange(n) / SR
    wh = np.sin(2 * np.pi * (180 + 120 * speed) * t) * 0.12 + np.sin(2 * np.pi * (360 + 240 * speed) * t) * 0.05
    rum = lp(colored(n, r, 1.2), 220, 2) * 1.2
    y = wh + rum
    k = 0.15
    while k < dur - 0.1:
        c = G.clink(r, r.uniform(700, 1100), 0.08, 0.4) * 0.6
        i = ns(k); y[i:i + len(c)] += c[: max(0, min(len(c), n - i))]
        k += 0.55 / max(0.3, speed)
    return y
def snip(r):
    return hp(G.clink(r, r.uniform(3500, 5000), 0.05, 1.5), 2000) * 1.5
def click(r):
    n = ns(0.12); t = np.arange(n) / SR
    c = G.clink(r, 2600, 0.05, 0.5)[:n]
    y = hp(r.standard_normal(n), 1500) * np.exp(-t / 0.008) * 0.8
    y[: len(c)] += c * 0.5
    return y
def flashpop(r):
    n = ns(0.5); t = np.arange(n) / SR
    whine = np.sin(2 * np.pi * (2500 + 3000 * t) * t) * np.exp(-t / 0.15) * 0.15
    return np.concatenate([click(r), np.zeros(n - ns(0.12))]) + whine
def slide_down(dur, r, f0=1400, f1=300):
    n = ns(dur); t = np.arange(n) / SR
    f = f0 * (f1 / f0) ** (t / dur)
    return np.sin(phase(f)) * np.minimum(1, t / 0.03) * np.minimum(1, (dur - t) / 0.05) * 0.5
def squelch(r):
    return lp(G.bubbles(0.35, r, 14, 120, 600, (0.03, 0.08)), 1200) * 2
def slosh(r):
    return lp(G.bubbles(0.3, r, 8, 200, 900, (0.02, 0.06)), 2500) * 1.5 + bp(r.standard_normal(ns(0.3)), 400, 2000, 1) * np.exp(-np.arange(ns(0.3)) / SR / 0.08) * 0.4

# ---------------- SFX event table ----------------
a, b = SHOT["hook"]
bed(a, b, G.breeze(b - a, R, 1.0, 0.25, 1200), -10, 0.1, 0.1, "hook: wind high above the river")
for k in range(6): ev(a + 0.2 + k * 0.5 + R.uniform(0, 0.2), G.clink(R, R.uniform(2500, 4800), 0.25, 1.2), -16, R.uniform(-0.6, 0.6), "hook: glass shards tinkle")
ev(0.0, G.whoosh(1.6, R, 0.4, 150, 900), -8, 0, "hook: slow-motion whoosh")
a, b = SHOT["away"]
for k in range(3): ev(a + 0.15 + k * 0.5, slosh(R), -8, 0.1, "away: wading sloshes")
ev(W(15), trumpet(R, 0.45, 420, 0.5), -12, 0.2, "away: pleased little toot")
a, b = SHOT["est"]
bed(a, b, st(lp(G.water_bed(b - a, R, 0.5), 2500)), -16, 0.2, 0.3, "river")
bed(a, b, G.bird_chirps(b - a, R, 0.4), -20, 0.3, 0.3, "summer birds")
ev(W(21) - 0.2, car_hum(4.0, R, 1.0), -6, -0.3, "a car passes overhead")
a, b = SHOT["circus"]
bed(a, SHOT["tuffi"][1], st(sum(G.babble(SHOT["tuffi"][1] - a, R, 110 + 40 * k, 1.0) for k in range(3))), -24, 0.4, 0.4, "quay murmur")
ev(W(43), rumble(R), -8, -0.2, "elephant rumble")
a, b = SHOT["tuffi"]
ev(W(50), trumpet(R, 0.35, 460, 0.4), -14, -0.2, "tiny toot at her name")
ev(W(57) - 0.07, G.push_thump(R), -2, 0, "STAMP: yes")
a, b = SHOT["board"]
for k in range(10): ev(a + 0.1 + k * 0.3, G.stroll_step(R, 0.3), -14, R.uniform(-0.5, 0.5), "board: footsteps")
for k in range(6): ev(a + 0.6 + 0.73 * k, flashpop(R), -10, R.uniform(-0.6, 0.6), "board: camera flash pops")
bed(a, b, st(sum(G.babble(b - a, R, 120 + 30 * k, 1.0) for k in range(3))), -22, 0.2, 0.2, "board: press chatter")
# the ride: car hum from departure to the stop
a = SHOT["sway"][0]; b = SHOT["crash"][1]
bed(a, b, car_hum(b - a, R, 1.0), -8, 0.5, 0.6, "the ride: car hum + rail clack")
for k in range(int((TC - TD) / 1.05)): ev(TD + 0.5 + k * 1.05, G.creak(0.5, R, 30, 50, G.TIMBER, [(0, 0), (0.4, 1), (1, 0)], 0.15, 0.02, 0.3), -12, 0.2 * (-1) ** k, "sway creak")
ev(W(72), rumble(R, 1.0), -8, 0, "nervous rumble")
ev(W(78) - 0.03, trumpet(R, 1.2, 320, 1.0), 0, 0, "TRUMPET")
for k in range(4): ev(W(78) + 0.25 + k * 0.22, G.whoa(R), -10, R.uniform(-0.7, 0.7), "reporters whoa")
t = W(80)
while t < TC:
    ev(t, lp(G.push_thump(R), 300), -3, R.uniform(-0.3, 0.3), "running stomps"); t += 0.19
for k in range(3): ev(W(80) + 0.3 * k, G.oof(R, ["oof", "ugh", "oh"][k]), -10, R.uniform(-0.6, 0.6), "squashed reporters")
# the crash
ev(TC, G.wood_crack(R), 0, 0, "CRASH: wall")
ev(TC, G.timber_tear(R, 1.0), -3, -0.2, "CRASH: panels tear")
for k in range(10): ev(TC + R.uniform(0, 0.4), G.clink(R, R.uniform(2500, 6000), 0.3, 1.5), -8, R.uniform(-0.8, 0.8), "CRASH: glass")
ev(TC + 0.05, G.whoosh(0.6, R, 0.2, 300, 1800), -6, 0, "CRASH: whoosh out")
ev(TDROP - 0.05, slide_down(TL - TDROP + 0.05, R), -8, 0, "the drop: slide whistle")
ev(TL, G.splash_big(R), 0, 0, "SPLOSH: mud + water")
ev(TL, squelch(R), -2, 0.1, "SPLOSH: squelch")
a, b = SHOT["lucky"]
bed(a, b, st(lp(G.bubbles(b - a, R, 3, 80, 400, (0.05, 0.15)), 900)), -10, 0.2, 0.2, "lucky: mud bubbles")
ev(W(108), trumpet(R, 0.4, 470, 0.5), -12, 0, "lucky: happy toot")
a, b = SHOT["photog"]
for k in range(5): ev(W(112) + 0.25 * k, click(R), -10, R.uniform(-0.6, 0.6), "photog: shutter clicks, too late")
a, b = SHOT["montage"]
for k in range(5): ev(a + 0.3 + 0.32 * k, snip(R), -10, 0.3, "montage: scissors")
ev(W(127) - 0.05, lp(G.push_thump(R), 2000), -8, 0, "montage: glued in")
a, b = SHOT["physics"]
ev(W(128) + 1.7, lp(G.splash_big(R), 700), -4, 0, "physics: slow-motion splosh")
ev(W(134) - 0.07, lp(G.push_thump(R), 500) * 0.8, -6, 0, "mattress fwump")
ev(W(138) - 0.07, G.wood_crack(R)[: ns(0.25)] * 0.5, -6, 0.2, "egg crack")
ev(W(138) - 0.02, squelch(R), -12, 0.2, "egg splat")
a, b = SHOT["wade"]
for k in range(4): ev(a + 0.2 + 0.6 * k, slosh(R), -8, 0, "wade: sloshes")
a, b = SHOT["hurt"]
for k, kind in enumerate(["ugh", "ow", "oh"]): ev(a + 0.4 + 0.6 * k, G.oof(R, kind), -12, (k - 1) * 0.5, "hurt: groans")
a, b = SHOT["fined"]
ev(W(166) - 0.05, I.glock(I.m2f(84), 0.6, R, 1.2), -10, 0, "fined: ding")
ev(W(165), hp(G.whoosh(0.4, R, 0.1, 2000, 6000, 0.5, 0.1, 0.5), 1500), -16, 0, "paper rustle")
a, b = SHOT["later"]
bed(a, b, G.applause(b - a, R, 24), -14, 0.4, 0.4, "later: applause")
ev(W(168), trumpet(R, 0.8, 360, 0.8), -10, 0.2, "later: show trumpet")
a, b = SHOT["milk"]
for k in range(3): ev(W(176) + 0.12 * k, G.clink(R, R.uniform(1800, 2600), 0.3, 0.8), -12, 0.2, "milk bottles clink")
a, b = SHOT["dives"]
bed(a, b, G.bird_chirps(b - a, R, 0.6, "blackbird"), -16, 0.4, 1.2, "evening birds")
bed(a, b, st(lp(G.water_bed(b - a, R, 0.4), 2500)), -18, 0.4, 1.2, "river")
ev(a + 0.3, car_hum(4.5, R, 0.8), -12, -0.3, "evening car passing")
ev(W(182), hp(G.whoosh(0.9, R, 0.3, 500, 3000), 300), -12, 0, "dives: a little dive whoosh")
ev(W(184) + 0.35, lp(G.splash_big(R), 3000) * 0.5, -14, 0, "dives: tiny splash")

# ---------------- music ----------------
m = I.m2f
def note(x, t, g=1.0, p=0.0):
    place(mus, pan(x, p) if np.ndim(x) == 1 else x, t, g)
# 1) hook: suspended chord + timpani roll in slow motion, ending on the flash
note(I.pad([m(53), m(60), m(66)], SHOT["hook"][1] + 0.3, 0.45, R, 0.6, 0.3), 0.0, 0.6)
for tv, v in I.snare_roll(0.0, SHOT["away"][0], 0.15, 0.6, R): note(I.timpani(m(41), v * 0.4, R, 0.6), tv, 0.35)
note(I.brass(m(41), 0.3, 0.8, R, "stab"), SHOT["away"][0], 0.5); note(I.brass(m(48), 0.3, 0.8, R, "stab"), SHOT["away"][0], 0.4)
note(I.cymbal(0.7, R), SHOT["est"][0], 0.45)
# 2) the circus comes to town: oom-pah in F major, 0.5 s beats (tuba on 1, horn after-beats), glock tune on top
prog = [("F", [41, 57, 60, 65]), ("C", [36, 55, 60, 64]), ("C", [36, 55, 58, 64]), ("F", [41, 57, 60, 65])]
tune = [72, 76, 79, 77, 76, 74, 72, None, 74, 77, 81, 79, 77, 76, 74, None]
t0, t1 = SHOT["est"][0], SHOT["sway"][0] + 2.0
k = 0
while t0 + k * 0.5 < t1:
    t = t0 + k * 0.5; ch = prog[(k // 4) % 4][1]
    if k % 2 == 0: note(I.brass(m(ch[0]), 0.35, 0.7, R, "tuba"), t, 0.55, -0.15)
    else:
        note(I.brass(m(ch[1]), 0.2, 0.5, R, "horn"), t, 0.25, 0.2); note(I.brass(m(ch[2]), 0.2, 0.5, R, "horn"), t, 0.22, 0.25)
    nt = tune[k % 16]
    if nt and t >= SHOT["circus"][0]: note(I.glock(m(nt), 0.45, R, 0.9), t, 0.35, 0.1)
    k += 1
# 3) the sway: the waltz gets wobbly, then the panic: fast pizzicato chromatic runs + snare
t = SHOT["sway"][0] + 2.0; d = 0.42
while t < W(78):
    note(I.pluck(m(60 + (round(t * 7) % 5)), 0.4, R, 0.4), t, 0.4, 0.2 * math.sin(t * 3)); t += d; d = max(0.18, d * 0.95)
note(I.brass(m(53), 0.5, 1.0, R, "stab"), W(78), 0.5); note(I.brass(m(59), 0.5, 1.0, R, "stab"), W(78), 0.45)
t = W(80); i = 0
while t < TC:
    note(I.pluck(m(62 + (i % 12)), 0.3, R, 0.3, 0.8), t, 0.4, 0.3 * (-1) ** i)
    if i % 2 == 0: note(I.snare(0.5, R, 0.15), t, 0.3)
    t += 0.125; i += 1
# 4) the crash: a hit, then silence while she hangs; landing stinger
note(I.timpani(m(41), 1.0, R, 1.5), TC, 0.8); note(I.cymbal(1.0, R, 2.0), TC, 0.55)
note(I.timpani(m(36), 1.0, R, 2.5), TL, 0.9)
for k, nt in enumerate([65, 64, 63, 62]): note(I.brass(m(nt - 12), 0.35, 0.7, R, "horn", fall=-1.0 if k == 3 else 0), W(104) + k * 0.28, 0.35, 0.1)
# 5) the aftermath: light comic bassoon-ish plucks in F, 0.5 s, from 'unluckily' to 'fined'
t0, t1 = W(110), SHOT["later"][0]
bass = [41, 48, 45, 48, 46, 53, 48, 53]
k = 0
while t0 + k * 0.5 < t1:
    t = t0 + k * 0.5
    note(I.pluck(m(bass[k % 8]), 0.6, R, 0.6), t, 0.55, -0.2)
    if k % 4 == 2: note(I.glock(m([72, 74, 76, 77][(k // 4) % 4]), 0.35, R, 0.8), t, 0.3, 0.2)
    k += 1
note(I.brass(m(41), 0.3, 0.8, R, "tuba"), W(166), 0.5); note(I.brass(m(40), 0.6, 0.7, R, "tuba", fall=-1.5), W(166) + 0.3, 0.5)
# 6) the later years -> end: circus fanfare turning into a warm waltz, final chord on 'dives'
la = SHOT["later"][0]
for k, (nt, d) in enumerate([(65, 0.25), (69, 0.25), (72, 0.25), (77, 0.8)]):
    note(I.brass(m(nt), d, 0.8, R, "horn"), la + 0.1 + k * 0.25, 0.4)
wal = [("F", [41, 60, 65, 69]), ("Bb", [46, 62, 65, 70]), ("C", [36, 60, 64, 67]), ("F", [41, 60, 65, 69])]
wt = [77, 76, 74, 76, 77, 81, 79, 77, 76, 74, 72, 74]
k = 0; s0 = la + 1.2
while s0 + k * 0.5 < W(184) - 0.1:
    t = s0 + k * 0.5; ch = wal[(k // 6) % 4][1]
    if k % 3 == 0: note(I.pluck(m(ch[0]), 0.6, R, 0.8), t, 0.6, -0.2)
    else: note(I.pluck(m(ch[1 + k % 3]), 0.4, R, 0.4, 0.7), t, 0.4, 0.2)
    if k % 2 == 0: note(I.glock(m(wt[(k // 2) % 12]), 0.35, R, 1.2), t, 0.33)
    k += 1
note(I.pad([m(41), m(53), m(60), m(65), m(69)], DUR - W(184), 0.5, R, 0.1, 1.5), W(184), 0.7)
note(I.glock(m(77), 0.5, R, 2.5), W(184), 0.5)

# ---------------- mix ----------------
v, vsr = read_wav(os.path.join(STUDIO, "shorts", "tuffi", "voice", "voice.wav"))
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
    f.write(f"# Tuffi short: sound cues\n\nLength {DUR:.3f} s ({TOTAL} frames). Integrated {integrated(mix):.1f} LUFS, true peak {true_peak(mix):.1f} dBTP.\n\n")
    for t, nm in sorted(CUES): f.write(f"- {t:6.2f} s  {nm}\n")
print("done", round(DUR, 3), "s, LUFS", round(integrated(mix), 2), "TP", round(true_peak(mix), 2))
