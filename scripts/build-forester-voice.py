"""Renders the forester's lines to WAV with Piper.
English: src/forester-lines.json -> public/assets/forester/voice/*.wav (CC0 en_US "joe" voice).
Russian: src/forester-lines.ru.json -> public/assets/forester/voice/ru/*.wav (ru_RU "dmitri" voice). Pass "ru" as the first argument.

Setup (once):  python3 -m venv .venv-voice && .venv-voice/bin/pip install piper-tts
Run:           .venv-voice/bin/python scripts/build-forester-voice.py
WAV keeps every browser able to decode the clips (AAC/Opus support varies).
"""
import json, os, sys, urllib.request, wave
from pathlib import Path
from piper import PiperVoice

root = Path(__file__).resolve().parent.parent
cache = Path(os.environ.get("VOICE_CACHE") or root / ".asset-sources" / "forester-voice"); cache.mkdir(parents=True, exist_ok=True)
russian = len(sys.argv) > 1 and sys.argv[1] == "ru"
model = "ru_RU-dmitri-medium" if russian else "en_US-joe-medium"
base = "https://huggingface.co/rhasspy/piper-voices/resolve/main/" + ("ru/ru_RU/dmitri/medium/" if russian else "en/en_US/joe/medium/")
for name in (model + ".onnx", model + ".onnx.json"):
    if not (cache / name).exists(): urllib.request.urlretrieve(base + name, cache / name)
import piper
# espeak-ng only finds its data through a path relative to the working directory in this wheel.
os.chdir(Path(piper.__file__).parent.parent)
voice = PiperVoice.load(cache / (model + ".onnx"), espeak_data_dir=Path("piper/espeak-ng-data"))
out = root / "public" / "assets" / "forester" / "voice" / ("ru" if russian else ""); out.mkdir(parents=True, exist_ok=True)
for key, text in json.loads((root / "src" / ("forester-lines.ru.json" if russian else "forester-lines.json")).read_text()).items():
    target = out / f"{key}.wav"
    with wave.open(str(target), "wb") as handle: voice.synthesize_wav(text, handle)
    print(key, target.stat().st_size)
