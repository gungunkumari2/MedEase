"""Decides what Maya's records say about a medicine. Plain code, never the AI."""

import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from difflib import get_close_matches
from enum import StrEnum

from app.core.models import Action, MedicineEvent


class Status(StrEnum):
    CURRENT = "current"
    STOPPED = "stopped"
    FINISHED = "finished"


class Verdict(StrEnum):
    MATCHES = "matches"
    DIFFERENT_STRENGTH = "different_strength"
    STOPPED = "stopped"
    FINISHED = "finished"
    NEEDS_STRENGTH = "needs_strength"
    NO_DOSE = "no_dose"  # a paper names it, and gives no dose to compare
    SIMILAR_NAME = "similar_name"
    NOT_FOUND = "not_found"


@dataclass
class MedicineState:
    medicine: str
    status: Status
    dose_mg: float | None
    how_often: str
    timing: str
    since: date
    sources: list[MedicineEvent] = field(default_factory=list)
    conflicts: list[MedicineEvent] = field(default_factory=list)


def current_medicines(events: list[MedicineEvent], today: date) -> dict[str, MedicineState]:
    """Replay confirmed prescriber instructions in date order; the latest wins.

    What the patient reported never changes the state. If it differs from the
    prescribed dose at that time, it is kept as a conflict to show her.
    """
    states: dict[str, MedicineState] = {}
    confirmed = [e for e in events if e.confirmed]
    for event in sorted(confirmed, key=lambda e: (e.date, e.id or 0)):
        key = event.medicine.lower()
        state = states.get(key)

        if event.action is Action.REPORTED:
            if state and event.dose_mg and event.dose_mg != state.dose_mg:
                state.conflicts.append(event)
            continue

        if event.action is Action.CONTINUED and state and state.status is Status.CURRENT:
            # The same dose, or none written, only backs up what is there. Another dose is new.
            if (event.dose_mg or state.dose_mg) == state.dose_mg and (
                event.how_often or state.how_often
            ) == state.how_often:
                state.sources.append(event)
                continue

        if event.action is Action.STOPPED:
            status = Status.STOPPED
        elif event.action is Action.COURSE and event.days:
            ends = event.date + timedelta(days=event.days)
            status = Status.FINISHED if today >= ends else Status.CURRENT
        else:
            status = Status.CURRENT

        dose = event.dose_mg or (state.dose_mg if state else None)
        states[key] = MedicineState(
            medicine=event.medicine,
            status=status,
            dose_mg=dose,
            how_often=event.how_often or (state.how_often if state else ""),
            timing=event.timing or (state.timing if state else ""),
            since=event.date,
            sources=[event],
            conflicts=[c for c in state.conflicts if c.dose_mg != dose] if state else [],
        )
    return states


def normalise_name(name: str) -> str:
    """'Metformin 500mg tablets' -> 'metformin'"""
    name = re.sub(r"\d+(\.\d+)?\s*(mg|mcg|g)?\b", " ", name.lower())
    name = re.sub(r"\b(tablets?|capsules?|strip|tab|cap)\b", " ", name)
    return " ".join(re.sub(r"[^a-z\s-]", " ", name).split())


def check_strip(
    name: str, strength_mg: float | None, states: dict[str, MedicineState]
) -> tuple[Verdict, MedicineState | None]:
    key = normalise_name(name)
    state = states.get(key)
    if state is None:
        # A near match is a question for Maya, never a verdict.
        # Each word is tried too: strips print full names, such as "Amlodipine besylate".
        parts = [key, *key.split()]
        close = [m for p in parts for m in get_close_matches(p, states, n=1, cutoff=0.8)]
        if close:
            return Verdict.SIMILAR_NAME, states[close[0]]
        return Verdict.NOT_FOUND, None
    if state.status is Status.STOPPED:
        return Verdict.STOPPED, state
    if state.status is Status.FINISHED:
        return Verdict.FINISHED, state
    if state.dose_mg is None:
        return Verdict.NO_DOSE, state
    if strength_mg is None:
        return Verdict.NEEDS_STRENGTH, state
    if strength_mg == state.dose_mg:
        return Verdict.MATCHES, state
    return Verdict.DIFFERENT_STRENGTH, state
