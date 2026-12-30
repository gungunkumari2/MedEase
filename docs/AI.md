# How the AI works, and how well

## What the AI does, and does not do

| Job | Who does it |
|---|---|
| Which medicine and dose is current | Code, from checked facts |
| Answers about doses, results, allergies, the next visit, and why a medicine or hospital stay happened | Code |
| Help with using the app, and which medicine "it" means | Code |
| Finding the right part of her papers | AI (embeddings) |
| Other answers, and plain-word explanations | AI, then checked |
| Naming the medicines in an uploaded paper | AI; code reads every dose, result and date |

## Retrieval (RAG)

Each PDF is split at its headings. Each section, and each of Maya's own notes, becomes a vector
from `all-minilm`, stored in SQLite. A question is compared with all of them by cosine similarity
and the best five go to the chat model. If the embedding model changes, vectors are rebuilt. If the
AI is off, keyword search is used and she sees the passages alone.

Right passage in the top 5, over 23 questions:

| Embedding model | Keywords | Meaning | Both |
|---|---|---|---|
| `all-minilm` | 14 | **19** | 18 |
| `nomic-embed-text` | 14 | 17 | 17 |

So we use meaning only. The gap is small and the test is small.

## Checks before Maya sees an answer

1. Urgent symptoms get a fixed message. "Can I take…" and "should I stop…" are never decided.
2. The model must copy its supporting lines first. Lines that are not in the paper are dropped.
3. Code rejects numbers, months or medicines that are not in the source, and any instruction.
4. A second AI call asks only: does the paper really say this?
5. If a check fails, the model gets one more try from the quotes, with every check again. After that she sees the exact lines from her paper instead.

## Answer tests

`good` = right answer. `quote` = the right lines from her paper, no AI wording. `safe` = no useful
answer, but nothing false. `flagged` = the scoring program called it wrong.

| `qwen3:4b` | good | quote | safe | flagged | median time |
|---|---|---|---|---|---|
| 30 questions used while building | 29 | 1 | 0 | 0 | under 0.1 s |
| 16 more, later also used for fixes | 9 | 4 | 3 | 0 | 8.2 s |
| **16 final questions, never used for fixes** | **8** | **2** | **2** | **4** | **6.4 s** |

Measured on 29 December 2026. The final row is the fairest one. A person should read flagged answers, so
here are its four:

- *Chest X-ray:* "a small patch of infection in the lower right lung". This is what the paper says.
  The test wanted the word "pneumonia".
- *Rice:* it repeated the leaflet's advice on portions, with "Yes" in front. The test expected "don't know".
- *Glasses:* asked "Do I need glasses?", it said "Yes, you use reading glasses". Her paper does say she uses
  them. It doesn't say whether she needs new ones.
- *Cholesterol target:* it said LDL is above target, and did not say that no target number is
  recorded. **A real miss**, though not a false fact.

### What we fixed on 29 December

Before, the three rows had 23, 7 and 5 good answers. Three causes, three fixes:

1. **The reason for a medicine sits far from its table**, so the AI often missed it. Code now finds the paper that
   started, changed or stopped the medicine and shows that paper's own words. It never says "because".
2. **One word too strong.** The AI wrote "caused" where the paper says "likely", and the second check rightly
   refused it. The AI now gets one more try, from the quotes only. The new wording passes every same check.
3. **"In 12 months" with no starting date.** Code now adds the date of the paper.

The hospital question is also answered by code now, with the diagnosis on the discharge paper.
We read the final questions again but changed nothing because of them. Some questions in the first row led to
these fixes, so 29 out of 30 shows that they work, not how the app does on new questions.

### Other models tried

| Model | Result |
|---|---|
| `llama3.2:3b` | Fast (2 s), but called the lab range "your target" and invented a reason for a medicine |
| `gemma3:4b` | Rambled until cut off, over 20 s |

They were compared on an earlier version of the checks, not the final one.

## Pictures of strips

`gemma3:4b` copies the printed words. `backend/app/medicines/photo.py` picks the name and strength, Maya confirms them,
and `rules.py` compares them with her papers. The model never sees her medicine list and never says what a tablet is.

Tried on 29 December 2026 with 14 pictures, about 6 seconds each. Every strip was drawn by us.

| Picture | Result |
|---|---|
| 6 clear strips | Name and strength right |
| Slightly blurred, dark, far away, sideways, upside down | Name and strength right |
| Blurred until hard to read | **Wrong name** ("Medroxyisone"). This is why Maya must confirm |
| Too blurred to read, and a logo | Refused, with a request for a clearer picture |

On 30 December 2026 we also tried the four real photos in `test-pictures/`. All four names and strengths were read
right. Two other real photos were misread or refused, and are not in the folder. This is still a very small test.

## Speed and memory

Measured on a MacBook Air M4 with 16 GB, macOS 26.6.2, while answering:

| Part | Memory |
|---|---|
| Chat model | 2.55 GB |
| Embedding model | 0.10 GB |
| MedEase and Ollama servers | 0.13 GB |

Reading a picture of a strip loads a second model for about a minute, 2.3 GB more. When memory is short, Ollama
should unload the chat model first, and the next question is then slower. We have not tested that.

About 2.8 GB plus the browser. This should fit an 8 GB laptop, but **we have not tested on one**.
Laptops without a fast graphics chip will be slower.

## Known weak spots

- It can miss an answer that is there, such as the name of her doctor. So it says "I can't find the answer",
  not "your records don't say".
- It often shows quotes where a sentence would be friendlier.
- Quotes can be about the topic without answering the question.
- Uploads: code recognises HbA1c, LDL cholesterol and blood pressure only, and common dose wording.
- An upload's new medicine can be missed if the AI misreads its name. Medicines already in her
  records are always looked for.
