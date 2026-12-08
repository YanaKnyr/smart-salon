function normalizePhone(value) {
  const compact = value.trim().replace(/[\s()-]/g, '');
  if (/^0\d{9}$/.test(compact)) return `+38${compact}`;
  if (/^380\d{9}$/.test(compact)) return `+${compact}`;
  if (/^\+380\d{9}$/.test(compact)) return compact;
  return null;
}

module.exports = { normalizePhone };
