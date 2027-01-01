# Voices

Voices run on your computer, on the CPU. Nothing is sent anywhere.

```sh
monster voices providers        # what's available and what's installed
monster voices install kokoro   # English and Hindi; shows the size and asks first
```

Kokoro is the default voice for English and Hindi. It downloads once: about 520 MB of packages (CPU PyTorch and an English language model) plus a 340 MB voice model, into `~/.monster-skill`.

Pick a voice for a whole video with `audio.narrator`, or for one scene with `voice`:

```json
"audio": { "narrator": { "provider": "kokoro", "voice": "af_heart" }, "captions": { "mode": "word" } }
```

Kokoro voices that are downloaded: `af_heart` and `am_michael` (American English), `bf_emma` (British English), `hf_alpha` and `hm_omega` (Hindi).

Save a voice under a name to reuse it: `monster voices add calm --provider=kokoro --voice=bf_emma --language=en`, then `"narrator": "calm"`.

Give scenes `"narration"` and `"duration": "fit-to-narration"`, and each scene lasts as long as its words. Captions highlight word by word, or show a phrase or a line at a time (some styles show one word at a time), with `.srt` and `.vtt` files beside the video. Music in `audio.tracks` dips under the voice by itself.

## Optional: Indic Parler-TTS

`monster voices install indic-parler` adds a second Hindi voice that also speaks 20 more Indian languages (about 4.3 GB). Its model needs a Hugging Face account that has accepted the model's terms, and a read token in `HF_TOKEN`.
