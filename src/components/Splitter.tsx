import { useRef } from "react";

/** The panel's width when nobody has moved the edge (set in styles.css): one and a half times the 460 px it used to be, at most half the window. */
const fallback = () => Math.min(690, window.innerWidth / 2);
const MIN = 340;
const maxWidth = () => Math.max(MIN, window.innerWidth - 380);
const clamp = (w: number) => Math.round(Math.min(maxWidth(), Math.max(MIN, w)));

interface Props {
  /** Null while the default applies. */
  width: number | null;
  onWidth: (w: number | null) => void;
  label: string;
}

/**
 * The edge between the map and the panel. Drag it, or focus it and use the arrow keys;
 * double-click, or Home, puts the default back. The panel reaches the right edge of the window,
 * so its width is the distance from the pointer to that edge.
 */
export function Splitter({ width, onWidth, label }: Props) {
  const dragging = useRef(false);
  const now = clamp(width ?? fallback());
  return (
    <div
      className="splitter"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={MIN}
      aria-valuemax={maxWidth()}
      aria-valuenow={now}
      tabIndex={0}
      title={label}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        if (dragging.current) onWidth(clamp(window.innerWidth - e.clientX));
      }}
      onPointerUp={(e) => {
        dragging.current = false;
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onPointerCancel={() => { dragging.current = false; }}
      onDoubleClick={() => onWidth(null)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 80 : 24;
        if (e.key === "ArrowLeft") onWidth(clamp(now + step));
        else if (e.key === "ArrowRight") onWidth(clamp(now - step));
        else if (e.key === "Home") onWidth(null);
        else if (e.key === "End") onWidth(MIN);
        else return;
        e.preventDefault();
      }}
    >
      <span className="splitter-grip" aria-hidden />
    </div>
  );
}
