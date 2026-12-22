import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';

type Threads = components['schemas']['AnalysisThreads'];
export type ContributionGroup = {
  platform: Threads['items'][number]['platform'];
  reference: string;
  source?: string;
  mentions: number;
};
type Summary = Omit<Threads, 'items'> & { items: ContributionGroup[] };
const count = new Intl.NumberFormat('id-ID');
const percentage = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 1 });

export function ContributionList({ summary, page, selected, busy, label, empty, onPageChange, onSelect }: {
  summary: Summary;
  page: number;
  selected?: ContributionGroup;
  busy: boolean;
  label: string;
  empty: string;
  onPageChange: (page: number) => void;
  onSelect: (group?: ContributionGroup) => void;
}) {
  if (summary.mentions === 0) return null;

  const pages = Math.ceil(summary.total / summary.page_size);
  return <section aria-label={`Kontribusi ${label.toLowerCase()}`} className="space-y-2 border-y border-separator p-3 text-sm">
    <h2 className="font-medium">Kontribusi {label.toLowerCase()}</h2>
    <p className="text-xs text-text-muted">
      Cakupan · {count.format(summary.linked)} dari {count.format(summary.mentions)} mention terhubung.
    </p>
    {summary.linked === 0 ? <p className="text-xs text-text-muted">{empty}</p> : <>
      <ul className="grid gap-1">
        {summary.items.map((group) => {
          const active = selected?.platform === group.platform && selected.reference === group.reference && selected.source === group.source;
          return <li key={JSON.stringify([group.platform, group.source, group.reference])} className="min-w-0">
            <Button size="sm" variant="ghost" className="w-full min-w-0 justify-between gap-3 text-left aria-pressed:bg-bg-sunken aria-pressed:font-semibold"
              aria-pressed={active} onClick={() => onSelect(active ? undefined : group)}>
              <span className="min-w-0 break-all whitespace-normal">{group.platform} · {group.reference}{group.source && ` · ${group.source}`}</span>
              <span className="shrink-0 tabular-nums">{count.format(group.mentions)} mention · {percentage.format(group.mentions / summary.mentions)}</span>
            </Button>
          </li>;
        })}
      </ul>
      {(pages > 1 || selected) && <div className="flex flex-wrap items-center gap-2">
        {pages > 1 && <>
          <Button size="sm" disabled={busy || page === 1} onClick={() => onPageChange(page - 1)}>{label} sebelumnya</Button>
          <span className="text-xs tabular-nums">{page}/{pages}</span>
          <Button size="sm" disabled={busy || page >= pages} onClick={() => onPageChange(page + 1)}>{label} berikutnya</Button>
        </>}
        {selected && <Button size="sm" onClick={() => onSelect(undefined)}>Kembali ke semua rekaman</Button>}
      </div>}
    </>}
  </section>;
}
