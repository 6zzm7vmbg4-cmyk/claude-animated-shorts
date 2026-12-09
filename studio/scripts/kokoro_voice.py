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
GAP = {"survived.": 0.5, "flame.": 0.55, "sinks.": 0.4, "lived.": 0.65, "burns.": 0.4}
DEFGAP = 0.24  # pause after other sentences (molasses used 0.27)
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
    # words share the VOICED time of the sentence by phoneme count: map each word boundary through the cumulative
    # voiced-time curve, so pauses (commas, colons) fall between words instead of being smeared across them.
    r, hop = rms_frames(a)
    voiced = (r > thr).astype(float)
    # close tiny dropouts (< 50 ms) inside words
    i = 0
    while i < len(voiced):
        if voiced[i] == 0:
            j = i
            while j < len(voiced) and voiced[j] == 0: j += 1
            if j - i < 5 and i > 0 and j < len(voiced): voiced[i:j] = 1
            i = j
        else: i += 1
    cum = np.concatenate([[0], np.cumsum(voiced)])
    toks = s.split()
    L = [phon_len(w) + 1.5 + (4 if w.endswith((",", ":", ";")) else 0) * 0 for w in toks]
    tot = sum(L); acc = 0
    fr = hop / SR
    for w, l in zip(toks, L):
        v0, v1 = acc / tot * cum[-1], (acc + l) / tot * cum[-1]
        i0 = int(np.searchsorted(cum, v0, side="right")) - 1  # last frame where cum <= v0 (end of a pause)
        i1 = int(np.searchsorted(cum, v1, side="left"))      # first frame reaching v1
        words.append({"w": w, "s": round(t + i0 * fr, 3), "e": round(t + max(i0 + 1, i1) * fr, 3)})
        acc += l
    dur = len(a) / SR
    out.append(a); t += dur
    g = GAP.get(toks[-1], DEFGAP)
    out.append(np.zeros(int(g * SR))); t += g
audio = np.concatenate(out)
sf.write(f"{OUT}/voice.wav", audio, SR)
json.dump(words, open(f"{OUT}/words.json", "w"), indent=0)
print(len(sents), "sentences", len(words), "words, length", round(len(audio) / SR, 2), "s")
