const { Op } = require('sequelize');
const { normalizePhone } = require('./phone');

function contactSearch(q) {
  const phone = normalizePhone(q);
  if (phone) return { phone };
  if (q.includes('@')) return { email: q.toLowerCase() };
  return {
    [Op.and]: q.split(/\s+/).map((word) => {
      const prefix = { [Op.like]: word.replace(/[\\%_]/g, '\\$&') + '%' };
      return { [Op.or]: [{ firstName: prefix }, { lastName: prefix }] };
    }),
  };
}

module.exports = { contactSearch };
