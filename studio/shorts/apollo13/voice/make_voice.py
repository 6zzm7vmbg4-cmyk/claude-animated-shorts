# Suspense narration for the Apollo 13 short: Kokoro bm_fable (en-gb), synthesized PHRASE BY PHRASE with its own speed
# and the pause after it (SEG table), so the hook is slow and weighty, the escalation quick, reveals slow, with a long
# beat before every reveal / snap. Then gentle compression (3:1 above -22 dBFS, soft knee) + make-up gain.
# Writes voice.wav (24 kHz) and words.json [{w, s, e}] (word times share each phrase by phoneme count; commas take the
# nearest internal silence). Usage: python make_voice.py <dir with kokoro-v1.0.onnx + voices-v1.0.bin> <out dir>
import sys, re, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
MD, OUT = sys.argv[1], sys.argv[2]
k = Kokoro(f"{MD}/kokoro-v1.0.onnx", f"{MD}/voices-v1.0.bin")
VOICE, SR = "bm_fable", 24000
# (text, speed, gap after in s)
HOOK, ESC, REV, MID = 1.15, 1.36, 1.0, 1.28
SEG = [
    ("How do you save three astronauts...", 1.15, 0.4),
    ("with a sock?", 1.05, 0.6),
    ("April 1970.", 1.2, 0.15),
    ("Apollo 13 is almost at the Moon.", 1.38, 0.45),
    ("Then,", 1.0, 0.3),
    ("a bang.", 0.95, 0.35),
    ("An oxygen tank has exploded.", 1.38, 0.2),
    ("Houston, we've had a problem.", 1.15, 0.45),
    ("So where do three men hide?", 1.32, 0.5),
    ("In the lunar module.", 1.05, 0.2),
    ("Built for two men, for two days.", 1.35, 0.3),
    ("The trip home takes four.", 1.05, 0.45),
    ("The cabin drops to thirty-eight degrees.", 1.42, 0.3),
    ("But the cold won't kill them.", 1.38, 0.12),
    ("So what will?", 1.15, 0.65),
    ("Their own breath.", 0.98, 0.35),
    ("Every breath adds carbon dioxide.", 1.42, 0.3),
    ("The other capsule has spare filters.", 1.45, 0.1),
    ("So why not use those?", 1.28, 0.4),
    ("Luckily, there are plenty.", 1.3, 0.4),
    ("Unluckily,", 1.12, 0.6),
    ("they're square.", 0.98, 0.25),
    ("The sockets are round.", 1.18, 0.45),
    ("So how do you fit a square filter into a round hole,", 1.4, 0.1),
    ("from Houston?", 1.12, 0.45),
    ("Engineers build an adapter from only what's on board.", 1.45, 0.2),
    ("Plastic bags.", 1.32, 0.1),
    ("Cardboard.", 1.32, 0.1),
    ("A suit hose.", 1.32, 0.1),
    ("Duct tape.", 1.32, 0.65),
    ("And a sock.", 1.0, 0.45),
    ("The crew builds it, and the air clears.", 1.38, 0.35),
    ("On April seventeenth, all three splash down safely.", 1.32, 0.6),
    ("And for fifty-six years, nobody flew farther from Earth", 1.32, 0.1),
    ("than three men in a lander built for two,", 1.28, 0.55),
    ("held together with a sock.", 1.02, 0.0),
]
def phon_len(w):
    try: return max(1, len(k.tokenizer.phonemize(re.sub(r"[^A-Za-z0-9' -]", "", w) or w, "en-gb")))
    except Exception: return max(1, len(w))
def rms_frames(a, hop=240):
    n = len(a) // hop
    return np.sqrt(np.mean(a[: n * hop].reshape(n, hop) ** 2, axis=1)), hop
SAY = {"1970.": "nineteen seventy.", "13": "thirteen"}
out, words, t = [np.zeros(int(0.25 * SR))], [], 0.25
for text, speed, gap in SEG:
    spoken = " ".join(SAY.get(w, w) for w in text.split())
    a, sr = k.create(spoken, voice=VOICE, speed=speed, lang="en-gb")
    assert sr == SR
    r, hop = rms_frames(a)
    thr = max(1e-4, 0.06 * np.percentile(r, 95))
    on = np.where(r > thr)[0]
    a = a[max(0, on[0] * hop - 240): min(len(a), (on[-1] + 1) * hop + 480)]
    r, hop = rms_frames(a)
    quiet = r < thr
    gaps, i = [], 0
    while i < len(quiet):
        if quiet[i]:
            j = i
            while j < len(quiet) and quiet[j]: j += 1
            if j - i >= 6 and i > 3 and j < len(quiet) - 3: gaps.append((i * hop / SR, j * hop / SR))
            i = j
        else: i += 1
    toks = text.split()
    dur = len(a) / SR
    L0 = [phon_len(SAY.get(w, w)) + 1.5 for w in toks]; tot0 = sum(L0); acc0 = 0; cut = []
    for wi, w in enumerate(toks[:-1]):
        acc0 += L0[wi]
        if not w.endswith((",", ":", ";", "...")): continue
        exp = acc0 / tot0 * dur
        cand = [g for g in gaps if (not cut or g[0] > cut[-1][1])]
        if not cand: continue
        g = min(cand, key=lambda g: abs((g[0] + g[1]) / 2 - exp) - 0.6 * (g[1] - g[0]))
        if abs((g[0] + g[1]) / 2 - exp) < 0.35 * dur: cut.append(g)
    runs, cur = [], []
    for w in toks:
        cur.append(w)
        if w.endswith((",", ":", ";", "...")) and len(runs) < len(cut): runs.append(cur); cur = []
    runs.append(cur)
    bounds = [0.0] + [x for g in cut for x in g] + [dur]
    for ri, run in enumerate(runs):
        s0, s1 = bounds[2 * ri], bounds[2 * ri + 1]
        L = [phon_len(SAY.get(w, w)) + 1.5 for w in run]
        tot = sum(L); acc = s0
        for w, l in zip(run, L):
            d = (s1 - s0) * l / tot
            words.append({"w": w, "s": round(t + acc, 3), "e": round(t + acc + d * 0.92, 3)})
            acc += d
    out.append(a); t += dur
    out.append(np.zeros(int(gap * SR))); t += gap
audio = np.concatenate(out).astype(np.float64)
# gentle compression: envelope (5 ms attack, 120 ms release), 3:1 above -22 dBFS with a 6 dB soft knee, +make-up
env = np.abs(audio); e = np.zeros_like(env); ga, gr = np.exp(-1 / (0.005 * SR)), np.exp(-1 / (0.12 * SR)); v = 0.0
for i, x in enumerate(env):
    v = ga * v + (1 - ga) * x if x > v else gr * v + (1 - gr) * x
    e[i] = v
lev = 20 * np.log10(np.maximum(e, 1e-6)); T, R, KN = -22.0, 3.0, 6.0
over = lev - T
gdb = np.where(over <= -KN / 2, 0, np.where(over >= KN / 2, -(1 - 1 / R) * over, -(1 - 1 / R) * (over + KN / 2) ** 2 / (2 * KN)))
audio = audio * 10 ** (gdb / 20)
audio *= 10 ** (-1.5 / 20) / np.abs(audio).max()
sf.write(f"{OUT}/voice.wav", audio.astype(np.float32), SR)
json.dump(words, open(f"{OUT}/words.json", "w"), indent=0)
print(len(SEG), "phrases", len(words), "words, length", round(len(audio) / SR, 2), "s")
