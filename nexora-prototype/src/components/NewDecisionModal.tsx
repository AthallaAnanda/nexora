import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { WalboxSelect } from './WalboxPrimitives';
import type { DecisionPrefill, DecisionRecord, Opportunity } from '../data/types';

interface NewDecisionModalProps {
  open: boolean;
  onClose: () => void;
  opportunities: Opportunity[];
  prefill?: DecisionPrefill | null;
  onCreate: (decision: DecisionRecord) => void;
}

export const NewDecisionModal: React.FC<NewDecisionModalProps> = ({
  open,
  onClose,
  opportunities,
  prefill,
  onCreate,
}) => {
  const [opportunityId, setOpportunityId] = useState(opportunities[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [action, setAction] = useState('');
  const [owner, setOwner] = useState('Elena Vance');
  const [effectiveDate, setEffectiveDate] = useState('2026-12-26');
  const [reviewDate, setReviewDate] = useState('2027-01-09');
  const [indicator, setIndicator] = useState('Topic question share (%)');

  useEffect(() => {
    if (!open) return;
    if (prefill) {
      if (prefill.opportunityId) setOpportunityId(prefill.opportunityId);
      if (prefill.title) setTitle(prefill.title);
      if (prefill.action) setAction(prefill.action);
      if (prefill.indicator) setIndicator(prefill.indicator);
    }
  }, [open, prefill]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !action.trim() || !owner.trim() || !reviewDate) return;
    const initials = owner
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const newDecision: DecisionRecord = {
      id: `dec-${Date.now()}`,
      opportunityId,
      title: title.trim(),
      action: action.trim(),
      owner: owner.trim(),
      ownerInitials: initials || 'EV',
      plannedDate: 'Dec 25',
      effectiveDate: effectiveDate.slice(5),
      reviewDate: reviewDate.slice(5),
      indicator: indicator.trim(),
      baselineLabel: 'Dec 11 – 24 (14d)',
      baselineNum: 14,
      baselineDenom: 120,
      currentNum: 0,
      currentDenom: 0,
      sources: prefill?.sources ?? ['Shopee Official Store', 'TikTok Shop Indonesia'],
      scopeChanged: false,
      status: 'Active Test',
      progressPct: 12,
      accentColor: 'var(--status-success)',
      startOffsetPct: 54,
      widthPct: 38,
    };
    onCreate(newDecision);
    setTitle('');
    setAction('');
    onClose();
  };

  return (
    <div
      className="nx-overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-decision-title"
      onClick={onClose}
    >
      <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
          <div>
            <h2 id="new-decision-title" className="m-0 text-card-title font-semibold">
              Log Commercial Decision
            </h2>
            <p className="m-0 mt-0.5 text-caption" style={{ color: 'var(--text-secondary)' }}>
              Testing requires an assigned owner, effective execution date, and review date.
            </p>
          </div>
          <button type="button" onClick={onClose} className="icon-btn h-8 w-8" aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3.5">
          <div className="flex flex-col gap-1.5 text-caption font-medium">
            <span>Linked Opportunity</span>
            <WalboxSelect
              variant="field"
              ariaLabel="Linked opportunity"
              value={opportunityId}
              onChange={setOpportunityId}
              options={opportunities.map((o) => ({
                value: o.id,
                label: `${o.title} (${o.skuMatch})`,
              }))}
            />
          </div>

          <label className="flex flex-col gap-1.5 text-caption font-medium">
            Decision Title
            <input
              type="text"
              required
              className="field"
              placeholder="e.g., Add compatibility matrix to listing gallery"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label className="flex flex-col gap-1.5 text-caption font-medium">
            Action Specification
            <textarea
              required
              rows={2}
              className="field"
              placeholder="Describe the exact change across authorized channels..."
              value={action}
              onChange={(e) => setAction(e.target.value)}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-caption font-medium">
              Owner
              <input
                type="text"
                required
                className="field"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-caption font-medium">
              Primary Indicator
              <input
                type="text"
                required
                className="field"
                value={indicator}
                onChange={(e) => setIndicator(e.target.value)}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-caption font-medium">
              Effective Execution Date
              <input
                type="date"
                required
                className="field tnum"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-caption font-medium">
              Evaluation Review Date
              <input
                type="date"
                required
                className="field tnum"
                value={reviewDate}
                onChange={(e) => setReviewDate(e.target.value)}
              />
            </label>
          </div>

          <div className="mt-2 flex items-center justify-end gap-2 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary">
              Save Decision
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
