export interface SampleContract {
  id: string;
  label: string;
  category: string;
  text: string;
}

export const SAMPLE_CONTRACTS: SampleContract[] = [
  {
    id: 'warehouse-operating',
    label: 'Warehouse Lease (5 Years)',
    category: 'Operating · Property',
    text: `COMMERCIAL WAREHOUSE LEASE AGREEMENT
Reference: WH-2026-042
Between: Portside Logistics Properties Ltd. ("Lessor") and Northbridge Industrial Holdings Ltd. ("Lessee").

1. Leased Premises: Unit 7B, East Dock Logistics Park (18,000 sq. ft.), specifically identified in Annex A. The Lessor has no substantive right to substitute the Unit during the lease term.
2. Term & Commencement: The lease commences on 1 March 2026 for a non-cancellable fixed term of 60 months (5 years). The building has an estimated economic useful life of 30 years (360 months). Estimated fair market value of Unit 7B is USD 2,800,000.
3. Base Rent & Escalation: Lessee shall pay USD 14,200 per month, payable in arrears on the last day of each month. Base rent shall escalate by 2.5% annually on each anniversary of the commencement date.
4. Initial Costs, Incentives & Restoration:
   - Lessee paid USD 14,200 as a prepaid rent deposit at commencement.
   - Lessee incurred USD 9,500 in direct legal and brokerage fees to obtain the lease.
   - Lessor granted a USD 12,000 fit-out lease incentive payable at handover.
   - Under Clause 14.2, Lessee must dismantle mezzanine racking and restore the premises at end of term; estimated present value of restoration obligation is USD 18,000.
5. Ownership & Cancellation: Legal title remains with the Lessor at all times. There is no purchase option or residual value guarantee. Variable common-area maintenance charges average USD 6,000 per year and are billed separately based on actual expenditure.
6. Discount Rate: Implicit rate is not readily determinable; Lessee's incremental borrowing rate for comparable 5-year property obligations is 6.0% per annum.`,
  },
  {
    id: 'machinery-finance',
    label: 'Packaging Line Lease (Finance)',
    category: 'Finance · Equipment',
    text: `EQUIPMENT FINANCE LEASE AGREEMENT
Contract No.: EQF-2026-109
Lessor: Alpine Capital Equipment AG
Lessee: Northbridge Industrial Holdings Ltd.

1. Equipment Description: One custom-configured Automated Sterile Packaging Line (Model SP-9000), engineered exclusively for Lessee's proprietary container dimensions and unusable by third parties without major modification.
2. Commencement & Term: Commencement Date is 1 April 2026 for a lease term of 72 months (6 years). The economic useful life of the machinery is 96 months (8 years). Fair value at commencement is USD 520,000.
3. Payments & Rate: Quarterly lease instalments of USD 24,500 payable in arrears. Implicit annual interest rate stated in Schedule B is 6.4%.
4. Purchase Option: At the conclusion of month 72, Lessee holds a bargain purchase option to acquire legal title to the machinery for USD 15,000, which management is reasonably certain to exercise (expected market value at that date exceeds USD 110,000).
5. Initial Direct Costs: Lessee paid USD 6,800 in installation/freight brokerage costs directly attributable to entering the lease.
6. Risk & Cancellation: If Lessee cancels early, all remaining unpaid lease rentals and remarketing losses are borne solely by the Lessee.`,
  },
  {
    id: 'short-term-crane',
    label: 'Mobile Crane Rental (8 Months)',
    category: 'Exempt · Short-term',
    text: `SHORT-TERM EQUIPMENT HIRE CONTRACT
Ref: HIRE-2026-018
Owner (Lessor): Crestview Heavy Rentals Inc.
Hirer (Lessee): Northbridge Industrial Holdings Ltd.

1. Identified Asset: One 50-ton All-Terrain Mobile Crane (Serial No. AT-50-8841), dedicated exclusively to Lessee's Harbour Expansion project site.
2. Hire Period: Commencing 1 May 2026 for a fixed term of 8 months, expiring 31 December 2026. There are no renewal options and no option to purchase the crane.
3. Hire Charge: USD 9,200 per month payable in advance on the first day of each month. Estimated useful life of the crane is 120 months; current market value is USD 680,000.
4. Ownership & Insurance: Asset returns to Lessor on expiry; no restoration obligation or residual value guarantee applies. Lessee elects the IFRS 16.5(a) short-term lease recognition exemption.`,
  },
];
