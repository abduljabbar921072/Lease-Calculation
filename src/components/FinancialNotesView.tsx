import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Printer } from 'lucide-react';
import {
  AssetClass,
  EntitySettings,
  LeaseCalculation,
} from '../types/lease';
import {
  ASSET_CLASSES,
  downloadTextFile,
  formatAccountingCell,
} from '../utils/ifrs16Engine';

interface FinancialNotesViewProps {
  calculations: LeaseCalculation[];
  settings: EntitySettings;
  onUpdateSettings: (updated: EntitySettings) => void;
}

export function FinancialNotesView({
  calculations,
  settings,
  onUpdateSettings,
}: FinancialNotesViewProps) {
  const [copiedType, setCopiedType] = useState<'none' | 'text' | 'html'>('none');
  const noteSheetRef = useRef<HTMLDivElement>(null);

  const reportYear = settings.reportingPeriodEnd.slice(0, 4);
  const unitLabel =
    settings.rounding === 'thousands'
      ? `${settings.currency} '000`
      : settings.currency;

  const update = <K extends keyof EntitySettings>(key: K, value: EntitySettings[K]) => {
    onUpdateSettings({
      ...settings,
      [key]: value,
    });
  };

  // Aggregate IFRS 16 disclosures across portfolio
  const agg = useMemo(() => {
    const activeClasses = ASSET_CLASSES.filter((cls) =>
      calculations.some(
        (c) =>
          !c.isExempt &&
          c.lease.assetClass === cls &&
          (c.rouCostAtReportingDate > 0 || c.depreciationInYear > 0 || c.netROUClosing > 0)
      )
    );

    const byClass: Record<
      AssetClass,
      {
        openingCost: number;
        additionsCost: number;
        closingCost: number;
        openingDep: number;
        chargeDep: number;
        closingDep: number;
        netClosing: number;
      }
    > = {} as never;

    for (const cls of ASSET_CLASSES) {
      byClass[cls] = {
        openingCost: 0,
        additionsCost: 0,
        closingCost: 0,
        openingDep: 0,
        chargeDep: 0,
        closingDep: 0,
        netClosing: 0,
      };
    }

    let totalOpeningCost = 0;
    let totalAdditionsCost = 0;
    let totalClosingCost = 0;
    let totalOpeningDep = 0;
    let totalChargeDep = 0;
    let totalClosingDep = 0;
    let totalNetROU = 0;

    let liabOpening = 0;
    let liabAdditions = 0;
    let liabInterest = 0;
    let liabPayments = 0;
    let liabClosing = 0;
    let liabCurrent = 0;
    let liabNonCurrent = 0;

    let shortTermExp = 0;
    let lowValueExp = 0;
    let variableExp = 0;

    let mat1 = 0;
    let mat1to2 = 0;
    let mat2to5 = 0;
    let mat5plus = 0;
    let matTotal = 0;
    let futureFinanceCharges = 0;

    let financeLeasesCount = 0;
    let financeROU = 0;
    let financeLiab = 0;
    let financeUndiscounted = 0;
    let operatingLeasesCount = 0;
    let operatingROU = 0;
    let operatingLiab = 0;
    let operatingUndiscounted = 0;
    let exemptCount = 0;
    let exemptAnnualTotal = 0;

    for (const c of calculations) {
      if (!c.isExempt) {
        const cls = c.lease.assetClass;
        const openCost = c.isCommencedInReportingYear ? 0 : c.rouCostAtReportingDate;
        byClass[cls].openingCost += openCost;
        byClass[cls].additionsCost += c.rouAdditionsInYear;
        byClass[cls].closingCost += c.rouCostAtReportingDate;
        byClass[cls].openingDep += c.accumDepOpening;
        byClass[cls].chargeDep += c.depreciationInYear;
        byClass[cls].closingDep += c.accumDepClosing;
        byClass[cls].netClosing += c.netROUClosing;

        totalOpeningCost += openCost;
        totalAdditionsCost += c.rouAdditionsInYear;
        totalClosingCost += c.rouCostAtReportingDate;
        totalOpeningDep += c.accumDepOpening;
        totalChargeDep += c.depreciationInYear;
        totalClosingDep += c.accumDepClosing;
        totalNetROU += c.netROUClosing;

        liabOpening += c.liabilityOpening;
        liabAdditions += c.liabilityAdditionsInYear;
        liabInterest += c.interestInYear;
        liabPayments += c.paymentsInYear;
        liabClosing += c.liabilityClosing;
        liabCurrent += c.currentLiability;
        liabNonCurrent += c.nonCurrentLiability;

        mat1 += c.maturityWithin1Year;
        mat1to2 += c.maturity1To2Years;
        mat2to5 += c.maturity2To5Years;
        mat5plus += c.maturityOver5Years;
        matTotal += c.totalUndiscountedRemaining;
        futureFinanceCharges += c.futureFinanceCharges;
      }

      shortTermExp += c.shortTermExpenseInYear;
      lowValueExp += c.lowValueExpenseInYear;
      variableExp += c.variableExpenseInYear;

      if (c.classification.classification === 'finance') {
        financeLeasesCount += 1;
        financeROU += c.netROUClosing;
        financeLiab += c.liabilityClosing;
        financeUndiscounted += c.totalUndiscountedRemaining;
      } else if (c.classification.classification === 'operating') {
        operatingLeasesCount += 1;
        operatingROU += c.netROUClosing;
        operatingLiab += c.liabilityClosing;
        operatingUndiscounted += c.totalUndiscountedRemaining;
      } else {
        exemptCount += 1;
        exemptAnnualTotal += c.shortTermExpenseInYear + c.lowValueExpenseInYear;
      }
    }

    const totalCashOutflow =
      liabPayments + shortTermExp + lowValueExp + variableExp;
    const weightedIBR =
      liabClosing > 0
        ? calculations
            .filter((c) => !c.isExempt && c.liabilityClosing > 0)
            .reduce((s, c) => s + c.lease.discountRatePct * c.liabilityClosing, 0) /
          liabClosing
        : 0;

    return {
      activeClasses,
      byClass,
      totalOpeningCost,
      totalAdditionsCost,
      totalClosingCost,
      totalOpeningDep,
      totalChargeDep,
      totalClosingDep,
      totalNetROU,
      liabOpening,
      liabAdditions,
      liabInterest,
      liabPayments,
      liabClosing,
      liabCurrent,
      liabNonCurrent,
      shortTermExp,
      lowValueExp,
      variableExp,
      totalCashOutflow,
      mat1,
      mat1to2,
      mat2to5,
      mat5plus,
      matTotal,
      futureFinanceCharges,
      financeLeasesCount,
      financeROU,
      financeLiab,
      financeUndiscounted,
      operatingLeasesCount,
      operatingROU,
      operatingLiab,
      operatingUndiscounted,
      exemptCount,
      exemptAnnualTotal,
      weightedIBR,
    };
  }, [calculations]);

  const buildMarkdownExport = (): string => {
    const f = (n: number) => formatAccountingCell(n, settings.rounding);
    const n = settings.noteNumber || '14';
    const lines: string[] = [
      `# ${settings.entityName}`,
      `## Note ${n}. Leases (IFRS 16)`,
      `For the year ended ${settings.reportingPeriodEnd} (Amounts in ${unitLabel})`,
      '',
    ];

    if (settings.includeAccountingPolicies) {
      lines.push(
        `### ${n}.1 Basis of Preparation & Accounting Policies`,
        `The Group assesses whether a contract is or contains a lease at inception of the contract. For all leases in which it is a lessee, the Group recognizes a right-of-use (ROU) asset and a corresponding lease liability, except for short-term leases (12 months or less) and leases of low-value assets (new value below USD 5,000), which are recognized as an operating expense on a straight-line basis (IFRS 16.5–6).`,
        `Lease liabilities are initially measured at the present value of unpaid lease payments, discounted using the incremental borrowing rate (weighted average: ${agg.weightedIBR.toFixed(2)}%). ROU assets are measured at cost comprising the initial lease liability, prepayments made at or before commencement, initial direct costs, and estimated dismantling costs, less lease incentives received (IFRS 16.24).`,
        ''
      );
    }

    if (settings.includeROUMovement) {
      lines.push(
        `### ${n}.2 Right-of-Use Assets Movement Schedule (IFRS 16.53(a), (h), (j))`,
        `| Line Item | ${agg.activeClasses.join(' | ')} | Total (${unitLabel}) |`,
        `|---|${agg.activeClasses.map(() => '---:').join('|')}|---:|`,
        `| Opening cost | ${agg.activeClasses.map((c) => f(agg.byClass[c].openingCost)).join(' | ')} | ${f(agg.totalOpeningCost)} |`,
        `| Additions | ${agg.activeClasses.map((c) => f(agg.byClass[c].additionsCost)).join(' | ')} | ${f(agg.totalAdditionsCost)} |`,
        `| Closing cost | ${agg.activeClasses.map((c) => f(agg.byClass[c].closingCost)).join(' | ')} | ${f(agg.totalClosingCost)} |`,
        `| Opening accum. depr. | ${agg.activeClasses.map((c) => f(-agg.byClass[c].openingDep)).join(' | ')} | ${f(-agg.totalOpeningDep)} |`,
        `| Depreciation charge | ${agg.activeClasses.map((c) => f(-agg.byClass[c].chargeDep)).join(' | ')} | ${f(-agg.totalChargeDep)} |`,
        `| Closing accum. depr. | ${agg.activeClasses.map((c) => f(-agg.byClass[c].closingDep)).join(' | ')} | ${f(-agg.totalClosingDep)} |`,
        `| **Net carrying amount** | ${agg.activeClasses.map((c) => `**${f(agg.byClass[c].netClosing)}**`).join(' | ')} | **${f(agg.totalNetROU)}** |`,
        ''
      );
    }

    if (settings.includeLiabilityMovement) {
      lines.push(
        `### ${n}.3 Lease Liabilities (IFRS 16.47(b))`,
        `- Opening balance: ${f(agg.liabOpening)}`,
        `- Additions during the year: ${f(agg.liabAdditions)}`,
        `- Accretion of interest: ${f(agg.liabInterest)}`,
        `- Lease payments made: ${f(-agg.liabPayments)}`,
        `- **Closing balance: ${f(agg.liabClosing)}** (Current: ${f(agg.liabCurrent)} | Non-current: ${f(agg.liabNonCurrent)})`,
        ''
      );
    }

    if (settings.includeProfitOrLoss) {
      lines.push(
        `### ${n}.4 Amounts Recognised in Profit or Loss (IFRS 16.53)`,
        `- Depreciation of right-of-use assets: ${f(agg.totalChargeDep)}`,
        `- Interest expense on lease liabilities: ${f(agg.liabInterest)}`,
        `- Expense relating to short-term leases: ${f(agg.shortTermExp)}`,
        `- Expense relating to low-value assets: ${f(agg.lowValueExp)}`,
        `- Variable lease payments not included in liabilities: ${f(agg.variableExp)}`,
        `- **Total cash outflow for leases (IFRS 16.53(g)): ${f(agg.totalCashOutflow)}**`,
        ''
      );
    }

    if (settings.includeMaturityAnalysis) {
      lines.push(
        `### ${n}.5 Contractual Maturity Analysis — Undiscounted (IFRS 16.58)`,
        `- Within 1 year: ${f(agg.mat1)}`,
        `- Between 1 and 2 years: ${f(agg.mat1to2)}`,
        `- Between 2 and 5 years: ${f(agg.mat2to5)}`,
        `- Over 5 years: ${f(agg.mat5plus)}`,
        `- Total undiscounted lease liabilities: ${f(agg.matTotal)}`,
        `- Less: Future finance charges: ${f(-agg.futureFinanceCharges)}`,
        `- **Present value of lease liabilities: ${f(agg.liabClosing)}**`,
        ''
      );
    }

    if (settings.includeClassificationComparison) {
      lines.push(
        `### ${n}.6 Operating vs. Finance Lease Classification Summary`,
        `- Finance leases (${agg.financeLeasesCount}): Net ROU ${f(agg.financeROU)} | Liability ${f(agg.financeLiab)} | Undiscounted ${f(agg.financeUndiscounted)}`,
        `- Operating leases (${agg.operatingLeasesCount}): Net ROU ${f(agg.operatingROU)} | Liability ${f(agg.operatingLiab)} | Undiscounted ${f(agg.operatingUndiscounted)}`,
        `- Recognition exemptions (${agg.exemptCount}): Expensed FY${reportYear} ${f(agg.exemptAnnualTotal)}`,
        ''
      );
    }

    if (settings.customCommentary.trim()) {
      lines.push(`### Additional Management Disclosures`, settings.customCommentary.trim(), '');
    }

    return lines.join('\n');
  };

  const handleCopyPlainText = async () => {
    await navigator.clipboard.writeText(buildMarkdownExport());
    setCopiedType('text');
    setTimeout(() => setCopiedType('none'), 2200);
  };

  const handleCopyHTML = async () => {
    if (!noteSheetRef.current) return;
    const html = noteSheetRef.current.innerHTML;
    try {
      const blob = new Blob([html], { type: 'text/html' });
      const textBlob = new Blob([buildMarkdownExport()], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/html': blob, 'text/plain': textBlob }),
      ]);
    } catch {
      await navigator.clipboard.writeText(buildMarkdownExport());
    }
    setCopiedType('html');
    setTimeout(() => setCopiedType('none'), 2200);
  };

  const handleDownloadMarkdown = () => {
    downloadTextFile(
      `note_${settings.noteNumber || '14'}_ifrs16_leases_${reportYear}.md`,
      buildMarkdownExport(),
      'text/markdown;charset=utf-8;'
    );
  };

  const noteNum = settings.noteNumber || '14';
  const f = (n: number) => formatAccountingCell(n, settings.rounding);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Configuration Sidebar (hidden in print) */}
      <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-5 no-print">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            Reporting Entity Settings
          </h2>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Entity Name
              </label>
              <input
                type="text"
                value={settings.entityName}
                onChange={(e) => update('entityName', e.target.value)}
                className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-accent"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Note Number
                </label>
                <input
                  type="text"
                  value={settings.noteNumber}
                  onChange={(e) => update('noteNumber', e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Year Ended
                </label>
                <input
                  type="date"
                  value={settings.reportingPeriodEnd}
                  onChange={(e) => update('reportingPeriodEnd', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-accent"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Currency
                </label>
                <select
                  value={settings.currency}
                  onChange={(e) =>
                    update('currency', e.target.value as EntitySettings['currency'])
                  }
                  className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                >
                  {(['USD', 'EUR', 'GBP', 'PKR', 'AED', 'INR', 'CAD', 'AUD'] as const).map(
                    (cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Rounding Basis
                </label>
                <select
                  value={settings.rounding}
                  onChange={(e) =>
                    update('rounding', e.target.value as EntitySettings['rounding'])
                  }
                  className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                >
                  <option value="exact">Exact units</option>
                  <option value="thousands">Thousands (&lsquo;000)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200">
          <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
            Include Disclosure Sections
          </h3>
          <div className="space-y-2 text-xs">
            {(
              [
                ['includeAccountingPolicies', `${noteNum}.1 Accounting Policies & IBR`],
                ['includeROUMovement', `${noteNum}.2 ROU Assets Roll-Forward (16.53(j))`],
                ['includeLiabilityMovement', `${noteNum}.3 Lease Liabilities Movement (16.47)`],
                ['includeProfitOrLoss', `${noteNum}.4 Profit or Loss & Cash Flow (16.53)`],
                ['includeMaturityAnalysis', `${noteNum}.5 Maturity Analysis (16.58)`],
                ['includeClassificationComparison', `${noteNum}.6 Operating vs. Finance Summary`],
                ['separateNonLeaseComponents', 'Separate non-lease components policy'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 cursor-pointer py-0.5">
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) => update(key, e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#0f4c5c] shrink-0"
                />
                <span className="text-slate-700">{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200">
          <label className="block text-xs font-semibold text-slate-900 mb-1.5">
            Additional Management Commentary
          </label>
          <textarea
            rows={4}
            value={settings.customCommentary}
            onChange={(e) => update('customCommentary', e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-accent leading-relaxed"
          />
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-2">
          <button
            onClick={() => window.print()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save Notes as PDF
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleCopyHTML}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
            >
              {copiedType === 'html' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Tables
                </>
              )}
            </button>
            <button
              onClick={handleCopyPlainText}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
            >
              {copiedType === 'text' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Text
                </>
              )}
            </button>
          </div>
          <button
            onClick={handleDownloadMarkdown}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Markdown (.md)
          </button>
        </div>
      </aside>

      {/* Right Column: Print-Ready Audited Financial Statement Notes Document */}
      <article
        ref={noteSheetRef}
        className="xl:col-span-8 bg-white border border-slate-200 rounded-lg px-7 sm:px-10 py-9 print-only-full text-slate-900"
      >
        {/* Formal Annual Report Header */}
        <header className="pb-5 mb-7 border-b-2 border-slate-900">
          <p className="text-xs font-medium text-slate-500 mb-1">
            {settings.entityName}
          </p>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Note {noteNum}. Leases (IFRS 16)
          </h1>
          <p className="text-xs text-slate-600 mt-1.5">
            Notes to the Consolidated Financial Statements for the year ended{' '}
            <span className="font-mono">{settings.reportingPeriodEnd}</span> · Expressed in{' '}
            <span className="font-medium text-slate-900">{unitLabel}</span>
          </p>
        </header>

        <div className="space-y-8 text-[13px] leading-relaxed">
          {/* Note X.1 Accounting Policies */}
          {settings.includeAccountingPolicies && (
            <section className="print-break-inside-avoid">
              <h2 className="text-sm font-semibold text-slate-900 mb-2.5">
                {noteNum}.1 Basis of Preparation and Material Accounting Policies
              </h2>
              <div className="space-y-2.5 text-slate-700">
                <p>
                  At inception of a contract, the entity assesses whether the contract is, or contains, a lease—namely, whether it conveys the right to control the use of an identified asset for a period of time in exchange for consideration (IFRS 16.9).
                </p>
                <p>
                  As a lessee, the entity recognizes a right-of-use asset and a corresponding lease liability at the commencement date for all lease contracts, except for short-term leases (lease term of 12 months or less with no purchase option) and leases of low-value assets (individual replacement value below USD 5,000 when new), for which payments are expensed on a straight-line basis over the lease term (IFRS 16.5–6).
                </p>
                <p>
                  Lease liabilities are initially measured at the present value of unpaid lease payments, discounted at the interest rate implicit in the lease or, where unavailable, the incremental borrowing rate (weighted average across active leases:{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {agg.weightedIBR.toFixed(2)}%
                  </span>
                  ). Right-of-use assets are measured at cost comprising the initial lease liability, lease payments made at or before commencement, initial direct costs, and estimated restoration obligations, less lease incentives received (IFRS 16.24).
                </p>
                <p>
                  Depreciation of right-of-use assets is charged on a straight-line basis over the shorter of the lease term and the useful life of the underlying asset, unless ownership transfers or a purchase option is reasonably certain to be exercised, in which case the useful life of the underlying asset is used (IFRS 16.32).
                  {settings.separateNonLeaseComponents
                    ? ' Non-lease components (such as maintenance and service charges) are separated from lease components and expensed as incurred.'
                    : ' The entity has elected the practical expedient not to separate non-lease components from lease components.'}
                </p>
              </div>
            </section>
          )}

          {/* Note X.2 Right-of-Use Assets Movement Schedule */}
          {settings.includeROUMovement && (
            <section className="print-break-inside-avoid">
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  {noteNum}.2 Right-of-Use Assets Movement Schedule
                </h2>
                <span className="text-[11px] text-slate-500">
                  IFRS 16.53(a), (h), (j) · {unitLabel}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-t border-b border-slate-900 text-slate-900 font-semibold">
                      <th className="py-2 pr-4">Line Item</th>
                      {agg.activeClasses.map((cls) => (
                        <th key={cls} className="py-2 px-3 text-right whitespace-nowrap">
                          {cls}
                        </th>
                      ))}
                      <th className="py-2 pl-3 text-right whitespace-nowrap">Total</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular-nums text-slate-800">
                    <tr>
                      <td colSpan={agg.activeClasses.length + 2} className="pt-2.5 pb-1 font-sans font-semibold text-slate-900">
                        Cost
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 pr-4 font-sans text-slate-700">At beginning of year</td>
                      {agg.activeClasses.map((cls) => (
                        <td key={cls} className="py-1 px-3 text-right">
                          {f(agg.byClass[cls].openingCost)}
                        </td>
                      ))}
                      <td className="py-1 pl-3 text-right">{f(agg.totalOpeningCost)}</td>
                    </tr>
                    <tr>
                      <td className="py-1 pr-4 font-sans text-slate-700">Additions</td>
                      {agg.activeClasses.map((cls) => (
                        <td key={cls} className="py-1 px-3 text-right">
                          {f(agg.byClass[cls].additionsCost)}
                        </td>
                      ))}
                      <td className="py-1 pl-3 text-right">{f(agg.totalAdditionsCost)}</td>
                    </tr>
                    <tr className="border-t border-slate-300 font-medium text-slate-900">
                      <td className="py-1.5 pr-4 font-sans">At end of year</td>
                      {agg.activeClasses.map((cls) => (
                        <td key={cls} className="py-1.5 px-3 text-right">
                          {f(agg.byClass[cls].closingCost)}
                        </td>
                      ))}
                      <td className="py-1.5 pl-3 text-right">{f(agg.totalClosingCost)}</td>
                    </tr>

                    <tr>
                      <td colSpan={agg.activeClasses.length + 2} className="pt-3 pb-1 font-sans font-semibold text-slate-900">
                        Accumulated Depreciation
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 pr-4 font-sans text-slate-700">At beginning of year</td>
                      {agg.activeClasses.map((cls) => (
                        <td key={cls} className="py-1 px-3 text-right">
                          {f(-agg.byClass[cls].openingDep)}
                        </td>
                      ))}
                      <td className="py-1 pl-3 text-right">{f(-agg.totalOpeningDep)}</td>
                    </tr>
                    <tr>
                      <td className="py-1 pr-4 font-sans text-slate-700">Depreciation charge for the year</td>
                      {agg.activeClasses.map((cls) => (
                        <td key={cls} className="py-1 px-3 text-right">
                          {f(-agg.byClass[cls].chargeDep)}
                        </td>
                      ))}
                      <td className="py-1 pl-3 text-right">{f(-agg.totalChargeDep)}</td>
                    </tr>
                    <tr className="border-t border-slate-300 font-medium text-slate-900">
                      <td className="py-1.5 pr-4 font-sans">At end of year</td>
                      {agg.activeClasses.map((cls) => (
                        <td key={cls} className="py-1.5 px-3 text-right">
                          {f(-agg.byClass[cls].closingDep)}
                        </td>
                      ))}
                      <td className="py-1.5 pl-3 text-right">{f(-agg.totalClosingDep)}</td>
                    </tr>

                    <tr className="note-double-underline font-semibold text-slate-900">
                      <td className="py-2 pr-4 font-sans">Net carrying amount at {settings.reportingPeriodEnd}</td>
                      {agg.activeClasses.map((cls) => (
                        <td key={cls} className="py-2 px-3 text-right">
                          {f(agg.byClass[cls].netClosing)}
                        </td>
                      ))}
                      <td className="py-2 pl-3 text-right">{f(agg.totalNetROU)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Note X.3 Lease Liabilities */}
          {settings.includeLiabilityMovement && (
            <section className="print-break-inside-avoid">
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  {noteNum}.3 Lease Liabilities
                </h2>
                <span className="text-[11px] text-slate-500">
                  IFRS 16.47(b) · {unitLabel}
                </span>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-t border-b border-slate-900 text-slate-900 font-semibold">
                    <th className="py-2 pr-4">Movement Reconciliation</th>
                    <th className="py-2 pl-4 text-right w-40">FY {reportYear}</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums text-slate-800">
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Opening lease liabilities</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.liabOpening)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Additions (new lease contracts)</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.liabAdditions)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Accretion of interest (finance cost)</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.liabInterest)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Lease payments made</td>
                    <td className="py-1.5 pl-4 text-right">{f(-agg.liabPayments)}</td>
                  </tr>
                  <tr className="note-double-underline font-semibold text-slate-900">
                    <td className="py-2 pr-4 font-sans">Closing lease liabilities</td>
                    <td className="py-2 pl-4 text-right">{f(agg.liabClosing)}</td>
                  </tr>
                  <tr>
                    <td colSpan={2} className="pt-3 pb-1 font-sans font-semibold text-slate-900">
                      Statement of Financial Position Classification
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1 pr-4 font-sans text-slate-700">Current (payable within 12 months)</td>
                    <td className="py-1 pl-4 text-right">{f(agg.liabCurrent)}</td>
                  </tr>
                  <tr>
                    <td className="py-1 pr-4 font-sans text-slate-700">Non-current (payable after 12 months)</td>
                    <td className="py-1 pl-4 text-right">{f(agg.liabNonCurrent)}</td>
                  </tr>
                  <tr className="border-t border-slate-300 font-semibold text-slate-900">
                    <td className="py-1.5 pr-4 font-sans">Total lease liabilities</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.liabClosing)}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          {/* Note X.4 Amounts Recognised in Profit or Loss */}
          {settings.includeProfitOrLoss && (
            <section className="print-break-inside-avoid">
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  {noteNum}.4 Amounts Recognised in Profit or Loss and Cash Flows
                </h2>
                <span className="text-[11px] text-slate-500">
                  IFRS 16.53(a)–(g) · {unitLabel}
                </span>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-t border-b border-slate-900 text-slate-900 font-semibold">
                    <th className="py-2 pr-4">Line Item</th>
                    <th className="py-2 pl-4 text-right w-40">FY {reportYear}</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums text-slate-800">
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Depreciation expense of right-of-use assets</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.totalChargeDep)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Interest expense on lease liabilities</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.liabInterest)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Expense relating to short-term leases (IFRS 16.53(c))</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.shortTermExp)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Expense relating to low-value assets (IFRS 16.53(d))</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.lowValueExp)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Variable lease payments not included in liabilities (IFRS 16.53(e))</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.variableExp)}</td>
                  </tr>
                  <tr className="border-t border-slate-300 font-semibold text-slate-900">
                    <td className="py-1.5 pr-4 font-sans">Total amount recognised in profit or loss</td>
                    <td className="py-1.5 pl-4 text-right">
                      {f(
                        agg.totalChargeDep +
                          agg.liabInterest +
                          agg.shortTermExp +
                          agg.lowValueExp +
                          agg.variableExp
                      )}
                    </td>
                  </tr>
                  <tr className="note-double-underline font-semibold text-slate-900">
                    <td className="py-2 pr-4 font-sans">Total cash outflow for leases (IFRS 16.53(g))</td>
                    <td className="py-2 pl-4 text-right">{f(agg.totalCashOutflow)}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          {/* Note X.5 Maturity Analysis */}
          {settings.includeMaturityAnalysis && (
            <section className="print-break-inside-avoid">
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  {noteNum}.5 Contractual Maturity Analysis of Lease Liabilities
                </h2>
                <span className="text-[11px] text-slate-500">
                  Undiscounted cash flows · IFRS 16.58 · {unitLabel}
                </span>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-t border-b border-slate-900 text-slate-900 font-semibold">
                    <th className="py-2 pr-4">Maturity Band</th>
                    <th className="py-2 pl-4 text-right w-40">As at {settings.reportingPeriodEnd}</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums text-slate-800">
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Within 1 year</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.mat1)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Between 1 and 2 years</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.mat1to2)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Between 2 and 5 years</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.mat2to5)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Over 5 years</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.mat5plus)}</td>
                  </tr>
                  <tr className="border-t border-slate-300 font-medium text-slate-900">
                    <td className="py-1.5 pr-4 font-sans">Total undiscounted lease payments</td>
                    <td className="py-1.5 pl-4 text-right">{f(agg.matTotal)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-4 font-sans text-slate-700">Less: Future finance charges</td>
                    <td className="py-1.5 pl-4 text-right">{f(-agg.futureFinanceCharges)}</td>
                  </tr>
                  <tr className="note-double-underline font-semibold text-slate-900">
                    <td className="py-2 pr-4 font-sans">Present value of lease liabilities</td>
                    <td className="py-2 pl-4 text-right">{f(agg.liabClosing)}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          {/* Note X.6 Operating vs. Finance Lease Classification Summary */}
          {settings.includeClassificationComparison && (
            <section className="print-break-inside-avoid">
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  {noteNum}.6 Operating vs. Finance Lease Classification Summary
                </h2>
                <span className="text-[11px] text-slate-500">
                  IFRS 16.61–65 Indicators · {unitLabel}
                </span>
              </div>

              <p className="text-xs text-slate-600 mb-3">
                For comparative analysis and lessor-mirror disclosure, contracts are categorized according to whether substantially all risks and rewards incidental to ownership transfer to the lessee:
              </p>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-t border-b border-slate-900 text-slate-900 font-semibold">
                    <th className="py-2 pr-3">Classification</th>
                    <th className="py-2 px-3 text-right">Contracts</th>
                    <th className="py-2 px-3 text-right">Net ROU Asset</th>
                    <th className="py-2 px-3 text-right">Lease Liability</th>
                    <th className="py-2 pl-3 text-right">Undiscounted Rem.</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums text-slate-800">
                  <tr>
                    <td className="py-1.5 pr-3 font-sans text-slate-700">Finance leases</td>
                    <td className="py-1.5 px-3 text-right">{agg.financeLeasesCount}</td>
                    <td className="py-1.5 px-3 text-right">{f(agg.financeROU)}</td>
                    <td className="py-1.5 px-3 text-right">{f(agg.financeLiab)}</td>
                    <td className="py-1.5 pl-3 text-right">{f(agg.financeUndiscounted)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 font-sans text-slate-700">Operating leases (capitalised under IFRS 16)</td>
                    <td className="py-1.5 px-3 text-right">{agg.operatingLeasesCount}</td>
                    <td className="py-1.5 px-3 text-right">{f(agg.operatingROU)}</td>
                    <td className="py-1.5 px-3 text-right">{f(agg.operatingLiab)}</td>
                    <td className="py-1.5 pl-3 text-right">{f(agg.operatingUndiscounted)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 font-sans text-slate-700">Short-term &amp; low-value exemptions (IFRS 16.5)</td>
                    <td className="py-1.5 px-3 text-right">{agg.exemptCount}</td>
                    <td className="py-1.5 px-3 text-right">—</td>
                    <td className="py-1.5 px-3 text-right">—</td>
                    <td className="py-1.5 pl-3 text-right">—</td>
                  </tr>
                  <tr className="note-double-underline font-semibold text-slate-900">
                    <td className="py-2 pr-3 font-sans">Total portfolio</td>
                    <td className="py-2 px-3 text-right">{calculations.length}</td>
                    <td className="py-2 px-3 text-right">{f(agg.totalNetROU)}</td>
                    <td className="py-2 px-3 text-right">{f(agg.liabClosing)}</td>
                    <td className="py-2 pl-3 text-right">{f(agg.matTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          {settings.customCommentary.trim() && (
            <section className="pt-2 print-break-inside-avoid">
              <h2 className="text-sm font-semibold text-slate-900 mb-2">
                {noteNum}.7 Additional Disclosures
              </h2>
              <p className="text-slate-700 whitespace-pre-line">
                {settings.customCommentary}
              </p>
            </section>
          )}
        </div>
      </article>
    </div>
  );
}
