"use client";

import { useEffect, useRef } from "react";

export type TextDialogContent = { title: string; subtitle?: string; text: string };

/**
 * A full-screen modal for long cell text, built on the native <dialog>: Escape closes it,
 * focus stays inside while open, and the page behind is inert.
 */
export default function TextDialog({
  content,
  onClose,
}: {
  content: TextDialogContent | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (content && !dialog.open) dialog.showModal();
    if (!content && dialog.open) dialog.close();
  }, [content]);

  // Close on a backdrop click: it lands on the <dialog> itself, outside the inner panel.
  // (Keyboard users close it with Escape or the Close button.)
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const onClick = (e: Event) => {
      if (e.target === dialog) dialog.close();
    };
    dialog.addEventListener("click", onClick);
    return () => dialog.removeEventListener("click", onClick);
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="text-dialog-title"
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0"
    >
      {content && (
        <div className="flex h-full flex-col bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
            <div className="min-w-0">
              <h2 id="text-dialog-title" className="text-lg font-semibold tracking-tight">
                {content.title}
              </h2>
              {content.subtitle && (
                <p className="truncate text-sm text-zinc-600 dark:text-zinc-400">
                  {content.subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => ref.current?.close()}
              className="shrink-0 rounded-md px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Close
            </button>
          </header>
          <div className="themed-scrollbar min-h-0 flex-1 overflow-auto px-5 py-4">
            <p className="mx-auto max-w-prose whitespace-pre-wrap wrap-break-word leading-relaxed">
              {content.text}
            </p>
          </div>
        </div>
      )}
    </dialog>
  );
}
