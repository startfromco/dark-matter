import { sidebarWidthLimits } from "@dark-matter/contracts";
import { useRef } from "react";
import { clampSidebarWidth } from "./use-sidebar-width";

const { min, max, step } = sidebarWidthLimits;

/**
 * The sidebar's right edge: drag to resize, double-click to reset, or focus it
 * and use the arrow keys, Home and End. A drag saves once, when it ends.
 */
export function SidebarResizeHandle({
  width,
  preview,
  commit,
}: {
  width: number;
  preview: (width: number) => void;
  commit: (width: number) => void;
}) {
  const drag = useRef<{ startX: number; startWidth: number; width: number } | null>(null);

  const endDrag = () => {
    const ended = drag.current;
    if (!ended) return;
    drag.current = null;
    document.documentElement.classList.remove("sidebar-resizing");
    if (ended.width !== ended.startWidth) commit(ended.width);
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: a focusable separator with a value has no native element (<hr> can't take focus or keys).
    <div
      role="separator"
      aria-label="Resize sidebar"
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      className="group no-drag -right-1.5 absolute top-0 z-10 flex h-full w-3 cursor-col-resize touch-none justify-center outline-none"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { startX: event.clientX, startWidth: width, width };
        document.documentElement.classList.add("sidebar-resizing");
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        drag.current.width = clampSidebarWidth(drag.current.startWidth + event.clientX - drag.current.startX);
        preview(drag.current.width);
      }}
      onPointerUp={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={() => commit(sidebarWidthLimits.default)}
      onKeyDown={(event) => {
        const next = { ArrowLeft: width - step, ArrowRight: width + step, Home: min, End: max }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        if (clampSidebarWidth(next) !== width) commit(next);
      }}
    >
      <div className="h-full w-px bg-sidebar-border opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 [.sidebar-resizing_&]:opacity-100" />
    </div>
  );
}
