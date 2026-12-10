# Placeholder word timings from SCRIPT.md until the real voice exists: ~3.7 words/s, longer words take longer,
# pauses after commas (0.18 s) and sentence ends (0.42 s). Output format = words.json: [{"w", "s", "e"}].
import json, re, sys, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, "..", "SCRIPT.md"), encoding="utf-8").read().split("## Script", 1)[1].split("\n", 1)[1]
lines = [l.strip() for l in src.splitlines() if l.strip()]
def syl(w):
    w = re.sub(r"[^a-z]", "", w.lower())
    n = len(re.findall(r"[aeiouy]+", w)) - (1 if w.endswith("e") and len(w) > 3 else 0)
    return max(1, n)
out, t = [], 0.35
for line in lines:
    for tok in line.split():
        d = 0.085 + 0.118 * syl(tok)
        out.append({"w": tok, "s": round(t, 3), "e": round(t + d * 0.92, 3)})
        t += d
        if tok.endswith((",", ":")): t += 0.14
        if tok.endswith((".", "?", "!")): t += 0.34
json.dump(out, open(os.path.join(here, "words.json"), "w"), indent=0)
print(len(out), "words, voice ends at", round(out[-1]["e"], 2), "s")
