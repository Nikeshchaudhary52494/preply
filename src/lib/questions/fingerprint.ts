import "server-only";
import { createHash } from "node:crypto";
import { type Question, questionKey } from "./schema";

// SHA-256 of the normalized question identity; unique per owner in question_bank.
export function fingerprint(
  q: Pick<Question, "question_text" | "options">,
): string {
  return createHash("sha256").update(questionKey(q)).digest("hex");
}

export function withFingerprints(questions: Question[]) {
  return questions.map((q) => ({
    ...q,
    normalized_fingerprint: fingerprint(q),
  }));
}
