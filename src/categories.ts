// Expense categories match the field names HMRC uses for self-employment
// periodic updates under Making Tax Digital for Income Tax.
// Xero account codes are demo defaults. Change them to match your own chart of accounts.

export type CategoryKey =
  | "costOfGoods"
  | "paymentsToSubcontractors"
  | "wagesAndStaffCosts"
  | "carVanTravelExpenses"
  | "premisesRunningCosts"
  | "maintenanceCosts"
  | "adminCosts"
  | "businessEntertainmentCosts"
  | "advertisingCosts"
  | "interestOnBankOtherLoans"
  | "financeCharges"
  | "irrecoverableDebts"
  | "professionalFees"
  | "otherExpenses"
  | "income";

export interface Category {
  key: CategoryKey;
  label: string;
  short: string;
  xeroAccountCode: string;
  // words that point to this category when parsing without AI
  keywords: string[];
  allowable: boolean;
}

export const CATEGORIES: Category[] = [
  { key: "costOfGoods", short: "Stock", label: "Stock and materials", xeroAccountCode: "310", allowable: true,
    keywords: ["stock", "materials", "supplies", "wholesale", "screwfix", "toolstation", "booker", "products"] },
  { key: "paymentsToSubcontractors", short: "Subcontractors", label: "Subcontractors", xeroAccountCode: "320", allowable: true,
    keywords: ["subcontractor", "subbie", "cis"] },
  { key: "wagesAndStaffCosts", short: "Staff", label: "Staff costs", xeroAccountCode: "477", allowable: true,
    keywords: ["wages", "salary", "staff", "payroll"] },
  { key: "carVanTravelExpenses", short: "Travel", label: "Car, van and travel", xeroAccountCode: "493", allowable: true,
    keywords: ["fuel", "petrol", "diesel", "shell", "bp", "esso", "parking", "train", "tfl", "uber", "taxi", "mot", "van", "car wash", "congestion", "ulez"] },
  { key: "premisesRunningCosts", short: "Premises", label: "Rent, rates, power and insurance", xeroAccountCode: "469", allowable: true,
    keywords: ["rent", "rates", "electric", "electricity", "gas", "water", "insurance", "council tax"] },
  { key: "maintenanceCosts", short: "Repairs", label: "Repairs and maintenance", xeroAccountCode: "473", allowable: true,
    keywords: ["repair", "repairs", "plumber", "boiler", "fix", "maintenance", "decorating"] },
  { key: "adminCosts", short: "Office", label: "Phone, stationery and office", xeroAccountCode: "461", allowable: true,
    keywords: ["phone", "mobile", "broadband", "internet", "stationery", "printer", "ink", "software", "subscription", "postage", "royal mail"] },
  { key: "businessEntertainmentCosts", short: "Entertainment", label: "Business entertainment (not allowable)", xeroAccountCode: "420", allowable: false,
    keywords: ["client lunch", "client dinner", "entertainment"] },
  { key: "advertisingCosts", short: "Marketing", label: "Advertising and marketing", xeroAccountCode: "400", allowable: true,
    keywords: ["advert", "advertising", "ads", "facebook ads", "instagram ads", "flyers", "marketing", "google ads"] },
  { key: "interestOnBankOtherLoans", short: "Interest", label: "Loan interest", xeroAccountCode: "437", allowable: true,
    keywords: ["interest", "loan interest", "mortgage interest"] },
  { key: "financeCharges", short: "Bank fees", label: "Bank and card charges", xeroAccountCode: "404", allowable: true,
    keywords: ["bank fee", "bank charge", "card fee", "stripe fee", "sumup", "paypal fee"] },
  { key: "irrecoverableDebts", short: "Bad debts", label: "Bad debts", xeroAccountCode: "433", allowable: true,
    keywords: ["bad debt", "written off", "never paid"] },
  { key: "professionalFees", short: "Professional", label: "Accountant, legal and professional", xeroAccountCode: "412", allowable: true,
    keywords: ["accountant", "solicitor", "legal", "lawyer", "consultant", "letting agent"] },
  { key: "otherExpenses", short: "Other", label: "Other business expenses", xeroAccountCode: "429", allowable: true,
    keywords: [] },
  { key: "income", short: "Income", label: "Income", xeroAccountCode: "200", allowable: true,
    keywords: ["got paid", "paid me", "income", "invoice paid", "received", "sale", "rent received"] },
];

export const CATEGORY_BY_KEY = new Map(CATEGORIES.map((c) => [c.key, c]));

export function isCategoryKey(value: unknown): value is CategoryKey {
  return typeof value === "string" && CATEGORY_BY_KEY.has(value as CategoryKey);
}

export function guessCategory(text: string): CategoryKey {
  const lower = text.toLowerCase();
  let best: { key: CategoryKey; len: number } | null = null;
  for (const c of CATEGORIES) {
    for (const k of c.keywords) {
      // longest keyword wins, so "client lunch" beats "lunch"
      if (lower.includes(k) && (!best || k.length > best.len)) best = { key: c.key, len: k.length };
    }
  }
  return best?.key ?? "otherExpenses";
}
