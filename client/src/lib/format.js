const BUSINESSES = {
  tailoring: 'Tailoring and garments',
  retail: 'Retail shop',
  food: 'Food stall or home kitchen',
  transport: 'Transport',
  livestock: 'Livestock',
  agriculture: 'Agriculture',
  services: 'Services',
  other: 'Other',
};

export const BUSINESS_OPTIONS = Object.entries(BUSINESSES);
export const TENURES = [3, 6, 9, 12, 18, 24];

export function businessLabel(value) {
  return BUSINESSES[value] || value || '—';
}

export function roleLabel(role) {
  if (role === 'loan_officer') return 'Loan officer';
  if (role === 'manager') return 'Manager';
  if (role === 'admin') return 'Admin';
  if (role === 'borrower') return 'Borrower';
  return role || '';
}

export function pkr(value, digits = 0) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(Number(value));
}

export function prettyDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
}

export function daysFromToday(value) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(value);
  due.setHours(0, 0, 0, 0);
  return Math.round((due - today) / 86400000);
}

export function statusLabel(status) {
  const labels = {
    submitted: 'Waiting',
    approved: 'Approved',
    rejected: 'Rejected',
    disbursed: 'Disbursed',
    active: 'Active',
    closed: 'Closed',
    on_time: 'On time',
    late: 'Late',
    overdue: 'Overdue',
    pending: 'Upcoming',
    partial: 'Partial',
    Low: 'Low risk',
    Medium: 'Medium risk',
    High: 'High risk',
  };
  return labels[status] || status;
}

export function estimateEmi(principal, annualRate, months) {
  const r = annualRate / 100 / 12;
  if (!principal || !months) return 0;
  if (r === 0) return principal / months;
  const pow = (1 + r) ** months;
  return (principal * r * pow) / (pow - 1);
}
