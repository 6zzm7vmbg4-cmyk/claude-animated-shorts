# Word timings for a phrase-by-phrase Kokoro voice: python align_words.py <voice dir>  (reads voice.wav + segments.json,
# writes words.json [{w, s, e}]). Inside each phrase: commas take the longest silences near their expected place, and
# words share each spoken stretch by phoneme count (espeak en-gb via kokoro's tokenizer). Hand-check after.
import sys, json, re, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
D = sys.argv[1]
import os
k = Kokoro(os.path.expanduser("~/kokoro/kokoro-v1.0.onnx"), os.path.expanduser("~/kokoro/voices-v1.0.bin"))
a, SR = sf.read(f"{D}/voice.wav"); segs = json.load(open(f"{D}/segments.json"))
def pl(w):
    w2 = re.sub(r"[^A-Za-z0-9' -]", "", w) or w
    try: return max(1, len(k.tokenizer.phonemize(w2, "en-gb")))
    except Exception: return max(1, len(w2))
hop = 240; words = []
for sg in segs:
    x = a[int(sg["s"] * SR): int(sg["e"] * SR)]
    n = len(x) // hop; r = np.sqrt(np.mean(x[: n * hop].reshape(n, hop) ** 2, axis=1)); thr = max(1e-4, 0.06 * np.percentile(r, 95))
    q = r < thr; gaps = []; i = 0
    while i < n:
        if q[i]:
            j = i
            while j < n and q[j]: j += 1
            if j - i >= 6 and i > 3 and j < n - 3: gaps.append((i * hop / SR, j * hop / SR))
            i = j
        else: i += 1
    on = np.where(~q)[0]; s0, s1 = on[0] * hop / SR, (on[-1] + 1) * hop / SR
    toks = sg["text"].split(); L = [pl(w) + 1.5 for w in toks]; dur = s1 - s0
    cut = []; acc = 0
    for wi, w in enumerate(toks[:-1]):
        acc += L[wi]
        if not w.endswith((",", ";", ":")) and not w.endswith("..."): continue
        exp = s0 + acc / sum(L) * dur
        cand = [g for g in gaps if not cut or g[0] > cut[-1][1]]
        if cand:
            g = min(cand, key=lambda g: abs((g[0] + g[1]) / 2 - exp) - 0.6 * (g[1] - g[0]))
            if abs((g[0] + g[1]) / 2 - exp) < 0.4 * dur: cut.append(g)
    runs, cur = [], []
    for w in toks:
        cur.append(w)
        if (w.endswith((",", ";", ":")) or w.endswith("...")) and len(runs) < len(cut): runs.append(cur); cur = []
    runs.append(cur)
    b = [s0] + [v for g in cut for v in g] + [s1]
    for ri, run in enumerate(runs):
        r0, r1 = b[2 * ri], b[2 * ri + 1]; LL = [pl(w) + 1.5 for w in run]; t = r0
        for w, l in zip(run, LL):
            d = (r1 - r0) * l / sum(LL)
            words.append({"w": w, "s": round(sg["s"] + t, 3), "e": round(sg["s"] + t + d * 0.94, 3)}); t += d
json.dump(words, open(f"{D}/words.json", "w"), indent=0)
for i, w in enumerate(words): print(i, w["w"], w["s"])
