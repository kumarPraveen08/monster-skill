"""Voice providers behind one interface.

Every provider takes text, a voice and a language and returns audio plus word
timings, so local and cloud voices swap per video without touching the rest.
"""

from __future__ import annotations

import math
import os
import re
import struct
import wave
from dataclasses import asdict, dataclass, field
from pathlib import Path


@dataclass
class Word:
    text: str
    start: float
    end: float


@dataclass
class Speech:
    """The result of speaking one piece of text."""

    wav: str
    sample_rate: int
    duration: float
    words: list[Word] = field(default_factory=list)
    provider: str = ""
    model: str = ""
    voice: str = ""
    language: str = ""

    def to_dict(self) -> dict:
        d = asdict(self)
        d["words"] = [asdict(w) for w in self.words]
        return d


class ProviderError(Exception):
    """A provider can't run: missing model, missing package, missing key. The message says the fix."""


class Provider:
    name = "base"
    languages: tuple[str, ...] = ()

    def speak(self, text: str, voice: str, language: str, out_wav: Path) -> Speech:
        raise NotImplementedError

    def model_info(self) -> dict:
        return {"name": self.name, "download_bytes": 0, "license": ""}


WORD_RE = re.compile(r"\S+")


def split_words(text: str) -> list[str]:
    return WORD_RE.findall(text)


def write_wav(path: Path, samples: list[float], rate: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"".join(struct.pack("<h", max(-32767, min(32767, int(s * 32767)))) for s in samples))


