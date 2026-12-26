import {
  columnSizingFeature,
  createColumnHelper,
  rowSortingFeature,
  tableFeatures,
} from "@tanstack/react-table";
import type { Order, Status } from "@/lib/records-types";

// Module scope, so Table sees the same features and columns on every render.
// No sorted row model: sorting runs on the server (manualSorting in records-table.tsx).
export const features = tableFeatures({ columnSizingFeature, rowSortingFeature });

const helper = createColumnHelper<typeof features, Order>();

const amountFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/**
 * Per-column display options, read by records-table.tsx.
 * - `lines: 2` wraps the text to at most two lines, then "…".
 * - `previewChars` renders only the start of very long text, so laying out rows stays cheap
 *   while scrolling.
 * - `viewAllAfterChars`: instead of a hover tooltip, text longer than this gets a "View all"
 *   button that opens the full text in a modal. For long text such as Notes.
 */
export type CellMeta = {
  align?: "right";
  lines?: 1 | 2;
  previewChars?: number;
  viewAllAfterChars?: number;
};

export function cellMeta(meta: unknown): CellMeta {
  return (meta ?? {}) as CellMeta;
}

const statusStyles: Record<Status, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  paid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  shipped: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  cancelled: "bg-zinc-200 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300",
};

export const columns = helper.columns([
  helper.accessor("id", { header: "ID", size: 110, enableSorting: false }),
  helper.accessor("created_at", {
    header: "Created (UTC)",
    size: 180,
    cell: (info) => dateFormat.format(new Date(info.getValue())),
  }),
  helper.accessor("customer_name", { header: "Customer", size: 200 }),
  helper.accessor("email", { header: "Email", size: 300 }),
  helper.accessor("status", {
    header: "Status",
    size: 120,
    cell: (info) => {
      const status = info.getValue();
      return (
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusStyles[status]}`}>
          {status}
        </span>
      );
    },
  }),
  helper.accessor("country", { header: "Country", size: 90 }),
  helper.accessor("amount", {
    header: "Amount",
    size: 130,
    meta: { align: "right" } satisfies CellMeta,
    cell: (info) => amountFormat.format(info.getValue()),
  }),
  helper.accessor("description", {
    header: "Description",
    size: 300,
    enableSorting: false,
    meta: { lines: 2 } satisfies CellMeta,
  }),
  helper.accessor("notes", {
    header: "Notes",
    size: 360,
    enableSorting: false,
    // ~2 lines of text next to the button.
    // 160 chars fill the two visible lines with room to spare; less text to lay out per row.
    meta: { lines: 2, previewChars: 160, viewAllAfterChars: 90 } satisfies CellMeta,
  }),
]);
