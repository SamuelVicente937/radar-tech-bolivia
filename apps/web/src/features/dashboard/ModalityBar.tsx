import type { ModalityCounts } from '@radar/shared';
import { formatNumber, formatPercent, MODALITY_LABEL } from '../../lib/format';
import { MODALITY_COLOR, MODALITY_ORDER } from './chart-theme';

interface ModalityBarProps {
  modality: ModalityCounts;
}

/** A single 100 % bar split by modality, with a legend that also carries every number. */
export function ModalityBar({ modality }: ModalityBarProps) {
  const total = MODALITY_ORDER.reduce((sum, key) => sum + modality[key], 0);
  const segments = MODALITY_ORDER.map((key) => ({
    key,
    label: MODALITY_LABEL[key],
    count: modality[key],
    percent: total === 0 ? 0 : (modality[key] / total) * 100,
  }));

  return (
    <div className="space-y-4">
      <div className="flex h-4 gap-0.5 overflow-hidden rounded" aria-hidden="true">
        {segments
          .filter((segment) => segment.count > 0)
          .map((segment) => (
            <div
              key={segment.key}
              title={`${segment.label}: ${formatPercent(segment.percent)}`}
              style={{ width: `${segment.percent}%`, background: MODALITY_COLOR[segment.key] }}
            />
          ))}
      </div>
      <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {segments.map((segment) => (
          <li key={segment.key} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-3 shrink-0 rounded-sm"
              style={{ background: MODALITY_COLOR[segment.key] }}
            />
            <span className="font-medium">{segment.label}</span>
            <span className="ml-auto tabular-nums text-slate-600 dark:text-slate-400">
              {formatNumber(segment.count)} ({formatPercent(segment.percent)})
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
