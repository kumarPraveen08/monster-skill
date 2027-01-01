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


def _fake_openai(status=200, seconds=1.5):
    import http.server
    import math
    import struct
    import threading

    seen = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_POST(self):  # noqa: N802
            seen["auth"] = self.headers.get("Authorization")
            seen["body"] = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            seen["path"] = self.path
            if status != 200:
                self.send_response(status)
                self.end_headers()
                self.wfile.write(b'{"error":"no"}')
                return
            n = int(24000 * seconds)

            def sample(i):
                return int(8000 * math.sin(2 * math.pi * 220 * i / 24000)) if 2400 < i < n - 2400 else 0

            pcm = b"".join(struct.pack("<h", sample(i)) for i in range(n))
            self.send_response(200)
            self.send_header("Content-Type", "audio/pcm")
            self.end_headers()
            self.wfile.write(pcm)

        def log_message(self, *args):
            pass

    server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, seen


def test_openai_voice_needs_the_key(tmp_path, monkeypatch):
    monkeypatch.delenv("MONSTER_OPENAI_API_KEY", raising=False)
    try:
        get_provider("openai").speak("Hello there", "", "en", tmp_path / "o.wav")
    except ProviderError as err:
        assert "MONSTER_OPENAI_API_KEY" in str(err)
    else:
        raise AssertionError("expected a missing-key error")


def test_openai_voice_sends_the_text_and_aligns_words(tmp_path, monkeypatch):
    server, seen = _fake_openai()
    monkeypatch.setenv("MONSTER_OPENAI_API_KEY", "test-key")
    monkeypatch.setenv("MONSTER_OPENAI_BASE_URL", f"http://127.0.0.1:{server.server_port}")
    speech = get_provider("openai").speak("Hello there, friend.", "", "en", tmp_path / "o.wav")
    server.shutdown()
    assert seen["path"] == "/audio/speech"
    assert seen["auth"] == "Bearer test-key"
    assert seen["body"]["input"] == "Hello there, friend." and seen["body"]["response_format"] == "pcm"
    assert abs(speech.duration - 1.5) < 0.01
    assert [w.text for w in speech.words] == ["Hello", "there,", "friend."]
    with wave.open(speech.wav) as w:
        assert w.getframerate() == 24000


def test_openai_voice_explains_a_refused_key(tmp_path, monkeypatch):
    server, _ = _fake_openai(status=401)
    monkeypatch.setenv("MONSTER_OPENAI_API_KEY", "bad")
    monkeypatch.setenv("MONSTER_OPENAI_BASE_URL", f"http://127.0.0.1:{server.server_port}")
    try:
        get_provider("openai").speak("Hello", "", "en", tmp_path / "o.wav")
    except ProviderError as err:
        assert "refused" in str(err)
    else:
        raise AssertionError("expected a refused-key error")
    finally:
        server.shutdown()


def test_openai_base_url_must_be_https(monkeypatch):
    monkeypatch.setenv("MONSTER_OPENAI_BASE_URL", "http://example.com")
    try:
        get_provider("openai").base_url()
    except ProviderError:
        pass
    else:
        raise AssertionError("expected an https error")


def test_pocket_voice_names_its_languages_and_the_install_step(tmp_path):
    from monster_audio.providers import PocketProvider

    assert PocketProvider.language_name("fr") == "french"
    assert PocketProvider.language_name("en-GB") == "english"
    try:
        PocketProvider.language_name("hi")
    except ProviderError as err:
        assert "kokoro" in str(err)
    else:
        raise AssertionError("expected an unsupported-language error")
    try:
        import pocket_tts  # noqa: F401
    except ImportError:
        try:
            get_provider("pocket").speak("Hello there", "", "en", tmp_path / "p.wav")
        except ProviderError as err:
            assert "monster voices install pocket" in str(err)
        else:
            raise AssertionError("expected a not-installed error")
