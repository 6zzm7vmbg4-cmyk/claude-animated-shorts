# Usage: python kokoro_voice.py <dir with kokoro-v1.0.onnx + voices-v1.0.bin> <SCRIPT.md with a "## Script" section> <out dir>
# Needs: pip install kokoro-onnx soundfile numpy. Model files: github.com/thewh1teagle/kokoro-onnx/releases (model-files-v1.0).
# GAP below adds extra pauses after specific sentence-final words; edit it per script.
# Full narration with Kokoro (bm_fable), one sentence at a time, plus word timings for words.json.
# Within a sentence, commas are matched to the longest internal silences; words share each stretch by phoneme count.
import sys, re, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
MD, SCRIPT, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
k = Kokoro(f"{MD}/kokoro-v1.0.onnx", f"{MD}/voices-v1.0.bin")
src = open(SCRIPT, encoding="utf-8").read().split("## Script", 1)[1].split("\n", 1)[1]
text = " ".join(l.strip() for l in src.splitlines() if l.strip())
sents = re.findall(r"[^.?!]+[.?!]", text)
VOICE, SPEED = "bm_fable", 1.3
GAP = {"coat.": 0.5, "receipt.": 0.45, "order.": 0.3, "office.": 0.5, "clipboard.": 0.45, "vanishes.": 0.45, "reward.": 0.3, "Luxembourg.": 0.6, "passport.": 0.35}
SR = 24000
def phon_len(w):
    try: return max(1, len(k.tokenizer.phonemize(re.sub(r"[^A-Za-z0-9' -]", "", w) or w, "en-gb")))
    except Exception: return max(1, len(w))
def rms_frames(a, hop=240):
    n = len(a) // hop
    return np.sqrt(np.mean(a[: n * hop].reshape(n, hop) ** 2, axis=1)), hop
out, words, t = [np.zeros(int(0.3 * SR))], [], 0.3
for s in sents:
    s = s.strip()
    a, sr = k.create(s, voice=VOICE, speed=SPEED, lang="en-gb")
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
    dur0 = len(a) / SR
    # expected clause boundaries: synthesize each comma clause alone and use its share of the summed length
    clauses, cur = [], []
    for w in toks:
        cur.append(w)
        if w.endswith((",", ":", ";")): clauses.append(cur); cur = []
    if cur: clauses.append(cur)
    cut = []
    if len(clauses) > 1:
        cl = []
        for c in clauses:
            b, _ = k.create(" ".join(c), voice=VOICE, speed=SPEED, lang="en-gb")
            rb, _h = rms_frames(b); tb = max(1e-4, 0.06 * np.percentile(rb, 95)); ob = np.where(rb > tb)[0]
            cl.append((ob[-1] - ob[0] + 1) * _h / SR)
        tot = sum(cl); acc = 0
        g2 = []
        i = 0
        while i < len(quiet):
            if quiet[i]:
                j = i
                while j < len(quiet) and quiet[j]: j += 1
                if j - i >= 3 and i > 3 and j < len(quiet) - 3: g2.append((i * hop / SR, j * hop / SR))
                i = j
            else: i += 1
        for ci in range(len(clauses) - 1):
            acc += cl[ci]
            exp = acc / tot * dur0
            cand = [g for g in g2 if (not cut or g[0] > cut[-1][1] + 0.05)]
            best = min(cand, key=lambda g: abs((g[0] + g[1]) / 2 - exp) - 0.5 * (g[1] - g[0])) if cand else None
            if best and abs((best[0] + best[1]) / 2 - exp) < 0.6: cut.append(best)
            else: cut.append((exp, exp))
            print("  comma", " ".join(clauses[ci][-2:]), "exp %.2f got %.2f-%.2f" % (exp, *cut[-1]))
    # split words into runs at commas; each run spans [start, end] of speech
    runs, cur = [], []
    for w in toks:
        cur.append(w)
        if w.endswith((",", ":", ";")) and len(runs) < len(cut): runs.append(cur); cur = []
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
    g = GAP.get(toks[-1], 0.27)
    out.append(np.zeros(int(g * SR))); t += g
audio = np.concatenate(out)
sf.write(f"{OUT}/voice.wav", audio, SR)
json.dump(words, open(f"{OUT}/words.json", "w"), indent=0)
print(len(sents), "sentences", len(words), "words, length", round(len(audio) / SR, 2), "s")
