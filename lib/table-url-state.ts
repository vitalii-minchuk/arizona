// Sort and filter state for /table, kept in the URL so a view can be shared and survives a reload.
// URL params use the same names as the API (sort, order, status, amount_min, ...).

import {
  COUNTRIES,
  SORT_FIELDS,
  STATUSES,
  type Country,
  type RecordFilters,
  type Sort,
  type SortField,
  type Status,
} from "./records-types";

export type TableUrlState = {
  /** `null` means the API's default order (newest first). */
  sort: Sort | null;
  filters: RecordFilters;
};

const TEXT_KEYS = ["customer_name", "email"] as const;
const NUMBER_KEYS = ["amount_min", "amount_max"] as const;
const DATE_KEYS = ["created_from", "created_to"] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isOneOf<T extends string>(list: readonly T[], value: string): value is T {
  return (list as readonly string[]).includes(value);
}

/** Reads the state from a query string. Invalid values are ignored rather than sent to the API. */
export function parseTableState(params: URLSearchParams): TableUrlState {
  const field = params.get("sort");
  const order = params.get("order");
  const sort =
    field && isOneOf<SortField>(SORT_FIELDS, field)
      ? { field, order: order === "desc" ? ("desc" as const) : ("asc" as const) }
      : null;

  const filters: RecordFilters = {};
  for (const key of TEXT_KEYS) {
    const value = params.get(key)?.trim();
    if (value) filters[key] = value;
  }
  const status = params.getAll("status").filter((v): v is Status => isOneOf(STATUSES, v));
  if (status.length) filters.status = status;
  const country = params.getAll("country").filter((v): v is Country => isOneOf(COUNTRIES, v));
  if (country.length) filters.country = country;
  for (const key of NUMBER_KEYS) {
    const raw = params.get(key);
    const value = raw === null || raw === "" ? NaN : Number(raw);
    if (Number.isFinite(value) && value >= 0) filters[key] = value;
  }
  for (const key of DATE_KEYS) {
    const value = params.get(key);
    if (value && DATE_RE.test(value)) filters[key] = value;
  }
  return { sort, filters };
}

export function serializeTableState({ sort, filters }: TableUrlState): URLSearchParams {
  const params = new URLSearchParams();
  if (sort) {
    params.set("sort", sort.field);
    params.set("order", sort.order);
  }
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === "") continue;
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else params.set(key, String(value));
  }
  return params;
}

/**
 * Updates the URL from the current URL (not from a render-time snapshot), so updates from
 * debounced inputs never overwrite each other. Next.js syncs `useSearchParams` with it.
 */
export function updateTableState(update: (current: TableUrlState) => TableUrlState): void {
  const next = update(parseTableState(new URLSearchParams(window.location.search)));
  const query = serializeTableState(next).toString();
  window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
}

export function hasActiveFilters(filters: RecordFilters): boolean {
  return Object.keys(filters).length > 0;
}
