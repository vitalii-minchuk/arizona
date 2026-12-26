"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import {
  FlexRender,
  functionalUpdate,
  useTable,
  type Header,
  type Row,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useSearchParams } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchRecords } from "@/lib/records-api";
import { DEFAULT_SORT, type Order, type SortField } from "@/lib/records-types";
import { hasActiveFilters, parseTableState, updateTableState } from "@/lib/table-url-state";
import CellTooltip, { CELL_TEXT_ATTR } from "./cell-tooltip";
import { cellMeta, columns, features } from "./columns";
import TextDialog, { type TextDialogContent } from "./text-dialog";
import Filters from "./filters";

/** Fixed row height: fits two lines of text (Description, Notes). Fixed keeps scrolling stable. */
const ROW_HEIGHT = 56;
const HEADER_HEIGHT = 40;
/**
 * Rows rendered above and below the viewport (~1,100px each way at 56px rows), so a fast
 * fling on a phone stays inside already-rendered rows for longer.
 */
const OVERSCAN = 20;
/**
 * Start loading the next page when the last rendered row is this close to the end: half a
 * page (row ~50 of each 100), so the next page usually arrives before the user gets there.
 */
const PREFETCH_ROWS = 50;
const SKELETON_ROWS = 15;

const emptyRows: Order[] = [];

type TableRow = Row<typeof features, Order>;
type TableHeader = Header<typeof features, Order, unknown>;

