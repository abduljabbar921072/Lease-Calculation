import {
  AnnualRollupRow,
  AssetClass,
  ClassicClassification,
  ClassificationResult,
  EntitySettings,
  JournalLine,
  LeaseCalculation,
  LeaseInput,
  PaymentFrequency,
  SchedulePeriodRow,
} from '../types/lease';

export const ASSET_CLASSES: AssetClass[] = [
  'Property',
  'Plant & Equipment',
  'Motor Vehicles',
  'IT Equipment',
  'Office Equipment',
];

export const CURRENCY_SYMBOLS: Record<EntitySettings['currency'], string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  PKR: 'Rs ',
  AED: 'AED ',
  INR: '₹',
  CAD: 'C$',
  AUD: 'A$',
};

export function getPeriodsPerYear(frequency: PaymentFrequency): number {
  switch (frequency) {
    case 'monthly':
      return 12;
    case 'quarterly':
      return 4;
    case 'semi-annual':
      return 2;
    case 'annual':
      return 1;
  }
}

export function getMonthsPerPeriod(frequency: PaymentFrequency): number {
  return 12 / getPeriodsPerYear(frequency);
}

function addMonthsISO(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const targetMonth = dt.getUTCMonth() + months;
  const targetYear = dt.getUTCFullYear() + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const safeDay = Math.min(d || 1, lastDay);
  const result = new Date(Date.UTC(targetYear, normalizedMonth, safeDay));
  return result.toISOString().slice(0, 10);
}

