import { useLayoutEffect, useRef, useState } from "react";
import { Dismiss16Regular, Search20Regular } from "@fluentui/react-icons";
import { t } from "../i18n";

export function QueueSearch({
  label,
  value,
  change,
  enter,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  enter?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="queueSearch">
      <Search20Regular />
      <input
        type="search"
        ref={input}
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" && enter) {
            e.preventDefault();
            enter();
          }
          if (e.key === "Escape" && value) {
            e.preventDefault();
            e.stopPropagation();
            change("");
          }
        }}
      />
      {value && (
        <button
          type="button"
          className="plain"
          aria-label={t("Suche löschen", "Clear search")}
          onClick={() => {
            change("");
            input.current?.focus();
          }}
        >
          <Dismiss16Regular />
        </button>
      )}
    </div>
  );
}

// Beide Listen rendern nur die Zeilen um den sichtbaren Ausschnitt. Die Auswahl
// und der Druckauftrag selbst bleiben dabei unabhängig vom Scrollbereich.
export function useListWindow(count: number, anchor: number, query: string) {
  const ref = useRef<HTMLDivElement>(null);
  const height = 58;
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(15);
  const previous = useRef(query);
  useLayoutEffect(() => {
    const list = ref.current!;
    const observer = new ResizeObserver(() =>
      setLimit(Math.ceil(list.clientHeight / height) + 1),
    );
    observer.observe(list);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const list = ref.current!;
    if (previous.current !== query && (query.trim() || anchor < 0)) {
      list.scrollTop = 0;
    } else if (anchor >= 0 && list.clientHeight) {
      const top = anchor * height;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (top + height > list.scrollTop + list.clientHeight)
        list.scrollTop = top + height - list.clientHeight;
    }
    previous.current = query;
    setOffset(Math.floor(list.scrollTop / height));
  }, [anchor, query, limit]);
  const start = Math.max(0, Math.min(offset, count - limit) - 5);
  const end = Math.min(count, start + limit + 10);
  return {
    ref,
    start,
    end,
    scroll: () => setOffset(Math.floor(ref.current!.scrollTop / height)),
    style: { height: count * height, paddingTop: start * height },
    rowStyle: { height },
  };
}
