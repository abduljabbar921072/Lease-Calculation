import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Copy,
  Download,
  FileText,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  ActiveTab,
  ClassicClassification,
  EntitySettings,
  LeaseCalculation,
} from '../types/lease';
import {
  ASSET_CLASSES,
  exportPortfolioCSV,
  formatMoney,
} from '../utils/ifrs16Engine';

interface PortfolioViewProps {
  calculations: LeaseCalculation[];
  settings: EntitySettings;
  onSelectLease: (id: string, targetTab: ActiveTab) => void;
  onCreateLease: () => void;
  onDuplicateLease: (id: string) => void;
  onDeleteLease: (id: string) => void;
  onResetSampleData: () => void;
}

type SortKey = 'name' | 'assetClass' | 'rou' | 'liability' | 'term' | 'rate';

const CLASS_COLORS: Record<string, string> = {
  Property: '#0f4c5c',
  'Plant & Equipment': '#2c7a7b',
  'Motor Vehicles': '#4a6fa5',
  'IT Equipment': '#64748b',
  'Office Equipment': '#94a3b8',
};

export function PortfolioView({
  calculations,
  settings,
  onSelectLease,
  onCreateLease,
  onDuplicateLease,
  onDeleteLease,
  onResetSampleData,
}: PortfolioViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<'all' | ClassicClassification>('all');
  const [assetFilter, setAssetFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('rou');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [hoveredClass, setHoveredClass] = useState<string | null>(null);

  const totals = useMemo(() => {
    let totalNetROU = 0;
    let totalLiability = 0;
    let currentLiability = 0;
    let nonCurrentLiability = 0;
    let annualDepreciation = 0;
    let annualInterest = 0;
    let financeCount = 0;
    let operatingCount = 0;
    let exemptCount = 0;
    let maturity1 = 0;
    let maturity1to2 = 0;
    let maturity2to5 = 0;
    let maturity5plus = 0;

    for (const c of calculations) {
      totalNetROU += c.netROUClosing;
      totalLiability += c.liabilityClosing;
      currentLiability += c.currentLiability;
      nonCurrentLiability += c.nonCurrentLiability;
      annualDepreciation += c.depreciationInYear;
      annualInterest += c.interestInYear;
      maturity1 += c.maturityWithin1Year;
      maturity1to2 += c.maturity1To2Years;
      maturity2to5 += c.maturity2To5Years;
      maturity5plus += c.maturityOver5Years;
      if (c.classification.classification === 'finance') financeCount += 1;
      else if (c.classification.classification === 'operating') operatingCount += 1;
      else exemptCount += 1;
    }

    return {
      totalNetROU,
      totalLiability,
      currentLiability,
      nonCurrentLiability,
      annualDepreciation,
      annualInterest,
      annualPnL: annualDepreciation + annualInterest,
      financeCount,
      operatingCount,
      exemptCount,
      maturity1,
      maturity1to2,
      maturity2to5,
      maturity5plus,
      maturityTotal: maturity1 + maturity1to2 + maturity2to5 + maturity5plus,
    };
  }, [calculations]);

  const classBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of calculations) {
      if (c.netROUClosing <= 0) continue;
      map.set(c.lease.assetClass, (map.get(c.lease.assetClass) ?? 0) + c.netROUClosing);
    }
    return Array.from(map.entries())
      .map(([assetClass, amount]) => ({
        assetClass,
        amount,
        share: totals.totalNetROU > 0 ? (amount / totals.totalNetROU) * 100 : 0,
        color: CLASS_COLORS[assetClass] ?? '#475569',
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [calculations, totals.totalNetROU]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return calculations
      .filter((c) => {
        if (classFilter !== 'all' && c.classification.classification !== classFilter) {
          return false;
        }
        if (assetFilter !== 'all' && c.lease.assetClass !== assetFilter) {
          return false;
        }
        if (!q) return true;
        return (
          c.lease.name.toLowerCase().includes(q) ||
          c.lease.reference.toLowerCase().includes(q) ||
          c.lease.lessor.toLowerCase().includes(q) ||
          c.lease.assetClass.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        switch (sortKey) {
          case 'name':
            cmp = a.lease.name.localeCompare(b.lease.name);
            break;
          case 'assetClass':
            cmp = a.lease.assetClass.localeCompare(b.lease.assetClass);
            break;
          case 'rou':
            cmp = a.netROUClosing - b.netROUClosing;
            break;
          case 'liability':
            cmp = a.liabilityClosing - b.liabilityClosing;
            break;
          case 'term':
            cmp = a.lease.termMonths - b.lease.termMonths;
            break;
          case 'rate':
            cmp = a.lease.discountRatePct - b.lease.discountRatePct;
            break;
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [calculations, searchQuery, classFilter, assetFilter, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'assetClass' ? 'asc' : 'desc');
    }
  };

  const maturityBars = [
    { label: 'Within 1 year', value: totals.maturity1, color: '#0f4c5c' },
    { label: '1 to 2 years', value: totals.maturity1to2, color: '#2c7a7b' },
    { label: '2 to 5 years', value: totals.maturity2to5, color: '#4a6fa5' },
    { label: 'Over 5 years', value: totals.maturity5plus, color: '#94a3b8' },
  ];
  const maxMaturity = Math.max(1, ...maturityBars.map((b) => b.value));

  const reportYear = settings.reportingPeriodEnd.slice(0, 4);

  if (calculations.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg px-8 py-16 text-center">
        <FileText className="w-8 h-8 text-slate-400 mx-auto mb-4" strokeWidth={1.5} />
        <h2 className="text-lg font-semibold text-slate-900 mb-2">
          No leases in your portfolio
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
          Add your first lease contract to evaluate operating versus finance classification, calculate right-of-use assets automatically, and populate your IFRS 16 financial statement notes.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={onCreateLease}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add First Lease
          </button>
          <button
            onClick={onResetSampleData}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load Sample Portfolio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip — Single elevated surface with vertical hairlines */}
      <section
        aria-label="Portfolio summary"
        className="bg-white border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <div className="px-6 py-5">
          <p className="text-xs font-medium text-slate-500 mb-1.5">
            Net Right-of-Use Assets
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums tracking-tight text-slate-900">
            {formatMoney(totals.totalNetROU, settings.currency, settings.rounding)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            As at {settings.reportingPeriodEnd}
            {settings.rounding === 'thousands' ? ' · in thousands' : ''}
          </p>
        </div>

        <div className="px-6 py-5">
          <p className="text-xs font-medium text-slate-500 mb-1.5">
            Total Lease Liabilities
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums tracking-tight text-slate-900">
            {formatMoney(totals.totalLiability, settings.currency, settings.rounding)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
            Current {formatMoney(totals.currentLiability, settings.currency, settings.rounding)} · Non-current{' '}
            {formatMoney(totals.nonCurrentLiability, settings.currency, settings.rounding)}
          </p>
        </div>

        <div className="px-6 py-5">
          <p className="text-xs font-medium text-slate-500 mb-1.5">
            FY{reportYear} P&amp;L Recognition
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums tracking-tight text-slate-900">
            {formatMoney(totals.annualPnL, settings.currency, settings.rounding)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
            Depr. {formatMoney(totals.annualDepreciation, settings.currency, settings.rounding)} · Interest{' '}
            {formatMoney(totals.annualInterest, settings.currency, settings.rounding)}
          </p>
        </div>

        <div className="px-6 py-5">
          <p className="text-xs font-medium text-slate-500 mb-1.5">
            Portfolio Classification
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums tracking-tight text-slate-900">
            {calculations.length} {calculations.length === 1 ? 'Contract' : 'Contracts'}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {totals.financeCount} Finance · {totals.operatingCount} Operating · {totals.exemptCount} Exempt
          </p>
        </div>
      </section>

      {/* Analytical Split — ROU by Asset Class & Undiscounted Maturity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-4 mb-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Right-of-Use Assets by Class
              </h2>
              <span className="text-xs text-slate-500">
                Net carrying amount
              </span>
            </div>

            {classBreakdown.length > 0 ? (
              <>
                <div className="w-full h-3.5 rounded-sm overflow-hidden flex bg-slate-100 mb-5">
                  {classBreakdown.map((item) => (
                    <div
                      key={item.assetClass}
                      onMouseEnter={() => setHoveredClass(item.assetClass)}
                      onMouseLeave={() => setHoveredClass(null)}
                      style={{
                        width: `${Math.max(item.share, 1.5)}%`,
                        backgroundColor: item.color,
                        opacity:
                          hoveredClass && hoveredClass !== item.assetClass ? 0.45 : 1,
                      }}
                      className="h-full transition-opacity duration-150 cursor-pointer"
                      title={`${item.assetClass}: ${formatMoney(item.amount, settings.currency, settings.rounding)}`}
                    />
                  ))}
                </div>

                <div className="divide-y divide-slate-100">
                  {classBreakdown.map((item) => (
                    <div
                      key={item.assetClass}
                      onMouseEnter={() => setHoveredClass(item.assetClass)}
                      onMouseLeave={() => setHoveredClass(null)}
                      className={`flex items-center justify-between py-2.5 text-sm transition-colors ${
                        hoveredClass === item.assetClass ? 'bg-slate-50 -mx-2 px-2 rounded' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-slate-700 truncate">{item.assetClass}</span>
                      </div>
                      <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums text-xs">
                        <span className="text-slate-500 w-12 text-right">
                          {item.share.toFixed(1)}%
                        </span>
                        <span className="text-slate-900 font-medium w-24 text-right">
                          {formatMoney(item.amount, settings.currency, settings.rounding)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500 py-8">
                No recognized right-of-use asset balances as at {settings.reportingPeriodEnd}.
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-4 mb-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Contractual Maturity Profile
              </h2>
              <span className="text-xs text-slate-500">
                Undiscounted cash outflows · IFRS 16.58
              </span>
            </div>

            <div className="space-y-3.5">
              {maturityBars.map((bar) => {
                const pct = (bar.value / maxMaturity) * 100;
                return (
                  <div key={bar.label} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="text-slate-600">{bar.label}</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {formatMoney(bar.value, settings.currency, settings.rounding)}
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                      <div
                        className="h-full rounded-sm transition-all duration-200"
                        style={{
                          width: `${bar.value > 0 ? Math.max(pct, 2) : 0}%`,
                          backgroundColor: bar.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-slate-200 flex items-baseline justify-between text-xs">
            <span className="font-medium text-slate-700">
              Total undiscounted lease commitments
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {formatMoney(totals.maturityTotal, settings.currency, settings.rounding)}
            </span>
          </div>
        </div>
      </section>

      {/* Portfolio Ledger Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search contract, lessor, or ref..."
                aria-label="Search lease contracts"
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md w-60 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'finance', label: 'Finance' },
                  { id: 'operating', label: 'Operating' },
                  { id: 'exempt', label: 'Exempt' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setClassFilter(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    classFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              value={assetFilter}
              onChange={(e) => setAssetFilter(e.target.value)}
              aria-label="Filter by asset class"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            >
              <option value="all">All Asset Classes</option>
              {ASSET_CLASSES.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => exportPortfolioCSV(calculations, settings.currency)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              onClick={() => onSelectLease(calculations[0].lease.id, 'notes')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-accent bg-accent-soft hover:bg-[#dfedf1] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Generate Notes
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">
                  <button
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    Contract &amp; Lessor
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    onClick={() => toggleSort('assetClass')}
                    className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    Asset Class
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">Classification</th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    onClick={() => toggleSort('term')}
                    className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    Term
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    onClick={() => toggleSort('rate')}
                    className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    IBR
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    onClick={() => toggleSort('rou')}
                    className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    Net ROU Asset
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    onClick={() => toggleSort('liability')}
                    className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    Lease Liability
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-2.5 px-5 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {filtered.map((calc) => {
                const { lease, classification } = calc;
                const classColor =
                  classification.classification === 'finance'
                    ? 'text-accent font-medium'
                    : classification.classification === 'exempt'
                      ? 'text-amber-700 font-medium'
                      : 'text-slate-700 font-medium';
                return (
                  <tr
                    key={lease.id}
                    className="hover:bg-slate-50/90 transition-colors group"
                  >
                    <td className="py-3 px-5">
                      <button
                        onClick={() => onSelectLease(lease.id, 'calculator')}
                        className="text-left block cursor-pointer"
                      >
                        <div className="font-medium text-slate-900 group-hover:text-accent transition-colors">
                          {lease.name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono">{lease.reference}</span>
                          {lease.lessor ? ` · ${lease.lessor}` : ''}
                          {` · ${lease.commencementDate}`}
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {lease.assetClass}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <button
                        onClick={() => onSelectLease(lease.id, 'classifier')}
                        className={`text-xs hover:underline cursor-pointer ${classColor}`}
                        title="Open in Lease Classifier"
                      >
                        {classification.shortLabel}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {lease.termMonths} mo
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {lease.discountRatePct.toFixed(2)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {calc.isExempt
                        ? '—'
                        : formatMoney(calc.netROUClosing, settings.currency, settings.rounding)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {calc.isExempt
                        ? '—'
                        : formatMoney(calc.liabilityClosing, settings.currency, settings.rounding)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => onSelectLease(lease.id, 'calculator')}
                          className="text-xs font-medium text-accent hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => onDuplicateLease(lease.id)}
                          aria-label={`Duplicate ${lease.name}`}
                          title="Duplicate lease"
                          className="p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDeleteLease(lease.id)}
                          aria-label={`Delete ${lease.name}`}
                          title="Delete lease"
                          className="p-1 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    No lease contracts match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
            {filtered.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/70 text-[13px] font-semibold">
                  <td colSpan={5} className="py-2.5 px-5 text-slate-700">
                    Filtered Total ({filtered.length} contracts)
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatMoney(
                      filtered.reduce((s, c) => s + c.netROUClosing, 0),
                      settings.currency,
                      settings.rounding
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatMoney(
                      filtered.reduce((s, c) => s + c.liabilityClosing, 0),
                      settings.currency,
                      settings.rounding
                    )}
                  </td>
                  <td className="py-2.5 px-5" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  );
}
