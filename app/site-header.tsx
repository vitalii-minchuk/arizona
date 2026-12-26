"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Home" },
  { href: "/table", label: "Orders" },
] as const;

export default function SiteHeader() {
  const pathname = usePathname();

  return (
    <header
      className="flex h-14 shrink-0 items-center gap-6 border-b border-zinc-200 px-6 dark:border-zinc-800"
    >
      <Link href="/" className="font-semibold tracking-tight">
        Arizona
      </Link>
      <nav aria-label="Main" className="flex gap-1 text-sm">
        {links.map(({ href, label }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 transition-colors ${
                active
                  ? "bg-zinc-100 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-zinc-50"
                  : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      {/* Space for a future sign-in / account control. */}
      <div className="ml-auto" />
    </header>
  );
}