class ToneProvider(Provider):
    """An offline stand-in voice for tests and previews: a soft tone per word.

    Word lengths follow a simple syllable count, so timings behave like speech
    (longer words take longer) and are known exactly.
    """

    name = "tone"
    languages = ("*",)
    rate = 24000

    @staticmethod
    def word_seconds(word: str) -> float:
        letters = re.sub(r"[^\w]", "", word)
        # Count vowel groups for Latin text; for other scripts use the number of characters.
        groups = (
            len(re.findall(r"[aeiouyAEIOUY]+", letters))
            if re.search(r"[A-Za-z]", letters)
            else max(1, len(letters) // 2)
        )
        return 0.18 + 0.12 * max(1, groups)

    def speak(self, text: str, voice: str, language: str, out_wav: Path) -> Speech:
        words = split_words(text)
        if not words:
            raise ProviderError("There is no text to speak.")
        pitch = 180 + (sum(map(ord, voice or "a")) % 8) * 20
        samples: list[float] = []
        timings: list[Word] = []
        t = 0.1
        samples.extend([0.0] * int(self.rate * t))
        for i, w in enumerate(words):
            dur = self.word_seconds(w)
            n = int(self.rate * dur)
            for k in range(n):
                env = math.sin(math.pi * k / n)
                samples.append(0.25 * env * math.sin(2 * math.pi * pitch * k / self.rate))
            timings.append(Word(w, round(t, 3), round(t + dur, 3)))
            t += dur
            gap = 0.28 if re.search(r"[.!?।]$", w) else 0.12 if re.search(r"[,;:]$", w) else 0.05
            if i < len(words) - 1:
                samples.extend([0.0] * int(self.rate * gap))
                t += gap
        samples.extend([0.0] * int(self.rate * 0.15))
        write_wav(out_wav, samples, self.rate)
        return Speech(
            str(out_wav),
            self.rate,
            round(len(samples) / self.rate, 3),
            timings,
            self.name,
            "tone-1",
            voice,
            language,
        )


class OpenAIProvider(Provider):
    """An optional cloud voice. It runs only with the user's own OpenAI key in
    MONSTER_OPENAI_API_KEY; monster asks before the first call (see monster voices cloud).
    The text is sent to OpenAI; the audio comes back as raw PCM and words are aligned here.
    """

    name = "openai"
    languages = ("*",)
    key_variable = "MONSTER_OPENAI_API_KEY"
    model = "gpt-4o-mini-tts"
    rate = 24000

    def model_info(self) -> dict:
        return {"name": self.name, "model": self.model, "download_bytes": 0, "license": "OpenAI terms"}

    @staticmethod
    def base_url() -> str:
        url = os.environ.get("MONSTER_OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        # Tests point this at a local server; anything else must be https.
        if not (url.startswith("https://") or url.startswith(("http://127.0.0.1:", "http://localhost:"))):
            raise ProviderError("MONSTER_OPENAI_BASE_URL must be an https address")
        return url

    def speak(self, text: str, voice: str, language: str, out_wav: Path) -> Speech:
        import json  # noqa: PLC0415
        import urllib.error  # noqa: PLC0415
        import urllib.request  # noqa: PLC0415

        key = os.environ.get(self.key_variable, "").strip()
        if not key:
            raise ProviderError(f"The openai voice needs your own OpenAI key in {self.key_variable}.")
        if not split_words(text):
            raise ProviderError("There is no text to speak.")
        voice = voice or "coral"
        payload = {"model": self.model, "voice": voice, "input": text, "response_format": "pcm"}
        body = json.dumps(payload).encode()
        req = urllib.request.Request(
            f"{self.base_url()}/audio/speech",
            data=body,
            headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:  # noqa: S310 - https or local test server
                pcm = resp.read()
        except urllib.error.HTTPError as err:
            detail = err.read().decode("utf-8", "replace")[:300]
            if err.code == 401:
                raise ProviderError(f"OpenAI refused the key in {self.key_variable} (401).") from err
            raise ProviderError(f"OpenAI answered {err.code}: {detail}") from err
        except urllib.error.URLError as err:
            raise ProviderError(f"Couldn't reach OpenAI: {err.reason}") from err
        if len(pcm) < 2:
            raise ProviderError("OpenAI sent back no audio.")
        out_wav.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(out_wav), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(self.rate)
            w.writeframes(pcm[: len(pcm) // 2 * 2])
        from monster_audio.align import align_file  # noqa: PLC0415

        words = [Word(t, a, b) for t, a, b in align_file(text, out_wav)]
        duration = round(len(pcm) // 2 / self.rate, 3)
        return Speech(str(out_wav), self.rate, duration, words, self.name, self.model, voice, language)


class PocketProvider(Provider):
    """Kyutai's Pocket TTS: a small local voice that runs on two CPU cores (code MIT, model
    CC BY 4.0). It speaks English, French, German, Portuguese, Italian, Spanish and Dutch with
    built-in voices, downloads one language's model (about 220 MB) at a time, and gives no
    word timings, so those come from the aligner.
    """

    name = "pocket"
    LANGUAGES = {
        "en": "english",
        "fr": "french",
        "de": "german",
        "pt": "portuguese",
        "it": "italian",
        "es": "spanish",
        "nl": "dutch",
    }
    languages = tuple(LANGUAGES)
    DEFAULT_VOICE = {
        "en": "alba",
        "fr": "estelle",
        "de": "juergen",
        "pt": "rafael",
        "it": "giovanni",
        "es": "lola",
        "nl": "daan",
    }

    def model_info(self) -> dict:
        return {
            "name": self.name,
            "repo": "kyutai/pocket-tts-without-voice-cloning",
            "download_bytes": 220_000_000,
            "license": "CC-BY-4.0",
        }

    @classmethod
    def language_name(cls, language: str) -> str:
        base = (language or "en").split("-")[0].lower()
        if base not in cls.LANGUAGES:
            spoken = ", ".join(cls.LANGUAGES)
            raise ProviderError(
                f"Pocket TTS doesn't speak {language!r}; it speaks {spoken}. Use kokoro for Hindi."
            )
        return cls.LANGUAGES[base]

    def load(self, language: str, voice: str):
        try:
            from pocket_tts import TTSModel  # noqa: PLC0415 - optional, heavy
        except ImportError as err:
            raise ProviderError("Pocket TTS is not installed. Run: monster voices install pocket") from err
        lang = self.language_name(language)
        voice = voice or self.DEFAULT_VOICE[(language or "en").split("-")[0].lower()]
        try:
            model = TTSModel.load_model(language=lang)
            state = model.get_state_for_audio_prompt(voice)
        except Exception as err:  # files missing while offline, or an unknown voice
            raise ProviderError(
                f"The Pocket TTS {lang} model or the voice {voice!r} is not downloaded. "
                f"Run: monster voices install pocket --language={(language or 'en').split('-')[0]}"
            ) from err
        return model, state, voice

    def speak(self, text: str, voice: str, language: str, out_wav: Path) -> Speech:
        os.environ.setdefault("HF_HOME", str(models_dir() / "hf"))
        os.environ.setdefault("HF_HUB_OFFLINE", "1")
        if not split_words(text):
            raise ProviderError("There is no text to speak.")
        model, state, voice = self.load(language, voice)
        audio = model.generate_audio(state, text)
        samples = audio.detach().cpu().numpy().astype("float32").tolist()
        rate = int(model.sample_rate)
        write_wav(out_wav, samples, rate)
        from monster_audio.align import align_file  # noqa: PLC0415

        words = [Word(w, a, b) for w, a, b in align_file(text, out_wav)]
        return Speech(
            str(out_wav), rate, round(len(samples) / rate, 3), words, self.name, "pocket-tts", voice, language
        )

    def fetch(self, language: str = "en") -> list[str]:
        """Download one language's model and its default voice by loading them once."""
        self.load(language, "")
        return [self.language_name(language)]


def models_dir() -> Path:
    home = Path(os.environ.get("MONSTER_HOME", Path.home() / ".monster-skill"))
    return home / "models"


class KokoroProvider(Provider):
    """Kokoro 82M (Apache 2.0), the default local English voice. Runs on CPU."""

    name = "kokoro"
    languages = ("en", "en-US", "en-GB", "hi")
    repo = "hexgrad/Kokoro-82M"

    downloads = (
        (
            "hexgrad/Kokoro-82M",
            [
                "config.json",
                "kokoro-v1_0.pth",
                "voices/af_heart.pt",
                "voices/am_michael.pt",
                "voices/bf_emma.pt",
                "voices/hf_alpha.pt",
                "voices/hm_omega.pt",
            ],
        ),
    )

    def model_info(self) -> dict:
        return {"name": self.name, "repo": self.repo, "download_bytes": 340_000_000, "license": "Apache-2.0"}

    def speak(self, text: str, voice: str, language: str, out_wav: Path) -> Speech:
        os.environ.setdefault("HF_HOME", str(models_dir() / "hf"))
        os.environ.setdefault("HF_HUB_OFFLINE", "1")
        try:
            from kokoro import KPipeline  # noqa: PLC0415 - optional, heavy
        except ImportError as err:
            raise ProviderError("Kokoro is not installed. Run: monster voices install kokoro") from err
        lang_code = {"en-GB": "b", "hi": "h"}.get(language, "a")
        voice = voice or ("hf_alpha" if lang_code == "h" else "af_heart")
        try:
            pipe = KPipeline(lang_code=lang_code, repo_id=self.repo)
        except Exception as err:  # the model files are missing while offline
            raise ProviderError(
                "The Kokoro model is not downloaded. Run: monster voices install kokoro"
            ) from err
        rate = 24000
        samples: list[float] = []
        words: list[Word] = []
        offset = 0.0
        for result in pipe(text, voice=voice, speed=1):
            audio = result.audio.numpy().tolist() if result.audio is not None else []
            for tok in result.tokens or []:
                if tok.start_ts is None or tok.end_ts is None or not tok.text.strip():
                    continue
                end = round(offset + tok.end_ts, 3)
                if words and re.fullmatch(r"[^\w\s]+", tok.text):
                    # Punctuation belongs to the word before it.
                    words[-1] = Word(words[-1].text + tok.text, words[-1].start, end)
                else:
                    words.append(Word(tok.text, round(offset + tok.start_ts, 3), end))
            samples.extend(audio)
            offset += len(audio) / rate
        write_wav(out_wav, samples, rate)
        if not words:
            # Kokoro gives no timings for some languages (Hindi): align the text to the audio.
            from monster_audio.align import align_file  # noqa: PLC0415

            words = [Word(w, a, b) for w, a, b in align_file(text, out_wav)]
        return Speech(
            str(out_wav), rate, round(len(samples) / rate, 3), words, self.name, self.repo, voice, language
        )


class IndicParlerProvider(Provider):
    """Indic Parler-TTS (Apache 2.0) for Hindi and 20 other Indian languages.

    It gives no word timings, so those come from the aligner.
    """

    name = "indic-parler"
    languages = ("hi", "bn", "ta", "te", "mr", "ur", "gu", "kn", "ml", "pa", "or", "as")
    repo = "ai4bharat/indic-parler-tts"
    downloads = (
        ("ai4bharat/indic-parler-tts", None),
        (
            "google/flan-t5-large",
            [
                "config.json",
                "tokenizer.json",
                "tokenizer_config.json",
                "special_tokens_map.json",
                "spiece.model",
            ],
        ),
    )

    def model_info(self) -> dict:
        return {
            "name": self.name,
            "repo": self.repo,
            "download_bytes": 3_750_000_000,
            "license": "Apache-2.0",
        }

    def speak(self, text: str, voice: str, language: str, out_wav: Path) -> Speech:
        os.environ.setdefault("HF_HOME", str(models_dir() / "hf"))
        os.environ.setdefault("HF_HUB_OFFLINE", "1")
        try:
            import torch  # noqa: PLC0415
            from parler_tts import ParlerTTSForConditionalGeneration  # noqa: PLC0415
            from transformers import AutoTokenizer  # noqa: PLC0415
        except ImportError as err:
            raise ProviderError(
                "Indic Parler-TTS is not installed. Run: monster voices install indic-parler"
            ) from err
        description = (
            voice
            or "Divya speaks with a clear, calm voice at a moderate pace. The recording is very high quality."
        )
        model = ParlerTTSForConditionalGeneration.from_pretrained(self.repo)
        tok = AutoTokenizer.from_pretrained(self.repo)
        desc_tok = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
        with torch.inference_mode():
            audio = model.generate(
                input_ids=desc_tok(description, return_tensors="pt").input_ids,
                prompt_input_ids=tok(text, return_tensors="pt").input_ids,
            )
        samples = audio.cpu().numpy().squeeze().tolist()
        rate = model.config.sampling_rate
        write_wav(out_wav, samples, rate)
        from monster_audio.align import align_file  # noqa: PLC0415

        words = [Word(w, a, b) for w, a, b in align_file(text, out_wav)]
        return Speech(
            str(out_wav), rate, round(len(samples) / rate, 3), words, self.name, self.repo, voice, language
        )


def fetch(name: str, language: str | None = None) -> list[str]:
    """Download a provider's model files into MONSTER_HOME/models/hf. Callers ask the person first."""
    provider = PROVIDERS[name]
    os.environ["HF_HOME"] = str(models_dir() / "hf")
    os.environ.pop("HF_HUB_OFFLINE", None)
    # Plain HTTPS downloads from the CDN, not the Xet transfer protocol, which needs another host.
    os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
    if hasattr(provider, "fetch"):
        return provider().fetch(language or "en")
    downloads = getattr(provider, "downloads", ())
    if not downloads:
        return []
    try:
        from huggingface_hub import snapshot_download  # noqa: PLC0415
    except ImportError as err:
        raise ProviderError(
            f"The {name} voice packages are not installed. Run: monster voices install {name}"
        ) from err
    return [snapshot_download(repo, allow_patterns=files) for repo, files in downloads]


PROVIDERS: dict[str, type[Provider]] = {
    p.name: p for p in (ToneProvider, KokoroProvider, IndicParlerProvider, PocketProvider, OpenAIProvider)
}


def get_provider(name: str) -> Provider:
    try:
        return PROVIDERS[name]()
    except KeyError:
        raise ProviderError(f"Unknown voice provider {name!r}; known: {', '.join(PROVIDERS)}") from None
