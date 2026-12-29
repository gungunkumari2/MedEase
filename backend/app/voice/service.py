"""Speaks an answer with a voice on this laptop. Browsers don't offer every voice a Mac has."""

import re
import subprocess
import tempfile
import wave
from datetime import date
from functools import lru_cache
from pathlib import Path

from app.core.errors import PortalError

# Indian English voices of women, best first.
NAMES = ("Tara", "Isha", "Veena")
WORDS_A_MINUTE = "165"  # close to its own speed. Much slower sounds dull and unnatural
LIFT = 1.1  # a slightly higher voice sounds sweeter. `say` barely changes the pitch of Tara
PAUSE = " [[slnc 250]] "  # a short breath after each sentence


@lru_cache
def voice() -> str | None:
    """The full name of the voice, or None when this is not a Mac or has none of them."""
    try:
        listed = subprocess.run(["say", "-v", "?"], capture_output=True, text=True, timeout=10)
    except (OSError, subprocess.TimeoutExpired):
        return None
    indian = re.findall(r"^(.+?)\s+en_IN\b", listed.stdout, re.M)
    for name in NAMES:
        found = [v for v in indian if v.startswith(name)]
        if found:
            # "Tara (Enhanced)" sounds more natural than "Tara".
            return max(found, key=lambda v: "Enhanced" in v or "Premium" in v)
    return None


def as_spoken(text: str) -> str:
    """The same words the way a nurse says them: "138 over 86", "9 February 2027"."""

    def day(m: re.Match) -> str:
        try:
            return f"{date.fromisoformat(m[0]):%-d %B %Y}"
        except ValueError:
            return m[0]

    text = text.replace("[[", "")  # "[[" starts a command to the voice, not words
    text = re.sub(r"\b\d{4}-\d{2}-\d{2}\b", day, text)
    text = re.sub(r"\b(\d{2,3})/(\d{2,3})(?: mmHg)?\b", r"\1 over \2", text)
    text = re.sub(r"(\d)\s*mg\b(?!/)", r"\1 milligrams", text)
    return re.sub(r"(?<=[.!?”:])\s+|\n+", lambda _: PAUSE, text)


def _lifted(sound: Path) -> bytes:
    """Plays the same sound a little faster, which makes the voice higher."""
    with wave.open(str(sound)) as spoken:
        params, frames = spoken.getparams(), spoken.readframes(spoken.getnframes())
    with wave.open(str(sound), "wb") as sweeter:
        sweeter.setparams(params._replace(framerate=round(params.framerate * LIFT)))
        sweeter.writeframes(frames)
    return sound.read_bytes()


def speak(text: str) -> bytes:
    if not (name := voice()):
        raise PortalError("NO_VOICE", "There is no voice for this on the laptop.", 404)
    text = as_spoken(text)
    with tempfile.TemporaryDirectory() as folder:
        sound = Path(folder) / "answer.wav"
        command = ["say", "-v", name, "-r", WORDS_A_MINUTE, "-o", str(sound)]
        command += ["--file-format=WAVE", "--data-format=LEI16@22050", "-f", "-"]
        try:
            # The words go in through stdin, so they never show in the list of running programs.
            subprocess.run(
                command, input=text.encode(), check=True, capture_output=True, timeout=60
            )
            return _lifted(sound)
        except (OSError, wave.Error, subprocess.SubprocessError) as error:
            raise PortalError("NO_VOICE", "The voice did not work.", 503) from error
