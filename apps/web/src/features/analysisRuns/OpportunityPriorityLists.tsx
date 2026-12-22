import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';

type Priority = components['schemas']['AnalysisOpportunityPriority'];
export const opportunityStatusLabel = {
  'not-connected': 'Katalog belum terhubung',
  'partial-import': 'Impor parsial atau cakupan belum dikonfirmasi',
  'ambiguous-pair': 'Pasangan varian ambigu',
  'sku-matched': 'SKU cocok',
  'complete-no-match': 'Katalog lengkap tanpa pasangan',
};
export const effortLabel = { low: 'Rendah', medium: 'Sedang', high: 'Tinggi' };
const numeric = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });

export function OpportunityPriorityLists({ items, timezone, open }: {
  items: Priority[]; timezone: string; open: (entry: Priority) => void;
}) {
  const displayDate = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: timezone });
  return <>
    <p className="text-xs text-text-muted">Prioritas otomatis mengikuti jumlah sumber independen, kecocokan SKU, upaya uji, lalu bukti terbaru. Utas yang sama dihitung sekali.</p>
    <div className="grid gap-3 xl:grid-cols-2">
      {(['ready', 'monitor'] as const).map((bucket) => {
        const ordered = items.filter((entry) => entry.bucket === bucket);
        return <Card key={bucket}>
          <CardHeader title={bucket === 'ready' ? 'Daftar Ready to test' : 'Monitor List'} />
          <CardBody>
            {ordered.length === 0 ? <p className="text-sm text-text-muted">
              {bucket === 'ready' ? 'Belum ada peluang tersimpan yang siap diuji.' : 'Belum ada peluang tersimpan yang perlu dipantau.'}
            </p> : <ol className="list-decimal space-y-3 ps-5 text-sm">
              {ordered.map((entry) => <li key={entry.id} className="ps-1">
                <Button size="sm" onClick={() => open(entry)}>{entry.product_name} · {numeric.format(Number(entry.amount_ml))} ml</Button>
                <p className="break-words">{numeric.format(entry.demand_count)} / {numeric.format(entry.sample_count)} percakapan · {numeric.format(entry.independent_sources)} sumber independen</p>
                <p className="text-xs text-text-muted">{opportunityStatusLabel[entry.status]} · Upaya {entry.effort ? effortLabel[entry.effort].toLowerCase() : 'belum dinilai'}
                  {entry.latest_evidence_at && ` · ${displayDate.format(new Date(entry.latest_evidence_at))}`}
                </p>
                {entry.concentrated && <p>Terkonsentrasi pada satu utas</p>}
                {entry.monitor_reason && <p className="break-words">{entry.monitor_reason}</p>}
                {entry.override_reason && <p className="break-words">Alasan prioritas manual · {entry.override_reason}</p>}
              </li>)}
            </ol>}
          </CardBody>
        </Card>;
      })}
    </div>
  </>;
}
