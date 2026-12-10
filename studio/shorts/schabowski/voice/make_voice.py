# Narration with Kokoro (bm_fable, en-gb, speed 1.3), one CLAUSE at a time (split at , : ;) so every clause's start
# and end are measured from the audio; words inside a clause share its span by phoneme count.
# Usage: python make_voice.py <kokoro model dir> ../SCRIPT.md .
import sys, re, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
MD, SCRIPT, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
k = Kokoro(f"{MD}/kokoro-v1.0.onnx", f"{MD}/voices-v1.0.bin")
src = open(SCRIPT, encoding="utf-8").read().split("## Script", 1)[1].split("\n", 1)[1]
text = " ".join(l.strip() for l in src.splitlines() if l.strip())
sents = re.findall(r"[^.?!]+[.?!]", text)
VOICE, SPEED, SR = "bm_fable", 1.3, 24000
GAP = {"delay.": 0.5, "guards.": 0.45, "check.": 0.4, "gate!": 0.4, "decide.": 0.35, "gate.": 0.6, "1989,": 0.15}
SAY = {"Günter": "Goonter", "Schabowski": "Shabovski", "Jäger": "Yayger", "Bornholmer": "Bornhollmer"}
P = ",.:;!?"
say = lambda s: " ".join(SAY.get(w.strip(P), w.strip(P)) + w[len(w.rstrip(P)):] for w in s.split())
def phon_len(w):
    try: return max(1, len(k.tokenizer.phonemize(re.sub(r"[^A-Za-z0-9' -]", "", SAY.get(w.strip(P), w)) or w, "en-gb")))
    except Exception: return max(1, len(w))
def trim(a):
    n = len(a) // 240; r = np.sqrt(np.mean(a[: n * 240].reshape(n, 240) ** 2, axis=1))
    on = np.where(r > max(1e-4, 0.05 * np.percentile(r, 95)))[0]
    return a[max(0, on[0] * 240 - 120): min(len(a), (on[-1] + 1) * 240 + 360)]
out, words, t = [np.zeros(int(0.3 * SR))], [], 0.3
for s in sents:
    toks = s.strip().split()
    runs, cur = [], []
    for w in toks:
        cur.append(w)
        if w.endswith((",", ":", ";")): runs.append(cur); cur = []
    if cur: runs.append(cur)
    a, sr = k.create(say(" ".join(toks)), voice=VOICE, speed=SPEED, lang="en-gb")
    a = trim(a); dur = len(a) / SR
    # clause boundaries: each clause synthesized alone gives its share of the sentence; the boundary is the
    # silence in the full sentence nearest that share (else the share itself)
    n = len(a) // 120; r = np.sqrt(np.mean(a[: n * 120].reshape(n, 120) ** 2, axis=1)); thr = 0.08 * np.percentile(r, 95)
    gaps, i = [], 0
    while i < n:
        if r[i] < thr:
            j = i
            while j < n and r[j] < thr: j += 1
            if j - i >= 3 and i > 2 and j < n - 2: gaps.append((i * 120 / SR, j * 120 / SR))
            i = j
        else: i += 1
    bounds = [0.0]
    if len(runs) > 1:
        ds = [len(trim(k.create(say(" ".join(rn)), voice=VOICE, speed=SPEED, lang="en-gb")[0])) / SR for rn in runs]
        acc = 0.0
        for d in ds[:-1]:
            acc += d; exp = acc / sum(ds) * dur
            c = [g for g in gaps if g[0] > bounds[-1] + 0.05]
            g = min(c, key=lambda g: abs((g[0] + g[1]) / 2 - exp)) if c else None
            if g and abs((g[0] + g[1]) / 2 - exp) < 0.3: bounds += [g[0], g[1]]
            else: bounds += [exp, exp]
    bounds.append(dur)
    for ri, run in enumerate(runs):
        s0, s1 = bounds[2 * ri], bounds[2 * ri + 1]
        L = [phon_len(w) + 1.5 for w in run]; tot = sum(L); acc = s0
        for w, l in zip(run, L):
            d = (s1 - s0) * l / tot
            words.append({"w": w, "s": round(t + acc, 3), "e": round(t + acc + d * 0.92, 3)}); acc += d
    out.append(a); t += dur
    g = GAP.get(toks[-1], 0.23)
    out.append(np.zeros(int(g * SR))); t += g
audio = np.concatenate(out)
sf.write(f"{OUT}/voice.wav", audio, SR)
json.dump(words, open(f"{OUT}/words.json", "w"), indent=0)
print(len(sents), "sentences", len(words), "words, length", round(len(audio) / SR, 2), "s")
