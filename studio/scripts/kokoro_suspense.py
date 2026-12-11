# Suspense read: Kokoro bm_fable (en-gb), one phrase at a time with its own SPEED and the GAP after it, light compression.
# Usage: python kokoro_suspense.py <model dir> <out dir>
# Word timings come from scripts/align_words.py (AssemblyAI word timestamps mapped onto the script words).
import sys, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
MD, OUT = sys.argv[1], sys.argv[2]
k = Kokoro(f"{MD}/kokoro-v1.0.onnx", f"{MD}/voices-v1.0.bin")
# (text, speed, gap after in s)
SEG = [
    ("How do you lose a war...", 1.18, 0.3),
    ("against birds?", 1.1, 0.6),
    ("In nineteen thirty-two, twenty thousand emus march into the wheat fields of Western Australia.", 1.45, 0.2),
    ("They eat the crops and flatten the fences.", 1.45, 0.35),
    ("But why would anyone send an army after birds?", 1.3, 0.5),
    ("Because the farmers were old soldiers,", 1.25, 0.2),
    ("and they asked for machine guns.", 1.08, 0.45),
    ("Major Meredith brings two Lewis guns and ten thousand bullets.", 1.45, 0.4),
    ("So how many birds can ten thousand bullets stop?", 1.3, 0.55),
    ("On day three, a thousand emus walk into an ambush.", 1.48, 0.6),
    ("The gun fires,", 1.1, 0.4),
    ("and jams.", 0.95, 0.6),
    ("Luckily, the army has a truck.", 1.4, 0.25),
    ("Unluckily, emus run fifty kilometres an hour, and the ride is too rough to aim.", 1.5, 0.5),
    ("So why can't trained gunners hit a six-foot bird?", 1.3, 0.5),
    ("Every flock posts a lookout.", 1.35, 0.25),
    ("At the first shot, the birds split into tiny groups, and scatter.", 1.48, 0.5),
    ("A month later, the army counts.", 1.25, 0.55),
    ("Nine thousand, eight hundred and sixty bullets.", 1.2, 0.4),
    ("Nine hundred and eighty-six emus.", 1.12, 0.5),
    ("Ten bullets,", 1.0, 0.4),
    ("per bird.", 0.98, 0.8),
    ("So how do you lose a war against birds?", 1.2, 0.5),
    ("You fight birds that, in the major's own words, can face machine guns with the invulnerability of tanks.", 1.35, 0.6),
    ("The army went home.", 1.1, 0.7),
    ("The emus stayed.", 0.95, 0.0),
]
SR = 24000
def trim(a):
    n = len(a) // 240; r = np.sqrt(np.mean(a[: n * 240].reshape(n, 240) ** 2, axis=1))
    thr = max(1e-4, 0.05 * np.percentile(r, 95)); on = np.where(r > thr)[0]
    return a[max(0, on[0] * 240 - 240): min(len(a), (on[-1] + 1) * 240 + 600)]
out, segs, t = [np.zeros(int(0.3 * SR), np.float32)], [], 0.3
for text, sp, gap in SEG:
    a, sr = k.create(text, voice="bm_fable", speed=sp, lang="en-gb"); assert sr == SR
    a = trim(a.astype(np.float32))
    segs.append({"text": text, "s": round(t, 3), "e": round(t + len(a) / SR, 3)})
    out += [a, np.zeros(int(gap * SR), np.float32)]; t += len(a) / SR + gap
x = np.concatenate(out + [np.zeros(int(0.4 * SR), np.float32)])
# gentle compression: envelope follower, 3:1 above -20 dBFS (rel. to peak), soft knee, then normalise to -1 dBFS peak
x /= np.max(np.abs(x)) + 1e-9
env = np.zeros_like(x); a_att, a_rel = np.exp(-1 / (0.005 * SR)), np.exp(-1 / (0.08 * SR)); e = 0.0
ax = np.abs(x)
for i in range(len(x)):
    v = ax[i]; e = a_att * e + (1 - a_att) * v if v > e else a_rel * e + (1 - a_rel) * v; env[i] = e
db = 20 * np.log10(env + 1e-9); over = np.maximum(0, db + 20); gain_db = -over * (1 - 1 / 3)
x = x * 10 ** (gain_db / 20); x = x / (np.max(np.abs(x)) + 1e-9) * 10 ** (-1 / 20)
sf.write(f"{OUT}/voice.wav", x, SR)
json.dump(segs, open(f"{OUT}/segments.json", "w"), indent=1)
print(len(SEG), "segments, length", round(len(x) / SR, 2), "s")
