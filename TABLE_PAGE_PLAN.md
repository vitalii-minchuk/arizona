# `/table` page: plan for a large, smooth records table

**Status:** backend and frontend implemented (`/table`). Smoothness still to be measured in a browser (see [How we verify it's smooth](#how-we-verify-its-smooth))
**Scope:** a new `/table` page that shows thousands of records from our FastAPI backend, loaded in pages, with smooth scrolling.

## Goal

Users should be able to scroll through a few thousand records with **no freezes, stutters or jumps**.

- Records load in pages of **50–100** as the user scrolls, up to a few thousand in total.
- About **10–20 rows** are visible in the viewport at a time.
- **Smoothness is the main requirement.** Every choice below is made with that in mind.

## Core idea: never render everything

The browser never renders all loaded records. With virtualization, only the visible rows plus a small buffer above and below (overscan) exist in the page, about **20–30 rows at any moment**. That stays the same whether 100 or 3,000 records are loaded. As the user scrolls, the same rows are reused with new data.

```
 loaded data (in memory)             rendered in the page
 ┌──────────────────────┐
 │ row 1                │
 │ …                    │
 │ row 840   overscan   │ ─────►  ┌──────────────────┐
 │ row 845   ┐          │         │  ~20–30 rows     │
 │ …         │ visible  │ ─────►  │  positioned with │
 │ row 860   ┘          │         │  CSS transform   │
 │ row 865   overscan   │ ─────►  └──────────────────┘
 │ …                    │
 │ row 2400             │
 │ [loading row]        │  ← triggers the next page fetch
 └──────────────────────┘
```

---

## Backend (FastAPI)

### Where it lives

The backend is the **`south-carolina`** FastAPI project, **deployed on Vercel**. Today it has only `GET /health` and a pytest test. This plan adds `GET /records`.

### Data source

For now, FastAPI **generates 5,000 fake "orders" records** and serves them 100 at a time through the endpoint below. The frontend talks to FastAPI from day one, so it doesn't need a mock of its own. When a real database replaces the fake data, the contract stays the same.

**Vercel runs FastAPI as serverless functions.** Each instance starts fresh, and different requests (even page 1 and page 2 of the same scroll) can reach different instances. So:

- The 5,000 records are generated **at import time with a fixed random seed** and a fixed base date (not `now()`). Every instance then builds exactly the same data, and a cursor from one instance works on any other.
- Use Python's standard `random` module, not an extra dependency like Faker, to keep cold starts fast. Generating 5,000 records takes milliseconds.
- The cursor holds all the state, so there are no server-side sessions.

### Record shape ("orders")

| Field           | Type                                            | Example                     | Sortable                   | Filter                        |
| --------------- | ----------------------------------------------- | --------------------------- | -------------------------- | ----------------------------- |
| `id`            | string                                          | `"ord_00042"`               | tie-breaker only           | —                             |
| `customer_name` | string                                          | `"Maria Smith"`             | ✅                         | text contains                 |
| `email`         | string                                          | `"maria.smith@example.com"` | ✅                         | text contains                 |
| `status`        | enum: `pending`, `paid`, `shipped`, `cancelled` | `"paid"`                    | ✅                         | dropdown (one or more values) |
| `amount`        | number, 2 decimals                              | `249.90`                    | ✅                         | number range                  |
| `country`       | ISO code, e.g. `US`, `DE`, `UA`                 | `"DE"`                      | ✅                         | dropdown (one or more values) |
| `created_at`    | ISO 8601 datetime                               | `"2026-03-14T09:26:53Z"`    | ✅ (default, newest first) | date range                    |

The dropdown options for `status` and `country` are fixed lists, shared by the backend and the frontend, so v1 needs no separate "options" endpoint.

### Endpoint contract

```
GET /records
  ?limit=100
  &cursor=<opaque>
  &sort=created_at&order=desc
  &customer_name=smi
  &email=example.com
  &status=paid&status=shipped
  &country=DE&country=US
  &amount_min=100&amount_max=500
  &created_from=2026-01-01&created_to=2026-06-30
```

Every filter is optional. Repeated parameters (`status`, `country`) mean "any of these values". Text filters are case-insensitive "contains". Ranges include both ends.

```json
{
  "items": [{ "id": "…", "created_at": "…", "...": "..." }],
  "next_cursor": "eyJjcmVhdGVkX2F0Ijoi…",
  "total": 2431
}
```

| Field         | Meaning                                                                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items`       | One page of records, in the requested order                                                                                                                           |
| `next_cursor` | Opaque token for the next page; `null` when there are no more                                                                                                         |
| `total`       | Number of records matching the current filters, e.g. for "Showing 300 of 4,812". Cheap with 5k in-memory records. With a real database it may need a cheaper estimate |

### Cursor (keyset) pagination, not offset

|                            | Offset (`OFFSET 1900 LIMIT 100`) | Cursor / keyset           |
| -------------------------- | -------------------------------- | ------------------------- |
| Speed deep in the list     | Gets slower the further you go   | Same speed for every page |
| Rows added while scrolling | Rows get skipped or duplicated   | Order stays stable        |

- The cursor encodes the last row's sort value plus its `id`, and the `sort` and `order` it was made for, as base64 JSON. A cursor sent with a different sort returns **400**. The frontend always restarts from page 1 when the sort changes, so this only catches bugs.
- Query: `WHERE (created_at, id) < (:last_created_at, :last_id) ORDER BY created_at DESC, id DESC LIMIT :limit`
- **Index** on `(created_at, id)`, and on `(<col>, id)` for every column the API can sort by.
- `id` is always the tie-breaker, so the order is fully deterministic.
- **With the fake in-memory data**, the same idea applies without SQL: filter the list, sort it by `(sort_col, id)`, find the position just after the cursor (e.g. with `bisect`), and return the next `limit` items. That keeps the contract identical to the future database version.

### Other backend points

- Cap the page size: `limit: int = Query(100, ge=1, le=200)`.
- Use a Pydantic response model for the payload above.
- Do **sorting and filtering on the server**. Any change to them starts a new list from the first page.
- Compress responses. A page of 100 rows compresses very well. _Checked: Vercel already serves them brotli-compressed (~3.5 KB per 100 rows), so no `GZipMiddleware` is needed._
- No CORS needed: the browser never calls FastAPI directly (see [Connecting to FastAPI](#connecting-to-fastapi)).
- Deploy the FastAPI and Next.js projects to the **same Vercel region**, so the proxy hop adds very little latency.
- **Cold starts:** the first request after a quiet period can be slower. Prefetching hides that for later pages. For page 1, skeleton rows show while it loads.

### Backend files (proposal)

```
south-carolina/
  main.py           # app + routes: /health (exists), /records (new)
  records.py        # fake data generation, filtering, sorting, cursor pagination
  models.py         # Pydantic models: Order, RecordPage, RecordFilters
  test_main.py      # existing health test
  test_records.py   # pagination, sorting, filters, cursors
```

Tests to add, following the existing `TestClient` style:

- Walking all pages with the default sort returns all 5,000 records exactly once, in order.
- Each filter on its own and combined, with `total` matching the filtered count.
- Every sortable column in both directions, including ties (the same `amount`, for example) across a page boundary.
- `limit` above 200 is rejected, and a cursor sent with a different sort returns 400.

### Sketch

```python
@app.get("/records", response_model=RecordPage)
def list_records(
    limit: int = Query(100, ge=1, le=200),
    cursor: str | None = None,
    sort: SortField = SortField.created_at,
    order: Literal["asc", "desc"] = "desc",
    filters: RecordFilters = Depends(),
):
    after = decode_cursor(cursor) if cursor else None
    rows = repo.fetch_page(sort=sort, order=order, filters=filters, after=after, limit=limit + 1)
    has_more = len(rows) > limit
    rows = rows[:limit]
    return RecordPage(
        items=rows,
        next_cursor=encode_cursor(rows[-1], sort) if has_more else None,
        total=repo.count(filters=filters),
    )
```

Fetching `limit + 1` rows tells us whether another page exists without running a count query.

---

## Frontend (Next.js)

### Libraries

| Concern                    | Library                                 | Role                                                                                     |
| -------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------- |
| Fetching and caching pages | **TanStack Query** (`useInfiniteQuery`) | Requests pages by cursor, caches them, avoids duplicate requests, cancels stale requests |
| Smooth scrolling           | **TanStack Virtual** (`useVirtualizer`) | Renders only the visible rows plus overscan                                              |
| Columns and headers        | **TanStack Table** (headless)           | Column definitions and sort state. Sorting itself runs on the server (`manualSorting`)   |

TanStack Table does **not** virtualize by itself, so we pair it with TanStack Virtual: Table defines the columns, and Virtual decides which rows to render.

### File layout (proposal)

```
app/
  table/
    page.tsx              # server component: page shell
    records-table.tsx     # client component: query + virtualizer + table
    filters.tsx           # filter controls
lib/
  records-api.ts          # fetchRecords(): calls /api/records (proxied to FastAPI)
  records-types.ts        # Order, RecordPage, filter types, status/country lists
next.config.ts            # rewrite /api/* → FastAPI
```

### Connecting to FastAPI

Both apps are on Vercel, under different domains. The browser calls **`/api/records` on the Next.js app**, and a Next.js **rewrite** forwards it to the FastAPI deployment:

```
browser ──► next-app.vercel.app/api/records ──rewrite──► fastapi-app.vercel.app/records
```

- Calls are same-origin, so there's no CORS setup on FastAPI.
- The FastAPI URL lives in a **server-side env var** (`API_BASE_URL`, set in `.env`, see `.env.example`; not `NEXT_PUBLIC_*`), so it isn't in the browser bundle. Locally it points to `http://127.0.0.1:8000`.

### Data flow

1. `useInfiniteQuery` loads the first page. `getNextPageParam` returns `lastPage.next_cursor`.
2. The pages are merged into one `rows` array with `useMemo`, so the merge reruns only when the data changes.
3. The virtualizer's row count is `rows.length` plus one loading row while there are more pages.
4. When the last rendered row is about **50 rows from the end** (half a page), call `fetchNextPage()`.
5. When the sort or a filter changes, the query key changes. TanStack Query cancels the old request, the list scrolls to the top, and skeleton rows show until the first page arrives.
6. Text filters are **debounced** (~300ms), so typing doesn't send a request per keystroke.

### Sorting and filters UI

- **Sorting:** click a column header to cycle ascending, descending and back to the default order. TanStack Table holds the sort state (`manualSorting: true`), and the state is sent to the API as `sort` and `order`.
- **Filters:** a filter bar above the table, one control per column type:
  - **Text contains** (`customer_name`, `email`): text input, debounced.
  - **Dropdown** (`status`, `country`): multi-select.
  - **Number range** (`amount`): min and max inputs, debounced.
  - **Date range** (`created_at`): from and to dates.
  - A **"Clear filters"** button, and a count like "Showing 300 of 4,812" from `total`.
- Filter state lives in the URL (below) and is sent to the API as query parameters. _(As built: TanStack Table holds only the sort state; filters are read from the URL directly, since the filter bar isn't tied to column headers.)_
- Sort and filter state is kept in the **URL query string**, so a filtered view can be shared as a link and survives a reload.

---

## Smoothness checklist

| Cause of jank                                         | Fix                                                                                                                                                                                                                                                          |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Too many rows in the page                             | Virtualization: ~20–30 rows rendered, never thousands                                                                                                                                                                                                        |
| The whole table re-rendering when a page arrives      | Stable row keys (`id`), memoized row components, pages merged with `useMemo`                                                                                                                                                                                 |
| A pause at the end of the list while waiting for data | Prefetch when ~50 rows (half a page) remain, about 4 screens ahead. _(Was 20 rows; that still paused on fast scrolls.)_                                                                                                                                      |
| The scroll position jumping when new rows load        | Fixed row height. New rows are only added at the bottom, so nothing above the viewport changes size                                                                                                                                                          |
| Variable row heights                                  | Fixed height (e.g. 40px). Long text is cut off with "…"                                                                                                                                                                                                      |
| Heavy cells                                           | Keep cells light: text and simple badges. Load images lazily, if any                                                                                                                                                                                         |
| Client-side work growing with row count               | No client-side sorting or filtering. TanStack Table uses only the core row model                                                                                                                                                                             |
| Flashes when the sort or filter changes               | Scroll to the top, show skeleton rows. Never an empty white table. _(As built: stale requests are not aborted; they finish into the cache under their old key. Passing the abort signal made React Strict Mode cancel the first request on every dev load.)_ |
| A request per keystroke in text filters               | Debounce text filters (~300ms)                                                                                                                                                                                                                               |
| Blank gaps during fast scrolling                      | Overscan of 5–10 rows. Rows positioned with `transform: translateY(...)`                                                                                                                                                                                     |
| Expensive scroller layout                             | `contain: strict` (or `content`) on the scroll container. Sticky header outside the virtual rows                                                                                                                                                             |
| Memory                                                | ~3,000 plain records is a few MB, which is fine. Past ~20k rows, limit cached pages with `maxPages`                                                                                                                                                          |

## How we verify it's smooth

Measure on a **production build** (`pnpm build && pnpm start`). `next dev` is much slower and isn't representative.

- Scroll through all 5,000 rows at normal and fast speeds.
- Change the sort and filters while scrolled deep into the list.
- **Chrome DevTools, Performance panel:** a steady ~60fps, and no long tasks over 50ms while scrolling or when a page arrives.
- **React DevTools Profiler:** rows already on screen don't re-render when a new page loads.
- Throttle the network to "Fast 4G" and check that prefetching still hides the loading row during normal scrolling.

---

## Decisions

| Topic              | Decision                                                                                  | Notes                                                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Scrollbar          | **Infinite append**                                                                       | The scrollbar grows as pages load. You can't drag straight to row 4,000; a scrollbar sized to `total` can come later if needed |
| Features at launch | **Column sorting and column filters**                                                     | Both run on the server. No free-text search box in v1                                                                          |
| Rows               | **Read-only, fixed height**                                                               | One line per row, long text cut off with "…"                                                                                   |
| Data source        | **FastAPI (`south-carolina`, on Vercel) with 5,000 fake records, 100 per page**           | Generated with a fixed seed, so every serverless instance has identical data. No mock in Next.js                               |
| Record shape       | **"Orders"**: `id`, `customer_name`, `email`, `status`, `amount`, `country`, `created_at` | All columns except `id` are sortable                                                                                           |
| Filters            | **Text contains, dropdown, number range, date range**                                     | One per column, as listed in [Record shape](#record-shape-orders)                                                              |
| Connection         | **Next.js rewrite proxy**                                                                 | Same-origin calls, no CORS, FastAPI URL kept server-side                                                                       |

## Still open

1. ~~**Connection.**~~ Decided: rewrite proxy, `/api/*` → `API_BASE_URL/*`.
2. **`total` with a real database.** Fine with fake data. Decide later whether a full count is cheap enough or needs an estimate.

## Rollout

1. Agree on the API contract, the record shape and the filters (this doc).
2. **Backend (`south-carolina`):** add `records.py` and `models.py`, implement `GET /records` with cursor pagination, sorting and filters, add `test_records.py`, and deploy to Vercel.
3. **Frontend (`arizona`):** add the rewrite and build `/table` against that endpoint, first locally (FastAPI on `127.0.0.1:8000`), then against the Vercel deployment.
4. Measure smoothness with the checks above on a production build.
5. Later: replace the fake records with a real database (indexes on the sortable columns), and measure again.
