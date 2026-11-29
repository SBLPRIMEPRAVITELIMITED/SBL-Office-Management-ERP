export const DSA_LOAN_META = {
  key: 'dsa_loan',
  label: 'DSA Loan Services',
  shortLabel: 'DSA Loan',
  route: '/dsa-loans',
  icon: 'bi-bank2',
  color: 'danger',
  subtitle: 'Home Loan, Personal Loan, Business Loan, LAP, Vehicle & Bank Submissions',
};

export const LOAN_TYPES = [
  { key: 'home_loan', label: 'Home Loan', shortLabel: 'Home Loan', icon: 'bi-house-heart-fill', color: 'primary' },
  { key: 'personal_loan', label: 'Personal Loan', shortLabel: 'Personal Loan', icon: 'bi-person-check-fill', color: 'info' },
  { key: 'business_loan', label: 'Business Loan', shortLabel: 'Business Loan', icon: 'bi-briefcase-fill', color: 'success' },
  { key: 'loan_against_property', label: 'Loan Against Property (LAP)', shortLabel: 'LAP / Mortgage', icon: 'bi-building-fill-check', color: 'warning' },
  { key: 'vehicle_loan', label: 'Vehicle / Car Loan', shortLabel: 'Vehicle Loan', icon: 'bi-car-front-fill', color: 'danger' },
  { key: 'education_loan', label: 'Education Loan', shortLabel: 'Education Loan', icon: 'bi-mortarboard-fill', color: 'secondary' },
  { key: 'balance_transfer', label: 'Balance Transfer / Top-Up', shortLabel: 'Balance Transfer', icon: 'bi-arrow-left-right', color: 'dark' },
  { key: 'other', label: 'Other Loan', shortLabel: 'Other', icon: 'bi-cash-coin', color: 'secondary' },
];

export const LOAN_TYPE_MAP = Object.fromEntries(LOAN_TYPES.map((t) => [t.key, t]));

export const LOAN_STATUS_META = {
  new_enquiry: { key: 'new_enquiry', label: 'New Enquiry', cls: 'bg-secondary-subtle text-secondary' },
  docs_pending: { key: 'docs_pending', label: 'Docs Pending', cls: 'bg-warning-subtle text-warning' },
  logged_in_bank: { key: 'logged_in_bank', label: 'Logged in Bank', cls: 'bg-info-subtle text-info' },
  sanctioned: { key: 'sanctioned', label: 'Sanctioned', cls: 'bg-primary-subtle text-primary' },
  disbursed: { key: 'disbursed', label: 'Disbursed', cls: 'bg-success-subtle text-success' },
  rejected: { key: 'rejected', label: 'Rejected', cls: 'bg-danger-subtle text-danger' },
  closed: { key: 'closed', label: 'Closed', cls: 'bg-dark text-white' },
};

export const LOAN_STATUS_LIST = Object.values(LOAN_STATUS_META);

export const EMPLOYMENT_TYPES = [
  { key: 'salaried', label: 'Salaried Employee' },
  { key: 'self_employed', label: 'Self-Employed' },
  { key: 'business_owner', label: 'Business Owner / MSME' },
  { key: 'professional', label: 'Doctor / CA / Architect' },
];

export const COMMISSION_STATUS_META = {
  pending: { key: 'pending', label: 'Pending', cls: 'bg-warning-subtle text-warning' },
  invoiced: { key: 'invoiced', label: 'Invoiced', cls: 'bg-info-subtle text-info' },
  received: { key: 'received', label: 'Received', cls: 'bg-success text-white' },
};

export const BANK_PARTNERS = [
  'HDFC Bank',
  'State Bank of India (SBI)',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Bajaj Finserv',
  'Tata Capital',
  'IDFC First Bank',
  'Bank of Baroda',
  'IndusInd Bank',
  'LIC Housing Finance',
  'Cholamandalam Finance',
];
