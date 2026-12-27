import React, { useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import {
  ActiveTab,
  AssetClass,
  EntitySettings,
  LeaseCalculation,
  LeaseInput,
  PaymentFrequency,
  PaymentTiming,
} from '../types/lease';
import {
  ASSET_CLASSES,
  exportScheduleCSV,
  formatAccountingCell,
  formatMoney,
} from '../utils/ifrs16Engine';

interface CalculatorViewProps {
  calculations: LeaseCalculation[];
  selectedCalc: LeaseCalculation | null;
  settings: EntitySettings;
  onSelectLeaseId: (id: string) => void;
  onUpdateLease: (updated: LeaseInput) => void;
  onCreateLease: () => void;
  onDeleteLease: (id: string) => void;
  onNavigate: (tab: ActiveTab) => void;
}

export function CalculatorView({
  calculations,
  selectedCalc,
  settings,
  onSelectLeaseId,
  onUpdateLease,
  onCreateLease,
  onDeleteLease,
  onNavigate,
}: CalculatorViewProps) {
  const [scheduleMode, setScheduleMode] = useState<'annual' | 'period'>('annual');
  const [journalTab, setJournalTab] = useState<'commencement' | 'year1'>('commencement');

  if (!selectedCalc) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <h2 className="text-base font-semibold text-slate-900 mb-2">
          Select or create a lease to calculate ROU assets
        </h2>
        <p className="text-sm text-slate-600 mb-5">
          All initial measurements, amortization tables, and journal entries compute automatically under IFRS 16.
        </p>
        <button
          onClick={onCreateLease}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent hover:bg-accent-hover rounded-md transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Lease Contract
        </button>
      </div>
    );
  }

  const { lease } = selectedCalc;

  const setField = <K extends keyof LeaseInput>(key: K, value: LeaseInput[K]) => {
    onUpdateLease({
      ...lease,
      [key]: value,
    });
  };

  const numField = (key: keyof LeaseInput, raw: string, min = 0) => {
    const parsed = parseFloat(raw);
    const safe = Number.isFinite(parsed) ? Math.max(min, parsed) : 0;
    onUpdateLease({
      ...lease,
      [key]: safe,
    });
  };

  const activeJournal =
    journalTab === 'commencement'
      ? selectedCalc.commencementJournal
      : selectedCalc.year1Journal;
  const totalDebit = activeJournal.reduce((s, l) => s + l.debit, 0);
  const totalCredit = activeJournal.reduce((s, l) => s + l.credit, 0);

  const firstAdvancePayment =
    lease.paymentTiming === 'advance' ? lease.periodicPayment : 0;

  return (
    <div className="space-y-6">
      {/* Selector toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
          <label htmlFor="calc-lease-select" className="text-xs font-medium text-slate-500 shrink-0">
            Active lease:
          </label>
          <select
            id="calc-lease-select"
            value={lease.id}
            onChange={(e) => onSelectLeaseId(e.target.value)}
            className="px-3 py-1.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-md text-slate-900 max-w-md w-full sm:w-auto focus:outline-none focus:border-accent"
          >
            {calculations.map((c) => (
              <option key={c.lease.id} value={c.lease.id}>
                {c.lease.reference} — {c.lease.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => onNavigate('classifier')}
            className="text-xs font-medium text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {selectedCalc.classification.shortLabel}
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onCreateLease}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Lease
          </button>
          <button
            onClick={() => onDeleteLease(lease.id)}
            aria-label="Delete selected lease"
            title="Delete lease"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:text-red-600 hover:border-red-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      </div>

      {/* Main Split: Inputs (left 7 cols) + Live ROU Asset Bridge (right 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {/* Group 1: Contract Details */}
          <div className="p-6">
            <h2 className="text-sm font-semibold text-slate-900 mb-4">
              01. Contract Identification
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Lease Description
                </label>
                <input
                  type="text"
                  value={lease.name}
                  onChange={(e) => setField('name', e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Contract Reference
                </label>
                <input
                  type="text"
                  value={lease.reference}
                  onChange={(e) => setField('reference', e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Lessor Name
                </label>
                <input
                  type="text"
                  value={lease.lessor}
                  onChange={(e) => setField('lessor', e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Asset Class
                </label>
                <select
                  value={lease.assetClass}
                  onChange={(e) => setField('assetClass', e.target.value as AssetClass)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                >
                  {ASSET_CLASSES.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Commencement Date
                </label>
                <input
                  type="date"
                  value={lease.commencementDate}
                  onChange={(e) => setField('commencementDate', e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                />
              </div>
            </div>
          </div>

          {/* Group 2: Lease Terms & Discounting */}
          <div className="p-6">
            <h2 className="text-sm font-semibold text-slate-900 mb-4">
              02. Payment Terms &amp; Discount Rate
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Lease Term (months)
                </label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={lease.termMonths}
                  onChange={(e) => numField('termMonths', e.target.value, 1)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Useful Life (months)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1200}
                  value={lease.usefulLifeMonths}
                  onChange={(e) => numField('usefulLifeMonths', e.target.value, 1)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Annual IBR / Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.1}
                  value={lease.discountRatePct}
                  onChange={(e) => numField('discountRatePct', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Fixed Payment ({settings.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={lease.periodicPayment}
                  onChange={(e) => numField('periodicPayment', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Frequency
                </label>
                <select
                  value={lease.paymentFrequency}
                  onChange={(e) =>
                    setField('paymentFrequency', e.target.value as PaymentFrequency)
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                >
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="semi-annual">Semi-annual</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Payment Timing
                </label>
                <select
                  value={lease.paymentTiming}
                  onChange={(e) =>
                    setField('paymentTiming', e.target.value as PaymentTiming)
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                >
                  <option value="arrears">In Arrears (End)</option>
                  <option value="advance">In Advance (Start)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Annual Escalation (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  step={0.25}
                  value={lease.annualEscalationPct}
                  onChange={(e) => numField('annualEscalationPct', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Underlying Fair Value ({settings.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={lease.fairValueUnderlying}
                  onChange={(e) => numField('fairValueUnderlying', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Variable Expense / yr
                </label>
                <input
                  type="number"
                  min={0}
                  value={lease.variablePaymentsAnnual}
                  onChange={(e) => numField('variablePaymentsAnnual', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          </div>

          {/* Group 3: IFRS 16.24 ROU Adjustments & Terminal Payments */}
          <div className="p-6">
            <h2 className="text-sm font-semibold text-slate-900 mb-1">
              03. Right-of-Use Adjustments &amp; Terminal Amounts
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Every field feeds directly into the IFRS 16.24 initial ROU asset formula.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Prepayments at Start (+)
                </label>
                <input
                  type="number"
                  min={0}
                  value={lease.prepaidAtCommencement}
                  onChange={(e) => numField('prepaidAtCommencement', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Initial Direct Costs (+)
                </label>
                <input
                  type="number"
                  min={0}
                  value={lease.initialDirectCosts}
                  onChange={(e) => numField('initialDirectCosts', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Dismantling Cost PV (+)
                </label>
                <input
                  type="number"
                  min={0}
                  value={lease.dismantlingCostPV}
                  onChange={(e) => numField('dismantlingCostPV', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Lease Incentives (−)
                </label>
                <input
                  type="number"
                  min={0}
                  value={lease.leaseIncentives}
                  onChange={(e) => numField('leaseIncentives', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Purchase Option Price
                </label>
                <input
                  type="number"
                  min={0}
                  value={lease.purchaseOptionPrice}
                  onChange={(e) => numField('purchaseOptionPrice', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Residual Value Guarantee
                </label>
                <input
                  type="number"
                  min={0}
                  value={lease.residualValueGuarantee}
                  onChange={(e) => numField('residualValueGuarantee', e.target.value, 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right column: Automatic IFRS 16.24 ROU Bridge + Balanced Journal Entries */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-baseline justify-between gap-2 mb-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Automatic ROU Asset Calculation
              </h2>
              <span className="text-xs text-slate-500">IFRS 16.24</span>
            </div>

            {selectedCalc.isExempt ? (
              <div className="py-4 text-sm text-slate-600 space-y-2">
                <p className="font-medium text-amber-700">
                  {selectedCalc.classification.label}
                </p>
                <p className="text-xs leading-relaxed">
                  No right-of-use asset or lease liability is recognized on the balance sheet. Lease payments of{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {formatMoney(selectedCalc.totalCashPayments, settings.currency, 'exact')}
                  </span>{' '}
                  are expensed straight-line over {lease.termMonths} months.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2 text-[13px]">
                  <div className="flex items-baseline justify-between gap-2 py-1">
                    <span className="text-slate-600">PV of unpaid lease payments</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {formatMoney(selectedCalc.pvOfFixedPayments - firstAdvancePayment, settings.currency, 'exact', true)}
                    </span>
                  </div>
                  {selectedCalc.pvOfTerminalPayments > 0 && (
                    <div className="flex items-baseline justify-between gap-2 py-1">
                      <span className="text-slate-600">+ PV of option / RVG / penalty</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {formatMoney(selectedCalc.pvOfTerminalPayments, settings.currency, 'exact', true)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between gap-2 py-2 border-t border-slate-200 font-semibold">
                    <span className="text-slate-900">Initial Lease Liability (IFRS 16.26)</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {formatMoney(selectedCalc.initialLeaseLiability, settings.currency, 'exact', true)}
                    </span>
                  </div>

                  {firstAdvancePayment > 0 && (
                    <div className="flex items-baseline justify-between gap-2 py-1">
                      <span className="text-slate-600">+ First payment in advance</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {formatMoney(firstAdvancePayment, settings.currency, 'exact', true)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between gap-2 py-1">
                    <span className="text-slate-600">+ Prepayments at commencement</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {formatMoney(lease.prepaidAtCommencement, settings.currency, 'exact', true)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 py-1">
                    <span className="text-slate-600">+ Initial direct costs</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {formatMoney(lease.initialDirectCosts, settings.currency, 'exact', true)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 py-1">
                    <span className="text-slate-600">+ Dismantling / restoration PV</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {formatMoney(lease.dismantlingCostPV, settings.currency, 'exact', true)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 py-1">
                    <span className="text-slate-600">− Lease incentives received</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      ({formatMoney(lease.leaseIncentives, settings.currency, 'exact', true)})
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 py-2.5 mt-2 note-double-underline font-semibold text-sm">
                    <span className="text-accent">Initial Right-of-Use Asset</span>
                    <span className="font-mono tabular-nums text-accent">
                      {formatMoney(selectedCalc.initialROUAsset, settings.currency, 'exact', true)}
                    </span>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="text-slate-500">Depreciation period</p>
                    <p className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                      {selectedCalc.depreciationMonths} months
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {selectedCalc.depreciationBasisLabel}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Monthly depreciation</p>
                    <p className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                      {formatMoney(selectedCalc.monthlyDepreciation, settings.currency, 'exact', true)}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Total interest: {formatMoney(selectedCalc.totalInterestOverTerm, settings.currency, 'exact')}
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Journal Entries */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Accounting Entries
              </h2>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                <button
                  onClick={() => setJournalTab('commencement')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    journalTab === 'commencement'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Day 1
                </button>
                <button
                  onClick={() => setJournalTab('year1')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    journalTab === 'year1'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Year 1
                </button>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 px-5">Account</th>
                  <th className="py-2 px-3 text-right">Debit</th>
                  <th className="py-2 px-5 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeJournal.map((line, i) => (
                  <tr key={i}>
                    <td className="py-2.5 px-5">
                      <span className={line.credit > 0 ? 'pl-3 block text-slate-700' : 'text-slate-900 font-medium'}>
                        {line.account}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      {line.debit > 0 ? formatAccountingCell(line.debit, 'exact') : '—'}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-900">
                      {line.credit > 0 ? formatAccountingCell(line.credit, 'exact') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/70 font-semibold">
                  <td className="py-2 px-5 text-slate-700">Total ({settings.currency})</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatAccountingCell(totalDebit, 'exact')}
                  </td>
                  <td className="py-2 px-5 text-right font-mono tabular-nums text-slate-900">
                    {formatAccountingCell(totalCredit, 'exact')}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Full Amortization & Depreciation Schedule */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Lease Liability Amortization &amp; ROU Depreciation Schedule
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedCalc.totalPeriods} {lease.paymentFrequency} periods · Ends {selectedCalc.endDate} · Periodic rate {(selectedCalc.periodicRate * 100).toFixed(4)}%
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
              <button
                onClick={() => setScheduleMode('annual')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scheduleMode === 'annual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Annual Summary
              </button>
              <button
                onClick={() => setScheduleMode('period')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scheduleMode === 'period'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Period-by-Period
              </button>
            </div>

            <button
              onClick={() => exportScheduleCSV(selectedCalc)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[460px]">
          {scheduleMode === 'annual' ? (
            <table className="w-full text-left border-collapse min-w-[820px] text-xs">
              <thead className="sticky top-0 bg-slate-50 z-10 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="py-2.5 px-5">Fiscal Year</th>
                  <th className="py-2.5 px-3 text-right">Opening Liab.</th>
                  <th className="py-2.5 px-3 text-right">Additions</th>
                  <th className="py-2.5 px-3 text-right">Interest</th>
                  <th className="py-2.5 px-3 text-right">Payments</th>
                  <th className="py-2.5 px-3 text-right">Closing Liab.</th>
                  <th className="py-2.5 px-3 text-right">ROU Depr.</th>
                  <th className="py-2.5 px-5 text-right">Net ROU End</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {selectedCalc.annualRollup.map((row) => (
                  <tr key={row.fiscalYear} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-5 font-sans font-medium text-slate-900">
                      FY {row.fiscalYear}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {formatAccountingCell(row.openingLiability, 'exact')}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {formatAccountingCell(row.additionsLiability, 'exact')}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {formatAccountingCell(row.interestExpense, 'exact')}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {formatAccountingCell(row.payments, 'exact')}
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium text-slate-900">
                      {formatAccountingCell(row.closingLiability, 'exact')}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {selectedCalc.isExempt
                        ? `${formatAccountingCell(row.exemptLeaseExpense, 'exact')}*`
                        : formatAccountingCell(row.depreciationExpense, 'exact')}
                    </td>
                    <td className="py-2.5 px-5 text-right font-medium text-slate-900">
                      {formatAccountingCell(row.closingNetROU, 'exact')}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-mono tabular-nums font-semibold">
                  <td className="py-2.5 px-5 font-sans text-slate-800">Lifetime Total</td>
                  <td className="py-2.5 px-3 text-right">—</td>
                  <td className="py-2.5 px-3 text-right text-slate-900">
                    {formatAccountingCell(selectedCalc.initialLeaseLiability, 'exact')}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-900">
                    {formatAccountingCell(selectedCalc.totalInterestOverTerm, 'exact')}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-900">
                    {formatAccountingCell(
                      selectedCalc.annualRollup.reduce((s, r) => s + r.payments, 0),
                      'exact'
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right">—</td>
                  <td className="py-2.5 px-3 text-right text-slate-900">
                    {selectedCalc.isExempt
                      ? `${formatAccountingCell(selectedCalc.totalCashPayments, 'exact')}*`
                      : formatAccountingCell(selectedCalc.totalDepreciationOverTerm, 'exact')}
                  </td>
                  <td className="py-2.5 px-5 text-right">—</td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <table className="w-full text-left border-collapse min-w-[860px] text-xs">
              <thead className="sticky top-0 bg-slate-50 z-10 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="py-2.5 px-5">#</th>
                  <th className="py-2.5 px-3">Period End</th>
                  <th className="py-2.5 px-3 text-right">Opening Liab.</th>
                  <th className="py-2.5 px-3 text-right">Payment</th>
                  <th className="py-2.5 px-3 text-right">Interest</th>
                  <th className="py-2.5 px-3 text-right">Principal</th>
                  <th className="py-2.5 px-3 text-right">Closing Liab.</th>
                  <th className="py-2.5 px-3 text-right">ROU Depr.</th>
                  <th className="py-2.5 px-5 text-right">Closing ROU</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {selectedCalc.schedule.map((row) => (
                  <tr key={row.periodNumber} className="hover:bg-slate-50/80">
                    <td className="py-2 px-5 text-slate-500">{row.periodNumber}</td>
                    <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                      {row.periodEnd}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700">
                      {formatAccountingCell(row.openingLiability, 'exact')}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-900">
                      {formatAccountingCell(row.payment, 'exact')}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700">
                      {formatAccountingCell(row.interestExpense, 'exact')}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700">
                      {formatAccountingCell(row.principalReduction, 'exact')}
                    </td>
                    <td className="py-2 px-3 text-right font-medium text-slate-900">
                      {formatAccountingCell(row.closingLiability, 'exact')}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700">
                      {selectedCalc.isExempt
                        ? `${formatAccountingCell(row.shortTermOrLowValueExpense, 'exact')}*`
                        : formatAccountingCell(row.depreciationExpense, 'exact')}
                    </td>
                    <td className="py-2 px-5 text-right font-medium text-slate-900">
                      {formatAccountingCell(row.closingROU, 'exact')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {selectedCalc.isExempt && (
          <p className="px-6 py-2.5 text-[11px] text-slate-500 border-t border-slate-100 bg-slate-50/50">
            * Exempt lease expense recognized straight-line in profit or loss per IFRS 16.6 (no balance sheet ROU asset or lease liability).
          </p>
        )}
      </section>
    </div>
  );
}
