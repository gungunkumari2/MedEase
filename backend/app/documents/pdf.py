"""Turns a PDF into a title, a date and headed sections."""

import io
import re
from dataclasses import dataclass
from datetime import date, datetime

from pypdf import PdfReader
from pypdf.errors import PyPdfError

from app.core.config import MAX_UPLOAD_PAGES
from app.core.errors import PortalError

BOILERPLATE = ("SYNTHETIC DOCUMENT",)
DATE_LINE = re.compile(
    r"(?<!Birth )(?<!birth )\bDate:\s*(\d{4}-\d{2}-\d{2}|\d{1,2} [A-Z][a-z]+ \d{4})"
)
PATIENT_LINE = re.compile(r"\bPatient:\s*(.+?)(?:\s{2,}|\s+Age:|$)", re.M)


@dataclass
class ParsedPdf:
    title: str
    place: str
    date: date | None
    patient: str | None
    sections: list[tuple[str, str]]

    @property
    def text(self) -> str:
        return "\n".join(f"{h}\n{t}" for h, t in self.sections)


def flat(text: str) -> str:
    return " ".join(text.split())


def _parse_date(text: str) -> date | None:
    match = DATE_LINE.search(text)
    if not match:
        return None
    for pattern in ("%Y-%m-%d", "%d %B %Y", "%d %b %Y"):
        try:
            return datetime.strptime(match[1], pattern).date()
        except ValueError:
            continue
    return None


def parse_pdf(content: bytes) -> ParsedPdf:
    if not content.startswith(b"%PDF-"):
        raise PortalError("NOT_A_PDF", "This file is not a PDF.")
    bold: list[tuple[float, str]] = []

    def collect_bold(text, _cm, _tm, font, size):
        if text.strip() and "Bold" in str((font or {}).get("/BaseFont", "")):
            bold.append((size, flat(text)))

    try:
        reader = PdfReader(io.BytesIO(content))
        if reader.is_encrypted:
            raise PortalError("PDF_LOCKED", "This PDF is locked with a password.")
        if len(reader.pages) > MAX_UPLOAD_PAGES:
            raise PortalError("PDF_TOO_LONG", "This PDF has too many pages.")
        raw = "\n".join(p.extract_text(visitor_text=collect_bold) for p in reader.pages)
    except PortalError:
        raise
    # pypdf raises many built-in errors on damaged files, not only its own.
    except (
        PyPdfError,
        ValueError,
        KeyError,
        TypeError,
        IndexError,
        AttributeError,
        RecursionError,
    ) as error:
        raise PortalError("PDF_UNREADABLE", "This PDF could not be opened.") from error

    if len(raw.strip()) < 40:
        raise PortalError(
            "PDF_IS_SCAN",
            "This looks like a photo or scan. I can only read PDFs with real text.",
        )

    # Bullets come out of the PDF as unprintable characters.
    lines = [re.sub(r"^[\x00-\x1f\x7f\uf0b7•]\s*", "• ", ln) for ln in raw.split("\n")]
    lines = [ln.strip() for ln in lines if ln.strip()]
    lines = [ln for ln in lines if not ln.startswith(BOILERPLATE)]

    title = max(bold, key=lambda b: b[0])[1] if bold else lines[0][:80]
    headings = {text for _, text in bold}
    before_title = [text for _, text in bold[: [t for _, t in bold].index(title)]] if bold else []

    sections: list[tuple[str, str]] = []
    heading, body = "Details", []

    def close():
        text = "\n".join(body).strip()
        if text:
            sections.append((heading, text))

    for line in lines:
        if flat(line) == title or line in before_title:
            continue
        if flat(line) in headings:
            close()
            heading, body = flat(line), []
        elif DATE_LINE.match(line) or line.startswith("Patient:"):
            continue
        else:
            body.append(line)
    close()

    patient = PATIENT_LINE.search(raw)
    return ParsedPdf(
        title=title,
        place=before_title[0] if before_title else "",
        date=_parse_date(raw),
        patient=patient[1].strip() if patient else None,
        sections=_split_long(sections),
    )


def _split_long(sections, limit: int = 900) -> list[tuple[str, str]]:
    """Keep passages within the 256 tokens that all-minilm reads."""
    result = []
    for heading, text in sections:
        part = ""
        for line in text.split("\n"):
            if part and len(part) + len(line) > limit:
                result.append((heading, part.strip()))
                part = ""
            part += line[:limit] + "\n"
        result.append((heading, part.strip()))
    return result
