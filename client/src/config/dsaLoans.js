export const DEFAULT_DSA_APP_URL = import.meta.env.VITE_DSA_APP_URL || 'https://reasoned-peachpuff-dog-80.hostingersite.com';

export function resolveDsaAppUrl(serverUrl) {
  return (serverUrl || DEFAULT_DSA_APP_URL || 'https://reasoned-peachpuff-dog-80.hostingersite.com').replace(/\/+$/, '');
}

export const DSA_LOAN_META = {
  key: 'dsa_loan',
  label: 'DSA Loan Services',
  shortLabel: 'DSA Loan',
  route: '/sales?track=dsa_loan',
  icon: 'bi-bank2',
  color: 'danger',
  subtitle: 'Confirm DSA loan clients in Sales and push directly to the separate Zippy DSA Software app',
};

export const LOAN_TYPES = [
  { key: 'home_loan', label: 'Home Loan', shortLabel: 'Home Loan', icon: 'bi-house-heart-fill', color: 'primary' },
  { key: 'personal_loan', label: 'Personal Loan', shortLabel: 'Personal Loan', icon: 'bi-person-check-fill', color: 'info' },
  { key: 'business_loan', label: 'Business / MSME Loan', shortLabel: 'Business Loan', icon: 'bi-briefcase-fill', color: 'success' },
  { key: 'loan_against_property', label: 'Loan Against Property (LAP)', shortLabel: 'LAP / Mortgage', icon: 'bi-building-fill-check', color: 'warning' },
  { key: 'vehicle_loan', label: 'Vehicle / Car Loan', shortLabel: 'Vehicle Loan', icon: 'bi-car-front-fill', color: 'danger' },
  { key: 'education_loan', label: 'Education Loan', shortLabel: 'Education Loan', icon: 'bi-mortarboard-fill', color: 'secondary' },
  { key: 'balance_transfer', label: 'Balance Transfer / Top-Up', shortLabel: 'Balance Transfer', icon: 'bi-arrow-left-right', color: 'dark' },
  { key: 'other', label: 'Other Loan', shortLabel: 'Other', icon: 'bi-cash-coin', color: 'secondary' },
];

export const EMPLOYMENT_TYPES = [
  { key: 'salaried', label: 'Salaried Employee' },
  { key: 'self_employed', label: 'Self-Employed' },
  { key: 'business_owner', label: 'Business Owner / MSME' },
  { key: 'professional', label: 'Doctor / CA / Architect' },
];

export const BANK_PARTNERS = [
  'HDFC Bank',
  'ICICI Bank',
  'State Bank of India (SBI)',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Bajaj Finserv',
  'Tata Capital',
  'IDFC First Bank',
  'Yes Bank',
  'IndusInd Bank',
  'Union Bank / Bank of Baroda',
  'Other Bank / NBFC',
];

export const COMMISSION_STATUS_META = {
  pending: { key: 'pending', label: 'Pending Payout', cls: 'bg-warning-subtle text-warning' },
  invoiced: { key: 'invoiced', label: 'Invoice Raised', cls: 'bg-info-subtle text-info' },
  received: { key: 'received', label: 'Commission Paid', cls: 'bg-success text-white' },
};
