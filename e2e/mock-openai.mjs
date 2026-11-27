// Minimal OpenAI-compatible mock for E2E: returns N unique valid MCQs for the requested count.
// A prompt containing FAIL_PROVIDER gets HTTP 500 (simulated outage).
import { createServer } from "node:http";

let serial = 0;
createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.method !== "POST" || !req.url?.endsWith("/chat/completions")) {
      res.writeHead(404).end();
      return;
    }
    const { messages } = JSON.parse(body);
    const prompt = messages.at(-1).content;
    const text = typeof prompt === "string" ? prompt : prompt[0].text;
    if (text.includes("FAIL_PROVIDER")) {
      res.writeHead(500).end();
      return;
    }
    const reply = (content) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 1, completion_tokens: 1 },
        }),
      );
    };
    // Answer-key check: solve every question; the mock's right answer is always A.
    if (messages[0].content.startsWith("You are a meticulous")) {
      const qs = [...text.matchAll(/^Q(\d+)\. /gm)];
      reply(
        JSON.stringify({
          answers: qs.map((m) => ({ q: Number(m[1]), answer: "A" })),
        }),
      );
      return;
    }
    const n = Number(text.match(/Generate exactly (\d+) original/)?.[1] ?? 5);
    const questions = Array.from({ length: n }, () => {
      const i = ++serial;
      return {
        question_text: `Mock question ${i}: which option is correct?`,
        question_type: "factual",
        options: {
          A: `Right ${i}`,
          B: `Wrong ${i}a`,
          C: `Wrong ${i}b`,
          D: `Wrong ${i}c`,
        },
        correct_option: "A",
        explanation: `MOCK-EXPLANATION ${i}`,
        topic_tag: "mock",
        source_type: "generated",
      };
    });
    reply(
      JSON.stringify({
        exam_name: "SSC CGL",
        topic: "Mock",
        difficulty: "Hard",
        questions,
      }),
    );
  });
}).listen(3199);
