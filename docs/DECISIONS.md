# Decisions

| Decision | Instead of | Why |
|---|---|---|
| Focus on old medicine strips | A general health chat | Her November note says she gets confused by old strips at home |
| Web app that works on phone and laptop | Mobile app | One setup for reviewers, and the AI is on the laptop anyway |
| Code decides medicine status | AI reading the papers | A wrong dose is the worst mistake this app could make |
| Doses, results and visit answers written by code | AI wording | Qwen agreed that 500 mg was right, and invented a target |
| Embeddings only | Keywords and embeddings together | It scored slightly better in our test |
| Vectors in SQLite, compared with NumPy | A vector database | There are under 100 sections |
| `gemma3:4b` only to copy the words on a strip | Naming a tablet by its colour and shape | Many tablets look alike. Printed words can be checked by Maya and compared by code |
| `qwen3:4b` | `llama3.2:3b`, `gemma3:4b` | Best answers once the checks were in place |
| Show the paper's words when a check fails | Hide the answer | Safe, and still useful |
| Code reads values from uploads | AI reads them | The AI wrote 108/68 as "108/6:68" |
| Upload facts wait for Maya's yes | Save them straight away | Reading can go wrong |
| Code writes every medicine and test sentence in “Explain this”, with the paper's date | The AI's own sentence | It wrote “You'll take azithromycin” about a course that ended in July |
| Code draws each paper as pictures | AI that sums a paper up | No number can be invented. A line the code is not sure about stays as words, and a test checks that no word goes missing |
| No scanned papers | Built-in text recognition | Misread doses are dangerous; it says so clearly instead |
| English only | Nepali | We could not check that a small offline model words health advice safely in Nepali |
| Ready questions and reading aloud | Speaking to the app | Many browsers send speech to an online service. Only voices on the device are used |
| "How do I…" answered in code | Asking the AI | Instant, and it cannot invent a button that is not there |
| Letter lines written by code, ticked by her | An AI-written letter | A wrong fact sent to family is hard to take back. AI is used only for her daughter's extra questions, with the usual checks |
| Hospital stay and medicines start unticked | Everything in the letter | It is her news to tell |
| Check-in counts, and quotes her papers | AI that spots problems | A small model must not judge symptoms. Urgent signs give a fixed message at once |
| Reminders as a calendar file | Phone notifications | It works offline and rings when MedEase is closed. She sets the times, because her papers give none |
| "I can't find the answer in your papers" | "Your records don't say" | The small model sometimes misses what is there, so it must not sound certain |
| Home has 3 facts and one grid of buttons, each place once | Charts, lists and cards for every feature | It had about 15 boxes, and was hard to read. The details are now on their own pages |
| The main places always in view, the rest behind one button that says "Menu", and "Go back" opens the page she came from | A menu button alone on phones, and a second menu on the opening page | A friend tried it and could not find the way from one page to another |
| Answers appear word by word only after every check has passed | Showing the AI's words as it writes them | It feels as quick and friendly, but she never sees an unchecked word |
| One-press sign-in, no password | A real login | One fictional patient, nothing leaves the laptop, and a password is one more thing to forget. It is a welcome step, not protection. Phone access has a PIN that the server checks |

## What did not work

- **Trusting the AI to follow rules.** It called the lab's normal range "your target". Better prompts
  helped a little. Moving those answers into code fixed it.
- **Asking the AI for exact values.** Forced into a fixed format, it garbled names ("atorv:statin").
- **Our first scoring program.** It passed wrong answers and failed right ones, so we read answers
  ourselves.
- **Combined search.** Planned, then dropped after testing.
- **Changing the embedding model** broke Ask on existing data. Browser testing found it.
- **A blank page after upload**, caused by a browser difference. All tests had passed. There is now a
  test that moves through every page.

## Design

The look follows the style of the [Medefy template](https://medefy.framer.website/), as requested by
the project owner: colours, font sizes, rounded cards and page structure. The opening page has the sign-in and explains the app. Her home page comes next. The code, text and artwork
here are our own, and none of its files are used.

Movement follows it too: parts slide in each time they come into view, cards fan out, a paragraph darkens as she scrolls, and
button labels roll up. Two choices differ. Working pages move much less, so she does not wait, and cards
that can be pressed lift a little (Medefy's cards do nothing). If a device is set to reduce motion, all of
it is off.
