import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileSearch, X } from 'lucide-react';
import {
  ActiveTab,
  AssetClass,
  EntitySettings,
  LeaseInput,
  PaymentFrequency,
  PaymentTiming,
} from '../types/lease';
import {
  ASSET_CLASSES,
  calculateLease,
  formatMoney,
} from '../utils/ifrs16Engine';
import { createBlankLease } from '../data/sampleLeases';

interface NewLeaseModalProps {
  isOpen: boolean;
  existingLeases: LeaseInput[];
  settings: EntitySettings;
  onClose: () => void;
  onCreate: (lease: LeaseInput, openTab: ActiveTab) => void;
  onOpenChecker: () => void;
}

export function NewLeaseModal({
  isOpen,
  existingLeases,
  settings,
  onClose,
  onCreate,
  onOpenChecker,
}: NewLeaseModalProps) {
  const [draft, setDraft] = useState<LeaseInput>(() =>
    createBlankLease(existingLeases, `${settings.reportingPeriodEnd.slice(0, 4) || '2026'}-01-01`)
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const year = /^\d{4}/.test(settings.reportingPeriodEnd)
      ? settings.reportingPeriodEnd.slice(0, 4)
      : '2026';
    setDraft(createBlankLease(existingLeases, `${year}-01-01`));
    setValidationError(null);
    const timer = window.setTimeout(() => {
      nameInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
    // Reset draft only when the modal opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const previewCalc = useMemo(
    () => calculateLease(draft, settings.reportingPeriodEnd || '2026-12-31'),
    [draft, settings.reportingPeriodEnd]
  );

  if (!isOpen) return null;

  const setField = <K extends keyof LeaseInput>(key: K, value: LeaseInput[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (key === 'name' && validationError) setValidationError(null);
  };

  const setNum = (key: keyof LeaseInput, raw: string, min = 0) => {
    const parsed = parseFloat(raw);
    const safe = Number.isFinite(parsed) ? Math.max(min, parsed) : min;
    setDraft((prev) => ({ ...prev, [key]: safe }));
  };

  const handleSubmit = (e: React.FormEvent, openTab: ActiveTab = 'calculator') => {
    e.preventDefault();
    const trimmedName = draft.name.trim();
    if (!trimmedName) {
      setValidationError('Please enter a lease description or contract name.');
      nameInputRef.current?.focus();
      return;
    }
    if (draft.termMonths < 1) {
      setValidationError('Lease term must be at least 1 month.');
      return;
    }

    onCreate(
      {
        ...draft,
        name: trimmedName,
        reference: draft.reference.trim() || `LSE-${draft.commencementDate.slice(0, 4)}-NEW`,
        lessor: draft.lessor.trim(),
      },
      openTab
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px] no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-lease-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2
              id="new-lease-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              Add New Lease Contract
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter core lease terms to calculate the initial ROU asset and liability automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={(e) => handleSubmit(e, 'calculator')} className="overflow-y-auto flex-1">
          <div className="p-6 space-y-5">
            {validationError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md"
              >
                {validationError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="nl-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Lease Name / Asset Description *
                </label>
                <input
                  ref={nameInputRef}
                  id="nl-name"
                  type="text"
                  value={draft.name}
                  onChange={(e) => setField('name', e.target.value)}
                  placeholder="e.g., Downtown Warehouse Annex, Delivery Truck #12"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="nl-ref" className="block text-xs font-medium text-slate-700 mb-1">
                  Contract Reference
                </label>
                <input
                  id="nl-ref"
                  type="text"
                  value={draft.reference}
                  onChange={(e) => setField('reference', e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="nl-lessor" className="block text-xs font-medium text-slate-700 mb-1">
                  Lessor Name
                </label>
                <input
                  id="nl-lessor"
                  type="text"
                  value={draft.lessor}
                  onChange={(e) => setField('lessor', e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="nl-class" className="block text-xs font-medium text-slate-700 mb-1">
                  Asset Class
                </label>
                <select
                  id="nl-class"
                  value={draft.assetClass}
                  onChange={(e) => setField('assetClass', e.target.value as AssetClass)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                >
                  {ASSET_CLASSES.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="nl-start" className="block text-xs font-medium text-slate-700 mb-1">
                  Commencement Date
                </label>
                <input
                  id="nl-start"
                  type="date"
                  value={draft.commencementDate}
                  onChange={(e) => setField('commencementDate', e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="nl-term" className="block text-xs font-medium text-slate-700 mb-1">
                  Term (months)
                </label>
                <input
                  id="nl-term"
                  type="number"
                  min={1}
                  max={600}
                  value={draft.termMonths}
                  onChange={(e) => setNum('termMonths', e.target.value, 1)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="nl-life" className="block text-xs font-medium text-slate-700 mb-1">
                  Useful Life (months)
                </label>
                <input
                  id="nl-life"
                  type="number"
                  min={1}
                  max={1200}
                  value={draft.usefulLifeMonths}
                  onChange={(e) => setNum('usefulLifeMonths', e.target.value, 1)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="nl-rate" className="block text-xs font-medium text-slate-700 mb-1">
                  IBR / Rate (%)
                </label>
                <input
                  id="nl-rate"
                  type="number"
                  min={0}
                  max={50}
                  step={0.1}
                  value={draft.discountRatePct}
                  onChange={(e) => setNum('discountRatePct', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="nl-pmt" className="block text-xs font-medium text-slate-700 mb-1">
                  Payment ({settings.currency})
                </label>
                <input
                  id="nl-pmt"
                  type="number"
                  min={0}
                  step={100}
                  value={draft.periodicPayment}
                  onChange={(e) => setNum('periodicPayment', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="nl-freq" className="block text-xs font-medium text-slate-700 mb-1">
                  Frequency
                </label>
                <select
                  id="nl-freq"
                  value={draft.paymentFrequency}
                  onChange={(e) => setField('paymentFrequency', e.target.value as PaymentFrequency)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                >
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="semi-annual">Semi-annual</option>
                  <option value="annual">Annual</option>
                </select>
              </div>

              <div>
                <label htmlFor="nl-timing" className="block text-xs font-medium text-slate-700 mb-1">
                  Timing
                </label>
                <select
                  id="nl-timing"
                  value={draft.paymentTiming}
                  onChange={(e) => setField('paymentTiming', e.target.value as PaymentTiming)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                >
                  <option value="arrears">In Arrears</option>
                  <option value="advance">In Advance</option>
                </select>
              </div>

              <div>
                <label htmlFor="nl-idc" className="block text-xs font-medium text-slate-700 mb-1">
                  Direct Costs (+)
                </label>
                <input
                  id="nl-idc"
                  type="number"
                  min={0}
                  value={draft.initialDirectCosts}
                  onChange={(e) => setNum('initialDirectCosts', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="nl-inc" className="block text-xs font-medium text-slate-700 mb-1">
                  Incentives (−)
                </label>
                <input
                  id="nl-inc"
                  type="number"
                  min={0}
                  value={draft.leaseIncentives}
                  onChange={(e) => setNum('leaseIncentives', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="nl-fv" className="block text-xs font-medium text-slate-700 mb-1">
                  Fair Value ({settings.currency})
                </label>
                <input
                  id="nl-fv"
                  type="number"
                  min={0}
                  value={draft.fairValueUnderlying}
                  onChange={(e) => setNum('fairValueUnderlying', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            {/* Live ROU Preview Strip */}
            <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-3 grid grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-slate-500 block">Initial ROU Asset</span>
                <span className="font-mono tabular-nums font-semibold text-accent text-sm">
                  {previewCalc.isExempt
                    ? '—'
                    : formatMoney(previewCalc.initialROUAsset, settings.currency, 'exact')}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Initial Liability</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 text-sm">
                  {previewCalc.isExempt
                    ? '—'
                    : formatMoney(previewCalc.initialLeaseLiability, settings.currency, 'exact')}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Classification</span>
                <span className="font-medium text-slate-900 text-sm block truncate">
                  {previewCalc.classification.shortLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenChecker();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline cursor-pointer whitespace-nowrap"
            >
              <FileSearch className="w-3.5 h-3.5" />
              Check a contract document instead
            </button>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                Create Lease
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
