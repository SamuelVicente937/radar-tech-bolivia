import type { SkillTrend, TrendsResponse, WeekPoint } from '@radar/shared';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatNumber, formatWeek } from '../../lib/format';
import { AXIS_TICK, CHART } from './chart-theme';
import { DataTable, TooltipBox } from './Panel';

interface WeekTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: WeekPoint }>;
  unit: string;
}

function WeekTooltip({ active, payload, unit }: WeekTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <TooltipBox
      title={`Semana del ${formatWeek(point.weekStart)}`}
      lines={[`${formatNumber(point.count)} ${unit}`]}
    />
  );
}

function JobsLine({ points }: { points: WeekPoint[] }) {
  return (
    <div className="h-56" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis
            dataKey="weekStart"
            tickFormatter={formatWeek}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: CHART.grid }}
            minTickGap={24}
          />
          <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ stroke: CHART.axis, strokeDasharray: '3 3' }}
            content={<WeekTooltip unit="ofertas" />}
          />
          <Line
            type="linear"
            dataKey="count"
            stroke={CHART.series}
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
            activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** One small chart per skill, same color and scale, instead of five colors on one chart. */
function SkillSparkline({ skill, max }: { skill: SkillTrend; max: number }) {
  const total = skill.points.reduce((sum, point) => sum + point.count, 0);
  return (
    <li className="min-w-0">
      <p className="flex items-baseline justify-between gap-2 text-sm">
        <span className="truncate font-medium">{skill.name}</span>
        <span className="tabular-nums text-slate-600 dark:text-slate-400">{total}</span>
      </p>
      <div className="h-12" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={skill.points} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
            <YAxis hide domain={[0, max]} />
            <Tooltip
              cursor={{ stroke: CHART.axis, strokeDasharray: '3 3' }}
              content={<WeekTooltip unit="ofertas" />}
            />
            <Line
              type="linear"
              dataKey="count"
              stroke={CHART.series}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
              activeDot={{ r: 4, stroke: CHART.surface, strokeWidth: 2 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </li>
  );
}

interface TrendsChartProps {
  trends: TrendsResponse;
}

export function TrendsChart({ trends }: TrendsChartProps) {
  const max = Math.max(1, ...trends.skills.flatMap((skill) => skill.points.map((p) => p.count)));
  return (
    <div className="space-y-6">
      <JobsLine points={trends.jobs} />
      <DataTable
        caption="Ofertas publicadas por semana"
        headers={['Semana', 'Ofertas']}
        rows={trends.jobs.map((point) => [point.weekStart, point.count])}
      />
      {trends.skills.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">Skills más pedidas, semana a semana</h3>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
            {trends.skills.map((skill) => (
              <SkillSparkline key={skill.slug} skill={skill} max={max} />
            ))}
          </ul>
          <DataTable
            caption="Ofertas por semana de cada skill"
            headers={['Skill', ...trends.jobs.map((point) => point.weekStart)]}
            rows={trends.skills.map((skill) => [skill.name, ...skill.points.map((p) => p.count)])}
          />
        </div>
      )}
    </div>
  );
}
