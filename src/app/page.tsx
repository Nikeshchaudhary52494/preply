import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  Check,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const FEATURES = [
  {
    icon: BookOpenCheck,
    title: "Every answer explained",
    body: "See the correct option and why it's right, the moment you submit.",
  },
  {
    icon: BarChart3,
    title: "Progress you can see",
    body: "Accuracy trends, daily averages, streaks and an activity heatmap.",
  },
  {
    icon: RotateCcw,
    title: "Revise your mistakes",
    body: "A weekly set built from the questions you got wrong.",
  },
] as const;

const SAMPLE = ["Frank", "Secretive", "Hostile", "Timid"];

export default function LandingPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-10">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/login" className={buttonVariants()}>
          Sign in
        </Link>
      </header>

      <section className="mt-8 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <div className="bg-lime flex flex-col justify-between gap-8 rounded-[2rem] p-6 sm:p-10">
          <Link
            href="/login"
            className="border-lime-strong group flex max-w-md items-center justify-between gap-3 rounded-full border-2 py-1.5 pr-1.5 pl-5 text-sm sm:text-base"
          >
            <span>
              Timed mocks for SSC CGL{" "}
              <span className="text-foreground/70">and more.</span>
            </span>
            <span className="bg-background flex size-9 items-center justify-center rounded-full transition-transform group-hover:translate-x-0.5">
              <ArrowRight className="size-4" aria-hidden />
            </span>
          </Link>
          <div className="space-y-5">
            <h1 className="text-4xl leading-[1.05] font-bold tracking-tight sm:text-6xl">
              Practise smarter.
              <br />
              Walk in confident.
            </h1>
            <p className="max-w-xl text-base sm:text-lg">
              Generate exam-style MCQs at the difficulty you need, take them
              against the clock, and learn from every explanation.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/login" className={buttonVariants({ size: "lg" })}>
              Sign in with Google
            </Link>
          </div>
        </div>

        {/* Product preview: a question card as it appears during a test. */}
        <div
          className="bg-muted flex items-center justify-center rounded-[2rem] p-6"
          aria-hidden
        >
          <div className="bg-background w-full max-w-sm space-y-4 rounded-3xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Question 4 of 25</span>
              <span className="rounded-full border px-2.5 py-1 font-mono tabular-nums">
                12:48
              </span>
            </div>
            <p className="font-semibold">
              Choose the word most similar in meaning to &lsquo;Candid&rsquo;.
            </p>
            <ul className="space-y-2 text-sm">
              {SAMPLE.map((opt, i) => (
                <li
                  key={opt}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border p-3",
                    i === 0 && "border-foreground bg-lime",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full border text-xs font-medium",
                      i === 0 &&
                        "border-foreground bg-foreground text-background",
                    )}
                  >
                    {"ABCD"[i]}
                  </span>
                  {opt}
                </li>
              ))}
            </ul>
            <div className="text-brand-ink flex items-center gap-1.5 text-xs font-medium">
              <Check className="size-3.5" /> Saved
            </div>
          </div>
        </div>
      </section>

      <section className="mt-4 grid gap-4 sm:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, body }) => (
          <div key={title} className="bg-muted space-y-2 rounded-[1.75rem] p-6">
            <span className="bg-background flex size-10 items-center justify-center rounded-full">
              <Icon className="text-brand-ink size-5" aria-hidden />
            </span>
            <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            <p className="text-muted-foreground text-sm">{body}</p>
          </div>
        ))}
      </section>

      <footer className="text-muted-foreground mt-10 flex gap-4 text-sm">
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/support">Support</Link>
      </footer>
    </main>
  );
}
