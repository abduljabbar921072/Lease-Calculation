/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  FileSearch,
  FileText,
  LayoutGrid,
  Menu,
  Plus,
  Printer,
  RotateCcw,
  Scale,
  X,
} from 'lucide-react';
import { ActiveTab, EntitySettings, LeaseInput } from './types/lease';
import {
  DEFAULT_ENTITY_SETTINGS,
  SAMPLE_LEASES,
} from './data/sampleLeases';
import { calculateLease } from './utils/ifrs16Engine';
import { PortfolioView } from './components/PortfolioView';
import { ContractCheckerView } from './components/ContractCheckerView';
import { ClassifierView } from './components/ClassifierView';
import { CalculatorView } from './components/CalculatorView';
import { FinancialNotesView } from './components/FinancialNotesView';
import { NewLeaseModal } from './components/NewLeaseModal';

const STORAGE_KEYS = {
  leases: 'leaseledger_leases_v1',
  settings: 'leaseledger_settings_v1',
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'portfolio', label: 'Portfolio', icon: LayoutGrid },
  { id: 'checker', label: 'Contract Checker', icon: FileSearch },
  { id: 'classifier', label: 'Lease Classifier', icon: Scale },
  { id: 'calculator', label: 'ROU Calculator', icon: Calculator },
  { id: 'notes', label: 'Financial Notes', icon: FileText },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('portfolio');
  const [leases, setLeases] = useState<LeaseInput[]>(() =>
    loadFromStorage<LeaseInput[]>(STORAGE_KEYS.leases, SAMPLE_LEASES)
  );
  const [settings, setSettings] = useState<EntitySettings>(() =>
    loadFromStorage<EntitySettings>(STORAGE_KEYS.settings, DEFAULT_ENTITY_SETTINGS)
  );
  const [selectedLeaseId, setSelectedLeaseId] = useState<string>(() => {
    const initial = loadFromStorage<LeaseInput[]>(STORAGE_KEYS.leases, SAMPLE_LEASES);
    return initial[0]?.id ?? '';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newLeaseModalOpen, setNewLeaseModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [deletedBackup, setDeletedBackup] = useState<LeaseInput | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.leases, JSON.stringify(leases));
    } catch {
      // Ignore storage quota errors
    }
  }, [leases]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  const calculations = useMemo(
    () => leases.map((lease) => calculateLease(lease, settings.reportingPeriodEnd)),
    [leases, settings.reportingPeriodEnd]
  );

  const selectedCalc = useMemo(() => {
    if (calculations.length === 0) return null;
    return (
      calculations.find((c) => c.lease.id === selectedLeaseId) ?? calculations[0]
    );
  }, [calculations, selectedLeaseId]);

  const handleSelectLease = (id: string, targetTab: ActiveTab) => {
    setSelectedLeaseId(id);
    setActiveTab(targetTab);
    setMobileMenuOpen(false);
  };

  const handleCreateLease = () => {
    setMobileMenuOpen(false);
    setNewLeaseModalOpen(true);
  };

  const handleSaveNewLease = (newLease: LeaseInput, targetTab: ActiveTab) => {
    setLeases((prev) => [newLease, ...prev]);
    setSelectedLeaseId(newLease.id);
    setActiveTab(targetTab);
    setNewLeaseModalOpen(false);
    setDeletedBackup(null);
    setNotice(`Added "${newLease.name}" (${newLease.reference}) to your portfolio.`);
  };

  const handleUpdateLease = (updated: LeaseInput) => {
    setLeases((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  };

  const handleDuplicateLease = (id: string) => {
    const target = leases.find((l) => l.id === id);
    if (!target) return;
    const copy: LeaseInput = {
      ...target,
      indicators: { ...target.indicators },
      id: `lease-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      reference: `${target.reference}-COPY`,
      name: `${target.name} (Copy)`,
    };
    setLeases((prev) => [copy, ...prev]);
    setSelectedLeaseId(copy.id);
    setNotice(`Duplicated "${target.name}".`);
  };

  const handleDeleteLease = (id: string) => {
    const target = leases.find((l) => l.id === id);
    if (!target) return;
    setDeletedBackup(target);
    setLeases((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (selectedLeaseId === id) {
        setSelectedLeaseId(next[0]?.id ?? '');
      }
      return next;
    });
  };

  const handleUndoDelete = () => {
    if (!deletedBackup) return;
    setLeases((prev) => [deletedBackup, ...prev]);
    setSelectedLeaseId(deletedBackup.id);
    setDeletedBackup(null);
  };

  const handleResetSampleData = () => {
    setLeases(SAMPLE_LEASES);
    setSettings(DEFAULT_ENTITY_SETTINGS);
    setSelectedLeaseId(SAMPLE_LEASES[0].id);
    setDeletedBackup(null);
  };

  const handleAddAnalyzedLease = (
    newLease: LeaseInput,
    targetTab: ActiveTab,
    appendNote?: string
  ) => {
    setLeases((prev) => [newLease, ...prev]);
    setSelectedLeaseId(newLease.id);
    if (appendNote) {
      setSettings((prev) => {
        if (prev.customCommentary.includes(appendNote)) return prev;
        const nextCommentary = prev.customCommentary.trim()
          ? `${prev.customCommentary.trim()}\n\n${appendNote}`
          : appendNote;
        return {
          ...prev,
          customCommentary: nextCommentary,
        };
      });
    }
    setActiveTab(targetTab);
    setMobileMenuOpen(false);
    setNotice(`Imported "${newLease.name}" from contract checker.`);
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const pageMeta: Record<ActiveTab, { subtitle: string }> = {
    portfolio: {
      subtitle: 'Recognized right-of-use assets, lease liabilities, and classification summary',
    },
    checker: {
      subtitle: 'Upload or paste a lease contract to check IFRS 16 scope, classification, and extract ROU terms',
    },
    classifier: {
      subtitle: 'Differentiate operating and finance leases under IFRS 16.61–65 indicators',
    },
    calculator: {
      subtitle: 'Automatic IFRS 16.24 right-of-use asset bridge, schedules, and journal entries',
    },
    notes: {
      subtitle: 'Audit-ready IFRS 16 financial statement disclosures and movement schedules',
    },
  };

  return (
    <div className="min-h-screen flex bg-[#f6f7f9] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden no-print"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Navigation Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[248px] bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 lg:static lg:shrink-0 no-print ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200">
            <button
              onClick={() => {
                setActiveTab('portfolio');
                setMobileMenuOpen(false);
              }}
              className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              LeaseLedger
            </button>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1" aria-label="Workspace sections">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-accent-soft text-accent'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Reporting Period & Currency Controls */}
          <div className="mx-3 mt-4 pt-4 border-t border-slate-200 px-2 space-y-3">
            <div>
              <label
                htmlFor="sidebar-period-end"
                className="block text-[11px] font-medium text-slate-500 mb-1"
              >
                Reporting Period End
              </label>
              <input
                id="sidebar-period-end"
                type="date"
                value={settings.reportingPeriodEnd}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    reportingPeriodEnd: e.target.value,
                  }))
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-accent"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="sidebar-currency"
                  className="block text-[11px] font-medium text-slate-500 mb-1"
                >
                  Currency
                </label>
                <select
                  id="sidebar-currency"
                  value={settings.currency}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      currency: e.target.value as EntitySettings['currency'],
                    }))
                  }
                  className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-accent"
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
                <label
                  htmlFor="sidebar-rounding"
                  className="block text-[11px] font-medium text-slate-500 mb-1"
                >
                  Units
                </label>
                <select
                  id="sidebar-rounding"
                  value={settings.rounding}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      rounding: e.target.value as EntitySettings['rounding'],
                    }))
                  }
                  className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-accent"
                >
                  <option value="exact">Exact</option>
                  <option value="thousands">&lsquo;000</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <button
            onClick={handleResetSampleData}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Sample Data
          </button>
          <p className="text-[11px] text-slate-500 leading-snug px-1">
            IFRS 16 compliant math · Saved locally in your browser
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, primary action on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-6 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                {settings.entityName}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 whitespace-nowrap truncate">
                {activeNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTab === 'notes' ? (
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Notes
              </button>
            ) : (
              <button
                onClick={handleCreateLease}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New Lease
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-6 sm:py-8 print-only-full">
          {/* Page heading (hidden in print since Notes sheet has its own audited header) */}
          <div className="mb-6 no-print flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
                {activeNav.label}
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                {pageMeta[activeTab].subtitle}
              </p>
            </div>
            <p className="text-xs text-slate-500 whitespace-nowrap">
              {leases.length} {leases.length === 1 ? 'lease' : 'leases'} · Period ended{' '}
              <span className="font-mono">{settings.reportingPeriodEnd}</span>
            </p>
          </div>

          {/* Confirmation notice banner */}
          {notice && (
            <div
              role="status"
              className="mb-5 px-4 py-2.5 bg-accent-soft border border-accent/20 text-accent rounded-md flex items-center justify-between gap-4 text-xs no-print"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <Check className="w-3.5 h-3.5 shrink-0" />
                {notice}
              </span>
              <button
                onClick={() => setNotice(null)}
                aria-label="Dismiss notification"
                className="text-accent/70 hover:text-accent cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Non-blocking undo bar after deletion */}
          {deletedBackup && (
            <div className="mb-5 px-4 py-2.5 bg-slate-900 text-white rounded-md flex items-center justify-between gap-4 text-xs no-print">
              <span>
                Removed <strong className="font-medium">{deletedBackup.name}</strong> from portfolio.
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={handleUndoDelete}
                  className="font-semibold underline underline-offset-2 hover:text-slate-200 cursor-pointer"
                >
                  Undo
                </button>
                <button
                  onClick={() => setDeletedBackup(null)}
                  aria-label="Dismiss message"
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'portfolio' && (
            <PortfolioView
              calculations={calculations}
              settings={settings}
              onSelectLease={handleSelectLease}
              onCreateLease={handleCreateLease}
              onDuplicateLease={handleDuplicateLease}
              onDeleteLease={handleDeleteLease}
              onResetSampleData={handleResetSampleData}
            />
          )}

          {activeTab === 'checker' && (
            <ContractCheckerView
              settings={settings}
              onAddAnalyzedLease={handleAddAnalyzedLease}
            />
          )}

          {activeTab === 'classifier' && (
            <ClassifierView
              calculations={calculations}
              selectedCalc={selectedCalc}
              settings={settings}
              onSelectLeaseId={setSelectedLeaseId}
              onUpdateLease={handleUpdateLease}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'calculator' && (
            <CalculatorView
              calculations={calculations}
              selectedCalc={selectedCalc}
              settings={settings}
              onSelectLeaseId={setSelectedLeaseId}
              onUpdateLease={handleUpdateLease}
              onCreateLease={handleCreateLease}
              onDeleteLease={handleDeleteLease}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'notes' && (
            <FinancialNotesView
              calculations={calculations}
              settings={settings}
              onUpdateSettings={setSettings}
            />
          )}
        </main>
      </div>

      <NewLeaseModal
        isOpen={newLeaseModalOpen}
        existingLeases={leases}
        settings={settings}
        onClose={() => setNewLeaseModalOpen(false)}
        onCreate={handleSaveNewLease}
        onOpenChecker={() => setActiveTab('checker')}
      />
    </div>
  );
}
