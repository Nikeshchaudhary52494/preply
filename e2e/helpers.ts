import type { BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

// Google OAuth can't be automated, so tests sign in with a password user (local only) and
// hand the browser the same session cookies @supabase/ssr would set.
export async function signIn(context: BrowserContext, email: string) {
  const password = "e2e-password-123";
  await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "E2E Tester" },
  });
  const jar: { name: string; value: string }[] = [];
  const client = createServerClient(url, anon, {
    cookies: {
      getAll: () => [],
      setAll: (c) => {
        jar.push(...c);
      },
    },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  await context.addCookies(
    jar.map((c) => ({ ...c, domain: "localhost", path: "/" })),
  );
  return data.user.id;
}

export async function deleteUser(email: string) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = data.users.find((u) => u.email === email);
  if (user) await admin.auth.admin.deleteUser(user.id);
}

export const sampleQuestions = {
  exam_name: "SSC CGL",
  topic: "English",
  difficulty: "Hard",
  questions: [
    {
      question_text: "Choose the synonym of 'Candid'.",
      options: { A: "Frank", B: "Secretive", C: "Hostile", D: "Timid" },
      correct_option: "A",
      explanation: "EXPLAIN-1: candid means frank.",
    },
    {
      question_text: "Choose the antonym of 'Verbose'.",
      options: { A: "Wordy", B: "Laconic", C: "Prolix", D: "Garrulous" },
      correct_option: "B",
      explanation: "EXPLAIN-2: laconic means using few words.",
    },
    {
      question_text: "Choose the correctly spelt word.",
      options: {
        A: "Accomodate",
        B: "Acommodate",
        C: "Accommodate",
        D: "Acomodate",
      },
      correct_option: "C",
      explanation: "EXPLAIN-3: double c, double m.",
    },
  ],
};
