"""Render the narration for the pages under /animations/.

    pip install kokoro-onnx soundfile      # in a throwaway venv; ffmpeg on PATH
    # kokoro-v1.0.onnx and voices-v1.0.bin: github.com/thewh1teagle/kokoro-onnx releases
    python build.py <model dir> [page slug ...]

Runs locally: no text leaves the machine. Each line of script.json starts `lead`
seconds into its chapter, and `chapter` must equal that chapter's `d` in scene.js.
Prints the speech spans for the SPEECH constant there.
"""
import json, pathlib, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

here = pathlib.Path(__file__).resolve().parent
pages = here.parent.parent / "animations"
script = json.loads((here / "script.json").read_text())
model = pathlib.Path(sys.argv[1])
voice = Kokoro(str(model / "kokoro-v1.0.onnx"), str(model / "voices-v1.0.bin"))
SAY = {"Oarai": "\u02c8o\u028a\u0251\u02d0\u0279\u02cca\u026a", "Ibaraki": "\u02cci\u02d0b\u0251\u02d0\u0279\u02c8\u0251\u02d0ki", "Mahoraga": "m\u02cc\u0251\u02d0ho\u028a\u0279\u02c8\u0251\u02d0\u0261\u0259"}


def phonemes(text, lang):
    say = lambda t: voice.tokenizer.phonemize(t, lang)
    out = say(text)
    for who in ("surfer", "beginner"):  # the letter A, not the article
        if who[1:] + " A" in text:
            out = re.sub("(" + re.escape(say(who).strip().lstrip("\u02c8")) + "\u0279?) ?(?:\u0250|\u0259)(?= )", "\\1 \u02c8e\u026a", out)
    for word, sound in SAY.items():
        if word in text:
            out = out.replace(say(word).strip().rstrip("."), sound)
    return out


for slug in sys.argv[2:] or script:
    page, start, spans = script[slug], 0.0, []
    lang = "en-gb" if page["voice"][0] == "b" else "en-us"
    track = np.zeros(int(sum(l["chapter"] for l in page["lines"]) * 24000))
    for line in page["lines"]:
        a, _ = voice.create(phonemes(line["text"], lang), voice=page["voice"], speed=page["speed"], lang=lang, is_phonemes=True)
        loud = np.where(np.abs(a) > .01)[0]
        a = a[max(0, loud[0] - 600):loud[-1] + 2400]
        a = a * (.9 / np.abs(a).max())
        assert line["lead"] + len(a) / 24000 <= line["chapter"] + .02, f"too long for its chapter: {line['text']}"
        at = int((start + line["lead"]) * 24000)
        track[at:at + len(a)] += a[:len(track) - at]
        spans.append([round(at / 24000, 1), round((at + len(a)) / 24000, 1)])
        start += line["chapter"]
    with tempfile.TemporaryDirectory() as tmp:
        sf.write(f"{tmp}/n.wav", track, 24000)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{tmp}/n.wav", "-af", "highpass=f=70,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120,loudnorm=I=-17:TP=-1.5", "-ar", "24000", "-ac", "1", "-b:a", "64k", str(pages / slug / "narration.mp3")], check=True)
    print(slug, json.dumps(spans).replace(" ", ""))
