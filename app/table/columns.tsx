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
    meta: { align: "right" },
    cell: (info) => amountFormat.format(info.getValue()),
  }),
]);
