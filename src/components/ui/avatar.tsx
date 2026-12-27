import { cn } from "@/lib/utils";

const AVATAR_GRADIENTS = [
  "from-blue-600 to-indigo-600",
  "from-teal-600 to-emerald-600",
  "from-sky-600 to-blue-600",
  "from-violet-600 to-purple-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-cyan-600 to-teal-600",
];

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function UserAvatar({
  name,
  src,
  size = "md",
  className,
}: {
  name: string;
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizeClass =
    size === "xs"
      ? "h-7 w-7 text-[10px]"
      : size === "sm"
        ? "h-8 w-8 text-[11px]"
        : size === "md"
          ? "h-10 w-10 text-xs"
          : size === "lg"
            ? "h-14 w-14 text-base"
            : "h-20 w-20 text-xl";

  const gradient = AVATAR_GRADIENTS[hashString(name || "user") % AVATAR_GRADIENTS.length];
  const validSrc =
    src && (src.startsWith("data:image/") || src.startsWith("https://") || src.startsWith("/"))
      ? src
      : null;

  if (validSrc) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={validSrc}
        alt={name || "User avatar"}
        loading="lazy"
        decoding="async"
        className={cn(
          "shrink-0 rounded-full border border-border/70 object-cover shadow-sm",
          sizeClass,
          className,
        )}
      />
    );
  }

  return (
    <span
      aria-label={name || "User avatar"}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-semibold tracking-tight text-white shadow-sm",
        gradient,
        sizeClass,
        className,
      )}
    >
      {getInitials(name)}
    </span>
  );
}
