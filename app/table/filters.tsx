"use client";

import { useEffect, useRef, useState } from "react";
import { COUNTRIES, STATUSES, type RecordFilters } from "@/lib/records-types";
import { hasActiveFilters, updateTableState } from "@/lib/table-url-state";

const DEBOUNCE_MS = 300;

const inputClass =
  "h-9 rounded-md border border-zinc-300 bg-white px-2.5 text-sm outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:focus:border-zinc-400";

function setFilter<K extends keyof RecordFilters>(key: K, value: RecordFilters[K]) {
  updateTableState(({ sort, filters }) => {
    const next = { ...filters, [key]: value };
    const empty = value === undefined || value === "" || (Array.isArray(value) && !value.length);
    if (empty) delete next[key];
    return { sort, filters: next };
  });
}

export default function Filters({ filters }: { filters: RecordFilters }) {
  return (
    <search className="flex flex-wrap items-end gap-3" aria-label="Filter orders">
      <Field label="Customer">
        <DebouncedInput
          type="search"
          placeholder="Name contains…"
          value={filters.customer_name ?? ""}
          onCommit={(v) => setFilter("customer_name", v.trim() || undefined)}
          className={`${inputClass} w-44`}
        />
      </Field>
      <Field label="Email">
        <DebouncedInput
          type="search"
          placeholder="Email contains…"
          value={filters.email ?? ""}
          onCommit={(v) => setFilter("email", v.trim() || undefined)}
          className={`${inputClass} w-48`}
        />
      </Field>
      <Field label="Status">
        <MultiSelect
          label="Status"
          options={STATUSES}
          selected={filters.status ?? []}
          onChange={(v) => setFilter("status", v)}
        />
      </Field>
      <Field label="Country">
        <MultiSelect
          label="Country"
          options={COUNTRIES}
          selected={filters.country ?? []}
          onChange={(v) => setFilter("country", v)}
        />
      </Field>
      <Field label="Amount ($)">
        <div className="flex items-center gap-1">
          <DebouncedInput
            type="number"
            min={0}
            step="0.01"
            placeholder="Min"
            aria-label="Minimum amount"
            value={filters.amount_min?.toString() ?? ""}
            onCommit={(v) => setFilter("amount_min", toAmount(v))}
            className={`${inputClass} w-24`}
          />
          <span className="text-zinc-400">–</span>
          <DebouncedInput
            type="number"
            min={0}
            step="0.01"
            placeholder="Max"
            aria-label="Maximum amount"
            value={filters.amount_max?.toString() ?? ""}
            onCommit={(v) => setFilter("amount_max", toAmount(v))}
            className={`${inputClass} w-24`}
          />
        </div>
      </Field>
      <Field label="Created (UTC)">
        <div className="flex items-center gap-1">
          <input
            type="date"
            aria-label="Created from"
            value={filters.created_from ?? ""}
            max={filters.created_to}
            onChange={(e) => setFilter("created_from", e.target.value || undefined)}
            className={inputClass}
          />
          <span className="text-zinc-400">–</span>
          <input
            type="date"
            aria-label="Created to"
            value={filters.created_to ?? ""}
            min={filters.created_from}
            onChange={(e) => setFilter("created_to", e.target.value || undefined)}
            className={inputClass}
          />
        </div>
      </Field>
      <button
        type="button"
        disabled={!hasActiveFilters(filters)}
        onClick={() => updateTableState(({ sort }) => ({ sort, filters: {} }))}
        className="h-9 rounded-md px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:pointer-events-none disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
      >
        Clear filters
      </button>
    </search>
  );
}

function toAmount(value: string): number | undefined {
  const n = Number(value);
  return value.trim() === "" || !Number.isFinite(n) || n < 0 ? undefined : n;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    // A <div>, not a <label>: some fields hold two inputs, each with its own aria-label.
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{label}</span>
      {children}
    </div>
  );
}

type DebouncedInputProps = Omit<React.ComponentProps<"input">, "value" | "onChange"> & {
  value: string;
  onCommit: (value: string) => void;
};

/** Shows keystrokes immediately and commits ~300ms after typing stops. */
function DebouncedInput({ value, onCommit, ...props }: DebouncedInputProps) {
  const [draft, setDraft] = useState(value);
  // When the URL value changes from outside (e.g. "Clear filters"), show it.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setDraft(value);
  }

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <input
      {...props}
      aria-label={props["aria-label"] ?? props.placeholder}
      value={draft}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => onCommit(next), DEBOUNCE_MS);
      }}
    />
  );
}

type MultiSelectProps<T extends string> = {
  label: string;
  options: readonly T[];
  selected: T[];
  onChange: (selected: T[]) => void;
};

/** A dropdown of checkboxes. Closes on outside click or Escape. */
function MultiSelect<T extends string>({ label, options, selected, onChange }: MultiSelectProps<T>) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (e: Event) => {
      const el = ref.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) {
        el.open = false;
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  const summary = selected.length === 0 ? "Any" : selected.join(", ");

  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={`${label}: ${summary}`}
        className={`${inputClass} flex w-36 cursor-pointer list-none items-center justify-between gap-2`}
      >
        <span className={`truncate ${selected.length ? "" : "text-zinc-400"}`}>{summary}</span>
        <span aria-hidden className="text-zinc-400">
          ▾
        </span>
      </summary>
      <fieldset className="absolute z-20 mt-1 flex min-w-36 flex-col rounded-md border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
        <legend className="sr-only">{label}</legend>
        {options.map((option) => (
          <label
            key={option}
            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <input
              type="checkbox"
              checked={selected.includes(option)}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? options.filter((o) => o === option || selected.includes(o))
                    : selected.filter((o) => o !== option),
                )
              }
            />
            {option}
          </label>
        ))}
      </fieldset>
    </details>
  );
}
