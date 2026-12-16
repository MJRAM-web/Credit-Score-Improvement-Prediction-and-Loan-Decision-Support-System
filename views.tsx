import React from "react";
import { createRoot, Root } from "react-dom/client";
import { flushSync } from "react-dom";
const roots = new WeakMap<Element, Root>();
let sequence = 0;

// Remount each screen before binding the existing calculation controllers.
export function paint(node: Element, children: React.ReactNode) {
  place(
    node,
    children === null ? null : (
      <React.Fragment key={++sequence}>{children}</React.Fragment>
    ),
  );
}
export function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: React.ReactNode[][];
}) {
  return (
    <table>
      <thead>
        <tr>
          {headers.map((header, i) => (
            <th key={i}>{header}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Saved = {
  id: string;
  model: string;
  summary: string;
  remove: React.MouseEventHandler<HTMLButtonElement>;
};
function place(node: Element, children: React.ReactNode) {
  let root = roots.get(node);
  if (!root) {
    root = createRoot(node);
    roots.set(node, root);
  }
  flushSync(() => root.render(children));
}
export function historyView(
  rows: Saved[] | null,
  message = "",
  retry?: () => void,
) {
  place(
    document.getElementById("history")!,
    rows?.length ? (
      rows.map((row) => (
        <div key={row.id}>
          <strong>{row.model}</strong>
          <p>{row.summary}</p>
          <button onClick={row.remove}>Delete</button>
        </div>
      ))
    ) : (
      <>
        {message}
        {retry && (
          <button id="retryHistory" onClick={retry}>
            Retry
          </button>
        )}
      </>
    ),
  );
}
export function navigation(
  pages: Record<string, string[]>,
  paths: Record<string, string>,
  demo: boolean,
) {
  place(
    document.getElementById("nav")!,
    Object.keys(pages).map((k) => (
      <React.Fragment key={k}>
        {k === "score" && <small>ANALYSIS</small>}
        {k === "research" && <small>WORKSPACE</small>}
        <a href={"#" + k}>
          <svg
            className="icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={paths[k]} />
          </svg>
          {demo && k === "account" ? "Session saves" : pages[k][0]}
        </a>
      </React.Fragment>
    )),
  );
}
export function failure(node: Element, message: string, callback: () => void) {
  place(
    node,
    <div role="alert">
      <p>{message}</p>
      <button onClick={() => callback()}>Retry</button>
    </div>,
  );
}
