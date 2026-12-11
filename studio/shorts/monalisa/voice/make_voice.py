# Suspense narration with Kokoro (bm_fable, en-gb), phrase by phrase: each phrase has its own SPEED and the GAP after it.
# Usage: python make_voice.py <dir with kokoro-v1.0.onnx + voices-v1.0.bin> <out dir>
# Writes voice.wav (24 kHz, gently compressed) + words.json [{w, s, e}] (words share each phrase by phoneme count).
import sys, re, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
MD, OUT = sys.argv[1], sys.argv[2]
k = Kokoro(f"{MD}/kokoro-v1.0.onnx", f"{MD}/voices-v1.0.bin")
H, E, R, S = 1.17, 1.4, 1.0, 1.26   # hook (slow, weighty), escalation (fast), reveal (slow), question
# (phrase, speed, gap after). Spoken text may differ in spelling from the shown text: "Peruggia" is spelled for the TTS.
SEGS = [
    ("How do you make the most famous painting in the world?", H, 0.6),
    ("Paris, nineteen eleven.", 1.15, 0.3),
    ("In the Louvre hangs a portrait few people have heard of.", 1.36, 0.55),
    ("So why is a man hiding in the cupboard next to her?", S, 0.55),
    ("Vincenzo Peruggia once helped build her glass case.", 1.36, 0.4),
    ("On Monday, the museum is closed.", 1.25, 0.25),
    ("He lifts her off the wall,", E, 0.12),
    ("and leaves the frame on the stairs.", E, 0.6),
    ("But how do you walk out of the Louvre with a painting?", S, 0.6),
    ("She's painted on wood.", 1.05, 0.25),
    ("She fits under his work smock.", R, 0.45),
    ("The last door is locked.", 1.36, 0.65),
    ("Then,", 0.95, 0.2),
    ("a passing plumber", 1.0, 0.12),
    ("opens it for him.", 0.98, 0.6),
    ("Now her face is in every newspaper.", E, 0.12),
    ("Police even question a young painter:", E, 0.6),
    ("Pablo Picasso.", 0.98, 0.5),
    ("Luckily, he hadn't taken her.", 1.25, 0.3),
    ("Unluckily, he'd bought statues stolen from the same museum.", 1.36, 0.55),
    ("So where was she?", 1.1, 0.55),
    ("In a trunk,", 1.0, 0.15),
    ("in his room in Paris,", 1.02, 0.15),
    ("for two years,", 1.0, 0.25),
    ("until he tries to sell her in Florence.", 1.36, 0.55),
    ("But the strangest part?", 1.12, 0.55),
    ("While she was gone, thousands came", 1.36, 0.1),
    ("just to stare", 1.1, 0.12),
    ("at four empty hooks.", 1.0, 0.8),
    ("So how do you make the most famous painting in the world?", 1.15, 0.7),
    ("You steal it.", 0.95, 0.0),
]
VOICE, SR = "bm_fable", 24000
# pronunciation fixes on the phoneme string: Italian Vincenzo Peruggia (vin-CHENT-so pe-ROO-ja), Louvre (LOO-vruh)
FIX = {"vɪnsˈɛnzəʊ": "vɪntʃˈɛntsəʊ", "pəɹˈʌɡiə": "pɛɹˈuːdʒə", "lˈuːv": "lˈuːvɹə"}
def phon_len(w):
    try: return max(1, len(k.tokenizer.phonemize(re.sub(r"[^A-Za-z0-9' -]", "", w) or w, "en-gb")))
    except Exception: return max(1, len(w))
def rms_frames(a, hop=240):
    n = len(a) // hop
    return np.sqrt(np.mean(a[: n * hop].reshape(n, hop) ** 2, axis=1)), hop
out, words, t = [np.zeros(int(0.35 * SR))], [], 0.35
for text, sp, gap in SEGS:
    ph = k.tokenizer.phonemize(text, "en-gb")
    for a0, b0 in FIX.items(): ph = ph.replace(a0, b0)
    a, sr = k.create(ph, voice=VOICE, speed=sp, lang="en-gb", is_phonemes=True)
    assert sr == SR
    r, hop = rms_frames(a)
    thr = max(1e-4, 0.06 * np.percentile(r, 95))
    on = np.where(r > thr)[0]
    a = a[max(0, on[0] * hop - 240): min(len(a), (on[-1] + 1) * hop + 480)]
    a = a * np.minimum(1, np.arange(len(a)) / 120.0)  # tiny fade-in, no click
    dur = len(a) / SR
    toks = text.split()
    L = [phon_len(w) + 1.5 for w in toks]; tot = sum(L); acc = 0.0
    for w, l in zip(toks, L):
        d = dur * l / tot
        words.append({"w": w, "s": round(t + acc, 3), "e": round(t + acc + d * 0.92, 3)})
        acc += d
    out.append(a); t += dur
    out.append(np.zeros(int(gap * SR))); t += gap
audio = np.concatenate(out + [np.zeros(int(0.1 * SR))])
# gentle compression: 3:1 above -20 dBFS (RMS, 10 ms attack / 120 ms release), then normalise to -1 dBFS peak
env = np.abs(audio); g = np.ones_like(audio); lev = 0.0
aa, rr = np.exp(-1 / (0.010 * SR)), np.exp(-1 / (0.120 * SR))
thr = 10 ** (-20 / 20)
for i in range(len(audio)):
    x = env[i]; c = aa if x > lev else rr; lev = c * lev + (1 - c) * x
    if lev > thr: g[i] = (thr * (lev / thr) ** (1 / 3)) / lev
audio = audio * g
audio = audio / (np.max(np.abs(audio)) + 1e-9) * 10 ** (-1 / 20)
sf.write(f"{OUT}/voice.wav", audio.astype(np.float32), SR)
json.dump(words, open(f"{OUT}/words.json", "w"), indent=0)
print(len(SEGS), "phrases", len(words), "words, length", round(len(audio) / SR, 2), "s")