function subtractOneDayISO(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

function parseDateUTC(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function diffDaysUTC(a: string, b: string): number {
  return Math.round((parseDateUTC(b).getTime() - parseDateUTC(a).getTime()) / (1000 * 60 * 60 * 24));
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatMoney(
  value: number,
  currency: EntitySettings['currency'] = 'USD',
  rounding: EntitySettings['rounding'] = 'exact',
  showDecimals = false
): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? '$';
  const scaled = rounding === 'thousands' ? value / 1000 : value;
  const isNeg = scaled < -0.005;
  const absVal = Math.abs(scaled);
  const decimals = rounding === 'thousands' ? 1 : showDecimals ? 2 : 0;
  const formatted = absVal.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return isNeg ? `(${symbol}${formatted})` : `${symbol}${formatted}`;
}

export function formatAccountingCell(
  value: number,
  rounding: EntitySettings['rounding'] = 'exact'
): string {
  const scaled = rounding === 'thousands' ? value / 1000 : value;
  if (Math.abs(scaled) < 0.005) return '—';
  const isNeg = scaled < 0;
  const absVal = Math.abs(scaled);
  const decimals = rounding === 'thousands' ? 1 : 0;
  const str = absVal.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return isNeg ? `(${str})` : str;
}

export function calculateLease(
  lease: LeaseInput,
  reportingPeriodEnd: string
): LeaseCalculation {
  const periodsPerYear = getPeriodsPerYear(lease.paymentFrequency);
  const monthsPerPeriod = getMonthsPerPeriod(lease.paymentFrequency);
  const safeTermMonths = Math.max(1, Math.round(lease.termMonths));
  const totalPeriods = Math.max(1, Math.ceil(safeTermMonths / monthsPerPeriod));
  const annualRate = Math.max(0, lease.discountRatePct) / 100;
  // Nominal periodic rate matching standard IFRS spreadsheet conventions
  const periodicRate = annualRate / periodsPerYear;
  const escalation = Math.max(0, lease.annualEscalationPct) / 100;

  const isShortTermEligible =
    safeTermMonths <= 12 &&
    lease.purchaseOptionPrice <= 0 &&
    !lease.indicators.bargainPurchaseOption &&
    !lease.indicators.transferOwnership;

  const isLowValueEligible =
    lease.fairValueUnderlying > 0 && lease.fairValueUnderlying <= 5000;

  const isExempt =
    (lease.electShortTermExemption && isShortTermEligible) ||
    (lease.electLowValueExemption && isLowValueEligible);

  const exemptionReason: 'short-term' | 'low-value' | null =
    lease.electShortTermExemption && isShortTermEligible
      ? 'short-term'
      : lease.electLowValueExemption && isLowValueEligible
        ? 'low-value'
        : null;

  // Build exact periodic cash flows (with optional annual escalation)
  const periodicPayments: number[] = [];
  for (let i = 0; i < totalPeriods; i++) {
    const yearIndex = Math.floor((i * monthsPerPeriod) / 12);
    const escalated = lease.periodicPayment * Math.pow(1 + escalation, yearIndex);
    periodicPayments.push(round2(Math.max(0, escalated)));
  }

  // Terminal payments included in lease liability per IFRS 16.27(c)-(e)
  const terminalPayment =
    Math.max(0, lease.residualValueGuarantee) +
    Math.max(0, lease.purchaseOptionPrice) +
    Math.max(0, lease.terminationPenalty);

  // Discount fixed payments to commencement date
  let pvOfFixedPayments = 0;
  for (let i = 0; i < totalPeriods; i++) {
    const exponent = lease.paymentTiming === 'advance' ? i : i + 1;
    const df = periodicRate === 0 ? 1 : 1 / Math.pow(1 + periodicRate, exponent);
    pvOfFixedPayments += periodicPayments[i] * df;
  }

  const terminalDF =
    periodicRate === 0 ? 1 : 1 / Math.pow(1 + periodicRate, totalPeriods);
  const pvOfTerminalPayments = terminalPayment * terminalDF;

  const grossPV = round2(pvOfFixedPayments + pvOfTerminalPayments);

  // Initial Lease Liability excludes payments made at or before commencement
  // Note: For payment in advance, period 1 is paid at commencement; we treat it cleanly
  // as prepaid reducing liability if timing is advance, OR captured via initial balance.
  const firstAdvancePayment =
    lease.paymentTiming === 'advance' && periodicPayments.length > 0
      ? periodicPayments[0]
      : 0;

  const initialLeaseLiability = isExempt
    ? 0
    : round2(Math.max(0, grossPV - firstAdvancePayment));

  // Initial ROU Asset per IFRS 16.24:
  // (a) initial lease liability
  // (b) + lease payments made at or before commencement (incl. first advance payment) - lease incentives received
  // (c) + initial direct costs
  // (d) + estimated dismantling / restoration costs (PV)
  const initialROUAsset = isExempt
    ? 0
    : round2(
        Math.max(
          0,
          initialLeaseLiability +
            firstAdvancePayment +
            Math.max(0, lease.prepaidAtCommencement) +
            Math.max(0, lease.initialDirectCosts) +
            Math.max(0, lease.dismantlingCostPV) -
            Math.max(0, lease.leaseIncentives)
        )
      );

  // IFRS 16.32 Depreciation period:
  // If ownership transfers or purchase option is reasonably certain, depreciate over useful life.
  // Otherwise, shorter of lease term and useful life.
  const transfersAtEnd =
    lease.indicators.transferOwnership ||
    lease.indicators.bargainPurchaseOption ||
    lease.purchaseOptionPrice > 0;

  const safeUsefulLife = Math.max(1, lease.usefulLifeMonths);
  const depreciationMonths = transfersAtEnd
    ? safeUsefulLife
    : Math.min(safeTermMonths, safeUsefulLife);

  const depreciationBasisLabel = transfersAtEnd
    ? 'Underlying useful life (ownership transfers / purchase option, IFRS 16.32)'
    : safeTermMonths <= safeUsefulLife
      ? 'Lease term (shorter than useful life, IFRS 16.32)'
      : 'Useful life (shorter than lease term, IFRS 16.32)';

  const monthlyDepreciation = isExempt
    ? 0
    : round2(initialROUAsset / depreciationMonths);

  const depPeriods = Math.max(1, Math.ceil(depreciationMonths / monthsPerPeriod));
  const periodicDepreciation = isExempt ? 0 : initialROUAsset / depPeriods;

  // Build exact period-by-period amortization & depreciation schedule
  const schedule: SchedulePeriodRow[] = [];
  const totalFixedSum = periodicPayments.reduce((s, p) => s + p, 0);
  const totalCashPayments = round2(totalFixedSum + terminalPayment);

  let runningLiability = initialLeaseLiability;
  let runningROU = initialROUAsset;
  let totalInterestOverTerm = 0;
  let totalDepreciationOverTerm = 0;

  // Track future undiscounted payments remaining after each period
  let cumulativePaidBefore = firstAdvancePayment;

  for (let i = 0; i < totalPeriods; i++) {
    const periodNumber = i + 1;
    const periodStart = addMonthsISO(lease.commencementDate, i * monthsPerPeriod);
    const periodEnd = subtractOneDayISO(
      addMonthsISO(lease.commencementDate, (i + 1) * monthsPerPeriod)
    );
    const fiscalYear = Number(periodEnd.slice(0, 4));

    const openingLiability = round2(runningLiability);
    const openingROU = round2(runningROU);

    let scheduledPayment = 0;
    let interestExpense = 0;
    let principalReduction = 0;
    let closingLiability = 0;
    let depreciationExpense = 0;
    let closingROU = 0;
    let exemptExpense = 0;

    if (isExempt) {
      scheduledPayment = periodicPayments[i];
      if (i === totalPeriods - 1 && terminalPayment > 0) {
        scheduledPayment = round2(scheduledPayment + terminalPayment);
      }
      exemptExpense = scheduledPayment;
      cumulativePaidBefore += scheduledPayment;
    } else if (lease.paymentTiming === 'advance') {
      // Period 1's regular payment was paid at commencement (in ROU).
      // Each subsequent regular payment is paid at the end of period i (start of period i+1).
      const nextPeriodPayment =
        i + 1 < totalPeriods ? periodicPayments[i + 1] : 0;
      const endTerminal = i === totalPeriods - 1 ? terminalPayment : 0;
      scheduledPayment = round2(nextPeriodPayment + endTerminal);

      const isFinalCashPeriod =
        (terminalPayment > 0 && i === totalPeriods - 1) ||
        (terminalPayment === 0 && i === totalPeriods - 2) ||
        (totalPeriods === 1 && i === 0);

      if (openingLiability <= 0.005) {
        interestExpense = 0;
        principalReduction = 0;
        closingLiability = 0;
      } else if (isFinalCashPeriod) {
        interestExpense = round2(Math.max(0, scheduledPayment - openingLiability));
        principalReduction = openingLiability;
        closingLiability = 0;
      } else {
        interestExpense = round2(openingLiability * periodicRate);
        principalReduction = round2(scheduledPayment - interestExpense);
        closingLiability = round2(Math.max(0, openingLiability - principalReduction));
      }
      cumulativePaidBefore += scheduledPayment;
    } else {
      // In arrears: interest accrues during period, payment at period end
      scheduledPayment = periodicPayments[i];
      if (i === totalPeriods - 1 && terminalPayment > 0) {
        scheduledPayment = round2(scheduledPayment + terminalPayment);
      }
      if (i === totalPeriods - 1) {
        interestExpense = round2(Math.max(0, scheduledPayment - openingLiability));
        principalReduction = openingLiability;
        closingLiability = 0;
      } else {
        interestExpense = round2(openingLiability * periodicRate);
        principalReduction = round2(scheduledPayment - interestExpense);
        closingLiability = round2(Math.max(0, openingLiability - principalReduction));
      }
      cumulativePaidBefore += scheduledPayment;
    }

    if (!isExempt) {
      if (i < depPeriods) {
        if (i === depPeriods - 1 || openingROU <= periodicDepreciation + 0.05) {
          depreciationExpense = openingROU;
          closingROU = 0;
        } else {
          depreciationExpense = round2(periodicDepreciation);
          closingROU = round2(Math.max(0, openingROU - depreciationExpense));
        }
      } else {
        depreciationExpense = 0;
        closingROU = 0;
      }
    }

    totalInterestOverTerm = round2(totalInterestOverTerm + interestExpense);
    totalDepreciationOverTerm = round2(totalDepreciationOverTerm + depreciationExpense);

    const undiscountedRemaining = round2(
      Math.max(0, totalCashPayments - cumulativePaidBefore)
    );

    schedule.push({
      periodNumber,
      periodStart,
      periodEnd,
      fiscalYear,
      openingLiability,
      payment: scheduledPayment,
      interestExpense,
      principalReduction,
      closingLiability,
      openingROU,
      depreciationExpense,
      closingROU,
      undiscountedRemaining,
      shortTermOrLowValueExpense: exemptExpense,
    });

    runningLiability = closingLiability;
    runningROU = closingROU;
  }

  // Annual rollup table
  const yearSet = Array.from(new Set(schedule.map((r) => r.fiscalYear))).sort(
    (a, b) => a - b
  );
  const annualRollup: AnnualRollupRow[] = [];
  let runningAccumDep = 0;
  const commencementYear = Number(lease.commencementDate.slice(0, 4));

  for (const fy of yearSet) {
    const rows = schedule.filter((r) => r.fiscalYear === fy);
    const firstRow = rows[0];
    const lastRow = rows[rows.length - 1];
    const isCommYear = fy === commencementYear;

    const payments = round2(rows.reduce((s, r) => s + r.payment, 0));
    const interestExpense = round2(rows.reduce((s, r) => s + r.interestExpense, 0));
    const principalReduction = round2(
      rows.reduce((s, r) => s + r.principalReduction, 0)
    );
    const depreciationExpense = round2(
      rows.reduce((s, r) => s + r.depreciationExpense, 0)
    );
    const exemptLeaseExpense = round2(
      rows.reduce((s, r) => s + r.shortTermOrLowValueExpense, 0)
    );

    // Current liability at end of fy = principal repaid in next 12 months
    const future12mRows = schedule.filter(
      (r) => r.periodNumber > lastRow.periodNumber && r.periodNumber <= lastRow.periodNumber + periodsPerYear
    );
    const currentLiabilityEnd = isExempt
      ? 0
      : round2(
          Math.min(
            lastRow.closingLiability,
            future12mRows.reduce((s, r) => s + r.principalReduction, 0)
          )
        );
    const nonCurrentLiabilityEnd = isExempt
      ? 0
      : round2(Math.max(0, lastRow.closingLiability - currentLiabilityEnd));

    const openingAccumDep = round2(runningAccumDep);
    const closingAccumDep = round2(runningAccumDep + depreciationExpense);
    runningAccumDep = closingAccumDep;

    annualRollup.push({
      fiscalYear: fy,
      openingLiability: isCommYear ? 0 : firstRow.openingLiability,
      additionsLiability: isCommYear ? initialLeaseLiability : 0,
      payments,
      interestExpense,
      principalReduction,
      closingLiability: lastRow.closingLiability,
      currentLiabilityEnd,
      nonCurrentLiabilityEnd,
      openingROUCost: isCommYear ? 0 : initialROUAsset,
      additionsROU: isCommYear ? initialROUAsset : 0,
      closingROUCost: isExempt ? 0 : initialROUAsset,
      openingAccumDep,
      depreciationExpense,
      closingAccumDep,
      closingNetROU: lastRow.closingROU,
      exemptLeaseExpense,
      variableExpense: round2((lease.variablePaymentsAnnual || 0) * (rows.length / periodsPerYear)),
    });
  }

  // Snapshot for selected reporting period (calendar/fiscal year ending reportingPeriodEnd)
  const reportYear = Number(reportingPeriodEnd.slice(0, 4));
  const reportYearStart = `${reportYear}-01-01`;
  const endDate = subtractOneDayISO(addMonthsISO(lease.commencementDate, safeTermMonths));

  const commencedOnOrBeforeEnd = lease.commencementDate <= reportingPeriodEnd;
  const isCommencedInReportingYear =
    lease.commencementDate >= reportYearStart &&
    lease.commencementDate <= reportingPeriodEnd;

  const priorRows = schedule.filter((r) => r.periodEnd < reportYearStart);
  const yearRows = schedule.filter(
    (r) => r.periodEnd >= reportYearStart && r.periodEnd <= reportingPeriodEnd
  );
  const upToEndRows = schedule.filter((r) => r.periodEnd <= reportingPeriodEnd);

  const isActiveAtReportingDate =
    commencedOnOrBeforeEnd &&
    (upToEndRows.length === 0
      ? true
      : upToEndRows[upToEndRows.length - 1].closingLiability > 0 ||
        upToEndRows[upToEndRows.length - 1].closingROU > 0 ||
        endDate >= reportingPeriodEnd);

  const rouCostAtReportingDate =
    !isExempt && commencedOnOrBeforeEnd ? initialROUAsset : 0;
  const accumDepOpening =
    !isExempt && priorRows.length > 0
      ? round2(priorRows.reduce((s, r) => s + r.depreciationExpense, 0))
      : 0;
  const rouAdditionsInYear =
    !isExempt && isCommencedInReportingYear ? initialROUAsset : 0;
  const depreciationInYear =
    !isExempt
      ? round2(yearRows.reduce((s, r) => s + r.depreciationExpense, 0))
      : 0;
  const accumDepClosing = round2(accumDepOpening + depreciationInYear);
  const netROUClosing =
    !isExempt && commencedOnOrBeforeEnd
      ? round2(Math.max(0, rouCostAtReportingDate - accumDepClosing))
      : 0;

  const liabilityOpening =
    !isExempt && priorRows.length > 0
      ? priorRows[priorRows.length - 1].closingLiability
      : 0;
  const liabilityAdditionsInYear =
    !isExempt && isCommencedInReportingYear ? initialLeaseLiability : 0;
  const interestInYear =
    !isExempt
      ? round2(yearRows.reduce((s, r) => s + r.interestExpense, 0))
      : 0;
  const paymentsInYear = round2(yearRows.reduce((s, r) => s + r.payment, 0));
  const principalInYear =
    !isExempt
      ? round2(yearRows.reduce((s, r) => s + r.principalReduction, 0))
      : 0;

  let liabilityClosing = 0;
  if (!isExempt && commencedOnOrBeforeEnd) {
    if (upToEndRows.length > 0) {
      liabilityClosing = upToEndRows[upToEndRows.length - 1].closingLiability;
    } else {
      liabilityClosing = initialLeaseLiability;
    }
  }

  // Maturity analysis from reportingPeriodEnd (undiscounted cash flows, IFRS 16.58)
  let maturityWithin1Year = 0;
  let maturity1To2Years = 0;
  let maturity2To5Years = 0;
  let maturityOver5Years = 0;
  let currentLiability = 0;

  const futureRows = schedule.filter((r) => r.periodEnd > reportingPeriodEnd);
  for (const r of futureRows) {
    const daysOut = diffDaysUTC(reportingPeriodEnd, r.periodEnd);
    const cf = r.payment;
    if (daysOut <= 366) {
      maturityWithin1Year += cf;
      if (!isExempt) currentLiability += r.principalReduction;
    } else if (daysOut <= 731) {
      maturity1To2Years += cf;
    } else if (daysOut <= 1826) {
      maturity2To5Years += cf;
    } else {
      maturityOver5Years += cf;
    }
  }

  maturityWithin1Year = round2(maturityWithin1Year);
  maturity1To2Years = round2(maturity1To2Years);
  maturity2To5Years = round2(maturity2To5Years);
  maturityOver5Years = round2(maturityOver5Years);
  const totalUndiscountedRemaining = round2(
    maturityWithin1Year + maturity1To2Years + maturity2To5Years + maturityOver5Years
  );

  currentLiability = isExempt
    ? 0
    : round2(Math.min(liabilityClosing, currentLiability));
  const nonCurrentLiability = isExempt
    ? 0
    : round2(Math.max(0, liabilityClosing - currentLiability));

  const futureFinanceCharges = isExempt
    ? 0
    : round2(Math.max(0, totalUndiscountedRemaining - liabilityClosing));

  const exemptExpenseInYear = isExempt
    ? round2(yearRows.reduce((s, r) => s + r.shortTermOrLowValueExpense, 0))
    : 0;

  const shortTermExpenseInYear =
    exemptionReason === 'short-term' ? exemptExpenseInYear : 0;
  const lowValueExpenseInYear =
    exemptionReason === 'low-value' ? exemptExpenseInYear : 0;

  const activeFractionInYear = Math.min(1, yearRows.length / periodsPerYear);
  const variableExpenseInYear = round2(
    Math.max(0, lease.variablePaymentsAnnual) * activeFractionInYear
  );

  // IFRS 16.61-65 Classification Evaluator
  const economicLifeRatioPct = round2(
    (safeTermMonths / Math.max(1, safeUsefulLife)) * 100
  );
  const fairValueRatioPct =
    lease.fairValueUnderlying > 0
      ? round2((grossPV / lease.fairValueUnderlying) * 100)
      : 0;

  const meetsLifeTest = economicLifeRatioPct >= 75;
  const meetsFairValueTest = fairValueRatioPct >= 90;

  const primaryTriggers: string[] = [];
  if (lease.indicators.transferOwnership) {
    primaryTriggers.push('Ownership transfers to lessee at end of lease term (IFRS 16.63(a))');
  }
  if (lease.indicators.bargainPurchaseOption) {
    primaryTriggers.push('Bargain purchase option reasonably certain to be exercised (IFRS 16.63(b))');
  }
  if (meetsLifeTest) {
    primaryTriggers.push(
      `Lease term covers ${economicLifeRatioPct.toFixed(1)}% of economic life (≥ 75% benchmark, IFRS 16.63(c))`
    );
  }
  if (meetsFairValueTest) {
    primaryTriggers.push(
      `PV of lease payments is ${fairValueRatioPct.toFixed(1)}% of fair value (≥ 90% benchmark, IFRS 16.63(d))`
    );
  }
  if (lease.indicators.specializedNature) {
    primaryTriggers.push('Underlying asset is specialized for lessee use (IFRS 16.63(e))');
  }

  const secondaryTriggers: string[] = [];
  if (lease.indicators.cancellationLossToLessee) {
    secondaryTriggers.push("Lessee bears lessor's cancellation losses (IFRS 16.64(a))");
  }
  if (lease.indicators.residualValueFluctuationToLessee) {
    secondaryTriggers.push('Residual fair value gains/losses accrue to lessee (IFRS 16.64(b))');
  }
  if (lease.indicators.secondaryBelowMarketExtension) {
    secondaryTriggers.push('Option to continue lease at substantially below-market rent (IFRS 16.64(c))');
  }

  let classification: ClassicClassification;
  let label: string;
  let shortLabel: string;
  let lesseeTreatmentNote: string;
  let lessorTreatmentNote: string;

  if (isExempt) {
    classification = 'exempt';
    label =
      exemptionReason === 'short-term'
        ? 'Short-Term Lease Exemption (IFRS 16.5(a))'
        : 'Low-Value Asset Exemption (IFRS 16.5(b))';
    shortLabel = exemptionReason === 'short-term' ? 'Exempt (Short-term)' : 'Exempt (Low-value)';
    lesseeTreatmentNote =
      'Recognized off-balance-sheet as a straight-line lease expense in Profit or Loss over the lease term. Disclosed separately in Note X.4.';
    lessorTreatmentNote =
      'Classified as an Operating Lease by the lessor; underlying asset remains on lessor statement of financial position.';
  } else if (primaryTriggers.length > 0 || secondaryTriggers.length >= 2) {
    classification = 'finance';
    label = 'Finance Lease';
    shortLabel = 'Finance Lease';
    lesseeTreatmentNote =
      'Recognized on-balance-sheet under IFRS 16 single lessee model: ROU Asset (depreciated per IFRS 16.32) and Lease Liability (amortized using effective interest rate).';
    lessorTreatmentNote =
      'Derecognizes underlying asset and recognizes a Finance Lease Receivable equal to the net investment in the lease (IFRS 16.67).';
  } else {
    classification = 'operating';
    label = 'Operating Lease';
    shortLabel = 'Operating Lease';
    lesseeTreatmentNote =
      'Still recognized ON-balance-sheet by the lessee under IFRS 16 (ROU Asset + Lease Liability), unlike legacy IAS 17. Profit or loss reflects depreciation + interest rather than straight-line rent.';
    lessorTreatmentNote =
      'Retains underlying asset on statement of financial position and recognizes lease income on a straight-line basis (IFRS 16.81).';
  }

  const classificationResult: ClassificationResult = {
    classification,
    label,
    shortLabel,
    economicLifeRatioPct,
    fairValueRatioPct,
    meetsLifeTest,
    meetsFairValueTest,
    primaryTriggers,
    secondaryTriggers,
    lesseeTreatmentNote,
    lessorTreatmentNote,
    isShortTermEligible,
    isLowValueEligible,
  };

  // Straight-line annual rent equivalent (for Operating Lease comparison)
  const yearsCount = safeTermMonths / 12;
  const straightLineAnnualExpense = round2(totalCashPayments / Math.max(0.25, yearsCount));
  const year1Rollup = annualRollup[0];
  const year1TotalIFRS16Expense = year1Rollup
    ? round2(
        year1Rollup.depreciationExpense +
          year1Rollup.interestExpense +
          year1Rollup.exemptLeaseExpense
      )
    : 0;

  // Journal Entries at Commencement (IFRS 16.22–26)
  const commencementJournal: JournalLine[] = [];
  if (isExempt) {
    commencementJournal.push({
      account:
        exemptionReason === 'short-term'
          ? 'Short-term lease expense (P&L)'
          : 'Low-value asset lease expense (P&L)',
      debit: round2(lease.periodicPayment),
      credit: 0,
      reference: 'IFRS 16.6',
    });
    commencementJournal.push({
      account: 'Cash / Bank',
      debit: 0,
      credit: round2(lease.periodicPayment),
      reference: 'IFRS 16.6',
    });
  } else {
    commencementJournal.push({
      account: `Right-of-Use Asset — ${lease.assetClass}`,
      debit: initialROUAsset,
      credit: 0,
      reference: 'IFRS 16.24',
    });
    if (lease.leaseIncentives > 0) {
      commencementJournal.push({
        account: 'Cash / Bank (Lease incentive received)',
        debit: round2(lease.leaseIncentives),
        credit: 0,
        reference: 'IFRS 16.24(b)',
      });
    }
    if (initialLeaseLiability > 0) {
      commencementJournal.push({
        account: 'Lease Liability',
        debit: 0,
        credit: initialLeaseLiability,
        reference: 'IFRS 16.26',
      });
    }
    const cashPaidAtStart = round2(
      firstAdvancePayment +
        Math.max(0, lease.prepaidAtCommencement) +
        Math.max(0, lease.initialDirectCosts)
    );
    if (cashPaidAtStart > 0) {
      commencementJournal.push({
        account: 'Cash / Bank (Prepayments & initial direct costs)',
        debit: 0,
        credit: cashPaidAtStart,
        reference: 'IFRS 16.24(b)-(c)',
      });
    }
    if (lease.dismantlingCostPV > 0) {
      commencementJournal.push({
        account: 'Provision for Dismantling / Restoration',
        debit: 0,
        credit: round2(lease.dismantlingCostPV),
        reference: 'IFRS 16.24(d)',
      });
    }
  }

  // Year 1 Journal Summary
  const year1Journal: JournalLine[] = [];
  if (year1Rollup) {
    if (isExempt) {
      year1Journal.push({
        account:
          exemptionReason === 'short-term'
            ? 'Short-term lease expense (P&L)'
            : 'Low-value asset lease expense (P&L)',
        debit: year1Rollup.exemptLeaseExpense,
        credit: 0,
        reference: 'IFRS 16.53',
      });
      year1Journal.push({
        account: 'Cash / Bank',
        debit: 0,
        credit: year1Rollup.exemptLeaseExpense,
        reference: 'IFRS 16.53(g)',
      });
    } else {
      year1Journal.push({
        account: `Depreciation Expense — ROU ${lease.assetClass}`,
        debit: year1Rollup.depreciationExpense,
        credit: 0,
        reference: 'IFRS 16.53(a)',
      });
      year1Journal.push({
        account: `Accumulated Depreciation — ROU ${lease.assetClass}`,
        debit: 0,
        credit: year1Rollup.depreciationExpense,
        reference: 'IFRS 16.31',
      });
      year1Journal.push({
        account: 'Interest Expense on Lease Liability (Finance Cost)',
        debit: year1Rollup.interestExpense,
        credit: 0,
        reference: 'IFRS 16.53(b)',
      });
      year1Journal.push({
        account: 'Lease Liability (Principal Repayment)',
        debit: year1Rollup.principalReduction,
        credit: 0,
        reference: 'IFRS 16.36(b)',
      });
      year1Journal.push({
        account: 'Cash / Bank (Lease Payments)',
        debit: 0,
        credit: year1Rollup.payments,
        reference: 'IFRS 16.53(g)',
      });
    }
  }

  return {
    lease,
    periodsPerYear,
    totalPeriods,
    periodicRate,
    isExempt,
    exemptionReason,
    initialLeaseLiability,
    pvOfFixedPayments: round2(pvOfFixedPayments),
    pvOfTerminalPayments: round2(pvOfTerminalPayments),
    initialROUAsset,
    depreciationMonths,
    depreciationBasisLabel,
    monthlyDepreciation,
    totalCashPayments,
    totalInterestOverTerm,
    totalDepreciationOverTerm,
    endDate,
    isActiveAtReportingDate,
    isCommencedInReportingYear,
    rouCostAtReportingDate,
    accumDepOpening,
    rouAdditionsInYear,
    depreciationInYear,
    accumDepClosing,
    netROUClosing,
    liabilityOpening,
    liabilityAdditionsInYear,
    interestInYear,
    paymentsInYear,
    principalInYear,
    liabilityClosing,
    currentLiability,
    nonCurrentLiability,
    shortTermExpenseInYear,
    lowValueExpenseInYear,
    variableExpenseInYear,
    maturityWithin1Year,
    maturity1To2Years,
    maturity2To5Years,
    maturityOver5Years,
    totalUndiscountedRemaining,
    futureFinanceCharges,
    straightLineAnnualExpense,
    year1TotalIFRS16Expense,
    classification: classificationResult,
    schedule,
    annualRollup,
    commencementJournal,
    year1Journal,
  };
}

export function exportScheduleCSV(calc: LeaseCalculation): void {
  const headers = [
    'Period',
    'Period Start',
    'Period End',
    'Fiscal Year',
    'Opening Liability',
    'Lease Payment',
    'Interest Expense',
    'Principal Reduction',
    'Closing Liability',
    'Opening ROU Asset',
    'ROU Depreciation',
    'Closing ROU Asset',
    'Exempt Lease Expense',
    'Undiscounted Remaining',
  ];
  const rows = calc.schedule.map((r) => [
    r.periodNumber,
    r.periodStart,
    r.periodEnd,
    r.fiscalYear,
    r.openingLiability.toFixed(2),
    r.payment.toFixed(2),
    r.interestExpense.toFixed(2),
    r.principalReduction.toFixed(2),
    r.closingLiability.toFixed(2),
    r.openingROU.toFixed(2),
    r.depreciationExpense.toFixed(2),
    r.closingROU.toFixed(2),
    r.shortTermOrLowValueExpense.toFixed(2),
    r.undiscountedRemaining.toFixed(2),
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadTextFile(
    `${calc.lease.reference || 'lease'}_ifrs16_schedule.csv`,
    csv,
    'text/csv;charset=utf-8;'
  );
}

export function exportPortfolioCSV(
  calcs: LeaseCalculation[],
  currency: EntitySettings['currency']
): void {
  const headers = [
    'Reference',
    'Lease Name',
    'Lessor',
    'Asset Class',
    'Classification',
    'Commencement',
    'Term (Months)',
    'IBR (%)',
    `Initial Liability (${currency})`,
    `Initial ROU Asset (${currency})`,
    `Closing Net ROU (${currency})`,
    `Closing Liability (${currency})`,
    `Current Liability (${currency})`,
    `Non-Current Liability (${currency})`,
    `Year Depreciation (${currency})`,
    `Year Interest (${currency})`,
  ];
  const rows = calcs.map((c) => [
    `"${c.lease.reference.replace(/"/g, '""')}"`,
    `"${c.lease.name.replace(/"/g, '""')}"`,
    `"${c.lease.lessor.replace(/"/g, '""')}"`,
    `"${c.lease.assetClass}"`,
    `"${c.classification.shortLabel}"`,
    c.lease.commencementDate,
    c.lease.termMonths,
    c.lease.discountRatePct.toFixed(2),
    c.initialLeaseLiability.toFixed(2),
    c.initialROUAsset.toFixed(2),
    c.netROUClosing.toFixed(2),
    c.liabilityClosing.toFixed(2),
    c.currentLiability.toFixed(2),
    c.nonCurrentLiability.toFixed(2),
    c.depreciationInYear.toFixed(2),
    c.interestInYear.toFixed(2),
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadTextFile('ifrs16_lease_portfolio.csv', csv, 'text/csv;charset=utf-8;');
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
