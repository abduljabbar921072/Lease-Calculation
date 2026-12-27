import React from 'react';
import { ArrowRight, Check, Minus } from 'lucide-react';
import {
  ActiveTab,
  ClassificationIndicators,
  EntitySettings,
  LeaseCalculation,
  LeaseInput,
} from '../types/lease';
import { formatMoney } from '../utils/ifrs16Engine';

interface ClassifierViewProps {
  calculations: LeaseCalculation[];
  selectedCalc: LeaseCalculation | null;
  settings: EntitySettings;
  onSelectLeaseId: (id: string) => void;
  onUpdateLease: (updated: LeaseInput) => void;
  onNavigate: (tab: ActiveTab) => void;
}

export function ClassifierView({
  calculations,
  selectedCalc,
  settings,
  onSelectLeaseId,
  onUpdateLease,
  onNavigate,
}: ClassifierViewProps) {
  if (!selectedCalc) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
        <p className="text-sm text-slate-600">
          Add a lease contract in Portfolio to evaluate Operating vs. Finance Lease classification.
        </p>
      </div>
    );
  }

  const { lease, classification } = selectedCalc;

  const updateIndicator = (key: keyof ClassificationIndicators, value: boolean) => {
    onUpdateLease({
      ...lease,
      indicators: {
        ...lease.indicators,
        [key]: value,
      },
    });
  };

  const updateField = <K extends keyof LeaseInput>(key: K, value: LeaseInput[K]) => {
    onUpdateLease({
      ...lease,
      [key]: value,
    });
  };

  const lifeWidth = Math.min(100, Math.max(0, classification.economicLifeRatioPct));
  const fvWidth = Math.min(100, Math.max(0, classification.fairValueRatioPct));

  const frontLoadDiff =
    selectedCalc.year1TotalIFRS16Expense - selectedCalc.straightLineAnnualExpense;

  const isFinance = classification.classification === 'finance';
  const isExempt = classification.classification === 'exempt';

  return (
    <div className="space-y-6">
      {/* Contract selector + live classification verdict */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="classifier-lease-select"
              className="block text-xs font-medium text-slate-500 mb-1.5"
            >
              Contract under IFRS 16.61–65 assessment
            </label>
            <select
              id="classifier-lease-select"
              value={lease.id}
              onChange={(e) => onSelectLeaseId(e.target.value)}
              className="w-full max-w-md px-3 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            >
              {calculations.map((c) => (
                <option key={c.lease.id} value={c.lease.id}>
                  {c.lease.reference} — {c.lease.name} ({c.classification.shortLabel})
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 mt-2">
              {lease.assetClass} · {lease.termMonths} month term · {lease.usefulLifeMonths} month useful life · IBR {lease.discountRatePct.toFixed(2)}%
            </p>
          </div>

          <div className="lg:text-right shrink-0">
            <p className="text-xs font-medium text-slate-500 mb-1">
              Determination (Lessor / Classic Model)
            </p>
            <p
              className={`text-2xl font-semibold tracking-tight ${
                isFinance
                  ? 'text-accent'
                  : isExempt
                    ? 'text-amber-700'
                    : 'text-slate-900'
              }`}
            >
              {classification.label}
            </p>
            <p className="text-xs text-slate-600 mt-1 max-w-sm lg:ml-auto">
              {isFinance
                ? `${classification.primaryTriggers.length} primary indicator(s) and ${classification.secondaryTriggers.length} secondary indicator(s) met.`
                : isExempt
                  ? 'Recognized straight-line in profit or loss via IFRS 16.5 election.'
                  : 'Substantially all risks and rewards remain with the lessor.'}
            </p>
          </div>
        </div>

        {/* Crucial IFRS 16 Lessee vs Lessor Clarification */}
        <div className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs leading-relaxed">
          <div>
            <p className="font-semibold text-slate-900 mb-1">
              Lessee Accounting (IFRS 16 Single Model)
            </p>
            <p className="text-slate-600">{classification.lesseeTreatmentNote}</p>
          </div>
          <div>
            <p className="font-semibold text-slate-900 mb-1">
              Lessor Accounting (Dual Model · IFRS 16.61–87)
            </p>
            <p className="text-slate-600">{classification.lessorTreatmentNote}</p>
          </div>
        </div>
      </section>

      {/* 5 Primary Criteria (IFRS 16.63) + Quantitative Threshold Tests */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Primary Finance Lease Indicators (IFRS 16.63)
            </h2>
            <span className="text-xs text-slate-500">
              Any single &ldquo;Yes&rdquo; indicates a Finance Lease
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {/* Test 1 */}
            <label className="flex items-start justify-between gap-4 py-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  1. Transfer of Ownership (IFRS 16.63(a))
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  The lease transfers ownership of the underlying asset to the lessee by the end of the lease term.
                </p>
              </div>
              <input
                type="checkbox"
                checked={lease.indicators.transferOwnership}
                onChange={(e) => updateIndicator('transferOwnership', e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#0f4c5c] shrink-0 cursor-pointer"
              />
            </label>

            {/* Test 2 */}
            <label className="flex items-start justify-between gap-4 py-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  2. Bargain Purchase Option (IFRS 16.63(b))
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Option to purchase at a price expected to be sufficiently lower than fair value at exercise date.
                </p>
              </div>
              <input
                type="checkbox"
                checked={lease.indicators.bargainPurchaseOption}
                onChange={(e) => updateIndicator('bargainPurchaseOption', e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#0f4c5c] shrink-0 cursor-pointer"
              />
            </label>

            {/* Test 3: Quantitative Economic Life */}
            <div className="py-4 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    3. Major Part of Economic Life (IFRS 16.63(c))
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Rule-of-thumb benchmark: lease term covers 75% or more of remaining useful life.
                  </p>
                </div>
                <span
                  className={`text-xs font-mono tabular-nums font-semibold shrink-0 whitespace-nowrap ${
                    classification.meetsLifeTest ? 'text-accent' : 'text-slate-600'
                  }`}
                >
                  {classification.economicLifeRatioPct.toFixed(1)}% ·{' '}
                  {classification.meetsLifeTest ? 'Met' : 'Not met'}
                </span>
              </div>

              <div className="relative h-2.5 bg-slate-100 rounded-sm overflow-visible">
                <div
                  className="h-full rounded-sm transition-all duration-200"
                  style={{
                    width: `${lifeWidth}%`,
                    backgroundColor: classification.meetsLifeTest ? '#0f4c5c' : '#64748b',
                  }}
                />
                <div
                  className="absolute top-[-3px] bottom-[-3px] w-px bg-slate-900"
                  style={{ left: '75%' }}
                  title="75% benchmark"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Lease term (months)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={lease.termMonths}
                    onChange={(e) =>
                      updateField('termMonths', Math.max(1, Number(e.target.value) || 1))
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Economic useful life (months)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={lease.usefulLifeMonths}
                    onChange={(e) =>
                      updateField('usefulLifeMonths', Math.max(1, Number(e.target.value) || 1))
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            </div>

            {/* Test 4: Quantitative Fair Value */}
            <div className="py-4 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    4. Substantially All Fair Value (IFRS 16.63(d))
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Rule-of-thumb benchmark: PV of lease payments is 90% or more of underlying fair value.
                  </p>
                </div>
                <span
                  className={`text-xs font-mono tabular-nums font-semibold shrink-0 whitespace-nowrap ${
                    classification.meetsFairValueTest ? 'text-accent' : 'text-slate-600'
                  }`}
                >
                  {classification.fairValueRatioPct.toFixed(1)}% ·{' '}
                  {classification.meetsFairValueTest ? 'Met' : 'Not met'}
                </span>
              </div>

              <div className="relative h-2.5 bg-slate-100 rounded-sm overflow-visible">
                <div
                  className="h-full rounded-sm transition-all duration-200"
                  style={{
                    width: `${fvWidth}%`,
                    backgroundColor: classification.meetsFairValueTest ? '#0f4c5c' : '#64748b',
                  }}
                />
                <div
                  className="absolute top-[-3px] bottom-[-3px] w-px bg-slate-900"
                  style={{ left: '90%' }}
                  title="90% benchmark"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Underlying fair value ({settings.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={lease.fairValueUnderlying}
                    onChange={(e) =>
                      updateField('fairValueUnderlying', Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 mb-1">
                    PV of fixed &amp; terminal payments
                  </p>
                  <p className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-100 border border-slate-200 rounded text-slate-900">
                    {formatMoney(
                      selectedCalc.pvOfFixedPayments + selectedCalc.pvOfTerminalPayments,
                      settings.currency,
                      'exact'
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Test 5 */}
            <label className="flex items-start justify-between gap-4 py-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  5. Specialized Nature (IFRS 16.63(e))
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Asset is so specialized that only the lessee can use it without major modifications.
                </p>
              </div>
              <input
                type="checkbox"
                checked={lease.indicators.specializedNature}
                onChange={(e) => updateIndicator('specializedNature', e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#0f4c5c] shrink-0 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Right column: Secondary Indicators & Recognition Exemptions */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="text-sm font-semibold text-slate-900 mb-1">
              Secondary Indicators (IFRS 16.64)
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Individually or in combination, these also point toward a Finance Lease.
            </p>
            <div className="divide-y divide-slate-100">
              <label className="flex items-start justify-between gap-3 py-3 cursor-pointer">
                <span className="text-xs text-slate-700 leading-relaxed">
                  If cancelled, the lessor&rsquo;s losses associated with cancellation are borne by the lessee.
                </span>
                <input
                  type="checkbox"
                  checked={lease.indicators.cancellationLossToLessee}
                  onChange={(e) =>
                    updateIndicator('cancellationLossToLessee', e.target.checked)
                  }
                  className="mt-0.5 h-4 w-4 accent-[#0f4c5c] shrink-0 cursor-pointer"
                />
              </label>
              <label className="flex items-start justify-between gap-3 py-3 cursor-pointer">
                <span className="text-xs text-slate-700 leading-relaxed">
                  Gains or losses from fluctuation in fair value of the residual accrue to the lessee.
                </span>
                <input
                  type="checkbox"
                  checked={lease.indicators.residualValueFluctuationToLessee}
                  onChange={(e) =>
                    updateIndicator('residualValueFluctuationToLessee', e.target.checked)
                  }
                  className="mt-0.5 h-4 w-4 accent-[#0f4c5c] shrink-0 cursor-pointer"
                />
              </label>
              <label className="flex items-start justify-between gap-3 py-3 cursor-pointer">
                <span className="text-xs text-slate-700 leading-relaxed">
                  Ability to continue the lease for a secondary period at substantially below market rent.
                </span>
                <input
                  type="checkbox"
                  checked={lease.indicators.secondaryBelowMarketExtension}
                  onChange={(e) =>
                    updateIndicator('secondaryBelowMarketExtension', e.target.checked)
                  }
                  className="mt-0.5 h-4 w-4 accent-[#0f4c5c] shrink-0 cursor-pointer"
                />
              </label>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="text-sm font-semibold text-slate-900 mb-1">
              Lessee Recognition Exemptions (IFRS 16.5)
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Optional expedients allowing straight-line expense with no ROU asset or lease liability.
            </p>
            <div className="divide-y divide-slate-100">
              <label className="flex items-start justify-between gap-3 py-3 cursor-pointer">
                <div>
                  <p className="text-xs font-medium text-slate-900">
                    Short-Term Lease (≤ 12 months, IFRS 16.5(a))
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {classification.isShortTermEligible
                      ? 'Eligible — term is 12 months or less with no purchase option.'
                      : 'Not eligible — term exceeds 12 months or has purchase option.'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={lease.electShortTermExemption}
                  disabled={!classification.isShortTermEligible}
                  onChange={(e) => updateField('electShortTermExemption', e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#0f4c5c] shrink-0 cursor-pointer disabled:opacity-40"
                />
              </label>

              <label className="flex items-start justify-between gap-3 py-3 cursor-pointer">
                <div>
                  <p className="text-xs font-medium text-slate-900">
                    Low-Value Asset (≤ $5,000 when new, IFRS 16.5(b))
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {classification.isLowValueEligible
                      ? 'Eligible — underlying asset fair value is ≤ 5,000.'
                      : 'Not eligible — set fair value ≤ 5,000 per individual unit.'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={lease.electLowValueExemption}
                  disabled={!classification.isLowValueEligible}
                  onChange={(e) => updateField('electLowValueExemption', e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#0f4c5c] shrink-0 cursor-pointer disabled:opacity-40"
                />
              </label>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                onClick={() => onNavigate('calculator')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline cursor-pointer"
              >
                Open ROU Calculation &amp; Schedule
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Side-by-Side Comparison Matrix: Operating vs Finance vs IFRS 16 Lessee */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Operating vs. Finance Lease Accounting Matrix
          </h2>
          <span className="text-xs text-slate-500">
            Year 1 numeric impact for {lease.name}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px] text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-6 w-[26%]">Financial Statement Dimension</th>
                <th className="py-3 px-4 w-[24%]">
                  Operating Lease (Lessor / Legacy IAS 17)
                </th>
                <th className="py-3 px-4 w-[25%]">
                  Finance Lease (Lessor / Classic Model)
                </th>
                <th className="py-3 px-6 w-[25%] text-accent">
                  IFRS 16 Lessee (Active Result)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3.5 px-6 font-medium text-slate-900">
                  Balance Sheet Recognition
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  Off-balance-sheet for lessee; lessor retains fixed asset.
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  Lessee: ROU / Leased asset + liability. Lessor: Finance lease receivable.
                </td>
                <td className="py-3.5 px-6 font-mono tabular-nums text-slate-900">
                  {selectedCalc.isExempt ? (
                    'Exempt (Off-balance-sheet)'
                  ) : (
                    <>
                      ROU{' '}
                      {formatMoney(selectedCalc.initialROUAsset, settings.currency, 'exact')}
                      <br />
                      Liab.{' '}
                      {formatMoney(selectedCalc.initialLeaseLiability, settings.currency, 'exact')}
                    </>
                  )}
                </td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-medium text-slate-900">
                  Income Statement Profile
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  Single straight-line rent expense:
                  <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatMoney(selectedCalc.straightLineAnnualExpense, settings.currency, 'exact')}/yr
                  </div>
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  Front-loaded total expense (depreciation + declining interest).
                </td>
                <td className="py-3.5 px-6 text-slate-900">
                  <div className="font-mono tabular-nums">
                    {formatMoney(selectedCalc.year1TotalIFRS16Expense, settings.currency, 'exact')} (Yr 1)
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {frontLoadDiff >= 0 ? '+' : ''}
                    {formatMoney(frontLoadDiff, settings.currency, 'exact')} vs straight-line
                  </div>
                </td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-medium text-slate-900">
                  EBITDA Impact
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  Rent reduces EBITDA directly.
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  Excluded from EBITDA (reported below in D&amp;A and Finance Costs).
                </td>
                <td className="py-3.5 px-6 text-slate-700 inline-flex items-center gap-1.5">
                  {selectedCalc.isExempt ? (
                    <>
                      <Minus className="w-3.5 h-3.5 text-slate-400" />
                      Reduces EBITDA
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 text-accent" />
                      Higher EBITDA (D&amp;A + Interest)
                    </>
                  )}
                </td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-medium text-slate-900">
                  Cash Flow Statement
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  Operating cash outflow (100% of cash rent paid).
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  Principal in Financing; Interest in Operating or Financing.
                </td>
                <td className="py-3.5 px-6 text-slate-700">
                  {selectedCalc.isExempt
                    ? '100% Operating outflow'
                    : 'Principal: Financing · Interest: Policy choice (IAS 7)'}
                </td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-medium text-slate-900">
                  Risks &amp; Rewards Transfer
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  Remains substantially with the lessor.
                </td>
                <td className="py-3.5 px-4 text-slate-600">
                  Transferred substantially to the lessee.
                </td>
                <td className="py-3.5 px-6 font-medium text-slate-900">
                  {isFinance
                    ? 'Substantially transferred'
                    : isExempt
                      ? 'Short-term / low-value'
                      : 'Not transferred (still capitalized by lessee)'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
