import Link from "next/link";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-12">
      <Link href="/" className="text-muted-foreground text-sm hover:underline">
        ← MCQ Practice
      </Link>
      <article className="mt-6 space-y-4 text-sm leading-6 [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:mt-6 [&_h2]:font-medium">
        {children}
      </article>
    </div>
  );
}
