"""Command line entry: python -m monster_audio info."""

import json
import platform
import sys

from monster_audio import __version__


def info() -> dict:
    return {
        "monster_audio": __version__,
        "python": platform.python_version(),
        "executable": sys.executable,
    }


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if args[:1] == ["info"]:
        print(json.dumps(info()))
        return 0
    print("usage: python -m monster_audio info", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
