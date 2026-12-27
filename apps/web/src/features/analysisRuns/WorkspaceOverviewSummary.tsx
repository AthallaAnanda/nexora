import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { components } from '@/api/schema';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ChartPlot } from '@/components/ui/ChartPlot';
import { CHART_AXIS_LABEL, CHART_GRID_LINE, CHART_TOOLTIP, NEXORA_CHART_COLORS } from '@/lib/echarts-theme';
import { voiceAspect } from './voiceAspects';

type Result = components['schemas']['AnalysisResult'];
type Source = 'sale' | 'review' | 'mention';

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

function ActivityPlot({ daily, totals }: Pick<Result, 'daily' | 'totals'>) {
  const option = useMemo(() => ({
    animation: false,
    color: [...NEXORA_CHART_COLORS.categorical],
    grid: { top: 16, right: 12, bottom: 44, left: 36 },
    legend: { bottom: 0 },
    tooltip: { ...CHART_TOOLTIP, trigger: 'axis' },
    xAxis: { type: 'category', data: daily.map((row) => row.day), axisLabel: CHART_AXIS_LABEL },
    yAxis: { type: 'value', axisLabel: CHART_AXIS_LABEL, splitLine: CHART_GRID_LINE, minInterval: 1 },
    series: [
      ...(totals.sales_rows > 0 ? [{ name: 'Unit CSV', type: 'bar', data: daily.map((row) => row.units) }] : []),
      ...(totals.mentions > 0 ? [{ name: 'Mention', type: 'line', data: daily.map((row) => row.mentions) }] : []),
      ...(totals.reviews > 0 ? [{ name: 'Ulasan', type: 'line', data: daily.map((row) => row.reviews) }] : []),
    ],
  }), [daily, totals]);

  return <ChartPlot option={option} label="Aktivitas per hari dengan data" className="h-56" />;
}

export function WorkspaceOverviewSummary({ result, resultScope, openEvidence }: {
  result: Result;
  resultScope: URLSearchParams;
  openEvidence: (kind: Source) => void;
}) {
  const { totals, daily, voice } = result;
  const metrics: { label: string; value: number; source: Source; detail: string }[] = [];
  if (totals.mentions > 0) metrics.push({
    label: 'Mention', value: totals.mentions, source: 'mention',
    detail: totals.comparison_available
      ? `Periode sebelumnya: ${number.format(totals.previous_mentions)} mention`
      : 'Rekaman sesuai aturan pemantauan',
  });
  if (totals.reviews > 0) metrics.push({
    label: 'Ulasan', value: totals.reviews, source: 'review',
    detail: totals.average_rating != null
      ? `Rating ${number.format(totals.average_rating)} dari ${number.format(totals.rated_reviews)} ulasan dengan rating`
      : 'Rating belum tersedia pada ulasan ini',
  });
  if (totals.sales_rows > 0) metrics.push({
    label: 'Unit CSV', value: totals.units, source: 'sale',
    detail: `${number.format(totals.sales_rows)} baris · unit dilaporkan pada CSV`,
  });
  if (metrics.length === 0) return null;

  const themes = voice?.themes.slice(0, 3) ?? [];

  return (
    <div className="space-y-4">
      <section aria-label="Ringkasan data" className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
        {metrics.map(({ label, value, source, detail }) => (
          <button key={source} type="button" onClick={() => openEvidence(source)}
            className="min-w-0 rounded-[var(--radius-card)] border border-separator bg-bg-page p-4 text-start hover:bg-bg-surface focus-visible:outline-2 focus-visible:outline-border-focus">
            <span className="block text-sm text-text-secondary">{label}</span>
            <span className="my-1 block text-2xl font-semibold tabular-nums">{number.format(value)}</span>
            <span className="block text-xs text-text-muted">{detail}</span>
          </button>
        ))}
      </section>

      <div className={themes.length && daily.length ? 'grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : 'space-y-4'}>
        {daily.length > 0 && <Card>
          <CardHeader title="Aktivitas harian" subtitle="Tanggal yang memiliki rekaman dalam hasil analisis ini." />
          <CardBody><ActivityPlot daily={daily} totals={totals} /></CardBody>
        </Card>}
        {themes.length > 0 && <Card>
          <CardHeader title="Tema pelanggan" actions={<Link className="nexora-link text-sm" to={`/voice?${resultScope}`}>Lihat Customer Voice</Link>} />
          <ul className="divide-y divide-separator px-4">
            {themes.map(({ aspect, product_id, product_name, mentions, reviews }) => (
              <li key={`${product_id}/${aspect}`} className="py-2.5">
                <p className="text-sm font-medium">{voiceAspect(aspect).label}</p>
                {product_name && <p className="text-xs text-text-secondary">{product_name}</p>}
                <p className="text-xs text-text-muted">{number.format(mentions)} mention · {number.format(reviews)} ulasan</p>
              </li>
            ))}
          </ul>
        </Card>}
      </div>
    </div>
  );
}
