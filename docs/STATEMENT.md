# MedEase: project statement

**Gungun Kumari** · Software Engineering Intern take-home, Vectrah

**The idea.** Maya's November visit note says she "sometimes gets confused about which tablets to
take, as she still has old strips at home." MedEase starts there. She types the name on a strip and
sees what her papers say: current, a different strength, stopped, or finished. She can also ask
questions, have a paper explained, add new papers, keep her own history, and collect questions for her
9 February visit. Another idea grew from her papers: **a letter to my daughter** turns checked facts
into an update, and she ticks what to share. A one-minute check-in gives her a reason to come back.
Every fact shows its source.

**Key decisions**

- **Code, not AI, decides which medicine is current.** July's discharge summary lists metformin 500 mg,
  but only "as told by the patient". Her doctor set 1000 mg. A small AI model got this wrong, so tested
  rules handle it.
- **The AI finds, explains and is checked.** It searches her papers by meaning (RAG with embeddings)
  and must quote the paper. Code and a second AI check review the answer. If they fail, she sees the
  paper's own words.
- **It says when it can't find an answer**, and offers to save the question for her doctor. It never tells
  her to take or stop a medicine.
- **Uploaded papers change nothing until she confirms** each fact beside its original line.
- **Everything is local:** React, FastAPI, SQLite and Ollama, with fonts and pictures bundled.

**What did not work.** Prompts alone did not stop the AI from inventing a target or agreeing with a
wrong dose. It also garbled exact numbers from uploads, so code reads those now. Combined keyword and
meaning search scored slightly worse than meaning alone. Two serious bugs passed every automatic test
and were found only by using the app in a browser.

**Results.** On 16 final questions not used for fixes, 8 answers were good, 2 showed the right lines
from her papers, and 2 were safe but unhelpful. The scoring program marked 4 wrong. On reading them,
two matched her papers, and two used true facts but missed the question. A typical answer takes 7 seconds.

**Known limitations.** Small test sets. No scanned papers, and English only. It often quotes when a
simple sentence would be kinder. From uploads it reads only common dose wording and three kinds of
test. Sign-in is one press with no password, so it is not protection. Phone
access uses a PIN, but the Wi-Fi connection is not encrypted. No real patient or doctor has tried it.
Saved data is not encrypted by the app.

**System used.** MacBook Air M4, 16 GB, macOS 26.6.2. The AI and app use about 2.8 GB of memory, so an
8 GB laptop should manage, but I have not tested one. Models: `qwen3:4b`, `all-minilm`, and
`gemma3:4b` for pictures of strips, which needs 2.3 GB more while it reads one.

**AI tools used.** I used Claude Code (Anthropic) to plan, write and test most of the code and
documents, and Cursor to set up the AI coding rules and tidy the Git history, working from my choices
on the idea, technology, features and design. The visual style follows the Medefy website template; the
code, text and artwork are original to this project. Building used the internet; running MedEase does not.
