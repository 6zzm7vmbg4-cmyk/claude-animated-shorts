# Re-time words.json from voice.wav: inside each sentence (sentence starts from the Kokoro run are exact), words share
# the VOICED time (RMS above a threshold) by phoneme count, so pauses fall between words; each boundary is then snapped
# to the deepest energy dip within +-70 ms. Usage: python fix_words.py <kokoro model dir>
import json, re, sys, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro(f"{sys.argv[1]}/kokoro-v1.0.onnx", f"{sys.argv[1]}/voices-v1.0.bin")
a, sr = sf.read("voice.wav"); hop = sr // 200  # 5 ms frames
n = len(a) // hop; r = np.sqrt(np.mean(a[: n * hop].reshape(n, hop) ** 2, axis=1))
rs = np.convolve(r, np.ones(5) / 5, mode="same")
W = json.load(open("words_kokoro.json"))
def pl(w):
    try: return max(1, len(k.tokenizer.phonemize(re.sub(r"[^A-Za-z0-9' -]", "", w) or w, "en-gb")))
    except Exception: return max(1, len(w))
sents, cur = [], []
for i, w in enumerate(W):
    cur.append(i)
    if w["w"].endswith((".", "?", "!")): sents.append(cur); cur = []
out = []
for si, idx in enumerate(sents):
    t0 = W[idx[0]]["s"]; t1 = W[sents[si + 1][0]]["s"] if si + 1 < len(sents) else len(a) / sr
    f0, f1 = int(t0 * 200), int(t1 * 200)
    seg = rs[f0:f1]; thr = max(1e-4, 0.08 * np.percentile(seg, 95))
    on = seg > thr; act = np.where(on)[0]
    f1 = f0 + act[-1] + 1; seg = rs[f0:f1]; on = seg > thr
    cum = np.concatenate([[0], np.cumsum(on)]).astype(float)  # voiced frames before frame j
    L = np.array([pl(W[i]["w"]) + 1.0 for i in idx]); share = np.concatenate([[0], np.cumsum(L)]) / L.sum() * cum[-1]
    def at(v):  # first frame where voiced count reaches v
        return int(np.searchsorted(cum, v, side="left"))
    b = [at(v) for v in share]; b[0] = 0; b[-1] = len(seg)
    for j in range(1, len(b) - 1):
        lo, hi = max(b[j - 1] + 4, b[j] - 14), min(len(seg) - 1, b[j] + 14)
        if hi > lo: b[j] = lo + int(np.argmin(seg[lo:hi]))
    for j, i in enumerate(idx):
        s = (f0 + b[j]) / 200; e = (f0 + b[j + 1]) / 200
        # trailing silence inside the slot (a pause after a comma) is not part of the word
        tail = seg[b[j]:b[j + 1]] > thr; vv = np.where(tail)[0]
        if len(vv): e = (f0 + b[j] + vv[-1] + 1) / 200
        out.append({"w": W[i]["w"], "s": round(s, 3), "e": round(e, 3)})
json.dump(out, open("words.json", "w"), indent=0)
print(" ".join(f"{i}:{x['w']}@{x['s']:.2f}" for i, x in enumerate(out)))

# hand fixes (checked against Kokoro chunk durations + the silences at the commas)
HAND = {39: 13.47, 40: 13.63, 162: 54.66, 163: 54.92, 164: 55.35, 165: 55.46, 166: 55.74, 167: 55.84, 168: 56.04, 169: 56.32, 178: 62.22}
for i, s in HAND.items(): out[i]["s"] = s
for i in range(len(out) - 1):
    out[i]["e"] = min(out[i]["e"], out[i + 1]["s"] - 0.01) if out[i]["e"] > out[i + 1]["s"] else out[i]["e"]
    if out[i]["e"] <= out[i]["s"]: out[i]["e"] = round(out[i + 1]["s"] - 0.02, 3)
json.dump(out, open("words.json", "w"), indent=0)
