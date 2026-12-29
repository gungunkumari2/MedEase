import io
import subprocess
import wave

import pytest

from app.voice import service


@pytest.fixture(autouse=True)
def forget_voice():
    service.voice.cache_clear()
    yield
    service.voice.cache_clear()


def fake_say(monkeypatch, listed: str) -> list:
    calls = []

    def run(command, **options):
        if "?" in command:
            return subprocess.CompletedProcess(command, 0, stdout=listed)
        calls.append((command, options["input"]))
        with wave.open(command[command.index("-o") + 1], "wb") as sound:
            sound.setparams((1, 2, 22050, 0, "NONE", ""))
            sound.writeframes(b"\0\0" * 100)
        return subprocess.CompletedProcess(command, 0)

    monkeypatch.setattr(service.subprocess, "run", run)
    return calls


def test_an_indian_womans_voice_speaks_and_the_words_stay_out_of_the_command(client, monkeypatch):
    calls = fake_say(
        monkeypatch,
        "Rishi    en_IN  # Hello\nTara     en_IN  # Hello\nTara (Enhanced)  en_IN  # Hello\n",
    )
    assert client.get("/api/v1/voice").json() == {"ready": True}
    answer = client.post(
        "/api/v1/voice", json={"text": "-v Your dose [[rate 900]] is 2.5 mg. Ask first."}
    )
    assert answer.headers["content-type"] == "audio/wav"
    with wave.open(io.BytesIO(answer.content)) as sound:  # the same sound, a little higher
        assert (sound.getframerate() > 22050, sound.getnframes()) == (True, 100)
    [(command, spoken)] = calls
    assert command[2] == "Tara (Enhanced)"
    assert not any("dose" in part for part in command)
    assert b"[[rate" not in spoken
    assert (
        b"2.5 milligrams. [[slnc 250]] Ask first." in spoken
    )  # a pause between sentences, not in 2.5


def test_without_that_voice_the_browser_is_left_to_read(client, monkeypatch):
    fake_say(monkeypatch, "Rishi    en_IN  # Hello\n")
    assert client.get("/api/v1/voice").json() == {"ready": False}
    refused = client.post("/api/v1/voice", json={"text": "Hello"})
    assert (refused.status_code, refused.json()["error"]["code"]) == (404, "NO_VOICE")


def test_numbers_are_said_the_way_a_nurse_says_them():
    said = service.as_spoken("Blood pressure 138/86 mmHg on 2027-02-09, sugar 131 mg/dL, 50 mg.")
    assert said == (
        "Blood pressure 138 over 86 on 9 February 2027, sugar 131 mg/dL, 50 milligrams."
    )
