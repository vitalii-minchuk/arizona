import { PAGE_SIZE, type RecordFilters, type RecordPage, type Sort } from "./records-types";

type FetchRecordsArgs = {
  sort: Sort;
  filters: RecordFilters;
  cursor?: string | null;
  limit?: number;
  /** Optional abort signal. Not passed from /table: see the queryFn comment in records-table.tsx. */
  signal?: AbortSignal;
};

/** Builds the query string for GET /records. Repeated params (status, country) mean "any of". */
export function recordsSearchParams({
  sort,
  filters,
  cursor,
  limit = PAGE_SIZE,
}: Omit<FetchRecordsArgs, "signal">): URLSearchParams {
  const params = new URLSearchParams({
    limit: String(limit),
    sort: sort.field,
    order: sort.order,
  });
  if (cursor) params.set("cursor", cursor);

  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === "") continue;
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    } else {
      params.set(key, String(value));
    }
  }
  return params;
}

/** Fetches one page of orders. Calls same-origin /api/records, which Next.js proxies to FastAPI. */
export async function fetchRecords({ signal, ...args }: FetchRecordsArgs): Promise<RecordPage> {
  const res = await fetch(`/api/records?${recordsSearchParams(args)}`, { signal });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`GET /records failed: ${res.status} ${body}`.trim());
  }
  return res.json();
}
