const maxQuantity = 999999999999n;

function quantityUnits(value) {
  const text = String(value);
  if (!/^-?(?:0|[1-9]\d{0,8})(?:\.\d{1,3})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.replace(/^-/, '').split('.');
  return BigInt(whole + fraction.padEnd(3, '0')) * (text.startsWith('-') ? -1n : 1n);
}

function quantityDecimal(units) {
  const abs = units < 0n ? -units : units;
  return (units < 0n ? '-' : '') + abs / 1000n + '.' + String(abs % 1000n).padStart(3, '0');
}

module.exports = { quantityUnits, quantityDecimal, maxQuantity };
