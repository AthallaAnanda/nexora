import { useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { AnalysisEvidence } from '@/features/analysisRuns/AnalysisEvidence';
import { AnalysisRunSelection } from '@/features/analysisRuns/AnalysisRunSelection';
import { AnalysisRunControls } from '@/features/analysisRuns/AnalysisRunControls';
import { WorkspaceAskPanel } from './WorkspaceAskPanel';
import { WorkspaceDecisions } from '@/features/decisions/WorkspaceDecisions';
import { WorkspaceClassification } from './WorkspaceClassification';

type Template = components['schemas']['InsightTemplate'];
type Configuration = NonNullable<operations['previewAnalysisInsight']['parameters']['query']>;
type Report = components['schemas']['InsightReport'];
type Proof = components['schemas']['InsightEvidence'];
type Context = components['schemas']['InsightContext'];
type WorkspaceScope = { workspaceId: string; userId: string };
const templates: Record<Template, string> = {
  'product-complaints': 'Product Complaints',
  'competitor-comparison': 'Competitor Comparison',
  'variant-opportunities': 'Variant Opportunities',
};
const social = { x: 'X', tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' };
const marketplace = { shopee: 'Shopee', tiktok_shop: 'TikTok Shop', tokopedia: 'Tokopedia' };
const channels: Record<string, string> = { ...social, ...marketplace };
const field = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const numeric = new Intl.NumberFormat('id-ID');
const percent = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 1 });

export default function WorkspaceInsights({ workspaceId, userId, canManage, isOwner }: WorkspaceScope & { canManage: boolean; isOwner: boolean }) {
  const [params, setParams] = useSearchParams();
  const currentTab = params.get('tab');
  const tab = currentTab === 'results' || currentTab === 'decisions' ? currentTab : 'library';
  const selected = params.get('result') ?? '';
  function showResults(id?: string) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('tab', 'results');
      if (id) next.set('result', id);
      else next.delete('result');
      return next;
    });
  }
  function showLibrary() {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('tab');
      next.delete('result');
      return next;
    });
  }
  function showDecisions() {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('tab', 'decisions');
      next.delete('result');
      return next;
    });
  }
  return <div className="space-y-3">
    <nav aria-label="Tampilan AI Insights" className="flex flex-wrap gap-2">
      <Button size="sm" variant={tab === 'library' ? 'secondary' : 'ghost'} aria-current={tab === 'library' ? 'page' : undefined}
        onClick={showLibrary}>Analysis Library</Button>
      <Button size="sm" variant={tab === 'results' ? 'secondary' : 'ghost'} aria-current={tab === 'results' ? 'page' : undefined}
        onClick={() => showResults()}>Saved Results</Button>
      <Button size="sm" variant={tab === 'decisions' ? 'secondary' : 'ghost'} aria-current={tab === 'decisions' ? 'page' : undefined}
        onClick={showDecisions}>Decisions</Button>
    </nav>
    {tab === 'library'
      ? <AnalysisRunSelection {...{ workspaceId, userId }} showProductFilter={false}
        runControls={(scope, directory) => <AnalysisRunControls {...{ workspaceId, userId, scope, directory, canManage }} />}>
        {(runId) => <InsightLibrary key={runId} {...{ workspaceId, userId, runId, canManage, isOwner }}
          initialProduct={params.get('product') ?? ''} onSaved={showResults} />}
      </AnalysisRunSelection>
      : tab === 'decisions' ? <WorkspaceDecisions {...{ workspaceId, userId, canManage, isOwner }} />
      : selected ? <SavedInsightView key={selected} {...{ workspaceId, userId, selected, canManage }} back={() => showResults()} />
        : <SavedInsightList {...{ workspaceId, userId }} open={showResults} />}
  </div>;
}

function InsightLibrary({ workspaceId, userId, runId, canManage, isOwner, initialProduct, onSaved }: WorkspaceScope & {
  runId: string; canManage: boolean; isOwner: boolean; initialProduct: string; onSaved: (id: string) => void;
}) {
  const cache = useQueryClient();
  const path = { workspaceId, runId };
  const context = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, runId, 'insight-context'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/insights', { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data || !('products' in data)) throw new Error('Run atau bukti sumber sudah tidak tersedia.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  if (context.isPending) return <p role="status">Memuat cakupan run…</p>;
  if (context.isError) return <p role="alert">{context.error.message}</p>;
  return <>
    <InsightTemplateForm {...{ workspaceId, userId, runId, canManage, initialProduct, onSaved }} context={context.data} />
    <WorkspaceClassification {...{ workspaceId, userId, runId, isOwner }} timezone={context.data.run.timezone} />
  </>;
}

