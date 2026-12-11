# Usage: python kokoro_voice.py <dir with kokoro-v1.0.onnx + voices-v1.0.bin> <SCRIPT.md with a "## Script" section> <out dir>
# Needs: pip install kokoro-onnx soundfile numpy. Model files: github.com/thewh1teagle/kokoro-onnx/releases (model-files-v1.0).
# GAP below adds extra pauses after specific sentence-final words; edit it per script. Lines may start with
# "{speed, pause}" (e.g. "{1.0, 0.8} Nothing.") for per-line pacing; the voice gets a gentle 2:1 compression.
# Full narration with Kokoro (bm_fable), one sentence at a time, plus word timings for words.json.
# Within a sentence, commas are matched to the longest internal silences; words share each stretch by phoneme count.
import sys, re, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
MD, SCRIPT, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
k = Kokoro(f"{MD}/kokoro-v1.0.onnx", f"{MD}/voices-v1.0.bin")
src = open(SCRIPT, encoding="utf-8").read().split("## Script", 1)[1].split("\n", 1)[1].split("\n## ", 1)[0]
VOICE, SPEED = "bm_fable", 1.3
# optional per-line markup for pacing: "{1.2, 0.8} Sentence. Sentence." = speed 1.2, 0.8 s pause after the line
sents, SPD, LGAP = [], [], []
for line in src.splitlines():
    line = line.strip()
    if not line: continue
    mk = re.match(r"\{\s*([0-9.]+)\s*(?:,\s*([0-9.]+))?\s*\}\s*(.*)", line)
    sp, lg, body = (float(mk.group(1)), float(mk.group(2)) if mk.group(2) else None, mk.group(3)) if mk else (SPEED, None, line)
    ss = re.findall(r"[^.?!]+[.?!]", body)
    for j, x in enumerate(ss):
        sents.append(x); SPD.append(sp); LGAP.append(lg if j == len(ss) - 1 else None)
GAP = {"died.": 0.8, "could.": 0.35, "hour.": 0.45}
SR = 24000
def phon_len(w):
    try: return max(1, len(k.tokenizer.phonemize(re.sub(r"[^A-Za-z0-9' -]", "", w) or w, "en-gb")))
    except Exception: return max(1, len(w))
def rms_frames(a, hop=240):
    n = len(a) // hop
    return np.sqrt(np.mean(a[: n * hop].reshape(n, hop) ** 2, axis=1)), hop
out, words, t = [np.zeros(int(0.3 * SR))], [], 0.3
for si, s in enumerate(sents):
    s = s.strip()
    a, sr = k.create(s, voice=VOICE, speed=SPD[si], lang="en-gb")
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
            if j - i >= 7 and i > 3 and j < len(quiet) - 3: gaps.append((i * hop / SR, j * hop / SR))
            i = j
        else: i += 1
    toks = s.split()
    ncomma = sum(1 for w in toks[:-1] if w.endswith((",", ":", ";")))
    # each comma takes the silence nearest to where its share of the phonemes says it should be (in order)
    dur0 = len(a) / SR
    L0 = [phon_len(w) + 1.5 for w in toks]; tot0 = sum(L0); acc0 = 0; cut = []
    for wi, w in enumerate(toks[:-1]):
        acc0 += L0[wi]
        if not w.endswith((",", ":", ";")): continue
        exp = acc0 / tot0 * dur0
        cand = [g for g in gaps if (not cut or g[0] > cut[-1][1])]
        if not cand: continue
        g = min(cand, key=lambda g: abs((g[0] + g[1]) / 2 - exp) - 0.6 * (g[1] - g[0]))
        if abs((g[0] + g[1]) / 2 - exp) < 0.35 * dur0: cut.append(g)
    # split words into runs at commas; each run spans [start, end] of speech
    runs, cur = [], []
    for w in toks:
        cur.append(w)
        if w.endswith((",", ":", ";")) and len(runs) < len(cut) and len(cur) > 0: runs.append(cur); cur = []
    runs.append(cur)
    dur = len(a) / SR
    bounds = [0.0] + [x for g in cut for x in g] + [dur]
    for ri, run in enumerate(runs):
        s0, s1 = bounds[2 * ri], bounds[2 * ri + 1]
        L = [phon_len(w) + 1.5 for w in run]
        tot = sum(L); acc = s0
        for w, l in zip(run, L):
            d = (s1 - s0) * l / tot
            words.append({"w": w, "s": round(t + acc, 3), "e": round(t + acc + d * 0.92, 3)})
            acc += d
    out.append(a); t += dur
    g = LGAP[si] if LGAP[si] is not None else GAP.get(toks[-1], 0.27)
    out.append(np.zeros(int(g * SR))); t += g
audio = np.concatenate(out)
# gentle compression (2:1 above -20 dBFS RMS, 10 ms attack / 120 ms release), then back to the old peak
env, att, rel, e = np.zeros(len(audio)), np.exp(-1 / (0.01 * SR)), np.exp(-1 / (0.12 * SR)), 0.0
sq = audio ** 2
for i in range(len(audio)):
    c = att if sq[i] > e else rel
    e = c * e + (1 - c) * sq[i]; env[i] = e
lev = 10 * np.log10(env + 1e-12)
gain = 10 ** (np.minimum(0, -(lev + 20) * 0.5) / 20)
pk = np.abs(audio).max(); audio = audio * gain; audio *= pk / max(1e-9, np.abs(audio).max()) * 0.9
sf.write(f"{OUT}/voice.wav", audio, SR)
json.dump(words, open(f"{OUT}/words.json", "w"), indent=0)
print(len(sents), "sentences", len(words), "words, length", round(len(audio) / SR, 2), "s")
