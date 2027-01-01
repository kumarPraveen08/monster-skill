# Voices

The local voices run on your computer, on the CPU, and send nothing anywhere. Pick the one that fits the video:

| Voice | Languages | Download | License |
| --- | --- | --- | --- |
| kokoro (default) | English, Hindi | about 860 MB | Apache-2.0 |
| pocket (Pocket TTS) | English, French, German, Portuguese, Italian, Spanish, Dutch | about 700 MB with its packages, plus 220 MB per extra language | code MIT, model CC BY 4.0 |
| indic-parler | Hindi and 20 more Indian languages | about 4.3 GB, needs a Hugging Face token | Apache-2.0 |
| openai (cloud, optional) | many | none; your own key | OpenAI's terms |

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

## Optional: Pocket TTS

[Pocket TTS](https://github.com/kyutai-labs/pocket-tts) is a small voice from Kyutai that runs on two CPU cores, a little faster than real time.

```sh
monster voices install pocket                 # English; shows the size and asks first
monster voices install pocket --language=fr   # add another language: fr, de, pt, it, es or nl
```

Use it for a whole video:

```json
"audio": { "narrator": { "provider": "pocket", "voice": "alba" } }
```

Each language has a default voice (English `alba`, French `estelle`, German `juergen`, Portuguese `rafael`, Italian `giovanni`, Spanish `lola`, Dutch `daan`). More English voices include `marius`, `javert`, `anna`, `vera`, `fantine`, `charles`, `paul`, `eponine`, `azelma`, `george`, `mary`, `jane`, `michael`, `eve`, `bill_boerst`, `peter_yearsley`, `stuart_bell` and `caro_davy`.

- **Licenses:** the code is MIT and the model CC BY 4.0, so credit Kyutai where you publish. Most voices come from recordings under CC BY 4.0 (credit the speaker's dataset) or CC0. Two voices, `cosette` and `jean`, come from non-commercial recordings: don't use them in videos you earn money from. Kyutai lists each voice's source at https://huggingface.co/kyutai/tts-voices.
- **Hindi:** Pocket TTS doesn't speak Hindi; use kokoro for Hindi.
- **Alongside other voices:** Pocket TTS and Kokoro live together. Pocket TTS and Indic Parler need different versions of one package, so installing one stops the other until you install it again.
- Voice cloning is not used: monster-skill downloads Kyutai's version of the model without it, which needs no account.

## Optional: Indic Parler-TTS

`monster voices install indic-parler` adds a second Hindi voice that also speaks 20 more Indian languages (about 4.3 GB). Its model needs a Hugging Face account that has accepted the model's terms, and a read token in `HF_TOKEN`.

## Cloud voice (optional)

monster-skill works with no cloud service. If you want OpenAI's voice instead, use your own key:

1. Put your key in the `MONSTER_OPENAI_API_KEY` variable (from https://platform.openai.com/api-keys). No key ships with monster-skill.
2. Run `monster voices cloud openai`. It says what is sent where and asks before anything is allowed.
3. Use it in a spec: `"audio": { "narrator": { "provider": "openai", "voice": "coral" } }`.

Each narration's text goes to OpenAI and their terms and charges apply to your account. Spoken lines are cached, so an unchanged line is sent once. Word timings for captions are worked out on your computer. `monster voices cloud openai --off` turns it off again.
