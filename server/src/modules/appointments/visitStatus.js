const { AppError } = require('../../utils/AppError');

function transitionVisit(visit, status, now) {
  if (visit.status === 'planned' && status === 'in_progress') return { status, actualStartAt: now };
  if (visit.status === 'in_progress' && status === 'done') return { status, actualEndAt: now };
  if (visit.status === 'planned' && status === 'no_show' && now >= visit.startAt) return { status };
  throw new AppError(409, 'INVALID_TRANSITION', 'Цю зміну статусу виконати неможливо');
}

module.exports = { transitionVisit };
