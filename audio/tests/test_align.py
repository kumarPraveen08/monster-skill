from monster_audio.align import align, align_file
from monster_audio.providers import ToneProvider


def test_aligner_finds_words_in_tone_speech(tmp_path):
    out = tmp_path / "a.wav"
    text = "First, walk for ten minutes a day."
    truth = ToneProvider().speak(text, "", "en", out).words
    found = align_file(text, out)
    assert [w for w, _, _ in found] == [w.text for w in truth]
    assert found[0][1] == truth[0].start and found[1][1] == truth[1].start
    for (_, s, e), w in zip(found, truth, strict=True):
        # The test voice leaves 50 ms gaps between words, which the aligner joins like speech.
        assert abs(s - w.start) < 0.4 and abs(e - w.end) < 0.4
    for a, b in zip(found, found[1:], strict=False):
        assert a[1] < a[2] <= b[1]


def test_aligner_handles_silence_and_empty_text():
    assert align([], [0.0] * 16000, 16000) == []
    words = align(["one", "two"], [0.0] * 16000, 16000)
    assert [w for w, _, _ in words] == ["one", "two"]
    assert all(e - s >= 0.05 for _, s, e in words)
