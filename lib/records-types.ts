// Types for GET /records, matching the south-carolina FastAPI schema (/openapi.json).

export const STATUSES = ["pending", "paid", "shipped", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];

export const COUNTRIES = ["US", "CA", "GB", "DE", "FR", "ES", "IT", "PL", "UA", "JP"] as const;
export type Country = (typeof COUNTRIES)[number];

export const SORT_FIELDS = [
  "created_at",
  "customer_name",
  "email",
  "status",
  "amount",
  "country",
] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export type SortOrder = "asc" | "desc";

export type Sort = { field: SortField; order: SortOrder };

/** The API's default order: newest first. */
export const DEFAULT_SORT: Sort = { field: "created_at", order: "desc" };

export type Order = {
  id: string;
  customer_name: string;
  email: string;
  status: Status;
  amount: number;
  country: Country;
  /** ISO 8601 datetime, UTC. */
  created_at: string;
  /** Short summary, up to 255 characters. */
  description: string;
  /** Free-form text, up to 1,000 words. */
  notes: string;
};

export type RecordPage = {
  items: Order[];
  /** Pass as `cursor` for the next page; `null` when there are no more. */
  next_cursor: string | null;
  /** Number of records matching the current filters. */
  total: number;
};

/** Every filter is optional. Empty strings and empty arrays mean "no filter". */
export type RecordFilters = {
  customer_name?: string;
  email?: string;
  status?: Status[];
  country?: Country[];
  amount_min?: number;
  amount_max?: number;
  /** YYYY-MM-DD, inclusive, UTC. */
  created_from?: string;
  /** YYYY-MM-DD, inclusive, UTC. */
  created_to?: string;
};

export const PAGE_SIZE = 100;
