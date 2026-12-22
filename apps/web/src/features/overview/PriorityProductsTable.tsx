import { DataTable } from '@/components/ui/DataTable';
import { useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowUpDown, AlertCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { buildScopedPath } from '@/lib/scope';
import {
  getEvidenceByIds,
  PRIORITY_PRODUCTS,
  type PriorityProductRow,
} from '@/features/overview/mockData';
import { useShellOverlays } from '@/components/layout/AppShell';

const columnHelper = createColumnHelper<PriorityProductRow>();

export function PriorityProductsTable() {
  const [searchParams] = useSearchParams();
  const { openEvidence, runId } = useShellOverlays();
  const [sorting, setSorting] = useState<SortingState>([{ id: 'negativeMentions', desc: true }]);

  const columns = useMemo(
    () => [
      columnHelper.accessor('name', {
        header: 'Product',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="min-w-0 py-1">
              <Link
                to={buildScopedPath(`/products/${row.productId}`, searchParams)}
                className="nexora-link block truncate text-[13px] font-medium"
              >
                {row.name}
              </Link>
              <span className="block truncate text-[11px] text-text-muted">{row.category}</span>
            </div>
          );
        },
      }),
      columnHelper.accessor('unitsSold', {
        header: 'Units Sold',
        cell: (info) => <span className="tabular-nums text-text-primary">{info.getValue()}</span>,
      }),
      columnHelper.accessor('avgRating', {
        header: 'Rating',
        cell: (info) => (
          <span className="tabular-nums text-text-primary">
            {info.getValue().toFixed(1)}{' '}
            <span className="text-[11px] text-text-muted">({info.row.original.reviewCount})</span>
          </span>
        ),
      }),
      columnHelper.accessor('mentionCount', {
        header: 'Mentions',
        cell: (info) => <span className="tabular-nums text-text-primary">{info.getValue()}</span>,
      }),
      columnHelper.accessor('negativeMentions', {
        header: 'Negative',
        cell: (info) => (
          <span className="tabular-nums font-medium text-danger-text">{info.getValue()}</span>
        ),
      }),
      columnHelper.accessor('topTheme', {
        header: 'Signal',
        cell: (info) => <span className="text-[12px] text-text-secondary">{info.getValue()}</span>,
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: (info) => {
          const row = info.row.original;
          if (row.status === 'needs-review') {
            return (
              <Badge tone="danger" icon={<AlertCircle className="size-3" strokeWidth={1.5} />}>
                {row.statusLabel}
              </Badge>
            );
          }
          if (row.status === 'sku-ambiguous' || row.status === 'concentrated') {
            return (
              <Badge tone="warning" icon={<AlertTriangle className="size-3" strokeWidth={1.5} />}>
                {row.statusLabel}
              </Badge>
            );
          }
          return (
            <Badge tone="positive" icon={<CheckCircle2 className="size-3" strokeWidth={1.5} />}>
              {row.statusLabel}
            </Badge>
          );
        },
      }),
      columnHelper.display({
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
                    cardId: `product-${row.productId}`,
                    title: row.name,
                    originPage: 'Overview · Priority Products',
                    runId,
                    denominatorLabel: `${row.unitsSold} units · ${row.reviewCount} reviews · ${row.mentionCount} social mentions`,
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
    [openEvidence, runId, searchParams],
  );

  const table = useReactTable({
    data: PRIORITY_PRODUCTS,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const numericColumnIds = new Set(['unitsSold', 'avgRating', 'mentionCount', 'negativeMentions']);

  return (
    <Card>
      <CardHeader
        title="Priority review queue"
        subtitle="Klik nama produk untuk membuka 6 tab detail. Jumlah mention sosial dan unit terjual tidak digabung menjadi satu pembagi."
        actions={
          <Link to={buildScopedPath('/products', searchParams)}>
            <Button variant="secondary" size="sm">
              Open Products
            </Button>
          </Link>
        }
      />

      <div className="overflow-x-auto">
        <DataTable className="w-full min-w-[780px] border-collapse text-[13px]">
          <thead className="sticky top-0 bg-bg-surface text-text-secondary">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="h-9 border-b border-separator">
                {headerGroup.headers.map((header) => {
                  const isNumeric = numericColumnIds.has(header.id);
                  const canSort = header.column.getCanSort();
                  return (
                    <th
                      key={header.id}
                      className={[
                        'px-4 font-medium whitespace-nowrap',
                        isNumeric ? 'text-end' : 'text-start',
                      ].join(' ')}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={[
                            'inline-flex items-center gap-1 hover:text-text-primary cursor-pointer',
                            isNumeric ? 'flex-row-reverse' : '',
                          ].join(' ')}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="size-3 text-text-muted" strokeWidth={1.5} />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                className="h-[52px] border-b border-separator last:border-b-0 hover:bg-bg-surface transition-colors"
              >
                {row.getVisibleCells().map((cell) => {
                  const isNumeric = numericColumnIds.has(cell.column.id);
                  return (
                    <td
                      key={cell.id}
                      className={[
                        'px-4 align-middle',
                        isNumeric ? 'text-end' : 'text-start',
                        cell.column.id === 'actions' ? 'w-[140px] text-end' : '',
                      ].join(' ')}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
    </Card>
  );
}
