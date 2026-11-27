import { describe, expect, test } from "vitest";
import { fingerprint } from "./fingerprint";
import { extractJson, parseQuestionSet, validateQuestion } from "./schema";

const valid = {
  question_text: "Choose the word most similar in meaning to 'Candid'.",
  options: { A: "Frank", B: "Secretive", C: "Hostile", D: "Timid" },
  correct_option: "A",
  explanation: "Candid means truthful and straightforward.",
  question_type: "vocabulary",
};
const errorsFor = (raw: unknown) =>
  validateQuestion(raw, 0, "user_imported").errors;

describe("question validation", () => {
  test("exactly four options accepted", () => {
    const r = validateQuestion(valid, 0, "user_imported");
    expect(r.errors).toEqual([]);
    expect(r.question?.options).toEqual(valid.options);
  });

  test("4-item option array is normalized to A-D", () => {
    const r = validateQuestion(
      { ...valid, options: ["Frank", "Secretive", "Hostile", "Timid"] },
      0,
      "user_imported",
    );
    expect(r.question?.options.D).toBe("Timid");
  });

  test("three or five options rejected", () => {
    expect(
      errorsFor({ ...valid, options: { A: "a", B: "b", C: "c" } })[0],
    ).toMatchObject({
      field: "options",
      message: "Exactly 4 options are required (found 3)",
    });
    expect(
      errorsFor({ ...valid, options: ["a", "b", "c", "d", "e"] })[0].message,
    ).toContain("found 5");
  });

  test("empty option rejected with the exact field", () => {
    expect(
      errorsFor({ ...valid, options: { ...valid.options, C: "  " } }),
    ).toEqual([
      { index: 0, field: "options.C", message: "Option C must not be empty" },
    ]);
  });

  test("duplicate options rejected, including case/whitespace variations", () => {
    const errs = errorsFor({
      ...valid,
      options: { A: "Idiosyncrasy", B: "x", C: "y", D: "  idiosyncrasy " },
    });
    expect(errs).toEqual([
      {
        index: 0,
        field: "options.D",
        message: 'Option D duplicates option A ("idiosyncrasy")',
      },
    ]);
  });

  test("signs still distinguish options", () => {
    expect(
      errorsFor({ ...valid, options: { A: "-5", B: "5", C: "10", D: "-10" } }),
    ).toEqual([]);
  });

  test("missing correct answer rejected", () => {
    expect(errorsFor({ ...valid, correct_option: undefined })[0].field).toBe(
      "correct_option",
    );
  });

  test("invalid correct-option label rejected", () => {
    expect(errorsFor({ ...valid, correct_option: "E" })[0].field).toBe(
      "correct_option",
    );
  });

  test("two correct answers are not accepted by the schema", () => {
    for (const bad of [["A", "C"], "A,C", "A and C"]) {
      expect(errorsFor({ ...valid, correct_option: bad })[0].field).toBe(
        "correct_option",
      );
    }
  });

  test("lenient label formats are normalized", () => {
    expect(
      validateQuestion({ ...valid, correct_option: "(b)" }, 0, "user_imported")
        .question?.correct_option,
    ).toBe("B");
  });

  test("missing explanation rejected", () => {
    expect(errorsFor({ ...valid, explanation: "" })[0]).toMatchObject({
      field: "explanation",
    });
    expect(errorsFor({ ...valid, explanation: undefined })[0].field).toBe(
      "explanation",
    );
  });

  test("unknown question type falls back to 'other'", () => {
    expect(
      validateQuestion({ ...valid, question_type: "weird" }, 0, "user_imported")
        .question?.question_type,
    ).toBe("other");
  });
});

describe("question sets", () => {
  test("duplicate question fingerprint rejected within a set", () => {
    const reworded = {
      ...valid,
      question_text: "  CHOOSE the word most similar in meaning to “Candid” ",
    };
    const shuffled = {
      ...reworded,
      options: { A: "Timid", B: "Hostile", C: "Secretive", D: "Frank" },
      correct_option: "D",
    };
    const r = parseQuestionSet(
      { questions: [valid, shuffled] },
      "user_imported",
    );
    expect(r.questions).toHaveLength(1);
    expect(r.errors).toEqual([
      { index: 1, field: "question_text", message: "Duplicate of question 1" },
    ]);
    expect(fingerprint(valid)).toBe(fingerprint(shuffled));
  });

  test("same stem with different options is not a duplicate", () => {
    const a = { ...valid, question_text: "Choose the correctly spelt word." };
    const b = {
      ...a,
      options: {
        A: "Necessary",
        B: "Neccessary",
        C: "Necesary",
        D: "Neccesary",
      },
    };
    expect(parseQuestionSet([a, b], "user_imported").errors).toEqual([]);
  });

  test("errors identify the exact question and field", () => {
    const r = parseQuestionSet(
      {
        questions: [
          valid,
          { ...valid, question_text: "Q2", correct_option: "Z" },
        ],
      },
      "user_imported",
    );
    expect(r.errors).toEqual([
      {
        index: 1,
        field: "correct_option",
        message: "Must be exactly one of A, B, C or D",
      },
    ]);
  });

  test("valid provider JSON with fences and prose is parsed", () => {
    const text =
      'Here you go:\n```json\n{"exam_name":"SSC CGL","topic":"English","difficulty":"very hard","questions":[' +
      JSON.stringify(valid) +
      "]}\n```";
    const r = parseQuestionSet(text, "from_model");
    expect(r.meta).toEqual({
      exam_name: "SSC CGL",
      topic: "English",
      difficulty: "Very Hard",
    });
    expect(r.questions[0].source_type).toBe("generated");
  });

  test("invalid JSON is rejected", () => {
    expect(
      parseQuestionSet("{ questions: [", "from_model").errors[0].field,
    ).toBe("json");
    expect(() => extractJson("no json here")).toThrow();
  });

  test("model-declared source type is kept only for reference-based", () => {
    const r = parseQuestionSet(
      [{ ...valid, source_type: "reference_based" }],
      "from_model",
    );
    expect(r.questions[0].source_type).toBe("reference_based");
    const imported = parseQuestionSet(
      [{ ...valid, source_type: "generated" }],
      "user_imported",
    );
    expect(imported.questions[0].source_type).toBe("user_imported");
  });
});
