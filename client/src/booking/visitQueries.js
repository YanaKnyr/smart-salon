import { bookingApi } from '../api.js';

export function isUpcomingVisit(visit, now) {
  return visit.status === 'planned' && Date.parse(visit.startAt) >= now;
}

function hasLaterPage({ items, page, pageSize, total }) {
  return items.length > 0 && page * pageSize < total;
}

export async function loadNextVisit(signal) {
  const now = Date.now();
  let next;
  for (let page = 1; ; page += 1) {
    const result = await bookingApi.list(page, signal);
    const onPage = result.items.findLast((visit) => isUpcomingVisit(visit, now));
    if (onPage) next = onPage;
    if (!hasLaterPage(result) || Date.parse(result.items.at(-1).startAt) < now) return next ?? null;
  }
}

export async function loadVisitPage({ page, direction, tab }, signal) {
  const now = Date.now();
  const upcoming = tab === 'upcoming';
  for (let current = page; ; current += direction) {
    const result = await bookingApi.list(current, signal);
    if (result.items.some((visit) => isUpcomingVisit(visit, now) === upcoming)) return result;
    const hasPast = result.items.some((visit) => Date.parse(visit.startAt) < now);
    if (direction < 0 ? current <= 1 : !hasLaterPage(result) || (upcoming && hasPast))
      return result;
  }
}
