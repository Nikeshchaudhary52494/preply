export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy</h1>
      <p>Placeholder policy for the MVP. Replace before public launch.</p>
      <h2>What we store</h2>
      <p>
        Your Google name, email and avatar; your time zone; tests, answers and
        scores; questions you import or generate; files you upload (in private
        storage) and text extracted from them; your credit ledger.
      </p>
      <h2>AI providers</h2>
      <p>
        When you generate questions, your exam, topic, instructions, extracted
        reference text and short excerpts of your own previous questions are
        sent to the configured AI provider. Other users&apos; data is never
        sent.
      </p>
      <h2>Account deletion</h2>
      <p>
        Deleting your account (Settings → Delete account) permanently deletes
        your profile, tests, answers, questions, uploaded files and credit
        history. Nothing is retained or anonymized.
      </p>
    </>
  );
}
