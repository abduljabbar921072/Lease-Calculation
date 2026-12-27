export type AssetClass =
  | 'Property'
  | 'Plant & Equipment'
  | 'Motor Vehicles'
  | 'IT Equipment'
  | 'Office Equipment';

export type PaymentFrequency = 'monthly' | 'quarterly' | 'semi-annual' | 'annual';
export type PaymentTiming = 'arrears' | 'advance';
export type ClassicClassification = 'finance' | 'operating' | 'exempt';

export interface ClassificationIndicators {
  transferOwnership: boolean;
  bargainPurchaseOption: boolean;
  specializedNature: boolean;
  cancellationLossToLessee: boolean;
  residualValueFluctuationToLessee: boolean;
  secondaryBelowMarketExtension: boolean;
}

export interface LeaseInput {
  id: string;
  reference: string;
  name: string;
  lessor: string;
  assetClass: AssetClass;
  commencementDate: string; // YYYY-MM-DD
  termMonths: number;
  usefulLifeMonths: number;
  fairValueUnderlying: number;
  paymentFrequency: PaymentFrequency;
  paymentTiming: PaymentTiming;
  periodicPayment: number;
  annualEscalationPct: number; // e.g., 3 for 3% annual escalation
  discountRatePct: number; // Annual IBR or implicit rate, e.g., 5.8
  prepaidAtCommencement: number; // IFRS 16.24(b)
  initialDirectCosts: number; // IFRS 16.24(c)
  dismantlingCostPV: number; // IFRS 16.24(d)
  leaseIncentives: number; // Deducted per IFRS 16.24(b)
  residualValueGuarantee: number; // Expected amount payable at end of lease
  purchaseOptionPrice: number; // Reasonably certain exercise price at end of lease
  terminationPenalty: number; // Included if reasonably certain to terminate
  variablePaymentsAnnual: number; // Non-index variable payments expensed in P&L
  // IFRS 16.5 recognition exemptions
  electShortTermExemption: boolean;
  electLowValueExemption: boolean;
  // IFRS 16.63 & 16.64 classification indicators
  indicators: ClassificationIndicators;
  notes: string;
}

export interface SchedulePeriodRow {
  periodNumber: number;
  periodStart: string;
  periodEnd: string;
  fiscalYear: number;
  openingLiability: number;
  payment: number;
  interestExpense: number;
  principalReduction: number;
  closingLiability: number;
  openingROU: number;
  depreciationExpense: number;
  closingROU: number;
  undiscountedRemaining: number;
  shortTermOrLowValueExpense: number;
}

export interface AnnualRollupRow {
  fiscalYear: number;
  openingLiability: number;
  additionsLiability: number;
  payments: number;
  interestExpense: number;
  principalReduction: number;
  closingLiability: number;
  currentLiabilityEnd: number;
  nonCurrentLiabilityEnd: number;
  openingROUCost: number;
  additionsROU: number;
  closingROUCost: number;
  openingAccumDep: number;
  depreciationExpense: number;
  closingAccumDep: number;
  closingNetROU: number;
  exemptLeaseExpense: number;
  variableExpense: number;
}

export interface ClassificationResult {
  classification: ClassicClassification;
  label: string;
  shortLabel: string;
  economicLifeRatioPct: number;
  fairValueRatioPct: number;
  meetsLifeTest: boolean;
  meetsFairValueTest: boolean;
  primaryTriggers: string[];
  secondaryTriggers: string[];
  lesseeTreatmentNote: string;
  lessorTreatmentNote: string;
  isShortTermEligible: boolean;
  isLowValueEligible: boolean;
}

export interface JournalLine {
  account: string;
  debit: number;
  credit: number;
  reference: string;
}

export interface LeaseCalculation {
  lease: LeaseInput;
  periodsPerYear: number;
  totalPeriods: number;
  periodicRate: number;
  isExempt: boolean;
  exemptionReason: 'short-term' | 'low-value' | null;
  // Initial measurement (IFRS 16.24 & 16.26)
  initialLeaseLiability: number;
  pvOfFixedPayments: number;
  pvOfTerminalPayments: number;
  initialROUAsset: number;
  depreciationMonths: number;
  depreciationBasisLabel: string;
  monthlyDepreciation: number;
  // Lifetime totals
  totalCashPayments: number;
  totalInterestOverTerm: number;
  totalDepreciationOverTerm: number;
  // Snapshot as of selected reporting date
  endDate: string;
  isActiveAtReportingDate: boolean;
  isCommencedInReportingYear: boolean;
  rouCostAtReportingDate: number;
  accumDepOpening: number;
  rouAdditionsInYear: number;
  depreciationInYear: number;
  accumDepClosing: number;
  netROUClosing: number;
  liabilityOpening: number;
  liabilityAdditionsInYear: number;
  interestInYear: number;
  paymentsInYear: number;
  principalInYear: number;
  liabilityClosing: number;
  currentLiability: number;
  nonCurrentLiability: number;
  shortTermExpenseInYear: number;
  lowValueExpenseInYear: number;
  variableExpenseInYear: number;
  // Maturity buckets from reporting date (undiscounted cash flows, IFRS 16.58)
  maturityWithin1Year: number;
  maturity1To2Years: number;
  maturity2To5Years: number;
  maturityOver5Years: number;
  totalUndiscountedRemaining: number;
  futureFinanceCharges: number;
  // Straight-line comparison (operating lease equivalent annual expense)
  straightLineAnnualExpense: number;
  year1TotalIFRS16Expense: number;
  // Classification & schedule
  classification: ClassificationResult;
  schedule: SchedulePeriodRow[];
  annualRollup: AnnualRollupRow[];
  commencementJournal: JournalLine[];
  year1Journal: JournalLine[];
}

export interface EntitySettings {
  entityName: string;
  reportingPeriodEnd: string; // YYYY-MM-DD (e.g., 2026-12-31)
  noteNumber: string; // e.g., "14"
  currency: 'USD' | 'EUR' | 'GBP' | 'PKR' | 'AED' | 'INR' | 'CAD' | 'AUD';
  rounding: 'exact' | 'thousands';
  includeAccountingPolicies: boolean;
  includeROUMovement: boolean;
  includeLiabilityMovement: boolean;
  includeProfitOrLoss: boolean;
  includeMaturityAnalysis: boolean;
  includeClassificationComparison: boolean;
  separateNonLeaseComponents: boolean;
  customCommentary: string;
}

export interface ContractClause {
  topic: string;
  finding: string;
  quote: string;
  ifrsRef: string;
  impact: 'finance' | 'operating' | 'exempt' | 'rou' | 'info';
}

export interface ContractAnalysisResult {
  isLease: boolean;
  leaseIdentificationSummary: string;
  identifiedAsset: string;
  substitutionRightsNote: string;
  extractedFields: Omit<LeaseInput, 'id'>;
  clauses: ContractClause[];
  missingAssumptions: string[];
  noteDraftParagraph: string;
}

export type ActiveTab = 'portfolio' | 'checker' | 'classifier' | 'calculator' | 'notes';
