# MedEase architecture

```text
Phone or laptop browser
   |  React app, served by FastAPI at one address
   |  /api/v1
FastAPI (backend/app)
   core/        settings, database, tables, errors, PIN and origin checks
   medicines/   rules.py decides status; service.py describes it with sources; photo.py reads a strip
   documents/   pdf.py reads PDFs; extract.py reads facts; service.py stores and explains
   ask/         search.py finds passages; facts.py answers doses and results in code;
                service.py runs the steps; checks.py and grounding.py verify
   history/     what Maya writes herself
   visit/       next visit and her questions
   results/     test results over time
   story/       the letter to her daughter
   checkin/     the daily check-in and what it notices (counts only)
   voice/       reads an answer aloud with a voice on the laptop
   profile/     her health card
   |                       |
SQLite (data/portal.db)    Ollama (127.0.0.1 only): chat model and embedding model
```

## How a document gets in

1. `pdf.py` extracts text. Bold text marks the headings, so each section becomes one passage.
2. `documents` and `sections` rows are saved. Database triggers update the keyword index.
3. Vectors are added the next time she searches, so saving works even when the AI is off.
4. For the 10 supplied PDFs, `facts.json` holds hand-checked facts. Loading stops with an
   error if any quoted line is not really in its PDF.
5. For uploads, the AI only names the medicines. `extract.py` (plain code) reads doses, results and
   dates from the paper's own lines. Each fact stays unconfirmed until Maya accepts it.

## How a question is answered

1. Urgent symptoms get a fixed message and the warning lines from her papers. No AI.
2. "Can I take…" and "should I stop…" are never decided. She sees what her papers say.
3. Doses, results, allergies and the next visit are answered by code, from checked facts. Questions
   about the app itself ("how do I add a paper?") get fixed help and a link from `guide.py`. No AI.
4. For the rest, embeddings find the best passages. The AI gets those and the checked list, and
   replies in a fixed JSON shape: exact quotes first, then the answer.
5. `checks.py` rejects wording with a number, month or medicine that is not in what it was
   given, or that tells her what to do. `grounding.py` drops quotes that are not in the paper, and
   asks the AI a second time whether the paper supports the answer.
6. If a check fails, she sees the verified quotes, or the passages, instead.

Test results are in [AI.md](AI.md).

## Screens

`App.tsx` holds the header, footer and page addresses. The opening page `/` has a one-press sign-in
(`SignIn.tsx`: a welcome step, not security) and explains the app below it (no health facts, as it opens before the PIN).
Signing in opens her home page, `/dashboard`, which leads to `/medicines`, `/ask`, `/papers`,
`/results`, `/history`, `/visit`, `/visit/sheet` (a page to print for her doctor), `/today`, `/letter` and `/card`.
On a computer the same places (`src/shared/places.ts`) are also in a menu at the left of every page but Home. On a phone or tablet, a Menu button at the top opens it. The chat helper
opens over any page; it and `/ask` share one conversation, kept in memory only. One stylesheet, `styles.css`, covers phone, tablet
(from 42rem) and desktop (from 1000px; the header changes at 1140px and stays in view while scrolling). Sizes are in rem, set once on `html`;
every page opens with the same `PageHead` banner. The Inter font (an npm package) and all pictures are bundled.
Every picture is a file in `src/assets/`: `icons/` (line icons, one SVG each, listed in `index.ts`), `drawings/` (tea cup, faces, food plate),
`pictures/` (large artwork) and `logo/`. The code imports them, so a missing file stops the build. Only charts of her own numbers are drawn in code.
`Motion.tsx` lists what slides in; hover effects are in `styles.css`.

## Medicine rules

Confirmed events are replayed in date order.

| Event | Effect |
|---|---|
| started, changed | Sets the current dose |
| continued | Adds supporting evidence. A different dose, or a medicine that was stopped, counts as a new instruction |
| stopped | Marks it stopped |
| a pause ("hold for 3 days") | Not read as a fact, because the list has no word for it |
| course | Finishes after its number of days |
| reported (by the patient) | Changes nothing; shown as a disagreement if the dose differs |

A strip is then compared by name and strength. A near spelling asks "did you mean", and never
gives a verdict. So does a full name such as "Amlodipine besylate".

## Her letter, card and check-in

All three are put together by code. Sentences written by hand sit beside the exact words of a paper, and
tests compare every one with its PDF. Check-ins stay "You told us": they never join her test results. The letter draft is kept in the
browser tab only, and signing out clears it. Reminders are calendar files made in the browser. Because
many calendars copy to the internet, their titles name no medicine, dose or illness.

## Tables

`document`, `section`, `medicineevent`, `testresult`, `appointment`, `historyentry`,
`visitquestion`, `checkin` (one row a day). Facts always store their document and exact quote. Deleting an uploaded
document deletes everything taken from it. A strip is a history entry in the medicine category.

## API (`/api/v1`)

| Path | Purpose |
|---|---|
| `POST /medicines/photo` | The name and strength printed on a picture of a strip. Nothing is saved |
| `GET /medicines`, `GET /medicines/strips`, `GET /medicines/papers` | Records, each strip checked, and the medicines each paper lists |
| `POST /ask` | The checked answer. `previous` is her last question, so "it" can be understood |
| `POST /ask/ready` | Loads the AI when the chat opens, so the first answer is quicker |
| `GET POST /history`, `PUT DELETE /history/{id}` | My history |
| `GET /history/differences` | Allergy differences between her history and papers |
| `GET POST /documents`, `GET DELETE /documents/{id}` | Papers and uploads |
| `GET /documents/{id}/pdf` | Original file |
| `POST /documents/{id}/explain`, `/suggest`, `/decide` | Explain, find facts, confirm |
| `GET /visit`, `POST PATCH DELETE /visit/questions` | Next visit and questions |
| `GET /story/letter` | The lines she can put in the letter to her daughter |
| `GET POST /voice` | Is there an Indian English voice on this laptop, and an answer read aloud by it (the Mac's own `say`). The app asks for one or two sentences at a time and has the first ready before she presses |
| `GET /checkins`, `PUT DELETE /checkins/{day}` | The daily check-in and what it noticed. Today and the 6 days before |
| `GET /profile` | Her health card |
| `GET /results` | Results and the doctor's latest assessment |
| `POST /unlock` | PIN, when phone access is on |

Errors are always `{"error": {"code", "message"}}`.
