import json
import wave

from monster_audio.__main__ import main
from monster_audio.providers import ProviderError, ToneProvider, get_provider


def test_tone_voice_gives_audio_and_ordered_word_timings(tmp_path):
    out = tmp_path / "a.wav"
    speech = ToneProvider().speak("First, walk for ten minutes a day.", "calm", "en", out)
    assert [w.text for w in speech.words] == ["First,", "walk", "for", "ten", "minutes", "a", "day."]
    for a, b in zip(speech.words, speech.words[1:], strict=False):
        assert a.start < a.end <= b.start
    with wave.open(str(out)) as w:
        assert abs(w.getnframes() / w.getframerate() - speech.duration) < 0.01
    assert speech.words[-1].end < speech.duration


def test_hindi_text_gets_word_timings(tmp_path):
    speech = ToneProvider().speak("पहले, रोज़ दस मिनट चलिए।", "", "hi", tmp_path / "h.wav")
    assert [w.text for w in speech.words] == ["पहले,", "रोज़", "दस", "मिनट", "चलिए।"]
    assert speech.language == "hi"


def test_speak_command_prints_json(tmp_path, capsys):
    text = tmp_path / "t.txt"
    text.write_text("Hello there", encoding="utf-8")
    assert (
        main(["speak", "--provider", "tone", "--text-file", str(text), "--out", str(tmp_path / "o.wav")]) == 0
    )
    data = json.loads(capsys.readouterr().out)
    assert data["provider"] == "tone" and len(data["words"]) == 2


def test_missing_provider_explains_the_fix(tmp_path, capsys):
    text = tmp_path / "t.txt"
    text.write_text("Hello", encoding="utf-8")
    assert (
        main(["speak", "--provider", "nope", "--text-file", str(text), "--out", str(tmp_path / "o.wav")]) == 3
    )
    assert "Unknown voice provider" in json.loads(capsys.readouterr().out)["error"]


def test_unknown_provider_raises():
    try:
        get_provider("nope")
    except ProviderError as err:
        assert "known:" in str(err)
    else:
        raise AssertionError("expected ProviderError")
