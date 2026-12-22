import { DataTable } from '@/components/ui/DataTable';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { useState } from 'react';
import { AlertTriangle, Download, Pause, Play } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import {
  DELIVERY_HISTORY,
  INITIAL_REPORTS,
  STORE_COMPARISON_CSV_ROWS,
  type ReportSchedule,
} from '@/features/management/mockManagementData';

function downloadStoreComparisonCsv() {
  const csv = STORE_COMPARISON_CSV_ROWS.map((row) =>
    row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','),
  ).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nexora-store-comparison.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const [reports, setReports] = useState<ReportSchedule[]>(INITIAL_REPORTS);

  const toggle = (id: string) =>
    setReports((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: r.status === 'Active' ? 'Paused' : 'Active' } : r)),
    );

  return (
    <div className="space-y-5">
      <PageHeader>
        <div>
          <PageTitle>
            Reports
          </PageTitle>
          <p className="mt-1 text-[13px] text-text-secondary">
            Tinjau dan unduh perbandingan toko dalam CSV, serta kelola jadwal pemantauan.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="simulated">Simulated</Badge>
          <Button variant="primary" size="sm" onClick={downloadStoreComparisonCsv}>
            <Download className="size-3.5" strokeWidth={1.5} />
            <span>Download CSV</span>
          </Button>
        </div>
      </PageHeader>

      <Card>
        <CardHeader
          title="Store comparison (export preview)"
          subtitle="Mengikuti filter aktif. Ekspor memeriksa izin Owner/Editor berizin saat diminta."
        />
        <div className="overflow-x-auto">
          <DataTable className="w-full min-w-[640px] border-collapse text-[13px]">
            <thead className="bg-bg-surface text-text-secondary">
              <tr className="h-9 border-b border-separator">
                {STORE_COMPARISON_CSV_ROWS[0].map((h, i) => (
                  <th key={h} className={['px-4 font-medium whitespace-nowrap', i < 2 ? 'text-start' : 'text-end'].join(' ')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {STORE_COMPARISON_CSV_ROWS.slice(1).map((row) => (
                <tr key={row[0]} className="h-10 border-b border-separator last:border-b-0">
                  {row.map((cell, i) => (
                    <td key={i} className={['px-4', i < 2 ? 'text-start text-text-primary' : 'text-end tabular-nums text-text-secondary'].join(' ')}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Monitoring schedules & alerts"
          subtitle="Atur produk, pemicu, jadwal, zona waktu, dan penerima."
        />
        <div className="overflow-x-auto">
          <DataTable className="w-full min-w-[860px] border-collapse text-[13px]">
            <thead className="bg-bg-surface text-text-secondary">
              <tr className="h-9 border-b border-separator">
                <th className="px-4 text-start font-medium">Report</th>
                <th className="px-4 text-start font-medium">Trigger</th>
                <th className="px-4 text-start font-medium">Schedule &amp; TZ</th>
                <th className="px-4 text-start font-medium">Recipients</th>
                <th className="px-4 text-start font-medium">Status</th>
                <th className="px-4 text-end font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id} className="border-b border-separator last:border-b-0">
                  <td className="px-4 py-3 align-top">
                    <span className="block font-medium text-text-primary">{r.name}</span>
                    <span className="block text-[11px] text-text-muted">{r.product}</span>
                    {r.sourceDelayed ? (
                      <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-warning-text">
                        <AlertTriangle className="size-3" strokeWidth={1.5} />
                        Sumber terlambat: hanya status sinkronisasi, tanpa kesimpulan perubahan pasar (AI-14)
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 align-top text-text-secondary">{r.trigger}</td>
                  <td className="px-4 py-3 align-top text-text-secondary">
                    {r.schedule} <span className="text-text-muted">({r.timezone})</span>
                  </td>
                  <td className="px-4 py-3 align-top text-[12px] text-text-secondary">{r.recipients}</td>
                  <td className="px-4 py-3 align-top">
                    <Badge tone={r.status === 'Active' ? 'positive' : 'neutral'}>{r.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-end align-top">
                    <Button variant="secondary" size="sm" onClick={() => toggle(r.id)}>
                      {r.status === 'Active' ? (
                        <Pause className="size-3.5" strokeWidth={1.5} />
                      ) : (
                        <Play className="size-3.5" strokeWidth={1.5} />
                      )}
                      <span>{r.status === 'Active' ? 'Pause' : 'Resume'}</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </Card>

      <Card>
        <CardHeader title="Delivery history" />
        <ul className="divide-y divide-separator">
          {DELIVERY_HISTORY.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px]">
              <span className="text-text-primary">{d.report}</span>
              <span className="flex items-center gap-2">
                <span className="tabular-nums text-[12px] text-text-muted">{d.at}</span>
                <Badge tone={d.result === 'Delivered' ? 'positive' : 'warning'}>{d.result}</Badge>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
