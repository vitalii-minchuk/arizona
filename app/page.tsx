import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">Hello 👋</h1>
      <p className="max-w-md text-zinc-600 dark:text-zinc-400">
        Browse thousands of orders in a fast, scrollable table.
      </p>
      <Link
        href="/table"
        className="rounded-full bg-foreground px-5 py-2.5 font-medium text-background transition-opacity hover:opacity-85"
      >
        Go to orders
      </Link>
    </main>
  );
}
