import { StreamActivity } from './StreamActivity';
import { isInStreamPeriod } from './streamDates';
import { DataTable } from '@/components/ui/DataTable';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowUpDown } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds } from '@/features/overview/mockData';
import {
  SOCIAL_STREAM_ROWS,
  type SocialPlatform,
  type SocialStreamRow,
  type StreamSentiment,
} from '@/features/streams/mockStreamsData';

const col = createColumnHelper<SocialStreamRow>();

function metric(value: number | null) {
  // null = field not provided by source; 0 = real zero (PRD §4.5)
  if (value === null) return <span className="text-text-disabled" title="Not provided by source">—</span>;
  return <span className="tabular-nums text-text-primary">{value.toLocaleString('id-ID')}</span>;
}

export function SocialStreamPage() {
  const { openEvidence, runId, scope: { period } } = useShellOverlays();
  const [kind, setKind] = useState<'all' | 'reply'>('all');
  const [platform, setPlatform] = useState<'all' | SocialPlatform>('all');
  const [sentiment, setSentiment] = useState<'all' | StreamSentiment>('all');
  const [sorting, setSorting] = useState<SortingState>([]);

  const data = useMemo(
    () =>
      SOCIAL_STREAM_ROWS.filter((r) => {
        if (kind === 'reply' && r.kind !== 'reply') return false;
        if (platform !== 'all' && r.platform !== platform) return false;
        if (sentiment !== 'all' && r.sentiment !== sentiment) return false;
        return isInStreamPeriod(r.postedAt, period);
      }),
    [kind, platform, sentiment, period],
  );

  const columns = useMemo(
    () => [
      col.accessor('content', {
        header: 'Content',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="max-w-[360px] py-1">
              <p className="line-clamp-2 text-[13px] text-text-primary">{info.getValue()}</p>
              <p className="mt-0.5 text-[11px] text-text-muted">
                {row.platform} · {row.kind} ·{' '}
                {row.account ?? <span title="Profile unavailable">Profile unavailable</span>} · {row.postedAt}
              </p>
            </div>
          );
        },
      }),
      col.accessor('monitoredObject', {
        header: 'Monitored object',
        cell: (info) => <span className="text-[12px] text-text-secondary">{info.getValue()}</span>,
      }),
      col.accessor('views', { header: 'Views', cell: (i) => metric(i.getValue()) }),
      col.accessor('likes', { header: 'Likes', cell: (i) => metric(i.getValue()) }),
      col.accessor('replies', { header: 'Replies', cell: (i) => metric(i.getValue()) }),
      col.accessor('shares', { header: 'Shares', cell: (i) => metric(i.getValue()) }),
      col.accessor('sentiment', {
        header: 'Sentiment',
        cell: (info) => {
          const v = info.getValue();
          return (
            <Badge tone={v === 'positive' ? 'positive' : v === 'negative' ? 'danger' : 'neutral'}>{v}</Badge>
          );
        },
      }),
      col.accessor('affiliate', {
        header: 'Affiliate status',
        cell: (info) => {
          const v = info.getValue();
          if (v === 'unknown') return <Badge tone="warning">Unknown</Badge>;
          return <Badge tone="neutral">{v === 'affiliate' ? 'Affiliate' : 'Organic'}</Badge>;
        },
      }),
      col.display({
        id: 'actions',
        header: '',
        cell: (info) => {
          const row = info.row.original;
          return (
            <Button
              variant="secondary"
              size="sm"
              onClick={(event) =>
                openEvidence(
                  {
                    cardId: `social-${row.id}`,
                    title: `${row.platform} ${row.kind} · ${row.monitoredObject}`,
                    originPage: 'Social Stream',
                    runId,
                    denominatorLabel: `1 source record · ${row.platform}`,
                    records: getEvidenceByIds(row.evidenceIds),
                  },
                  event.currentTarget,
                )
              }
            >
              View Evidence
            </Button>
          );
        },
      }),
    ],
    [openEvidence, runId],
  );

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const numeric = new Set(['views', 'likes', 'replies', 'shares']);

  return (
    <div className="space-y-5">
      <PageHeader>
        <div>
          <PageTitle>
            Social Stream
          </PageTitle>
          <p className="mt-1 text-[13px] text-text-secondary">
            Telusuri post, komentar, akun, dan engagement sampai ke rekaman sumber.
          </p>
        </div>
        <Badge tone="simulated">Simulated</Badge>
      </PageHeader>

      <Card>
        <div className="flex flex-wrap items-center gap-2 p-2">
          <SegmentedControl
            ariaLabel="Content type"
            value={kind}
            options={[
              { value: 'all', label: 'All' },
              { value: 'reply', label: 'Replies' },
            ]}
            onChange={setKind}
            size="xs"
          />
          <select
            aria-label="Filter by platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value as 'all' | SocialPlatform)}
            className="min-h-11 md:min-h-[var(--workspace-control-height)] rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary"
          >
            <option value="all">All platforms</option>
            <option value="TikTok">TikTok</option>
            <option value="Instagram">Instagram</option>
            <option value="X">X</option>
          </select>
          <select
            aria-label="Filter by sentiment"
            value={sentiment}
            onChange={(e) => setSentiment(e.target.value as 'all' | StreamSentiment)}
            className="min-h-11 md:min-h-[var(--workspace-control-height)] rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary"
          >
            <option value="all">All sentiment</option>
            <option value="positive">Positive</option>
            <option value="neutral">Neutral</option>
            <option value="negative">Negative</option>
          </select>
          <span className="ml-auto tabular-nums text-[12px] text-text-muted">{data.length} records</span>
        </div>
        <StreamActivity rows={data} />
        <div className="overflow-x-auto">
          <DataTable className="w-full min-w-[980px] border-collapse text-[13px]">
            <thead className="bg-bg-surface text-text-secondary">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="h-9 border-b border-separator">
                  {hg.headers.map((h) => {
                    const isNum = numeric.has(h.id);
                    const sort = h.column.getIsSorted();
                    return (
                      <th key={h.id} aria-sort={sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : undefined} className={['px-4 font-medium whitespace-nowrap', isNum ? 'text-end' : 'text-start'].join(' ')}>
                        {h.isPlaceholder ? null : h.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={h.column.getToggleSortingHandler()}
                            className={['inline-flex items-center gap-1 cursor-pointer hover:text-text-primary', isNum ? 'flex-row-reverse' : ''].join(' ')}
                          >
                            {flexRender(h.column.columnDef.header, h.getContext())}
                            <ArrowUpDown className="size-3 text-text-muted" strokeWidth={1.5} />
                          </button>
                        ) : (
                          flexRender(h.column.columnDef.header, h.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-8 text-center text-[13px] text-text-muted">
                    Tidak ada rekaman setelah filter diterapkan.
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="border-b border-separator last:border-b-0 hover:bg-bg-surface">
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className={['px-4 py-2 align-middle', numeric.has(cell.column.id) ? 'text-end' : 'text-start'].join(' ')}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </DataTable>
        </div>
      </Card>
      <p className="text-[12px] text-text-muted">
        Tanda &ldquo;—&rdquo; berarti field tidak disediakan sumber; angka <span className="tabular-nums">0</span> adalah nilai nol sebenarnya. Status afiliasi tanpa atribut ditulis Unknown, bukan organik (SL-13).
      </p>
    </div>
  );
}
