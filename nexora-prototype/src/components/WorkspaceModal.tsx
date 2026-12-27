import React, { useState } from 'react';
import { X } from 'lucide-react';
import { WalboxSelect } from './WalboxPrimitives';
import type { BillingPlanId, WorkspaceSummary } from '../data/types';
import { BILLING_PLANS } from '../data/workspaceData';

interface WorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (workspace: WorkspaceSummary) => void;
}

const TIMEZONES = [
  'Asia/Jakarta (UTC+7)',
  'Asia/Makassar (UTC+8)',
  'Asia/Singapore (UTC+8)',
  'UTC',
];

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({ open, onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [timezone, setTimezone] = useState(TIMEZONES[0]);
  const [planId, setPlanId] = useState<BillingPlanId>('growth');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreate({
      id: `ws-${Date.now()}`,
      name: trimmed,
      timezone,
      planId,
      billingKind: 'pilot',
      role: 'owner',
      dataCoveragePct: 0,
    });
    setName('');
    setPlanId('growth');
    onClose();
  };

  return (
    <div
      className="nx-overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Create workspace"
      onClick={onClose}
    >
      <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 pb-4" style={{ borderBottom: '1px solid var(--border-default)' }}>
          <div>
            <h2 className="text-heading font-semibold text-fg m-0">Create workspace</h2>
            <p className="text-caption text-fg-2 m-0 mt-0.5">
              Each workspace maintains isolated stores, catalog SKUs, billing quota, and member access.
            </p>
          </div>
          <button
            type="button"
            className="btn nx-icon-btn"
            aria-label="Close modal"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-caption font-medium text-fg">Workspace name</span>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Nusantara Retail Group"
              className="w-full rounded-xl border border-line-control bg-surface px-3 py-2 text-small text-fg outline-none"
            />
          </label>

          <div className="flex flex-col gap-1">
            <span className="text-caption font-medium text-fg">Reporting timezone</span>
            <WalboxSelect
              variant="field"
              ariaLabel="Reporting timezone"
              value={timezone}
              onChange={setTimezone}
              options={TIMEZONES.map((tz) => ({ value: tz, label: tz }))}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-caption font-medium text-fg">Initial plan tier</span>
            <div className="flex flex-col gap-2">
              {BILLING_PLANS.map((plan) => {
                const selected = planId === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setPlanId(plan.id)}
                    className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-selected border-fg'
                        : 'bg-surface border-line-control hover:bg-subtle'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-small font-medium text-fg">{plan.name}</span>
                      <span className="text-caption font-medium text-fg tnum">
                        Rp {plan.monthlyPriceIdr.toLocaleString('id-ID')} / mo
                      </span>
                    </div>
                    <div className="text-caption text-fg-3 mt-0.5">
                      {plan.limits.stores} stores, {plan.limits.products} products, {plan.limits.members} members, {plan.limits.analysis_runs} analysis runs
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="flex items-center justify-end gap-2 pt-4"
            style={{ borderTop: '1px solid var(--border-default)' }}
          >
            <button type="button" className="btn nx-btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary nx-btn-sm" disabled={!name.trim()}>
              Create workspace
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
