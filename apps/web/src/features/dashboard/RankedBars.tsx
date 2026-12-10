import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatNumber } from '../../lib/format';
import { AXIS_TICK, CHART } from './chart-theme';
import { DataTable, TooltipBox } from './Panel';

export interface RankedItem {
  label: string;
  value: number;
  /** Extra tooltip line, e.g. the share of jobs. */
  detail?: string;
}

interface RankedBarsProps {
  items: RankedItem[];
  /** What `value` counts, for the tooltip and the screen-reader table. */
  unit: string;
  caption: string;
}

const ROW_HEIGHT = 30;
const LABEL_WIDTH = 132;

interface BarTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: RankedItem }>;
  unit: string;
}

function BarTooltip({ active, payload, unit }: BarTooltipProps) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;
  const lines = [`${formatNumber(item.value)} ${unit}`];
  if (item.detail) lines.push(item.detail);
  return <TooltipBox title={item.label} lines={lines} />;
}

/** Horizontal ranking in one color: the order carries the meaning, the bar the size. */
export function RankedBars({ items, unit, caption }: RankedBarsProps) {
  return (
    <>
      <div style={{ height: items.length * ROW_HEIGHT + 8 }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={items}
            layout="vertical"
            margin={{ top: 0, right: 40, bottom: 0, left: 0 }}
          >
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="label"
              width={LABEL_WIDTH}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              interval={0}
            />
            <Tooltip
              cursor={{ fill: CHART.grid, opacity: 0.5 }}
              content={<BarTooltip unit={unit} />}
            />
            <Bar
              dataKey="value"
              fill={CHART.series}
              barSize={14}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="value"
                position="right"
                fill={CHART.axis}
                fontSize={12}
                formatter={(value) => formatNumber(Number(value))}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption={caption}
        headers={['Nombre', unit]}
        rows={items.map((item) => [item.label, item.value])}
      />
    </>
  );
}
