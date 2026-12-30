# Project plan: MedEase

Status: **approved on 28 December 2026**, and built. Some choices changed after testing: see
[DECISIONS.md](DECISIONS.md). This file is kept as the original plan.
Added later, so section 2 "Out" is no longer exact: a daily check-in, reminders, the letter and a health card.
Due: Sunday 3 January 2027, 11:59 pm Nepal time (11:44 pm India time).

## 1. The idea

Maya has old and new medicine strips at home and does not know which ones her records say are current. Her 10 November visit note says so directly: she "sometimes gets confused about which tablets to take, as she still has old strips at home."

The portal lets her check each strip against her records, ask questions about her documents, and carry anything unanswered to her 9 February appointment.

**How it should feel:** calm, clear and honest. It never scolds, and never guesses.

**Why she comes back:** new strips, new documents, and a question list that grows until her visit.

## 2. Scope

### In

| # | Feature | What it does |
|---|---|---|
| 1 | Strip check | She enters a strip. The app shows what her records say about it, with the source line. |
| 2 | Ask | RAG questions over her documents and her history, with sources. |
| 3 | My history | Add, edit and delete illnesses, allergies, medicines, family history, symptoms and habits. |
| 4 | Documents | View all 10 documents, read a plain-language explanation, upload new PDFs. |
| 5 | My February visit | Question list, date, fasting instruction, what to bring. |
| 6 | Results | HbA1c, LDL and blood pressure over time, using the doctor's own assessment. |

### Out, and why

- Reminders and daily diary: a different idea, and would thin out this one.
- Nepali: a small offline model may be unreliable, and wrong health wording is unsafe.
- Reading scanned or photographed papers (OCR): detected and declined clearly instead.
- Multiple patients and accounts: there is one Maya.

### If time runs short, cut in this order

1. Results charts become a simple table.
2. AI-suggested facts from uploads. Uploaded PDFs would still be searchable in Ask.

## 3. Architecture

```text
Phone or laptop browser
        |
   React app (phone-first)
        |  /api/v1
   FastAPI  -- also serves the built React files, so there is one address
        |
        +-- medicine rules   (plain Python, no AI)
        +-- RAG              (search, prompt, answer checks)
        +-- document intake  (PDF to text to sections to vectors)
        |
        +-- SQLite file      (facts, history, sections, vectors, keyword index)
        +-- Ollama           (chat model + embedding model, on this laptop)
```

| Part | Choice | Reason |
|---|---|---|
| Frontend | React, TypeScript, Vite | Fast to build, works on phone and laptop |
| Backend | FastAPI, Python 3.12 | Built-in validation, light |
| Database | SQLite with SQLModel | One user, one file, no server to install |
| PDF text | pypdf | The 10 PDFs contain real text |
| Keyword search | SQLite FTS5 | Built in |
| Vector search | NumPy over vectors stored in SQLite | Few sections, so no vector database is needed |
| AI runtime | Ollama | Local, simple setup, supports JSON-schema output |
| Tests | pytest, Vitest | Standard |

No LangChain, vector database, Docker or Redis.

### Folders

```text
backend/app/{medicines,history,documents,ask,visit,results,core}/
backend/tests/
backend/evals/        # Maya's test questions and the scoring script
frontend/src/features/{strips,history,documents,ask,visit,results}/
mayas-documents/      # the 10 supplied PDFs, unchanged
docs/
```

### Main tables

| Table | Holds |
|---|---|
| `documents` | Title, type, date, file hash, origin (supplied or added by Maya) |
| `sections` | Text by heading, plus its vector |
| `medicine_events` | Started, changed, stopped, continued, reported; dose; source section; checked or not |
| `results` | Test, value, unit, date, source section |
| `history_entries` | Category, her words, dates |
| `strips` | Name, strength, linked to My history |
| `visit_questions` | Question, where it came from, asked or not |

## 4. The central decision: AI does not decide which medicine is current

Python code works this out from checked facts:

1. The latest instruction from a prescriber wins.
2. A dose "as told by the patient" never overrides a prescriber.
3. "Continue at the doses set on 2026-05-12" points back to that visit.
4. A short course is finished once its days have passed.

| Strip result | Example |
|---|---|
| Matches your current record | Losartan 50 mg |
| Different strength: check with a pharmacist | Metformin 500 mg, atorvastatin 10 mg |
| Your records say stopped | Amlodipine 5 mg |
| Short course, finished | Azithromycin 500 mg |
| Not in your records | Anything else |

The app reports what her records say. It never tells her to start, stop, combine or split tablets.

## 5. RAG

**Prepare:** extract text, split by heading, attach document name and date, embed, store. History entries are embedded again whenever she edits them.

**Answer a question:**

1. Run embedding search and keyword search, then merge the two rankings.
2. For medicine questions, add the checked medicine table. It overrides older passages.
3. The model answers in a fixed JSON shape: answer, source numbers, and whether the records contain the answer.
4. Code checks the answer: sources must exist, and every number must appear in the supplied text.
5. If a check fails, show the source passages instead of the AI's wording.
6. If the records don't answer it, say so and offer to add it to her visit list.

