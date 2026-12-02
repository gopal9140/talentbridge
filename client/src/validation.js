const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(v) {
  return EMAIL_RE.test(String(v || '').trim());
}

export function isValidPhone(v) {
  const s = String(v || '').trim();
  if (!/^\+?[\d\s\-().]{10,20}$/.test(s)) return false;
  const digits = s.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return false;
  return !/^(\d)\1+$/.test(digits);
}

export function isValidHttpUrl(v) {
  try {
    const u = new URL(String(v || '').trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateAuth(mode, values) {
  const errors = {};
  const name = (values.name || '').trim();
  const email = (values.email || '').trim();
  const password = values.password || '';

  if (mode === 'register' && (name.length < 2 || name.length > 80)) {
    errors.name = 'Enter your full name (2–80 characters).';
  }
  if (!email) errors.email = 'Email is required.';
  else if (!isValidEmail(email)) errors.email = 'Enter a valid email address.';

  if (!password) errors.password = 'Password is required.';
  else if (mode === 'register' && password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }
  return errors;
}

export function validateApply(values) {
  const errors = {};
  const name = (values.name || '').trim();
  const email = (values.email || '').trim();
  const phone = (values.phone || '').trim();
  const resume = (values.resume_link || '').trim();
  const note = (values.note || '').trim();

  if (!name) errors.name = 'Full name is required.';
  else if (name.length < 2 || name.length > 80) errors.name = 'Name must be 2–80 characters.';

  if (!email) errors.email = 'Email is required.';
  else if (!isValidEmail(email)) errors.email = 'Enter a valid email address.';

  if (!phone) errors.phone = 'Mobile number is required.';
  else if (!isValidPhone(phone)) errors.phone = 'Enter a valid 10–15 digit mobile number (e.g. +91 98765 43210).';

  if (resume && (!isValidHttpUrl(resume) || resume.length > 300)) {
    errors.resume_link = 'Enter a valid URL starting with http:// or https://';
  }

  if (note.length > 1000) errors.note = 'Note cannot exceed 1000 characters.';
  return errors;
}

export function validatePosition(values) {
  const errors = {};
  const title = (values.title || '').trim();
  const customer = (values.customer_name || '').trim();
  const skillsRaw = (values.skills || '').trim();
  const skills = skillsRaw.split(',').map((s) => s.trim()).filter(Boolean);
  const experience = (values.experience || '').trim();
  const location = (values.location || '').trim();
  const description = (values.description || '').trim();

  if (!title) errors.title = 'Role title is required.';
  else if (title.length < 3 || title.length > 120) errors.title = 'Role title must be 3–120 characters.';

  if (!customer) errors.customer_name = 'Customer name is required.';
  else if (customer.length < 2 || customer.length > 120) errors.customer_name = 'Customer name must be 2–120 characters.';

  if (!skills.length) errors.skills = 'Add at least one required skill (comma-separated).';
  else if (skillsRaw.length > 300) errors.skills = 'Skills list cannot exceed 300 characters.';

  if (!experience) errors.experience = 'Experience range is required.';
  else if (experience.length < 2 || experience.length > 50) errors.experience = 'Experience must be 2–50 characters.';

  if (!location) errors.location = 'Location is required.';
  else if (location.length < 2 || location.length > 100) errors.location = 'Location must be 2–100 characters.';

  if (!description) errors.description = 'Role description is required.';
  else if (description.length < 15 || description.length > 2000) errors.description = 'Description must be 15–2000 characters.';

  return errors;
}

export function validateProfile(values) {
  const errors = {};
  const name = (values.name || '').trim();
  const email = (values.email || '').trim();
  const phone = (values.phone || '').trim();
  const headline = (values.headline || '').trim();
  const location = (values.location || '').trim();
  const skills = (values.skills || '').trim();
  const resume = (values.resume_link || '').trim();
  const bio = (values.bio || '').trim();
  const curPw = values.current_password || '';
  const newPw = values.new_password || '';
  const confirmPw = values.confirm_password || '';

  if (!name) errors.name = 'Full name is required.';
  else if (name.length < 2 || name.length > 80) errors.name = 'Full name must be 2–80 characters.';

  if (!email) errors.email = 'Email is required.';
  else if (!isValidEmail(email)) errors.email = 'Enter a valid email address.';

  if (phone && !isValidPhone(phone)) errors.phone = 'Enter a valid 10–15 digit mobile number.';
  if (headline.length > 120) errors.headline = 'Headline cannot exceed 120 characters.';
  if (location.length > 100) errors.location = 'Location cannot exceed 100 characters.';
  if (skills.length > 300) errors.skills = 'Skills cannot exceed 300 characters.';
  if (resume && (!isValidHttpUrl(resume) || resume.length > 300)) {
    errors.resume_link = 'Enter a valid URL starting with http:// or https://';
  }
  if (bio.length > 500) errors.bio = 'Bio cannot exceed 500 characters.';

  if (newPw) {
    if (!curPw) errors.current_password = 'Enter your current password.';
    if (newPw.length < 6 || newPw.length > 100) errors.new_password = 'New password must be 6–100 characters.';
    if (confirmPw !== newPw) errors.confirm_password = 'Passwords do not match.';
  }

  return errors;
}

export function formatRelativeTime(dateInput) {
  if (!dateInput) return '';
  const diff = Math.max(0, Date.now() - new Date(dateInput).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateInput).toLocaleDateString();
}

export function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';
}
