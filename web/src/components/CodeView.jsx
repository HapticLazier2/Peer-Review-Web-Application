// Shows code with line numbers and highlighted ranges.
// When `selectable` is on, click a line number to select it and shift-click to extend the selection.

export default function CodeView({ lines, highlights = [], selection, onSelect, selectable, protectedView, onJump }) {
  const classFor = (n) => {
    if (selection && n >= selection.start && n <= selection.end) return "sel";
    const h = highlights.find((x) => n >= x.start && n <= x.end);
    return h ? h.color : "";
  };

  const click = (n, e) => {
    if (selectable && onSelect) {
      if (e.shiftKey && selection) {
        onSelect({ start: Math.min(selection.start, n), end: Math.max(selection.start, n) });
      } else {
        onSelect({ start: n, end: n });
      }
      return;
    }
    // Not selecting: clicking a highlighted line jumps to its comment.
    const h = highlights.find((x) => n >= x.start && n <= x.end);
    if (h && onJump) onJump(h.commentId);
  };

  return (
    <div
      className={`code ${protectedView ? "protected" : ""}`}
      // Extra friction for reviewers: block copy and the right-click menu.
      // The real protection is that the server only ever sends the protected text.
      onCopy={protectedView ? (e) => e.preventDefault() : undefined}
      onContextMenu={protectedView ? (e) => e.preventDefault() : undefined}
    >
      {lines.map((text, i) => {
        const n = i + 1;
        return (
          <div key={n} className={`ln ${classFor(n)}`} onClick={(e) => click(n, e)}>
            <span className="n">{n}</span>
            <span className="t">{text || " "}</span>
          </div>
        );
      })}
    </div>
  );
}