function InsightTemplateForm({ workspaceId, userId, runId, canManage, initialProduct, context, onSaved }: WorkspaceScope & {
  runId: string; canManage: boolean; initialProduct: string; context: Context; onSaved: (id: string) => void;
}) {
  const cache = useQueryClient();
  const [template, selectTemplate] = useState<Template>('product-complaints');
  const [product, selectProduct] = useState(context.products.some((entry) => entry.product_id === initialProduct) ? initialProduct : '');
  const [peer, selectPeer] = useState('');
  const [kind, selectKind] = useState<'mention' | 'review'>(context.run.scope === 'market' ? 'mention' : 'review');
  const [platform, selectPlatform] = useState('');
  const [store, selectStore] = useState('');
  const [submitted, setSubmitted] = useState<Configuration>();
  const [validation, setValidation] = useState('');
  const saving = useRef<{ configuration: string; id: string } | undefined>(undefined);
  const path = { workspaceId, runId };
  const own = context.products.find((item) => item.product_id === product);
  const defaultPeer = context.competitors.find((item) => item.product_id === own?.default_peer_id);
  const complaints = template === 'product-complaints';
  const compare = template === 'competitor-comparison';
  const reviews = complaints && kind === 'review';
  const preview = useQuery({
    enabled: submitted !== undefined,
    queryKey: ['auth', 'analysis', userId, workspaceId, runId, 'insight-preview', submitted],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/insights', {
        params: { path, query: submitted }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data || !('metrics' in data)) throw new Error(response.status === 400 ? 'Parameter berada di luar cakupan run.' :
        response.status === 404 ? 'Run atau bukti sumber sudah tidak tersedia.' : 'Pratinjau belum dapat dihitung.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  const save = useMutation({
    mutationFn: async (configuration: Configuration) => {
      const key = JSON.stringify(configuration);
      if (saving.current?.configuration !== key) saving.current = { configuration: key, id: crypto.randomUUID() };
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/analysis-runs/{runId}/insights', {
        params: { path, query: configuration }, body: { id: saving.current.id },
      });
      if (!data) throw new Error(response.status === 404 ? 'Bukti sumber sudah tidak tersedia.' : 'Hasil belum dapat disimpan.');
      return data;
    },
    onSuccess: (data) => {
      void cache.invalidateQueries({ queryKey: ['auth', 'analysis', userId, workspaceId, 'saved-insights'] });
      onSaved(data.id);
    },
  });

  function resetPreview() {
    setSubmitted(undefined);
    setValidation('');
    save.reset();
  }

  return <div className="space-y-3">
    <Card>
      <CardHeader title="Pilih template dan cakupan" subtitle={`${context.run.from_date} – ${context.run.through_date} · ${context.run.timezone}`} />
      <CardBody className="space-y-3">
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          if (!own || (compare && !(peer || defaultPeer))) {
            setValidation('Pilih produk dan pembanding yang diperlukan dari snapshot run.');
            return;
          }
          setValidation('');
          setSubmitted({
            template, product, competitor_product: compare ? peer || defaultPeer?.product_id : undefined,
            kind: complaints ? kind : undefined, platform: platform || undefined, store: reviews ? store || undefined : undefined,
          });
        }}>
          <fieldset disabled={save.isPending} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="grid gap-1 text-sm"><span>Template analisis</span>
              <select className={field} value={template} onChange={(event) => {
                selectTemplate(event.target.value as Template); selectPlatform(''); selectStore(''); resetPreview();
              }}>
                {Object.entries(templates).map(([id, label]) => <option key={id} value={id}
                  disabled={id !== 'product-complaints' && context.run.scope === 'business'}>{label}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm"><span>Produk</span>
              <select required className={field} value={product} onChange={(event) => {
                selectProduct(event.target.value); selectPeer(''); resetPreview();
              }}>
                <option value="">Pilih produk</option>
                {context.products.map(({ product_id, name, category }) => <option key={product_id} value={product_id}>
                  {name}{category && ` · ${category}`}
                </option>)}
              </select>
            </label>
            {compare && <label className="grid gap-1 text-sm"><span>Produk pembanding</span>
              <select className={field} value={peer} onChange={(event) => { selectPeer(event.target.value); resetPreview(); }}>
                <option value="">{defaultPeer ? `Default · ${defaultPeer.name}` : 'Pilih pembanding'}</option>
                {context.competitors.map(({ product_id, name }) => <option key={product_id} value={product_id}>{name}</option>)}
              </select>
            </label>}
            {complaints && <label className="grid gap-1 text-sm"><span>Jenis sumber</span>
              <select className={field} value={kind} onChange={(event) => {
                selectKind(event.target.value as 'mention' | 'review'); selectPlatform(''); selectStore(''); resetPreview();
              }}>
                {context.run.scope !== 'business' && <option value="mention">Percakapan</option>}
                {context.run.scope !== 'market' && <option value="review">Ulasan</option>}
              </select>
            </label>}
            <label className="grid gap-1 text-sm"><span>{reviews ? 'Marketplace' : 'Platform percakapan'}</span>
              <select className={field} value={platform} onChange={(event) => { selectPlatform(event.target.value); selectStore(''); resetPreview(); }}>
                <option value="">Semua kanal</option>
                {Object.entries(reviews ? marketplace : social).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            {reviews && <label className="grid gap-1 text-sm"><span>Toko</span>
              <select className={field} value={store} onChange={(event) => { selectStore(event.target.value); resetPreview(); }}>
                <option value="">Semua toko</option>
                {context.stores.filter((item) => !platform || item.platform === platform).map((item) =>
                  <option key={item.store_id} value={item.store_id}>{item.name}</option>)}
              </select>
            </label>}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" variant="primary" disabled={save.isPending}>Hitung pratinjau</Button>
            {submitted && preview.isPending && <Button size="sm" onClick={() => setSubmitted(undefined)}>Batalkan pratinjau</Button>}
          </div>
          {validation && <p role="alert" className="text-sm">{validation}</p>}
        </form>
        {context.products.length === 0 && <p className="text-sm">Belum ada produk dalam snapshot run ini.</p>}
        {submitted && preview.isPending && <p role="status">Menghitung metrik dari snapshot…</p>}
        {preview.isError && <div className="space-y-2">
          <p role="alert">{preview.error.message}</p>
          <Button size="sm" disabled={preview.isFetching} onClick={() => { void preview.refetch(); }}>Ulangi pratinjau</Button>
        </div>}
      </CardBody>
    </Card>
    {preview.isSuccess && <InsightReportView key={JSON.stringify(preview.data.configuration)} {...{ workspaceId, userId }} report={preview.data}
      actions={canManage ? <Button size="sm" disabled={save.isPending} onClick={() => save.mutate(preview.data.configuration)}>Simpan hasil</Button> : undefined} />}
    {save.isError && <p role="alert">{save.error.message}</p>}
  </div>;
}

function SavedInsightList({ workspaceId, userId, open }: WorkspaceScope & { open: (id: string) => void }) {
  const cache = useQueryClient();
  const [cursors, setCursors] = useState<string[]>([]);
  const before = cursors.at(-1);
  const list = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, 'saved-insights', before],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/saved-insights', {
        params: { path: { workspaceId }, query: { before } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Hasil tersimpan belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  if (list.isPending) return <p role="status">Memuat hasil tersimpan…</p>;
  if (list.isError) return <p role="alert">{list.error.message}</p>;
  return <Card>
    <CardHeader title="Hasil tersimpan" />
    <CardBody className="space-y-3">
      {list.data.items.length > 0 ? <ul className="space-y-3 text-sm">
        {list.data.items.map((item) => <li key={item.id}>
          {item.accessible ? <Button size="sm" onClick={() => open(item.id)}>{templates[item.template]} · {item.product}</Button> :
            <p>{templates[item.template]} · Bukti sumber sudah tidak tersedia</p>}
          <p className="text-xs text-text-muted">{item.from_date} – {item.through_date} · {item.version} · {item.dataset_mode}</p>
        </li>)}
      </ul> : <p className="text-sm">Belum ada hasil tersimpan untuk workspace ini.</p>}
      {(before || list.data.next) && <div className="flex gap-2">
        <Button size="sm" disabled={!before} onClick={() => setCursors((previous) => previous.slice(0, -1))}>Sebelumnya</Button>
        <Button size="sm" disabled={!list.data.next} onClick={() => {
          const next = list.data.next;
          if (next) setCursors((previous) => [...previous, next]);
        }}>Berikutnya</Button>
      </div>}
    </CardBody>
  </Card>;
}

function SavedInsightView({ workspaceId, userId, selected, canManage, back }: WorkspaceScope & { selected: string; canManage: boolean; back: () => void }) {
  const cache = useQueryClient();
  const saved = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, 'saved-insight', selected],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/saved-insights/{insightId}', {
        params: { path: { workspaceId, insightId: selected } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Hasil atau bukti sumber sudah tidak tersedia.' : 'Hasil tersimpan belum dapat dibuka.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  return <div className="space-y-3">
    <Button size="sm" onClick={back}>Kembali ke hasil tersimpan</Button>
    {saved.isPending && <p role="status">Memuat hasil…</p>}
    {saved.isError && <p role="alert">{saved.error.message}</p>}
    {saved.isSuccess && <InsightReportView {...{ workspaceId, userId }} report={saved.data.report}
      actions={canManage && saved.data.report.status === 'ready' && <Link className="nexora-link self-center text-sm"
        to={`/insights?${new URLSearchParams({ workspace: workspaceId, tab: 'decisions', source_kind: 'insight', source_id: selected })}`}>Buat usulan keputusan</Link>} />}
  </div>;
}

function InsightReportView({ workspaceId, userId, report, actions }: WorkspaceScope & { report: Report; actions?: ReactNode }) {
  const [selection, setSelection] = useState<{ proof: Proof; title: string }>();
  const [asking, setAsking] = useState(false);
  const { run, configuration } = report;
  const source = configuration.platform ? channels[configuration.platform] ?? configuration.platform : 'Semua kanal dalam sampel';
  const params = new URLSearchParams({ workspace: workspaceId, run: run.id, mode: run.scope });
  function openEvidence(proof: Proof | null, title: string) {
    if (proof) setSelection({ proof, title });
  }
  return <Card>
    <CardHeader title={templates[configuration.template]} subtitle={`${run.from_date} – ${run.through_date} · ${report.version} · ${run.dataset_mode}`}
      actions={<>{actions}<Button size="sm" onClick={() => setAsking(true)}>Ask AI</Button></>} />
    <CardBody className="space-y-3">
      <p className="text-sm"><Link className="nexora-link" to={`/products/${report.product.product_id}?${params}`}>{report.product.name}</Link>
        {report.product.category && ` · ${report.product.category}`}{report.competitor && ` · ${report.competitor.name}`}
        {report.store && ` · ${report.store.name}`} · {source}</p>
      <p className="text-xs text-text-muted">Perhitungan SQL berbasis bukti snapshot</p>
      {report.status === 'insufficient_data' && <p role="status" className="text-sm font-medium">Bukti belum cukup</p>}
      <dl className="space-y-2 text-sm">
        <div><dt className="font-medium">Temuan</dt><dd>{report.observation}</dd></div>
        {report.hypothesis && <div><dt className="font-medium">Hipotesis</dt><dd>{report.hypothesis}</dd></div>}
        {report.suggested_test && <div><dt className="font-medium">Usulan uji</dt><dd>{report.suggested_test}</dd></div>}
        {report.indicator && <div><dt className="font-medium">Indikator evaluasi</dt><dd>{report.indicator}</dd></div>}
      </dl>
      {report.metrics.length > 0 && <div className="overflow-x-auto">
        <DataTable className="min-w-[440px] text-left text-sm">
          <thead><tr><th scope="col">Metrik</th><th scope="col">Jumlah</th><th scope="col">Bukti</th></tr></thead>
          <tbody>{report.metrics.map((metric, index) => <tr key={`${metric.label}/${index}`}>
            <th scope="row">{metric.label}</th>
            <td>{numeric.format(metric.numerator)}{metric.denominator !== null && ` / ${numeric.format(metric.denominator)}`}
              {Boolean(metric.denominator) && <span className="block text-xs text-text-muted">{percent.format(metric.numerator / (metric.denominator ?? 1))}</span>}
            </td>
            <td className="space-y-1">
              {metric.evidence && <Button size="sm" onClick={() => openEvidence(metric.evidence, metric.label)}>Bukti temuan</Button>}
              {metric.sample_evidence && <Button size="sm" onClick={() => openEvidence(metric.sample_evidence, `Sampel · ${metric.label}`)}>Bukti sampel</Button>}
            </td>
          </tr>)}</tbody>
        </DataTable>
      </div>}
    </CardBody>
    {selection && <AnalysisEvidence {...{ workspaceId, userId }} runId={run.id} timezone={run.timezone}
      kind={selection.proof.kind} product={selection.proof.product} store={selection.proof.store} aspect={selection.proof.aspect}
      context={{ title: selection.title, period: '', platform: selection.proof.platform,
        benchmark_own: selection.proof.benchmark_own, competitor_product: selection.proof.competitor_product }}
      close={() => setSelection(undefined)} />}
    {asking && <WorkspaceAskPanel {...{ workspaceId, userId }} base={report} close={() => setAsking(false)} />}
  </Card>;
}
