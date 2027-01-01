# YouTube tools

These files come from [youtube-agent-skill](https://github.com/Jakeschincariol/youtube-agent-skill) by Jake Schincariol, at commit `a2feb2104981a375ffd4f87ee04f4f5344ac43c6`, under the MIT License in [LICENSE](LICENSE) beside them. monster-skill uses them through its own `/video` skill and `monster` commands; none of that repo's skills or `/yt-*` commands are installed.

| File here | From | What monster uses it for |
| --- | --- | --- |
| `hooks.json` | `skills/yt-script/hooks.json` | The 21 hook formulas behind `monster hook` and the hook step in the YouTube guide |
| `tools/hookscore.py` | `skills/yt-script/hookscore.py` | `monster hook` |
| `tools/title.py` | `skills/yt-package/title.py` | The title and thumbnail check in `monster package` |
| `tools/chapters.py` | `skills/yt-chapters/chapters.py` | Chapters from a recording's transcript in `monster package --transcript` |
| `tools/deadair.py` | `skills/yt-edit/deadair.py` | The cut list in `monster cut` |
| `tools/retention.py` | `skills/yt-retention/retention.py` | `monster retention` |
| `tools/swipe.py` | `skills/yt-viral/swipe.py` | `monster outliers` |
| `voice-template.md` | `templates/voice.md` | `monster voice-file` |

Changes from the originals, so they run from this folder: `hookscore.py` and `swipe.py` read `../hooks.json`; `chapters.py` and `retention.py` import `deadair.py` from their own folder; files are read as UTF-8 so Hindi and other scripts work on Windows. Nothing else was changed.
