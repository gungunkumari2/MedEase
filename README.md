# MedEase

MedEase helps Maya, a fictional 52-year-old tea shop owner, understand her own medical papers.
It runs fully on one laptop, with the internet off. **It is a demo, not medical advice.**

- **Check a strip:** type the name on a medicine strip and see what her records say about it
- **Chat:** a helper on every page. Press a ready question or write one. It answers from her
  papers with the source, shows her where things are, and can read an answer aloud
- **Papers:** each paper opens as pictures (range bars, before and now, medicine cards, a food plate) drawn from
  its own words. Have it explained in plain words, or add a new PDF
- **Results:** blood sugar, cholesterol and blood pressure over the year
- **My history:** things she adds and edits herself
- **How are you today?** A one-minute daily check-in: how she feels, sweet tea, walking, symptoms, home
  blood pressure. It notices changes and shows what her papers say, and never says what they mean
- **What is this medicine?** On the Ask page she takes or chooses a picture of a strip. The AI copies the printed
  words, she checks them, and code compares them with her papers. The picture is not kept.
  Real photos to try it with are in `test-pictures/`, with their credits
- **A letter to my daughter:** she ticks what to share. It can look up her daughter's question too
- **My health card:** allergies, conditions, vaccines and dates to remember
- **Reminders:** a calendar file for daily medicines or the visit. It names no medicine or illness
- **My visit:** the next date, how to prepare, questions to ask, and one page to print for her doctor

## Set up (once, with internet)

You need Python 3.12, Node.js (built with version 24), [Ollama](https://ollama.com) and about
7 GB of free disk space. On a Mac with Homebrew:

```bash
brew install python@3.12 node ollama
```

```bash
./setup.sh
```

This installs the packages, builds the app and downloads three AI models: `qwen3:4b`, `all-minilm`,
and `gemma3:4b`, which only reads the words on a picture of a strip.

## Run (no internet needed)

```bash
./run.sh
```

Open <http://localhost:8000>. The first question is slower while the AI loads.

`run.sh` starts Ollama with its online features off (`OLLAMA_NO_CLOUD=1`). If Ollama is already
running, quit it first. Otherwise it may ask ollama.com for a list of models when it starts.

To use it on a phone on the same Wi-Fi, choose a PIN when asked:

```bash
./run.sh --phone
```

That connection is not encrypted, so use it only on a Wi-Fi network you trust.

## Try this

1. Sign in as Maya (one button, no password) → My medicines → Check a strip → `Metformin`, `500`. Then try `Amlodipine besylate`, `5`.
2. Ask → "Can I take two old 500 mg metformin tablets?" It refuses to decide, and shows her papers.
3. Press the smiling chat button → "What is my losartan dose now?", then "Why was it started?". The
   helper knows what "it" means. Then try "How do I add a paper?"
4. My visit → "Print a page for my doctor".
5. Home → Letter to my daughter → tick what to share, then press Share.
6. Home → How are you today? → fill in a few days with "Dizzy when I stand up", and see what it notices.
7. Papers → add `samples/11_DEMO_visit_note_2026-12-21.pdf` (made up for this demo). Confirm the
   losartan line, and see her medicine list change. Remove the paper to undo it.

Reading aloud needs a voice installed on the computer or phone. If there is none, the button is hidden.
On a Mac the laptop itself reads with Tara, Isha or Veena (Indian English), if one is installed.
Otherwise the browser reads with the best voice on the device.

## Her data

Everything is in the `data/` folder. Delete that folder to start again. "Today" is the
real date on the laptop. Set `PORTAL_TODAY=2026-12-28` to fix it to one day.

## Checks

```bash
cd backend && .venv/bin/ruff check . && .venv/bin/python -m pytest -q
```

```bash
cd frontend && npm run lint && npm test && npm run build
```

The AI tests need Ollama running: `.venv/bin/python -m evals.run answers` in `backend/`.

## More

[Statement](docs/STATEMENT.md) · [Architecture](docs/ARCHITECTURE.md) ·
[AI and test results](docs/AI.md) · [Decisions](docs/DECISIONS.md) · [Plan](docs/PLAN.md)

Designed & Developed by Gungun Kumari. The font is Inter, under the SIL Open Font License.
