import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface PanelProps {
  title: string;
  /** What the numbers count, or a caveat that applies to the whole panel. */
  caption?: string;
  className?: string;
  children: ReactNode;
}

export function Panel({ title, caption, className, children }: PanelProps) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col gap-4 rounded-lg bg-white p-5 ring-1 ring-slate-200 dark:bg-night-raised dark:ring-night-line',
        className,
      )}
    >
      <header className="space-y-1">
        <h2 className="text-base font-bold">{title}</h2>
        {caption && <p className="text-sm text-slate-600 dark:text-slate-400">{caption}</p>}
      </header>
      {children}
    </section>
  );
}

interface DataTableProps {
  caption: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

/** Screen-reader table behind every chart, so no number depends on seeing the chart. */
export function DataTable({ caption, headers, rows }: DataTableProps) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {headers.map((header) => (
            <th key={header} scope="col">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>
            {row.map((cell, cellIndex) => (
              <td key={cellIndex}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface TooltipBoxProps {
  title: string;
  lines: string[];
}

/** Shared tooltip body for Recharts' `content` prop. */
export function TooltipBox({ title, lines }: TooltipBoxProps) {
  return (
    <div className="rounded-md bg-ink px-3 py-2 text-sm text-white shadow-lg dark:bg-white dark:text-ink">
      <p className="font-semibold">{title}</p>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
