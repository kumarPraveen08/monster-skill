from monster_audio import __version__
from monster_audio.__main__ import info, main


def test_info_reports_versions():
    data = info()
    assert data["monster_audio"] == __version__
    assert data["python"].startswith("3.12")


def test_unknown_command_fails(capsys):
    assert main(["nope"]) == 2
    assert "usage" in capsys.readouterr().err
