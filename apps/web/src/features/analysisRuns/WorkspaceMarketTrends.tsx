import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { AnalysisEvidence, type EvidenceContext } from './AnalysisEvidence';
import { AnalysisRunSelection } from './AnalysisRunSelection';

const input = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const number = new Intl.NumberFormat('id-ID');
const percent = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 1 });
const delta = new Intl.NumberFormat('id-ID', { signDisplay: 'exceptZero', maximumFractionDigits: 1 });
const platformLabels = { x: 'X', tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' } as const;
type Platform = keyof typeof platformLabels;
type Sample = components['schemas']['AnalysisTrendSample'];

export function WorkspaceMarketTrends({ workspaceId, userId }: { workspaceId: string; userId: string }) {
  return <AnalysisRunSelection workspaceId={workspaceId} userId={userId} allowedScopes={['market', 'combined']}>
    {(runId, product) => <TrendRun key={`${runId}/${product}`} {...{ runId, product, workspaceId, userId }} />}
  </AnalysisRunSelection>;
}

function TrendRun({ workspaceId, userId, runId, product }: {
  workspaceId: string;
  userId: string;
  runId: string;
  product?: string;
}) {
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const topic = params.get('topic') ?? '';
  const rule = params.get('rule') ?? '';
  const platform = Object.keys(platformLabels).find((key) => key === params.get('platform')) as Platform | undefined;
  const exclude = params.get('without_dominant') === 'true';
  const [evidence, setEvidence] = useState<EvidenceContext>();
  const query = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, runId, 'trends', product, platform, topic, rule],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/trends', {
        params: { path: { workspaceId, runId }, query: { product, platform, topic: topic || undefined, rule: rule || undefined } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Run tidak tersedia atau izin sumber telah dicabut.' : 'Tren belum dapat dimuat.');
      return data;
    },
    retry: false,
    gcTime: 0,
    refetchInterval: 15_000,
  });
  const data = query.isError ? undefined : query.data;
  const dominant = data?.dominant_thread;
  const adjusted = exclude ? data?.without_dominant : null;
  const displayed = adjusted ?? data?.observed;
  const evidenceScope = { platform, rule: rule || undefined };
  const opportunityParams = new URLSearchParams(params);
  opportunityParams.delete('topic');
  opportunityParams.delete('without_dominant');
  if (data) {
    opportunityParams.set('run', data.run.id);
    opportunityParams.set('mode', data.run.scope);
  }
  if (adjusted && dominant) {
    opportunityParams.set('exclude_thread', dominant.thread_reference);
    opportunityParams.set('exclude_thread_platform', dominant.platform);
  }

  function update(values: Record<string, string>) {
    setEvidence(undefined);
    setParams((prior) => {
      const next = new URLSearchParams(prior);
      for (const [key, value] of Object.entries(values)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  }

  function openEvidence(label: string, period: '' | 'previous', topicOnly: boolean) {
    setEvidence({
      ...evidenceScope,
      title: label,
      period,
      topic: topicOnly ? topic : undefined,
      exclude_thread: adjusted && dominant ? dominant.thread_reference : undefined,
      exclude_thread_platform: adjusted && dominant ? dominant.platform : undefined,
    });
  }

  return <div className="space-y-3">
    <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
      event.preventDefault();
      const nextTopic = new FormData(event.currentTarget).get('topic')?.toString().trim() ?? '';
      update({ topic: nextTopic, without_dominant: '' });
    }}>
      <label className="grid min-w-0 gap-1 text-xs">Topik
        <input key={topic} name="topic" defaultValue={topic} maxLength={200} className={input} placeholder="Contoh: mini" required />
      </label>
      <Button type="submit">Bandingkan topik</Button>
      <label className="grid min-w-0 gap-1 text-xs">Platform
        <select className={input} value={platform ?? ''} onChange={(event) => update({ platform: event.target.value, rule: '', without_dominant: '' })}>
          <option value="">Semua platform</option>
          {Object.entries(platformLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-xs">Aturan sampel
        <select className={`${input} max-w-xs`} value={rule} onChange={(event) => update({ rule: event.target.value, without_dominant: '' })}>
          <option value="">Semua mention terpantau</option>
          {rule && !data?.rules.some(({ id }) => id === rule) && <option value={rule}>Aturan dari tautan</option>}
          {data?.rules.map(({ id, term, platform }) => <option key={id} value={id}>{term} · {platform}</option>)}
        </select>
      </label>
    </form>
    {query.isPending && <p role="status" className="text-sm">Memuat sampel tren…</p>}
    {query.isError && <p role="alert" className="text-sm">{query.error.message}</p>}
    {data && !topic && <p className="text-sm text-text-muted">Masukkan frasa yang ingin dicari dalam teks mention.</p>}
    {data && topic && displayed && <>
      <Card>
        <CardHeader title={`Tren “${topic}”`} subtitle="Pangsa dihitung dari mention yang memuat frasa dibagi semua mention dalam sampel." />
        <CardBody className="space-y-3">
          {dominant ? <div className="space-y-2">
            <p className="break-all text-sm">
              Utas dominan · {platformLabels[dominant.platform]} · {dominant.thread_reference} · {number.format(dominant.topic_mentions)} dari {number.format(data.observed.current.topic_mentions)} mention topik.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={Boolean(adjusted)} onChange={(event) => update({ without_dominant: event.target.checked ? 'true' : '' })} />
                Keluarkan utas dominan
              </label>
              <Button size="sm" variant="secondary" onClick={() => setEvidence({
                ...evidenceScope, title: 'Utas dominan · Periode run', period: '',
                thread: dominant.thread_reference, thread_platform: dominant.platform,
              })}>Bukti utas dominan</Button>
            </div>
          </div> : <p className="text-sm text-text-muted">Konsentrasi belum terukur. Mention topik pada periode run belum terhubung ke utas.</p>}
          <div className="overflow-x-auto">
            <DataTable className="min-w-[540px] text-left text-sm">
              <thead><tr><th scope="col">Periode</th><th scope="col">Jumlah</th><th scope="col">Pangsa</th><th scope="col">Bukti</th></tr></thead>
              <tbody>
                <TrendPeriod label="Pembanding" dates={`${data.previous_from} – ${data.previous_through}`} sample={displayed.previous}
                  onEvidence={(onlyTopic) => openEvidence(onlyTopic ? 'Topik · Periode pembanding' : 'Sampel · Periode pembanding', 'previous', onlyTopic)} />
                <TrendPeriod label="Run" dates={`${data.run.from_date} – ${data.run.through_date}`} sample={displayed.current}
                  onEvidence={(onlyTopic) => openEvidence(onlyTopic ? 'Topik · Periode run' : 'Sampel · Periode run', '', onlyTopic)} />
              </tbody>
            </DataTable>
          </div>
          {displayed.comparable ? <p role="status" className="text-sm">
            Perubahan · {delta.format(displayed.current.topic_mentions - displayed.previous.topic_mentions)} mention topik · {delta.format(100 * (
              displayed.current.topic_mentions / displayed.current.mentions - displayed.previous.topic_mentions / displayed.previous.mentions
            ))} poin persentase.
          </p> : <p role="status" className="text-sm">Perbandingan belum tersedia karena cakupan sumber pada kedua periode berbeda atau sampel kosong.</p>}
          <p className="text-xs text-text-muted">
            Sumber dengan mention · {number.format(displayed.previous.sources)} pada pembanding, {number.format(displayed.current.sources)} pada run, {number.format(displayed.shared_sources)} pada keduanya.
          </p>
          <p className="text-xs text-text-muted">
            Mention topik dengan ID utas pada periode run · {number.format(displayed.current.linked_topic_mentions)} dari {number.format(displayed.current.topic_mentions)}.
          </p>
          <p className="text-xs text-text-muted">
            ID kampanye tercatat pada {number.format(displayed.previous.campaign_mentions)} mention pembanding dan {number.format(displayed.current.campaign_mentions)} mention run. Perubahan promosi memerlukan konfirmasi.
          </p>
        </CardBody>
      </Card>
      <Link to={`/opportunities?${opportunityParams}`} className="nexora-link text-sm">Buka Opportunity Discovery</Link>
      {evidence && <AnalysisEvidence {...{ workspaceId, userId, runId, product }} kind="mention" timezone={data.run.timezone}
        context={evidence} close={() => setEvidence(undefined)} />}
    </>}
  </div>;
}

function TrendPeriod({ label, dates, sample, onEvidence }: {
  label: string;
  dates: string;
  sample: Sample;
  onEvidence: (onlyTopic: boolean) => void;
}) {
  return <tr>
    <th scope="row">{label}<span className="block whitespace-nowrap text-xs font-normal text-text-muted">{dates}</span></th>
    <td className="tabular-nums">{number.format(sample.topic_mentions)} / {number.format(sample.mentions)}</td>
    <td className="tabular-nums">{sample.mentions > 0 ? percent.format(sample.topic_mentions / sample.mentions) : '—'}</td>
    <td>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" disabled={!sample.topic_mentions} onClick={() => onEvidence(true)}>Bukti topik</Button>
        <Button size="sm" variant="ghost" disabled={!sample.mentions} onClick={() => onEvidence(false)}>Bukti sampel</Button>
      </div>
    </td>
  </tr>;
}