export default function RecordsTable() {
  // The URL is the source of truth for sort and filters.
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const { sort: urlSort, filters } = useMemo(
    () => parseTableState(new URLSearchParams(search)),
    [search],
  );
  const sort = urlSort ?? DEFAULT_SORT;

  // Table holds the sort state as a controlled slice; sorting itself runs on the server.
  const sorting = useMemo<SortingState>(
    () => (urlSort ? [{ id: urlSort.field, desc: urlSort.order === "desc" }] : []),
    [urlSort],
  );
  const onSortingChange = useCallback(
    (updater: Updater<SortingState>) => {
      const [next] = functionalUpdate(updater, sorting);
      updateTableState(({ filters }) => ({
        filters,
        sort: next ? { field: next.id as SortField, order: next.desc ? "desc" : "asc" } : null,
      }));
    },
    [sorting],
  );

  const queryKey = ["records", sort, filters] as const;
  const query = useInfiniteQuery({
    queryKey,
    // No abort `signal` on purpose: with it, React Strict Mode's dev-only double mount aborts
    // the first request (a red "canceled" entry on every load). Without it, the in-flight
    // request is reused. A stale request after a sort/filter change just finishes into the
    // cache under its old key: ~100 KB compressed per page since `notes` was added, and
    // useful if the user switches back.
    queryFn: ({ pageParam }) => fetchRecords({ sort, filters, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.next_cursor,
  });
  const { data, isPending, isError, error, hasNextPage, isFetchingNextPage, fetchNextPage } = query;

  // Merge pages only when the data changes.
  const orders = useMemo(() => data?.pages.flatMap((page) => page.items) ?? emptyRows, [data]);
  const total = data?.pages[0]?.total;

  const table = useTable({
    features,
    columns,
    data: orders,
    getRowId: (order) => order.id,
    state: { sorting },
    onSortingChange,
    manualSorting: true,
    enableMultiSort: false,
    // Click cycles: ascending → descending → back to the default order.
    sortDescFirst: false,
    enableSortingRemoval: true,
  });
  const rows = table.getRowModel().rows;

  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    // One extra "loading" row at the end while more pages exist.
    count: hasNextPage ? rows.length + 1 : rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: OVERSCAN,
    getItemKey: (index) => rows[index]?.id ?? "loading",
  });
  const virtualItems = virtualizer.getVirtualItems();
  const lastIndex = virtualItems.at(-1)?.index ?? -1;

  // A new sort or filter starts a new list: jump back to the top.
  const queryHash = JSON.stringify(queryKey);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [queryHash]);

  useEffect(() => {
    if (lastIndex >= rows.length - PREFETCH_ROWS && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [lastIndex, rows.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const totalWidth = table.getTotalSize();

  // "View all" buttons are handled here by event delegation, so rows need no callbacks and
  // stay memoized. The button carries the order id and the column to show.
  const [dialog, setDialog] = useState<TextDialogContent | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    // A native listener: keyboard users reach the real <button>s (Enter/Space fire `click`,
    // which bubbles here), so the container itself needs no keyboard handler.
    const onClick = (e: Event) => {
      const button = (e.target as Element).closest<HTMLElement>("[data-view-all]");
      if (!button) return;
      const order = orders.find((o) => o.id === button.dataset.viewAll);
      const column = table.getColumn(button.dataset.column ?? "");
      if (!order || !column) return;
      const header = column.columnDef.header;
      setDialog({
        title: typeof header === "string" ? header : column.id,
        subtitle: `${order.id} · ${order.customer_name}`,
        text: String(order[column.id as keyof Order]),
      });
    };
    container.addEventListener("click", onClick);
    return () => container.removeEventListener("click", onClick);
  }, [orders, table]);

  return (
    <div className="flex flex-col gap-3 md:min-h-0 md:flex-1">
      <Filters filters={filters} />

      <p className="text-sm text-zinc-600 dark:text-zinc-400" aria-live="polite">
        {total === undefined
          ? "Loading…"
          : `Showing ${orders.length.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}${
              hasActiveFilters(filters) ? " matching orders" : ""
            }`}
      </p>

      {/* The scroll container. `contain: strict` keeps scrolling layout cheap. */}
      <div
        ref={scrollRef}
        className="themed-scrollbar h-[75dvh] overflow-auto rounded-lg md:h-auto md:min-h-0 md:flex-1 border border-zinc-200 dark:border-zinc-800"
        style={{ contain: "strict" }}
      >
        {/* Real table elements, laid out with grid/flex so rows can be absolutely positioned. */}
        <table
          aria-rowcount={total === undefined ? undefined : total + 1}
          className="grid text-sm"
          style={{ width: totalWidth, minWidth: "100%" }}
        >
          {/* Header: sticky, outside the virtual rows. */}
          <thead className="sticky top-0 z-10 grid bg-zinc-50 dark:bg-zinc-900">
            {table.getHeaderGroups().map((group) => (
              <tr
                key={group.id}
                aria-rowindex={1}
                className="flex border-b border-zinc-200 text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
                style={{ height: HEADER_HEIGHT }}
              >
                {group.headers.map((header) => (
                  <HeaderCell key={header.id} header={header} isDefaultSort={!urlSort} />
                ))}
              </tr>
            ))}
          </thead>

          {isPending ? (
            <SkeletonRows />
          ) : isError ? (
            <MessageRow>
              <span className="text-red-700 dark:text-red-400">
                Couldn&apos;t load orders: {error.message}
              </span>{" "}
              <button type="button" className="underline" onClick={() => void query.refetch()}>
                Try again
              </button>
            </MessageRow>
          ) : rows.length === 0 ? (
            <MessageRow>No orders found.</MessageRow>
          ) : (
            // `row-lines`: row dividers painted as a background, so any area not rendered yet
            // during a very fast scroll looks like empty rows instead of a blank gap.
            <tbody
              className="row-lines relative grid"
              style={
                {
                  height: virtualizer.getTotalSize(),
                  "--row-height": `${ROW_HEIGHT}px`,
                } as React.CSSProperties
              }
            >
              {virtualItems.map((item) => {
                const row = rows[item.index];
                return row ? (
                  <OrderRow key={item.key} row={row} index={item.index} start={item.start} />
                ) : (
                  <LoadingRow key={item.key} start={item.start} />
                );
              })}
            </tbody>
          )}
        </table>
      </div>
      <CellTooltip containerRef={scrollRef} />
      <TextDialog content={dialog} onClose={closeDialog} />
    </div>
  );
}

function HeaderCell({ header, isDefaultSort }: { header: TableHeader; isDefaultSort: boolean }) {
  const column = header.column;
  const align = alignClass(column.columnDef.meta);
  // With no sort chosen, the API's default (created_at, newest first) applies.
  const sorted =
    column.getIsSorted() || (isDefaultSort && column.id === DEFAULT_SORT.field ? "desc" : false);
  const ariaSort = sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined;

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={`flex items-center px-3 ${align}`}
      style={{ width: header.getSize() }}
    >
      {column.getCanSort() ? (
        <button
          type="button"
          onClick={column.getToggleSortingHandler()}
          className={`-mx-1 flex items-center gap-1 rounded px-1 py-0.5 uppercase hover:text-zinc-900 dark:hover:text-zinc-100 ${
            column.getIsSorted() ? "text-zinc-900 dark:text-zinc-100" : ""
          }`}
        >
          <FlexRender header={header} />
          <span aria-hidden className={`w-3 ${sorted ? "" : "opacity-0"}`}>
            {sorted === "asc" ? "↑" : "↓"}
          </span>
        </button>
      ) : (
        <FlexRender header={header} />
      )}
    </th>
  );
}

