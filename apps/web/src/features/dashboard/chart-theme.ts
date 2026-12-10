import type { Modality } from '@radar/shared';

/** CSS variables from index.css; they switch with dark mode, so charts never hardcode hex. */
export const CHART = {
  series: 'var(--chart-series)',
  grid: 'var(--chart-grid)',
  axis: 'var(--chart-axis)',
  surface: 'var(--chart-surface)',
} as const;

export const MODALITY_COLOR: Record<Modality, string> = {
  REMOTE: 'var(--chart-remote)',
  HYBRID: 'var(--chart-hybrid)',
  ONSITE: 'var(--chart-onsite)',
  UNKNOWN: 'var(--chart-unknown)',
};

/** Segment order of the modality bar: teal and magenta sit at opposite ends. */
export const MODALITY_ORDER: Modality[] = ['REMOTE', 'HYBRID', 'ONSITE', 'UNKNOWN'];

export const AXIS_TICK = { fill: CHART.axis, fontSize: 12 };
