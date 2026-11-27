<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Importing a question paper as a mock test

The owner sends exam question papers (usually PDFs, e.g. SSC CGL) to add to a user's account as a
mock test. No AI generation is involved and no credits are charged.

### Rules

- **Skip every question that needs a picture**: figures, diagrams, dice, paper folding, figure
  series, picture options. A small number table can be typed in as text instead.
- **Never trust the paper's answer key.** Solve every question yourself and compare.
- **Remove anything you can't verify.** Check current-affairs and factual answers with a web search.
  If no reliable source confirms the answer, or sources conflict, remove the question.
- **Remove defective questions**: more than one correct option, no correct option, or
  inconsistent data. Fix instead only when a minimal change leaves the intended answer
  unambiguous, such as mislabelled statements, a misspelt name, or a wrong key with clear
  working. When unsure, remove.
- **Write an explanation for every question.** The import requires one.
- **Report every removed or changed question** to the owner with the original wording, the paper's
  answer and the reason, so they can verify it.

### Steps

1. Read the PDF with the Read tool to see the layout, and extract the exact text (run from the repo
   root):

   ```sh
   node -e 'import("unpdf").then(async ({ extractText, getDocumentProxy }) => { const pdf = await getDocumentProxy(new Uint8Array(require("fs").readFileSync(process.argv[1]))); console.log((await extractText(pdf, { mergePages: true })).text) })' paper.pdf
   ```

   The text can lose symbols (×, ÷, powers, fractions); compare it with the page images. If a symbol
   is blank in the page image too, reconstruct it only when exactly one reading gives a listed
   answer, and tell the owner. Otherwise remove the question.

2. Write a JSON file in the scratchpad. `n` is the paper's question number, used for reporting and
   not stored. Put the passage in the text of each passage question, since questions are shown one at
   a time.

   ```json
   {
     "email": "student@example.com",
     "exam_name": "SSC CGL",
     "topic": "Full Mock · 30 Sep 2026 Paper",
     "difficulty": "Moderate",
     "paper_questions": 100,
     "paper_minutes": 60,
     "source_ref": "SSC CGL Exam Day Paper, 30 Sep 2026",
     "questions": [
       {
         "n": 1,
         "question_text": "…",
         "options": { "A": "…", "B": "…", "C": "…", "D": "…" },
         "correct_option": "A",
         "explanation": "…",
         "question_type": "other",
         "topic_tag": "Reasoning"
       }
     ]
   }
   ```

   - `difficulty`: Moderate, Hard, Very Hard or Extremely Hard. The question bank rejects "Mixed".
   - `question_type`: one of `QUESTION_TYPES` in `src/lib/questions/schema.ts`.
   - `topic_tag`: the paper's section, e.g. Reasoning, General Awareness, Quantitative Aptitude, English.

3. Validate: `npm run import:paper -- <file> --check`. It applies the app's import rules, including
   the repeat check, and prints the question count, duration and answer spread. It writes nothing.
4. Create: `npm run import:paper -- <file>`. This writes to the database in `.env` (the hosted
   project). The duration keeps the paper's time per question; for example, 94 questions from a
   100-question, 60-minute paper get 56 min 24 s. Re-running the same file returns the existing test.
5. Tell the owner the test name, question count and duration, and list every removed or changed
   question.

### Topic mocks written by Claude

The owner also asks for subject-wise mocks written by Claude (no PDF). Same rules and script, plus:

- Files and progress live in `~/Downloads/ssc cgl question papers/topic mocks/`. Read `PROGRESS.md`
  there first: it lists every mock done and the words, facts and problems already used, so nothing
  is repeated. Update it after each mock. The script also rejects repeats of any question already
  in the account.
- `topic` is the subject name exactly as listed in `PROGRESS.md` (analytics groups results by topic).
- 25 questions, `difficulty` "Hard", `paper_questions` 100 and `paper_minutes` 60 (15 minutes).
- SSC CGL standard and style. Static facts only (no current affairs), so every answer can be
  verified. Spread the correct letters across A–D (about 5–7 each).

To change a test after creating it, only do so while `test_sessions.status = 'ready'`. When removing
questions, renumber the remaining positions from 1, update `question_count` and `duration_seconds`,
and delete the removed questions from `question_bank`.
