import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Play, RotateCcw, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds } from '@/features/overview/mockData';
import {
  ANALYSIS_TEMPLATES,
  INITIAL_DECISIONS,
  INITIAL_SAVED_RESULTS,
  type AnalysisTemplate,
  type DecisionRecord,
  type SavedAnalysisResult,
} from '@/features/insights/mockInsightsData';

type InsightsTab = 'library' | 'results' | 'decisions';

export function AiInsightsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { openEvidence, openAskAi, runId } = useShellOverlays();

  const rawTab = searchParams.get('tab');
  const activeTab: InsightsTab =
    rawTab === 'results' || rawTab === 'decisions' ? rawTab : 'library';

  const [selectedTemplate, setSelectedTemplate] = useState<AnalysisTemplate | null>(null);
  const [category, setCategory] = useState('Fragrance');
  const [productName, setProductName] = useState('Parfum Mini 10 ml');
  const [channel, setChannel] = useState('All channels');
  const [store, setStore] = useState('All stores');
  const [dateRange, setDateRange] = useState('2026-12-01 to 2026-12-19');
  const [validationError, setValidationError] = useState<string | null>(null);

  const [savedResults, setSavedResults] = useState<SavedAnalysisResult[]>(INITIAL_SAVED_RESULTS);
  const [runsUsed, setRunsUsed] = useState(14);
  const [simulateAiFailure, setSimulateAiFailure] = useState(false);

  const [decisions, setDecisions] = useState<DecisionRecord[]>(INITIAL_DECISIONS);
  const [editingDecisionId, setEditingDecisionId] = useState<string | null>(null);
  const [draftEffectiveDate, setDraftEffectiveDate] = useState('');

  const setTab = (tab: InsightsTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', tab);
        return next;
      },
      { replace: true },
    );
  };

  const handleOpenTemplate = (tpl: AnalysisTemplate) => {
    setSelectedTemplate(tpl);
    setCategory(tpl.defaultCategory);
    setValidationError(null);
  };

  const handleRunTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTemplate) return;
    // AI-12: reject empty date before processing
    if (!dateRange.trim()) {
      setValidationError('Rentang tanggal efektif wajib diisi sebelum menjalankan analisis (AI-12).');
      return;
    }

    setValidationError(null);
    const nextRunNumber = runsUsed + 1;
    setRunsUsed(nextRunNumber);

    setSavedResults((prev) => [
      {
        id: `res-${Date.now()}`,
        templateTitle: selectedTemplate.title,
        runId: `run_20261219_${String(nextRunNumber).padStart(2, '0')}`,
        createdAt: 'Just now',
        scopeSummary: `${selectedTemplate.needsProduct ? productName : category} · ${channel} · ${dateRange}`,
        sampleLabel: 'Queued simulated snapshot',
        sqlMetricHeadline: 'SQL metrics locked to effective date range (1 run debited)',
        observation: `Analisis ${selectedTemplate.title} berhasil dijadwalkan untuk rentang ${dateRange}.`,
        hypothesis: 'Menunggu validasi perbandingan periode setara pada background worker.',
        suggestedTest: 'Tinjau bukti saat status run valid dan simpan tindakan bila diperlukan.',
        evidenceIds: ['EV-PAR-01', 'EV-SER-01'],
      },
      ...prev,
    ]);
    setSelectedTemplate(null);
    setTab('results');
  };

  const handleSaveEffectiveDate = (decisionId: string) => {
    if (!draftEffectiveDate.trim()) return;
    setDecisions((prev) =>
      prev.map((d) =>
        d.id === decisionId
          ? { ...d, effectiveDate: draftEffectiveDate.trim(), evaluationOutdated: true }
          : d,
      ),
    );
    setEditingDecisionId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold leading-[1.25] tracking-[-0.02em] text-text-primary">
            AI Insights
          </h1>
          <p className="mt-1 text-[13px] text-text-secondary">
            Buka Analysis Library (3 template), hasil analisis tersimpan, dan siklus evaluasi Decisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="simulated">Simulated</Badge>
          <span className="tabular-nums rounded-[var(--radius-control)] border border-separator bg-bg-surface px-2.5 py-1 text-[12px] text-text-secondary">
            Quota: <span className="font-semibold text-text-primary">{runsUsed} / 50</span> runs
          </span>
          <Button variant="primary" size="sm" onClick={openAskAi}>
            <Sparkles className="size-3.5" strokeWidth={1.5} />
            <span>Ask AI</span>
          </Button>
        </div>
      </div>

      {/* Underline tabs */}
      <div className="overflow-x-auto border-b border-separator">
        <div role="tablist" aria-label="AI Insights sections" className="flex items-center gap-5">
          {[
            { id: 'library' as const, label: 'Analysis Library' },
            { id: 'results' as const, label: `Saved Results (${savedResults.length})` },
            { id: 'decisions' as const, label: `Decisions (${decisions.length})` },
          ].map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(tab.id)}
                className={[
                  'border-b-2 pb-2.5 text-[13px] whitespace-nowrap cursor-pointer transition-colors',
                  active
                    ? 'border-accent-solid font-semibold text-accent-text'
                    : 'border-transparent font-medium text-text-secondary hover:text-text-primary',
                ].join(' ')}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'library' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ANALYSIS_TEMPLATES.map((tpl) => {
              const isSelected = selectedTemplate?.id === tpl.id;
              return (
                <Card
                  key={tpl.id}
                  className={isSelected ? 'border-accent-solid bg-bg-surface' : ''}
                >
                  <CardHeader title={tpl.title} subtitle={`Default category: ${tpl.defaultCategory}`} />
                  <CardBody className="flex flex-col justify-between gap-4">
                    <p className="text-[13px] leading-[1.5] text-text-secondary text-pretty">
                      {tpl.description}
                    </p>
                    <Button
                      variant={isSelected ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => handleOpenTemplate(tpl)}
                    >
                      <Play className="size-3.5" strokeWidth={1.5} />
                      <span>Configure &amp; run</span>
                    </Button>
                  </CardBody>
                </Card>
              );
            })}
          </div>

          {selectedTemplate ? (
            <Card>
              <CardHeader
                title={`Confirm parameters · ${selectedTemplate.title}`}
                subtitle="Parameter kosong ditandai sebelum proses. Maksimal 1 debit kuota per run yang berhasil (BIL-07)."
              />
              <CardBody>
                <form onSubmit={handleRunTemplate} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="ai-cat" className="mb-1 block text-[12px] font-medium text-text-secondary">
                        Category
                      </label>
                      <select
                        id="ai-cat"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="h-9 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary"
                      >
                        <option value="Skincare">Skincare</option>
                        <option value="Fragrance">Fragrance</option>
                      </select>
                    </div>

                    {selectedTemplate.needsProduct ? (
                      <div>
                        <label htmlFor="ai-prod" className="mb-1 block text-[12px] font-medium text-text-secondary">
                          Product
                        </label>
                        <select
                          id="ai-prod"
                          value={productName}
                          onChange={(e) => setProductName(e.target.value)}
                          className="h-9 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary"
                        >
                          <option value="Serum A 30 ml">Serum A 30 ml</option>
                          <option value="Parfum Mini 10 ml">Parfum Mini 10 ml</option>
                        </select>
                      </div>
                    ) : null}

                    <div>
                      <label htmlFor="ai-channel" className="mb-1 block text-[12px] font-medium text-text-secondary">
                        Channel
                      </label>
                      <select
                        id="ai-channel"
                        value={channel}
                        onChange={(e) => setChannel(e.target.value)}
                        className="h-9 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary"
                      >
                        <option value="All channels">All channels</option>
                        <option value="TikTok">TikTok</option>
                        <option value="Instagram">Instagram</option>
                        <option value="Shopee">Shopee</option>
                      </select>
                    </div>

                    {selectedTemplate.needsStore ? (
                      <div>
                        <label htmlFor="ai-store" className="mb-1 block text-[12px] font-medium text-text-secondary">
                          Store
                        </label>
                        <select
                          id="ai-store"
                          value={store}
                          onChange={(e) => setStore(e.target.value)}
                          className="h-9 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary"
                        >
                          <option value="All stores">All stores</option>
                          <option value="Shopee · Aurora Official">Shopee · Aurora Official</option>
                          <option value="TikTok Shop · Aurora Beauty">TikTok Shop · Aurora Beauty</option>
                        </select>
                      </div>
                    ) : null}

                    <div className="sm:col-span-2">
                      <label htmlFor="ai-dates" className="mb-1 block text-[12px] font-medium text-text-secondary">
                        Effective date range (required)
                      </label>
                      <input
                        id="ai-dates"
                        type="text"
                        value={dateRange}
                        onChange={(e) => {
                          setDateRange(e.target.value);
                          setValidationError(null);
                        }}
                        placeholder="e.g. 2026-12-01 to 2026-12-19"
                        className="h-9 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page px-3 text-base sm:text-[13px] text-text-primary"
                      />
                    </div>
                  </div>

                  {validationError ? (
                    <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-danger-border bg-danger-subtle px-3 py-2 text-[12px] text-danger-text">
                      <AlertTriangle className="size-4 shrink-0" strokeWidth={1.5} />
                      <span>{validationError}</span>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-separator pt-3">
                    <span className="tabular-nums text-[12px] text-text-muted">
                      Remaining quota: {50 - runsUsed} runs left this period
                    </span>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setSelectedTemplate(null)}>
                        Cancel
                      </Button>
                      <Button variant="primary" size="sm" type="submit">
                        Start analysis run
                      </Button>
                    </div>
                  </div>
                </form>
              </CardBody>
            </Card>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'results' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-separator bg-bg-surface px-3.5 py-2 text-[12px]">
            <span className="text-text-secondary">
              Simulasi kegagalan layanan AI: angka SQL dan Evidence harus tetap tersedia.
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSimulateAiFailure((v) => !v)}
            >
              {simulateAiFailure ? 'Restore AI summary' : 'Preview AI failure state'}
            </Button>
          </div>

          <div className="space-y-3">
            {savedResults.map((res) => (
              <Card key={res.id}>
                <CardHeader
                  title={res.templateTitle}
                  subtitle={`${res.scopeSummary} · ${res.sampleLabel} · ${res.createdAt}`}
                  actions={
                    <span className="font-mono text-[11px] font-medium text-text-muted">
                      {res.runId}
                    </span>
                  }
                />
                <CardBody className="space-y-3">
                  <div className="rounded-[var(--radius-control)] border border-separator bg-bg-surface px-3 py-2 text-[13px] font-medium text-text-primary tabular-nums">
                    {res.sqlMetricHeadline}
                  </div>

                  {simulateAiFailure ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-warning-border bg-warning-subtle px-3 py-2.5 text-[12px] text-warning-text">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <AlertTriangle className="size-4 shrink-0" strokeWidth={1.5} />
                        <span>Summary unavailable (AI provider timeout). Angka terhitung dan bukti tetap aktif.</span>
                      </span>
                      <Button variant="secondary" size="sm" onClick={() => setSimulateAiFailure(false)}>
                        <RotateCcw className="size-3.5" strokeWidth={1.5} />
                        <span>Retry</span>
                      </Button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[13px]">
                      <div className="rounded-[var(--radius-control)] border border-separator p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
                          Observation
                        </p>
                        <p className="mt-1 text-text-primary text-pretty">{res.observation}</p>
                      </div>
                      <div className="rounded-[var(--radius-control)] border border-separator p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
                          Hypothesis
                        </p>
                        <p className="mt-1 text-text-secondary text-pretty">{res.hypothesis}</p>
                      </div>
                      <div className="rounded-[var(--radius-control)] border border-separator p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
                          Suggested Test
                        </p>
                        <p className="mt-1 text-text-secondary text-pretty">{res.suggestedTest}</p>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-separator pt-2.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(event) =>
                        openEvidence(
                          {
                            cardId: `insight-res-${res.id}`,
                            title: res.templateTitle,
                            originPage: 'AI Insights · Saved Results',
                            runId: res.runId,
                            denominatorLabel: res.sampleLabel,
                            records: getEvidenceByIds(res.evidenceIds),
                          },
                          event.currentTarget,
                        )
                      }
                    >
                      View Evidence
                    </Button>
                    <Button variant="secondary" size="sm" onClick={openAskAi}>
                      Ask AI
                    </Button>
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {activeTab === 'decisions' ? (
        <div className="space-y-3">
          {decisions.map((dec) => (
            <Card key={dec.id}>
              <CardHeader
                title={dec.title}
                subtitle={`Owner: ${dec.owner} · Baseline: ${dec.baselinePeriod} · Review: ${dec.reviewDate}`}
                actions={
                  <>
                    <Badge tone={dec.stage === 'Evaluated' ? 'positive' : 'neutral'}>
                      {dec.stage === 'Evaluated' ? (
                        <CheckCircle2 className="size-3" strokeWidth={1.5} />
                      ) : null}
                      <span>{dec.stage}</span>
                    </Badge>
                    {dec.evaluationOutdated ? (
                      <Badge tone="warning">Needs re-evaluation</Badge>
                    ) : null}
                  </>
                }
              />
              <CardBody className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px]">
                  <div className="rounded-[var(--radius-control)] border border-separator bg-bg-surface p-2.5">
                    <p className="text-text-muted">Indicator</p>
                    <p className="mt-0.5 font-medium text-text-primary">{dec.indicator}</p>
                  </div>
                  <div className="rounded-[var(--radius-control)] border border-separator bg-bg-surface p-2.5">
                    <p className="text-text-muted">Baseline &rarr; Current</p>
                    <p className="mt-0.5 tabular-nums font-semibold text-text-primary">
                      {dec.baselineValue} &rarr; {dec.currentValue}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-control)] border border-separator bg-bg-surface p-2.5">
                    <p className="text-text-muted">Effective date (AI-15)</p>
                    <p className="mt-0.5 tabular-nums font-medium text-text-primary">
                      {dec.effectiveDate}
                    </p>
                  </div>
                </div>

                {editingDecisionId === dec.id ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-warning-border bg-warning-subtle px-3 py-2 text-[12px]">
                    <span className="text-warning-text">
                      Koreksi tanggal efektif akan menandai evaluasi lama sebagai kedaluwarsa (AI-10):
                    </span>
                    <input
                      type="date"
                      value={draftEffectiveDate}
                      onChange={(e) => setDraftEffectiveDate(e.target.value)}
                      className="h-7 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2 text-base sm:text-[12px] text-text-primary"
                    />
                    <Button variant="primary" size="sm" onClick={() => handleSaveEffectiveDate(dec.id)}>
                      Save correction
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditingDecisionId(null)}>
                      Cancel
                    </Button>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-separator pt-2.5">
                  <span className="font-mono text-[11px] text-text-muted">{dec.runId}</span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingDecisionId(dec.id);
                        setDraftEffectiveDate(dec.effectiveDate);
                      }}
                    >
                      Correct effective date
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(event) =>
                        openEvidence(
                          {
                            cardId: `dec-ev-${dec.id}`,
                            title: dec.title,
                            originPage: 'AI Insights · Decisions',
                            runId,
                            denominatorLabel: `${dec.baselineValue} → ${dec.currentValue}`,
                            records: getEvidenceByIds(dec.evidenceIds),
                          },
                          event.currentTarget,
                        )
                      }
                    >
                      View Evidence
                    </Button>
                  </div>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  );
}
