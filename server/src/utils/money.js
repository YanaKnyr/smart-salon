function centsOf(price) {
  const [whole, fraction = ''] = String(price).split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

function decimal(cents) {
  return Math.floor(cents / 100) + '.' + String(cents % 100).padStart(2, '0');
}

module.exports = { centsOf, decimal };
