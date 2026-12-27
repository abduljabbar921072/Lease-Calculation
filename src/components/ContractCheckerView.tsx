import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ActiveTab,
  ContractAnalysisResult,
  EntitySettings,
  LeaseInput,
} from '../types/lease';
import { calculateLease, formatMoney } from '../utils/ifrs16Engine';
import { SAMPLE_CONTRACTS } from '../data/sampleContracts';

interface ContractCheckerViewProps {
  settings: EntitySettings;
  onAddAnalyzedLease: (
    lease: LeaseInput,
    targetTab: ActiveTab,
    appendNote?: string
  ) => void;
}

interface UploadedFile {
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string;
}

const ACCEPTED_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function ContractCheckerView({
  settings,
  onAddAnalyzedLease,
}: ContractCheckerViewProps) {
  const [contractText, setContractText] = useState('');
  const [uploadedFile, setUploadedFile] = useState<UploadedFile | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ContractAnalysisResult | null>(null);
  const [appendNoteText, setAppendNoteText] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previewCalc = useMemo(() => {
    if (!result) return null;
    const tempLease: LeaseInput = {
      ...result.extractedFields,
      id: 'preview-contract',
    };
    return calculateLease(tempLease, settings.reportingPeriodEnd);
  }, [result, settings.reportingPeriodEnd]);

  const handleFileSelected = async (file: File) => {
    setErrorMsg(null);
    if (file.size > MAX_FILE_BYTES) {
      setErrorMsg('File exceeds the 10 MB upload limit. Please use a smaller file or paste the text.');
      return;
    }

    const mimeType = file.type || (file.name.endsWith('.txt') ? 'text/plain' : '');
    if (!ACCEPTED_TYPES.has(mimeType)) {
      setErrorMsg('Please upload a PDF, PNG, JPEG, WebP, or TXT lease contract file.');
      return;
    }

    if (mimeType === 'text/plain') {
      const text = await file.text();
      setContractText(text.slice(0, 100000));
      setUploadedFile(null);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      setUploadedFile({
        name: file.name,
        mimeType,
        sizeBytes: file.size,
        dataBase64: base64,
      });
    };
    reader.onerror = () => {
      setErrorMsg('Could not read the selected file. Please try again.');
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
  };

  const handleAnalyze = async () => {
    setErrorMsg(null);
    setSavedSuccess(false);

    if (!contractText.trim() && !uploadedFile) {
      setErrorMsg('Upload a lease contract file (PDF, image, or TXT) or paste contract text to begin checking.');
      return;
    }

    setIsAnalyzing(true);
    try {
      const response = await fetch('/api/analyze-contract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: contractText.trim() || undefined,
          file: uploadedFile
            ? {
                name: uploadedFile.name,
                mimeType: uploadedFile.mimeType,
                dataBase64: uploadedFile.dataBase64,
              }
            : undefined,
          reportingPeriodEnd: settings.reportingPeriodEnd,
          currency: settings.currency,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data?.error || 'Could not analyze the contract. Please try again.');
        return;
      }

      setResult(data as ContractAnalysisResult);
    } catch {
      setErrorMsg('Network error while checking the contract. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLoadSample = (text: string) => {
    setUploadedFile(null);
    setContractText(text);
    setErrorMsg(null);
    setSavedSuccess(false);
  };

  const handleSaveToPortfolio = (targetTab: ActiveTab) => {
    if (!result) return;
    const newLease: LeaseInput = {
      ...result.extractedFields,
      indicators: { ...result.extractedFields.indicators },
      id: `lease-${Date.now()}`,
    };
    setSavedSuccess(true);
    onAddAnalyzedLease(
      newLease,
      targetTab,
      appendNoteText && result.noteDraftParagraph ? result.noteDraftParagraph : undefined
    );
  };

  const impactLabel = (impact: string) => {
    switch (impact) {
      case 'finance':
        return { text: 'Finance Lease Indicator', cls: 'text-accent font-medium' };
      case 'operating':
        return { text: 'Operating Lease Indicator', cls: 'text-slate-700 font-medium' };
      case 'exempt':
        return { text: 'IFRS 16.5 Exemption', cls: 'text-amber-700 font-medium' };
      case 'rou':
        return { text: 'ROU Adjustment', cls: 'text-emerald-800 font-medium' };
      default:
        return { text: 'Contract Term', cls: 'text-slate-500 font-medium' };
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Panel */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Upload or Paste Lease Contract
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Check a contract against IFRS 16.9 lease identification, IFRS 16.63–65 operating vs. finance rules, and extract ROU asset terms automatically.
            </p>
          </div>

          {/* Drag & drop file upload */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`border border-dashed rounded-md px-4 py-6 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-accent bg-accent-soft'
                : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileSelected(file);
                e.target.value = '';
              }}
              className="hidden"
            />
            <FileUp className="w-5 h-5 text-slate-500 mx-auto mb-2" strokeWidth={1.7} />
            <p className="text-xs font-medium text-slate-800">
              Drop a contract PDF, scan image, or TXT file
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Or click to browse · Max 10 MB
            </p>
          </div>

          {uploadedFile && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 bg-accent-soft rounded-md text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-3.5 h-3.5 text-accent shrink-0" />
                <span className="font-medium text-slate-900 truncate">
                  {uploadedFile.name}
                </span>
                <span className="text-slate-500 shrink-0 font-mono tabular-nums">
                  {(uploadedFile.sizeBytes / 1024).toFixed(0)} KB
                </span>
              </div>
              <button
                onClick={() => setUploadedFile(null)}
                aria-label="Remove uploaded file"
                className="text-slate-500 hover:text-red-600 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Paste text */}
          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label
                htmlFor="contract-text-input"
                className="text-xs font-medium text-slate-700"
              >
                Contract Text (or Additional Clauses)
              </label>
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                {contractText.length.toLocaleString()} chars
              </span>
            </div>
            <textarea
              id="contract-text-input"
              rows={9}
              value={contractText}
              onChange={(e) => setContractText(e.target.value)}
              placeholder="Paste lease clauses covering asset description, term, rent payments, escalations, purchase options, direct costs, incentives, or restoration obligations..."
              className="w-full px-3 py-2.5 text-xs leading-relaxed bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            />
          </div>

          {/* Sample contracts */}
          <div className="pt-1">
            <p className="text-[11px] font-medium text-slate-500 mb-2">
              Load a sample contract to test:
            </p>
            <div className="space-y-1.5">
              {SAMPLE_CONTRACTS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleLoadSample(sample.text)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-md transition-colors cursor-pointer"
                >
                  <span className="font-medium text-slate-800 truncate">
                    {sample.label}
                  </span>
                  <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                    {sample.category}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          <button
            onClick={handleAnalyze}
            disabled={isAnalyzing}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-accent hover:bg-accent-hover disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Checking Contract Under IFRS 16...
              </>
            ) : (
              <>
                <FileText className="w-4 h-4" />
                Check Contract &amp; Extract Terms
              </>
            )}
          </button>
        </section>

        {/* Results Panel */}
        <section className="lg:col-span-7 space-y-6">
          {!result && !isAnalyzing && (
            <div className="bg-white border border-slate-200 rounded-lg px-8 py-14 text-center">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-3" strokeWidth={1.5} />
              <h2 className="text-base font-semibold text-slate-900 mb-1.5">
                Ready to check a lease contract
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                Upload a PDF or scan, paste your agreement clauses, or select one of the sample contracts on the left to test IFRS 16 scope, differentiate operating vs. finance treatment, and calculate the initial ROU asset automatically.
              </p>
            </div>
          )}

          {isAnalyzing && (
            <div className="bg-white border border-slate-200 rounded-lg px-8 py-16 text-center space-y-3">
              <Loader2 className="w-6 h-6 text-accent animate-spin mx-auto" />
              <p className="text-sm font-medium text-slate-900">
                Reviewing clauses against IFRS 16.9, 16.24, and 16.63–65
              </p>
              <p className="text-xs text-slate-500">
                Extracting lease term, payments, escalations, direct costs, restoration obligations, and classification indicators...
              </p>
            </div>
          )}

          {result && previewCalc && !isAnalyzing && (
            <>
              {/* Verdict Header Card */}
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500 mb-1">
                      IFRS 16 Assessment Result
                    </p>
                    <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
                      {result.extractedFields.name}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      <span className="font-mono">{result.extractedFields.reference}</span>
                      {result.extractedFields.lessor
                        ? ` · ${result.extractedFields.lessor}`
                        : ''}
                      {` · ${result.extractedFields.assetClass}`}
                    </p>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className="text-[11px] text-slate-500 mb-0.5">
                      Classification (Lessor / Classic)
                    </p>
                    <p
                      className={`text-lg font-semibold ${
                        previewCalc.classification.classification === 'finance'
                          ? 'text-accent'
                          : previewCalc.classification.classification === 'exempt'
                            ? 'text-amber-700'
                            : 'text-slate-900'
                      }`}
                    >
                      {previewCalc.classification.label}
                    </p>
                  </div>
                </div>

                {/* IFRS 16.9 Scope Determination */}
                <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 mb-1">
                      {result.isLease
                        ? 'Contains a Lease (IFRS 16.9 Met)'
                        : 'Not a Lease / Service Arrangement'}
                    </p>
                    <p className="text-slate-600 leading-relaxed">
                      {result.leaseIdentificationSummary}
                    </p>
                  </div>
                  <div className="space-y-1.5 text-slate-600">
                    <p>
                      <span className="font-medium text-slate-900">Identified asset:</span>{' '}
                      {result.identifiedAsset || 'Not explicitly named'}
                    </p>
                    <p>
                      <span className="font-medium text-slate-900">Substitution rights:</span>{' '}
                      {result.substitutionRightsNote || 'None noted'}
                    </p>
                  </div>
                </div>

                {/* Automatic Preliminary Numbers */}
                <div className="pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <p className="text-[11px] text-slate-500">Initial ROU Asset</p>
                    <p className="text-base font-semibold font-mono tabular-nums text-accent mt-0.5">
                      {previewCalc.isExempt
                        ? '—'
                        : formatMoney(previewCalc.initialROUAsset, settings.currency, 'exact')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Initial Lease Liability</p>
                    <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {previewCalc.isExempt
                        ? '—'
                        : formatMoney(
                            previewCalc.initialLeaseLiability,
                            settings.currency,
                            'exact'
                          )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Economic Life Used</p>
                    <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {previewCalc.classification.economicLifeRatioPct.toFixed(1)}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">PV / Fair Value</p>
                    <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {result.extractedFields.fairValueUnderlying > 0
                        ? `${previewCalc.classification.fairValueRatioPct.toFixed(1)}%`
                        : 'N/A'}
                    </p>
                  </div>
                </div>

                {/* Extracted Key Parameters */}
                <div className="pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 text-xs">
                  <div>
                    <span className="text-slate-500 block">Commencement</span>
                    <span className="font-mono text-slate-900">
                      {result.extractedFields.commencementDate}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Term / Useful Life</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {result.extractedFields.termMonths} / {result.extractedFields.usefulLifeMonths} mo
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Payment</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {formatMoney(
                        result.extractedFields.periodicPayment,
                        settings.currency,
                        'exact'
                      )}{' '}
                      ({result.extractedFields.paymentFrequency})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Timing / Escalation</span>
                    <span className="text-slate-900">
                      {result.extractedFields.paymentTiming === 'advance' ? 'Advance' : 'Arrears'} ·{' '}
                      {result.extractedFields.annualEscalationPct}%/yr
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Discount Rate (IBR)</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {result.extractedFields.discountRatePct.toFixed(2)}%
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Direct Costs / Incentives</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      +{formatMoney(result.extractedFields.initialDirectCosts, settings.currency, 'exact')} / −
                      {formatMoney(result.extractedFields.leaseIncentives, settings.currency, 'exact')}
                    </span>
                  </div>
                </div>

                {/* Add to portfolio controls */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={appendNoteText}
                      onChange={(e) => setAppendNoteText(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#0f4c5c]"
                    />
                    Include extracted contract commentary in Financial Statement Notes
                  </label>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={() => handleSaveToPortfolio('calculator')}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {savedSuccess ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Added to Portfolio
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Add to Portfolio &amp; Open Calculator
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => handleSaveToPortfolio('classifier')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Verify in Classifier
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleSaveToPortfolio('notes')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Generate Notes
                    </button>
                  </div>
                </div>
              </div>

              {/* Assumptions & Items to Verify */}
              {result.missingAssumptions.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg p-6">
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    Assumptions to Verify Before Finalizing
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4 leading-relaxed">
                    {result.missingAssumptions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Clause-by-Clause Citations */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Contract Clause Evidence
                  </h3>
                  <span className="text-xs text-slate-500">
                    {result.clauses.length} clauses mapped to IFRS 16
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {result.clauses.map((clause, idx) => {
                    const meta = impactLabel(clause.impact);
                    return (
                      <div key={idx} className="px-6 py-4 space-y-1.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-sm font-medium text-slate-900">
                            {clause.topic}
                          </p>
                          <p className="text-[11px] whitespace-nowrap">
                            <span className={meta.cls}>{meta.text}</span>
                            <span className="text-slate-400"> · {clause.ifrsRef}</span>
                          </p>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {clause.finding}
                        </p>
                        {clause.quote && (
                          <p className="text-[11px] font-mono text-slate-500 bg-slate-50 px-3 py-2 rounded border border-slate-100 leading-relaxed">
                            &ldquo;{clause.quote}&rdquo;
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Draft Disclosure Sentence */}
              {result.noteDraftParagraph && (
                <div className="bg-white border border-slate-200 rounded-lg p-6">
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    Draft Financial Statement Note Excerpt
                  </h3>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {result.noteDraftParagraph}
                  </p>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
