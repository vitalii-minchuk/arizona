import type { Metadata } from "next";
import { Suspense } from "react";
import RecordsTable from "./records-table";

export const metadata: Metadata = {
  title: "Orders",
};

export default function TablePage() {
  // Fills the viewport below the 3.5rem (h-14) site header, so only the table scrolls.
  return (
    <main className="flex h-[calc(100dvh-3.5rem)] flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
      {/* RecordsTable reads the URL (useSearchParams), so it renders on the client. */}
      <Suspense fallback={<p className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</p>}>
        <RecordsTable />
      </Suspense>
    </main>
  );
}