type OrderRowProps = { row: TableRow; index: number; start: number };

/**
 * Re-renders only when its order or position changes. Table rebuilds Row objects when a
 * page arrives, so compare the underlying order rather than the Row object.
 */
const OrderRow = memo(
  function OrderRow({ row, index, start }: OrderRowProps) {
    return (
      <tr
        aria-rowindex={index + 2}
        className="absolute left-0 top-0 flex w-full border-b border-zinc-100 hover:bg-zinc-50 dark:border-zinc-900 dark:hover:bg-zinc-900/60"
        // `contain: strict`: each row is a fixed-size box, so the browser lays out and paints
        // rows independently and a new row never triggers layout of the others.
        style={{ height: ROW_HEIGHT, transform: `translateY(${start}px)`, contain: "strict" }}
      >
        {row.getAllCells().map((cell) => {
          const meta = cellMeta(cell.column.columnDef.meta);
          const value = cell.getValue();
          return (
            <td
              key={cell.id}
              className={`flex items-center px-3 ${alignClass(cell.column.columnDef.meta)}`}
              style={{ width: cell.column.getSize() }}
            >
              {meta.viewAllAfterChars !== undefined && typeof value === "string" ? (
                // Long text: two lines, then a "View all" button that opens a modal.
                <div className="flex w-full items-end gap-2">
                  <div className="line-clamp-2 min-w-0 flex-1 break-words leading-5">
                    {meta.previewChars ? value.slice(0, meta.previewChars) : value}
                  </div>
                  {value.length > meta.viewAllAfterChars && (
                    <button
                      type="button"
                      data-view-all={row.original.id}
                      data-column={cell.column.id}
                      aria-label={`View all ${cell.column.id} for ${row.original.id}`}
                      className="shrink-0 rounded px-1.5 py-0.5 text-xs font-medium text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      View all
                    </button>
                  )}
                </div>
              ) : meta.lines === 2 && typeof value === "string" ? (
                // Up to two lines, then "…". The hover tooltip shows the full text.
                <div
                  {...{ [CELL_TEXT_ATTR]: "" }}
                  className="line-clamp-2 w-full break-words leading-5"
                >
                  {value}
                </div>
              ) : (
                <span {...{ [CELL_TEXT_ATTR]: "" }} className="truncate">
                  <FlexRender cell={cell} />
                </span>
              )}
            </td>
          );
        })}
      </tr>
    );
  },
  (prev, next) =>
    prev.row.original === next.row.original &&
    prev.start === next.start &&
    prev.index === next.index,
);

function LoadingRow({ start }: { start: number }) {
  return (
    <tr
      className="absolute left-0 top-0 flex w-full"
      style={{ height: ROW_HEIGHT, transform: `translateY(${start}px)` }}
    >
      <td className="flex items-center px-3 text-zinc-500">Loading more…</td>
    </tr>
  );
}

function MessageRow({ children }: { children: React.ReactNode }) {
  return (
    <tbody className="grid">
      <tr className="flex">
        <td className="p-6 text-zinc-600 dark:text-zinc-400">{children}</td>
      </tr>
    </tbody>
  );
}

function SkeletonRows() {
  return (
    <tbody className="grid" aria-hidden>
      {Array.from({ length: SKELETON_ROWS }, (_, i) => (
        <tr
          key={i}
          className="flex border-b border-zinc-100 dark:border-zinc-900"
          style={{ height: ROW_HEIGHT }}
        >
          <td className="flex w-full items-center px-3" aria-label="Loading">
            <div className="h-3 w-full animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          </td>
        </tr>
      ))}
    </tbody>
  );
}

function alignClass(meta: unknown): string {
  return cellMeta(meta).align === "right" ? "justify-end" : "";
}
