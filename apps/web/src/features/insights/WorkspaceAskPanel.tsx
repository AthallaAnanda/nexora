import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { AnalysisEvidence } from '@/features/analysisRuns/AnalysisEvidence';

type Report = components['schemas']['InsightReport'];
type Answer = components['schemas']['AskInsightAnswer'];
type Config = components['schemas']['InsightConfiguration'];
type Evidence = components['schemas']['InsightEvidence'];
type Turn = { question: string; scopeKey: string; answer: Answer };
const social = { x: 'X', tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' };
const marketplaces = { shopee: 'Shopee', tiktok_shop: 'TikTok Shop', tokopedia: 'Tokopedia' };
const channels: Record<string, string> = { ...social, ...marketplaces };
const sections = { observation: 'Observation', evidence: 'Bukti', hypothesis: 'Hypothesis', test: 'Suggested Test', unsupported: 'Metrik snapshot' };
const field = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm';
const numeric = new Intl.NumberFormat('id-ID');

function contextLine(report: Report) {
  return [report.product.name, report.competitor?.name, report.store?.name, channels[report.configuration.platform ?? '']]
    .filter(Boolean).join(' · ');
}

export function WorkspaceAskPanel({ workspaceId, userId, base, close }: {
  workspaceId: string; userId: string; base: Report; close: () => void;
}) {
  const cache = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [configuration, setConfiguration] = useState(base.configuration);
  const [editing, setEditing] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [denied, setDenied] = useState(false);
  const [history, setHistory] = useState<Turn[]>([]);
  const [proof, setProof] = useState<{ evidence: Evidence; title: string }>();
  const path = { workspaceId, runId: base.run.id };
  const context = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, base.run.id, 'insight-context'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/insights', { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data || !('products' in data)) throw new Error('Run atau bukti sumber sudah tidak tersedia.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  const ask = useMutation({
    mutationFn: async ({ question, scope }: { question: string; scope: Config }) => {
      const scopeKey = JSON.stringify(scope);
      const latest = history.at(-1);
      const previous = latest?.scopeKey === scopeKey ? latest.answer.focus : undefined;
      const controller = new AbortController();
      request.current = controller;
      try {
        const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/analysis-runs/{runId}/ask', {
          params: { path }, body: { question, configuration: scope, previous }, signal: controller.signal,
        });
        if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
        if (!data) {
          if ([401, 403, 404].includes(response.status)) {
            setHistory([]);
            setProof(undefined);
            setDenied(true);
          }
          throw new Error(response.status === 400 ? 'Periksa kembali pertanyaan dan konteks snapshot.' : 'Jawaban atau bukti sumber sudah tidak tersedia.');
        }
        return { question, scopeKey, answer: data };
      } finally {
        if (request.current === controller) request.current = null;
      }
    },
    onSuccess: (turn) => {
      setHistory((prior) => [...prior, turn]);
      setPrompt('');
    },
  });
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    return () => {
      request.current?.abort();
      element?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  const sourceOptions = configuration.kind === 'review' ? marketplaces : social;
  const product = context.data?.products.find((item) => item.product_id === configuration.product);
  const peer = context.data?.competitors.find((item) => item.product_id === configuration.competitor_product);
  const store = context.data?.stores.find((item) => item.store_id === configuration.store);
  const unavailable = denied || context.isError;
  function change(values: Partial<Config>) {
    setConfiguration((prior) => ({ ...prior, ...values }));
    ask.reset();
  }
  function openProof(evidence: Evidence | null, title: string) {
    if (evidence) setProof({ evidence, title });
  }

  return <dialog ref={dialog} onCancel={(event) => { event.preventDefault(); close(); }} aria-labelledby="workspace-ask-heading"
    className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl overflow-y-auto bg-bg-page p-4 text-text-primary backdrop:bg-bg-overlay">
    <header className="flex items-center justify-between gap-3 border-b border-separator pb-3">
      <h2 id="workspace-ask-heading" className="text-lg font-semibold">Ask AI</h2>
      <Button size="sm" onClick={close}>Tutup Ask AI</Button>
    </header>
    {unavailable ? <p role="alert" className="py-3 text-sm">Run atau bukti sumber sudah tidak tersedia.</p> : <>
      <div className="space-y-2 border-b border-separator py-3 text-sm">
        <p>{base.run.from_date} – {base.run.through_date} · {base.run.timezone}</p>
        <p>{product?.name ?? base.product.name}{peer && ` · ${peer.name}`}{store && ` · ${store.name}`}
          {' · '}{channels[configuration.platform ?? ''] ?? 'Semua kanal dalam sampel'}</p>
        <Button size="sm" aria-expanded={editing} onClick={() => setEditing((shown) => !shown)}>@ Konteks</Button>
        {editing && context.isSuccess && <fieldset disabled={ask.isPending} className="grid gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-sm"><span>Produk di panel</span>
            <select className={field} value={configuration.product} onChange={(event) => change({ product: event.target.value })}>
              {context.data.products.map((item) => <option key={item.product_id} value={item.product_id}>{item.name}</option>)}
            </select>
          </label>
          {configuration.template === 'competitor-comparison' && <label className="grid gap-1 text-sm"><span>Pembanding di panel</span>
            <select className={field} value={configuration.competitor_product ?? ''} onChange={(event) => change({ competitor_product: event.target.value })}>
              {context.data.competitors.map((item) => <option key={item.product_id} value={item.product_id}>{item.name}</option>)}
            </select>
          </label>}
          <label className="grid gap-1 text-sm"><span>Kanal di panel</span>
            <select className={field} value={configuration.platform ?? ''} onChange={(event) => change({ platform: event.target.value || undefined, store: undefined })}>
              <option value="">Semua kanal</option>
              {Object.entries(sourceOptions).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          {configuration.kind === 'review' && <label className="grid gap-1 text-sm"><span>Toko di panel</span>
            <select className={field} value={configuration.store ?? ''} onChange={(event) => change({ store: event.target.value || undefined })}>
              <option value="">Semua toko</option>
              {context.data.stores.filter((item) => !configuration.platform || item.platform === configuration.platform)
                .map((item) => <option key={item.store_id} value={item.store_id}>{item.name}</option>)}
            </select>
          </label>}
          <Button size="sm" onClick={() => { setConfiguration(base.configuration); ask.reset(); setEditing(false); }}>Pulihkan konteks awal</Button>
        </fieldset>}
      </div>
      {history.length > 0 && <ol aria-label="Riwayat pertanyaan" className="space-y-3 py-3">
        {history.map(({ question, answer }, index) => <li key={index} className="space-y-2 rounded-md border border-separator p-3 text-sm">
          <p className="font-medium break-words">{question}</p>
          <p className="text-xs text-text-muted">{contextLine(answer.report)} · Fokus {sections[answer.focus.section]}</p>
          {answer.provider_status === 'unavailable' && <p role="status">Provider belum merespons. Metrik snapshot tetap tersedia.</p>}
          {answer.provider_status === 'not_configured' && <p className="text-xs text-text-muted">Jawaban berbasis aturan snapshot</p>}
          {answer.report.status === 'insufficient_data' && <p role="status">Bukti belum cukup</p>}
          <dl className="space-y-2">
            <div><dt className="font-medium">Observation</dt><dd>{answer.report.observation}</dd></div>
            {answer.report.hypothesis && <div><dt className="font-medium">Hypothesis</dt><dd>{answer.report.hypothesis}</dd></div>}
            {answer.report.suggested_test && <div><dt className="font-medium">Suggested Test</dt><dd>{answer.report.suggested_test}</dd></div>}
            {answer.report.indicator && <div><dt className="font-medium">Indikator</dt><dd>{answer.report.indicator}</dd></div>}
          </dl>
          {answer.report.metrics.length > 0 && <ul className="space-y-2">
            {answer.report.metrics.map((metric, metricIndex) => <li key={`${metric.label}/${metricIndex}`} className="border-t border-separator pt-2">
              <p>{metric.label} · {numeric.format(metric.numerator)}{metric.denominator !== null && ` / ${numeric.format(metric.denominator)}`}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {metric.evidence && <Button size="sm" onClick={() => openProof(metric.evidence, metric.label)}>Bukti temuan</Button>}
                {metric.sample_evidence && <Button size="sm" onClick={() => openProof(metric.sample_evidence, `Sampel · ${metric.label}`)}>Bukti sampel</Button>}
              </div>
            </li>)}
          </ul>}
        </li>)}
      </ol>}
      <form className="space-y-2 py-3" onSubmit={(event) => {
        event.preventDefault();
        if (prompt.trim() && !ask.isPending) ask.mutate({ question: prompt.trim(), scope: configuration });
      }}>
        <label className="grid gap-1 text-sm">Pertanyaan tentang hasil ini
          <textarea className={`${field} py-2`} rows={3} required maxLength={700} disabled={ask.isPending} value={prompt}
            onChange={(event) => { const value = event.target.value; setPrompt(value); if (/(^|\s)@$/.test(value)) setEditing(true); }} />
        </label>
        <Button type="submit" size="sm" variant="primary" disabled={!context.isSuccess || !prompt.trim() || ask.isPending}>Kirim pertanyaan</Button>
        {ask.isPending && <p role="status">Memeriksa fokus dan bukti…</p>}
        {ask.isError && <p role="alert">{ask.error.message}</p>}
      </form>
      {proof && <AnalysisEvidence {...{ workspaceId, userId }} runId={base.run.id} timezone={base.run.timezone}
        kind={proof.evidence.kind} product={proof.evidence.product} store={proof.evidence.store} aspect={proof.evidence.aspect}
        context={{ title: proof.title, period: '', platform: proof.evidence.platform,
          benchmark_own: proof.evidence.benchmark_own, competitor_product: proof.evidence.competitor_product }}
        close={() => setProof(undefined)} />}
    </>}
  </dialog>;
}