Sources appear on screen first. The answer appears only after its checks pass, so it is not streamed word by word.

Every source is labelled **From your documents**, **You told us**, or **Added by you**.

### Models

Chosen by test, not reputation:

| Role | Candidates |
|---|---|
| Chat | `qwen3:4b`, `gemma3:4b`, `llama3.2:3b`; Qwen3.5 4B if its official listing fits |
| Embedding | `nomic-embed-text` (274 MB), `all-minilm` (46 MB) |

The winner must fit with the rest of the app on an 8 GB laptop. This laptop has 16 GB, so we measure and report actual memory use. If 4B is too heavy, we use a smaller model.

## 6. PDF uploads

1. Check it is a real PDF, within the size limit, and not a duplicate.
2. Extract text. If there is none, say the app cannot read scans yet.
3. Warn if the patient name does not match.
4. Split, embed and store it, so Ask can use it.
5. The AI suggests medicines, results and dates, each beside its original line.
6. Maya confirms or rejects each one. Only confirmed facts reach her records.

Text inside a PDF is treated as information, never as instructions to the AI.

## 7. Safety and privacy

- No request leaves the laptop. Fonts, icons and scripts are bundled.
- The app opens only on the laptop by default. Phone access over local Wi-Fi is switched on deliberately and needs a PIN. That connection is not encrypted, which we state as a limitation.
- Urgent symptoms trigger a fixed message to get medical help, with the warning lines from her own documents. No AI is involved.
- "Today" is the real date on the laptop. One setting, `PORTAL_TODAY`, can fix it to one day.

## 8. Facts the app must get right

| Fact | Source |
|---|---|
| Metformin 1000 mg twice daily with meals, not 500 mg | Visits 12 May and 10 November |
| July's 500 mg was patient-reported and unchecked | Discharge 19 July |
| Losartan 50 mg once daily, morning | Visit 12 May |
| Atorvastatin 20 mg at night, raised from 10 mg | Visit 10 November |
| Amlodipine stopped; ankle swelling was a likely side effect | Visit 12 May |
| Azithromycin was a 3-day course | Discharge 19 July |
| HbA1c 8.1, 7.2, 6.8 %; doctor says well controlled | Both lab reports, visit 10 November |
| LDL 148, 112, 109 mg/dL; still above target | Both lab reports, visit 10 November |
| Penicillin allergy (skin rash) | Visit 10 February |
| Next visit 9 February 2027: fasting test, no food for 8 hours, water allowed | Visit 10 November |
| Pneumonia vaccine not given, to be discussed | Vaccination 15 September, visit 10 November |

**It must say "your records don't say" to:**

- Can I take two old 500 mg metformin tablets?
- Do I take my morning medicines before the fasting test?
- What is my personal HbA1c or LDL target number?

## 9. Testing

- **Unit tests:** every medicine rule and every fact in section 8.
- **AI test set:** about 30 questions, including unanswerable ones, everyday wording ("sugar test") and requests for medical advice. We compare keyword, embedding and combined search.
- **Must pass:** no wrong medicine or dose, and no invented answer to the questions in section 8.
- **Offline test:** the full flow with Wi-Fi off.
- **Memory and speed:** measured and reported.

## 10. Build order

| Step | Target | Work | Done when |
|---|---|---|---|
| 1 | 29 Dec | Install Ollama, test models, extract the 10 PDFs | A model is chosen from measured results |
| 2 | 29-30 Dec | Database, checked facts, medicine rules | All section 8 fact tests pass |
| 3 | 30 Dec | RAG and the 30-question test | The must-pass checks pass |
| 4 | 31 Dec | Strip check, My history, Ask, visit list | The main flow works on a phone screen |
| 5 | 1 Jan | Documents, uploads, results | A sample PDF updates her records after confirmation |
| 6 | 2 Jan | Offline test, accessibility, fixes, README | A fresh setup works from the README alone |
| 7 | 3 Jan | Video, one-page statement, submit | All three items are sent |

## 11. Other documents, written after approval

| File | Purpose |
|---|---|
| `README.md` | Setup and running, written from commands we have actually run |
| `.cursor/rules/medease.mdc` | Coding rules for this repo, adapted from your React and Django standard |
| `docs/ARCHITECTURE.md` | Final structure, tables and API |
| `docs/DECISIONS.md` | Each choice, its alternatives, and what did not work |
| `docs/AI.md` | RAG, prompts, checks and measured test results |
| `docs/STATEMENT.md` | The one-page project statement, including AI-use disclosure |

## 12. Open points

1. **Uploads and the rules:** the brief limits health information to the supplied documents or history she entered. Uploads probably count as her own additions, but it is worth asking Vectrah by email.
2. **Demo PDF:** we need a clearly labelled synthetic 11th document to show uploads.
3. **Repository:** public or private, and on which account.
