"""Command line entry for monster-skill's audio tools.

python -m monster_audio info
python -m monster_audio speak --provider tone --voice v --lang en --text-file t.txt --out a.wav
python -m monster_audio providers
"""

import argparse
import json
import platform
import sys
from pathlib import Path

from monster_audio import __version__
from monster_audio.providers import PROVIDERS, ProviderError, fetch, get_provider


def info() -> dict:
    return {
        "monster_audio": __version__,
        "python": platform.python_version(),
        "executable": sys.executable,
    }


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    parser = argparse.ArgumentParser(prog="python -m monster_audio")
    sub = parser.add_subparsers(dest="command")
    sub.add_parser("info")
    sub.add_parser("providers")
    fetch_cmd = sub.add_parser("fetch")
    fetch_cmd.add_argument("provider")
    fetch_cmd.add_argument("--lang", default=None)
    speak = sub.add_parser("speak")
    speak.add_argument("--provider", default="kokoro")
    speak.add_argument("--voice", default="")
    speak.add_argument("--lang", default="en")
    speak.add_argument("--text-file", required=True)
    speak.add_argument("--out", required=True)
    try:
        ns = parser.parse_args(args)
    except SystemExit as exc:
        if exc.code:
            print("usage: python -m monster_audio info | providers | speak ...", file=sys.stderr)
        return 2 if exc.code else 0
    if ns.command == "info":
        print(json.dumps(info()))
        return 0
    if ns.command == "providers":
        print(
            json.dumps(
                {n: {**p().model_info(), "languages": list(p.languages)} for n, p in PROVIDERS.items()}
            )
        )
        return 0
    if ns.command == "fetch":
        try:
            print(json.dumps({"fetched": fetch(ns.provider, ns.lang)}))
        except (ProviderError, KeyError) as err:
            print(json.dumps({"error": str(err)}))
            return 3
        return 0
    if ns.command == "speak":
        text = Path(ns.text_file).read_text(encoding="utf-8")
        try:
            speech = get_provider(ns.provider).speak(text, ns.voice, ns.lang, Path(ns.out))
        except ProviderError as err:
            print(json.dumps({"error": str(err)}))
            return 3
        print(json.dumps(speech.to_dict(), ensure_ascii=False))
        return 0
    print("usage: python -m monster_audio info | providers | speak ...", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
