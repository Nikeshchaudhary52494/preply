import { cn } from "@/lib/utils";

// Preply "P" mark: pixel squares + P, 96x104 grid. Drawn in lime; place it on a dark tile
// (lime on white has almost no contrast). Same geometry as src/app/icon.svg.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 96 104"
      className={className}
      fill="currentColor"
      aria-hidden
    >
      <rect x="0" y="2" width="15" height="15" />
      <rect x="0" y="36" width="12" height="12" />
      <rect x="19" y="22" width="20" height="19" />
      <path
        fillRule="evenodd"
        d="M41 0H64a32 32 0 0 1 0 64H41v40H19V43h22V0Z M41 22v20h23a10 10 0 0 0 0-20Z"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-lg font-bold tracking-tight",
        className,
      )}
    >
      <span className="bg-foreground text-lime flex size-8 items-center justify-center rounded-[22%]">
        <LogoMark className="size-5" />
      </span>
      Preply
    </span>
  );
}
