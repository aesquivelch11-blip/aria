import { Fragment } from "react";
import { HIGHLIGHT_END, HIGHLIGHT_START } from "../../db/repositories/search";

export function HighlightedSnippet({ snippet }: { snippet: string }) {
  const nodes: JSX.Element[] = [];
  let cursor = 0;
  let index = 0;
  while (cursor < snippet.length) {
    const start = snippet.indexOf(HIGHLIGHT_START, cursor);
    if (start === -1) {
      nodes.push(<Fragment key={index++}>{snippet.slice(cursor)}</Fragment>);
      break;
    }
    if (start > cursor)
      nodes.push(
        <Fragment key={index++}>{snippet.slice(cursor, start)}</Fragment>,
      );
    const end = snippet.indexOf(HIGHLIGHT_END, start + HIGHLIGHT_START.length);
    if (end === -1) {
      nodes.push(
        <Fragment key={index++}>
          {snippet.slice(start + HIGHLIGHT_START.length)}
        </Fragment>,
      );
      break;
    }
    nodes.push(
      <mark key={index++} className="bg-transparent font-semibold text-text">
        {snippet.slice(start + HIGHLIGHT_START.length, end)}
      </mark>,
    );
    cursor = end + HIGHLIGHT_END.length;
  }
  return <>{nodes}</>;
}
