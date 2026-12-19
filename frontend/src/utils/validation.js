export function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidOptionalUrl(url) {
  if (!url || !url.trim()) return true;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateCreateExchange(values) {
  const errors = {};

  if (!values.name?.trim() || values.name.trim().length < 3) {
    errors.name = 'Please enter an exchange name (at least 3 characters).';
  }
  if (!values.organizerName?.trim() || values.organizerName.trim().length < 2) {
    errors.organizerName = 'Please enter the organizer name.';
  }
  if (!isValidEmail(values.organizerEmail)) {
    errors.organizerEmail = 'Please enter a valid organizer email address.';
  }

  const budgetNum = Number(values.budget);
  if (!values.budget || Number.isNaN(budgetNum) || budgetNum < 100) {
    errors.budget = 'Please set a valid gift budget of at least ₹100.';
  }

  if (!values.exchangeDate) {
    errors.exchangeDate = 'Please select an exchange date.';
  }

  return errors;
}

export function validateJoinExchange(values) {
  const errors = {};

  if (!values.name?.trim() || values.name.trim().length < 2) {
    errors.name = 'Please enter your full name.';
  }
  if (!isValidEmail(values.email)) {
    errors.email = 'Please enter a valid email address.';
  }
  if (!values.code?.trim() || values.code.trim().length < 4) {
    errors.code = 'Please enter a valid exchange invitation code.';
  }

  return errors;
}

export function validateWishlistItem(values) {
  const errors = {};

  if (!values.title?.trim() || values.title.trim().length < 2) {
    errors.title = 'Please enter a gift name.';
  }

  const priceNum = Number(values.estimatedPrice);
  if (
    values.estimatedPrice === '' ||
    values.estimatedPrice === null ||
    values.estimatedPrice === undefined ||
    Number.isNaN(priceNum) ||
    priceNum < 0
  ) {
    errors.estimatedPrice = 'Please enter a valid estimated price in INR.';
  }

  if (!isValidOptionalUrl(values.productUrl)) {
    errors.productUrl = 'Please enter a valid URL starting with http:// or https://';
  }

  return errors;
}

export function formatINR(amount) {
  const numeric = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(numeric);
}

export function formatDate(dateString) {
  if (!dateString) return 'TBD';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
