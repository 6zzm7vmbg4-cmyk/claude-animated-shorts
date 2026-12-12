# German suspense narration for Roulette episode 1 (the exploding whale): Piper, voice de_DE-thorsten-high, synthesized
# PHRASE BY PHRASE with its own tempo (length_scale: > 1 slower) and the pause after it, so the hook is slow and weighty,
# the escalation quick, reveals slow, with a long beat before each reveal / snap. Gentle compression (3:1 above
# -22 dBFS) + make-up. Writes voice.wav (22.05 kHz) and words.json [{w, s, e}]: words share each phrase by phoneme
# count; commas take the nearest internal silence. Usage: python make_voice.py <voice .onnx> <out dir>
import sys, re, json, numpy as np, soundfile as sf
from piper import PiperVoice, SynthesisConfig
VOICE, OUT = sys.argv[1], sys.argv[2]
v = PiperVoice.load(VOICE)
SR = v.config.sample_rate
SLOW, MID, FAST, REV = 1.12, 0.95, 0.86, 1.2
# (text, length_scale, pause after in s)
SEG = [
    ("Wie wird man...", 1.15, 0.35),
    ("einen toten Wal los?", 1.12, 0.7),
    ("November 1970.", 1.0, 0.2),
    ("An einem Strand in Oregon liegt ein Pottwal.", 0.88, 0.12),
    ("Vierzehn Meter lang, acht Tonnen schwer.", 0.86, 0.3),
    ("Und er stinkt.", 1.1, 0.55),
    ("Zuständig ist:", 0.95, 0.3),
    ("die Straßenbaubehörde.", 1.08, 0.2),
    ("Denn in Oregon gilt der Strand als Highway.", 0.86, 0.45),
    ("Und wie räumt eine Straßenbaubehörde einen Wal weg?", 0.88, 0.7),
    ("Mit Dynamit.", 1.15, 0.3),
    ("Einer halben Tonne.", 1.12, 0.45),
    ("Der Plan: Der Wal zerfällt in kleine Stücke, die Möwen fressen den Rest.", 0.84, 0.4),
    ("Was soll da schon schiefgehen?", 1.0, 0.6),
    ("Ein Zuschauer, früher Sprengmeister im Krieg, warnt: viel zu viel.", 0.84, 0.3),
    ("Niemand hört auf ihn.", 1.05, 0.6),
    ("Drei.", 1.1, 0.4),
    ("Zwei.", 1.1, 0.4),
    ("Eins.", 1.15, 0.9),
    ("Es regnet...", 1.15, 0.45),
    ("Wal.", 1.25, 0.6),
    ("Speckbrocken fliegen hunderte Meter weit, bis auf den Parkplatz.", 0.84, 0.4),
    ("Zum Glück wird niemand verletzt.", 0.95, 0.5),
    ("Zum Pech landet ein Brocken auf einem Auto.", 1.0, 0.5),
    ("Die Möwen?", 1.0, 0.25),
    ("Sind vor Schreck weg.", 0.95, 0.3),
    ("Der Wal?", 1.0, 0.25),
    ("Liegt größtenteils immer noch da.", 0.92, 0.5),
    ("Und das Auto?", 1.05, 0.8),
    ("Gehört ausgerechnet dem Mann, der gewarnt hatte.", 1.08, 0.55),
    ("Gekauft bei einer Aktion namens:", 0.9, 0.3),
    ("Ein Wal von einem Angebot.", 1.1, 0.8),
    ("Also: Wie wird man einen toten Wal los?", 1.0, 0.75),
    ("Gar nicht.", 1.2, 0.45),
    ("Seit 2020 hat die Stadt einen Park, benannt nach ihm.", 0.92, 0.0),
]
SAY = {"1970.": "neunzehnhundertsiebzig.", "2020": "zweitausendzwanzig"}
def phon_len(w):
    try: return max(1, sum(len(s) for s in v.phonemize(re.sub(r"[^\wäöüÄÖÜß' -]", "", w) or w)))
    except Exception: return max(1, len(w))
def rms_frames(a, hop):
    n = len(a) // hop
    return np.sqrt(np.mean(a[: n * hop].reshape(n, hop) ** 2, axis=1))
HOP = SR // 100
out, words, t = [np.zeros(int(0.25 * SR))], [], 0.25
for text, ls, gap in SEG:
    spoken = " ".join(SAY.get(w, w) for w in text.split())
    a = np.concatenate([c.audio_float_array for c in v.synthesize(spoken, syn_config=SynthesisConfig(length_scale=ls, noise_scale=0.6, noise_w_scale=0.7))]).astype(np.float64)
    r = rms_frames(a, HOP); thr = max(1e-4, 0.06 * np.percentile(r, 95)); on = np.where(r > thr)[0]
    a = a[max(0, on[0] * HOP - HOP): min(len(a), (on[-1] + 1) * HOP + 2 * HOP)]
    r = rms_frames(a, HOP); quiet = r < thr
    gaps, i = [], 0
    while i < len(quiet):
        if quiet[i]:
            j = i
            while j < len(quiet) and quiet[j]: j += 1
            if j - i >= 6 and i > 3 and j < len(quiet) - 3: gaps.append((i * HOP / SR, j * HOP / SR))
            i = j
        else: i += 1
    toks = text.split(); dur = len(a) / SR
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
        L = [phon_len(SAY.get(w, w)) + 1.5 for w in run]; tot = sum(L); acc = s0
        for w, l in zip(run, L):
            d = (s1 - s0) * l / tot
            words.append({"w": w, "s": round(t + acc, 3), "e": round(t + acc + d * 0.92, 3)}); acc += d
    out.append(a); t += dur
    out.append(np.zeros(int(gap * SR))); t += gap
audio = np.concatenate(out)
env = np.abs(audio); e = np.zeros_like(env); ga, gr = np.exp(-1 / (0.005 * SR)), np.exp(-1 / (0.12 * SR)); x0 = 0.0
for i, x in enumerate(env):
    x0 = ga * x0 + (1 - ga) * x if x > x0 else gr * x0 + (1 - gr) * x
    e[i] = x0
lev = 20 * np.log10(np.maximum(e, 1e-6)); T, R, KN = -22.0, 3.0, 6.0; over = lev - T
gdb = np.where(over <= -KN / 2, 0, np.where(over >= KN / 2, -(1 - 1 / R) * over, -(1 - 1 / R) * (over + KN / 2) ** 2 / (2 * KN)))
audio = audio * 10 ** (gdb / 20); audio *= 10 ** (-1.5 / 20) / np.abs(audio).max()
sf.write(f"{OUT}/voice.wav", audio.astype(np.float32), SR)
json.dump(words, open(f"{OUT}/words.json", "w"), indent=0, ensure_ascii=False)
print(len(SEG), "phrases", len(words), "words, length", round(len(audio) / SR, 2), "s")
