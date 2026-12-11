# Usage (inside the voice dir): python kokoro_realign.py <kokoro model dir>. Re-spreads the words of each sentence over
# its voiced frames only (Kokoro gives no word times; the comma/silence matching of kokoro_voice.py can misplace words).
# Re-time words inside each sentence: spread words by phoneme length over the voiced time only (gaps skipped).
import json, re, sys, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro(sys.argv[1] + "/kokoro-v1.0.onnx", sys.argv[1] + "/voices-v1.0.bin")
w = json.load(open("words.json")); a, sr = sf.read("voice.wav")
hop = 120; n = len(a) // hop; r = np.sqrt((a[: n * hop].reshape(n, hop) ** 2).mean(1))
on = r > 0.05 * np.percentile(r, 95)
# close tiny gaps (< 60 ms) inside words
on2 = on.copy()
i = 0
while i < n:
    if not on[i]:
        j = i
        while j < n and not on[j]: j += 1
        if j - i < 12 and i > 0: on2[i:j] = True
        i = j
    else: i += 1
sents, cur = [], []
for x in w:
    cur.append(x)
    if x["w"][-1] in ".?!": sents.append(cur); cur = []
def pl(s):
    try: return max(1, len(k.tokenizer.phonemize(re.sub(r"[^A-Za-z0-9' -]", "", s) or s, "en-gb")))
    except Exception: return len(s)
for si, s in enumerate(sents):
    t0 = s[0]["s"] - 0.05; t1 = sents[si + 1][0]["s"] - 0.05 if si + 1 < len(sents) else len(a) / sr
    fr = np.arange(int(t0 * sr / hop), min(n, int(t1 * sr / hop)))
    v = fr[on2[fr]]
    if len(v) == 0: continue
    L = np.array([pl(x["w"]) + 1.0 for x in s], float); c = np.concatenate([[0], np.cumsum(L)]) / L.sum()
    for x, c0, c1 in zip(s, c[:-1], c[1:]):
        f0 = v[min(len(v) - 1, int(c0 * len(v)))]; f1 = v[min(len(v) - 1, max(0, int(c1 * len(v)) - 1))]
        x["s"] = round(f0 * hop / sr, 3); x["e"] = round((f1 + 1) * hop / sr, 3)
json.dump(w, open("words.json", "w"), indent=0)
for s in sents: print(" ".join(f"{x['w']}@{x['s']:.2f}" for x in s))
