"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

/**
 * Marks a table cell's text as a tooltip candidate. The tooltip shows only when the text is
 * actually cut off. `data-full-text` holds the full text when the cell renders a shortened copy.
 */
export const CELL_TEXT_ATTR = "data-cell-text";

const SHOW_DELAY_MS = 300;
const HIDE_DELAY_MS = 120;
const GAP = 6;
const MARGIN = 8;

type Tip = { anchor: HTMLElement; text: string };

function fullText(el: HTMLElement): string {
  return el.dataset.fullText ?? el.textContent ?? "";
}

function isClipped(el: HTMLElement): boolean {
  return (
    el.scrollHeight > el.clientHeight + 1 ||
    el.scrollWidth > el.clientWidth + 1 ||
    fullText(el).length > (el.textContent?.length ?? 0)
  );
}

function cellTextAt(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>(`[${CELL_TEXT_ATTR}]`) : null;
}

/**
 * One shared tooltip for every cell in `containerRef`, using event delegation, so rows
 * need no handlers of their own and stay memoized. Hover on desktop, tap on touch screens.
 */
export default function CellTooltip({
  containerRef,
}: {
  containerRef: RefObject<HTMLElement | null>;
}) {
  const [tip, setTip] = useState<Tip | null>(null);
  // The open tooltip, readable from the event listeners without re-subscribing them.
  const tipRef = useRef<Tip | null>(null);
  useEffect(() => {
    tipRef.current = tip;
  }, [tip]);

  const showTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancelTimers = () => {
    clearTimeout(showTimer.current);
    clearTimeout(hideTimer.current);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const cancel = () => {
      clearTimeout(showTimer.current);
      clearTimeout(hideTimer.current);
    };

    const hideSoon = () => {
      clearTimeout(showTimer.current);
      clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => setTip(null), HIDE_DELAY_MS);
    };
    const hideNow = () => {
      cancel();
      setTip(null);
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return; // Touch uses tap (click) below.
      const el = cellTextAt(e.target);
      if (el && el === tipRef.current?.anchor) return cancel();
      if (!el || !isClipped(el)) return hideSoon();
      cancel();
      const show = () => setTip({ anchor: el, text: fullText(el) });
      // Switch at once while a tooltip is open; otherwise wait a moment, like native tooltips.
      if (tipRef.current) show();
      else showTimer.current = setTimeout(show, SHOW_DELAY_MS);
    };

    const onClick = (e: MouseEvent) => {
      const el = cellTextAt(e.target);
      if (!el || !isClipped(el)) return hideNow();
      cancel();
      setTip((current) => (current?.anchor === el ? null : { anchor: el, text: fullText(el) }));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") hideNow();
    };
    const onOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!container.contains(target) && !document.getElementById("cell-tooltip")?.contains(target))
        hideNow();
    };

    container.addEventListener("pointerover", onPointerOver);
    container.addEventListener("pointerleave", hideSoon);
    container.addEventListener("click", onClick);
    // Rows are reused while scrolling, so the anchor would point at other data.
    container.addEventListener("scroll", hideNow, { passive: true });
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onOutsidePointerDown);
    return () => {
      cancel();
      container.removeEventListener("pointerover", onPointerOver);
      container.removeEventListener("pointerleave", hideSoon);
      container.removeEventListener("click", onClick);
      container.removeEventListener("scroll", hideNow);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onOutsidePointerDown);
    };
  }, [containerRef]);

  if (!tip) return null;
  return createPortal(
    <TooltipBox
      tip={tip}
      onPointerEnter={cancelTimers}
      onPointerLeave={() => {
        hideTimer.current = setTimeout(() => setTip(null), HIDE_DELAY_MS);
      }}
    />,
    document.body,
  );
}

function TooltipBox({
  tip,
  onPointerEnter,
  onPointerLeave,
}: {
  tip: Tip;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  // Place below the cell, or above if there isn't room; keep inside the viewport.
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const a = tip.anchor.getBoundingClientRect();
    const { width, height } = box.getBoundingClientRect();
    const below = a.bottom + GAP;
    const top =
      below + height <= window.innerHeight - MARGIN
        ? below
        : Math.max(MARGIN, a.top - GAP - height);
    const left = Math.min(Math.max(MARGIN, a.left), window.innerWidth - width - MARGIN);
    setPos({ top, left });
  }, [tip]);

  return (
    <div
      ref={ref}
      id="cell-tooltip"
      role="tooltip"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      className="fixed z-50 max-h-[50vh] w-max max-w-[min(28rem,calc(100vw-16px))] overflow-auto whitespace-pre-wrap break-words rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm leading-relaxed text-zinc-900 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
      style={pos ?? { top: 0, left: 0, visibility: "hidden" }}
    >
      {tip.text}
    </div>
  );
}
