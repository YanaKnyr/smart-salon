export class ApiError extends Error {
  constructor(status, code, message, fields = {}, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }
}

const fallback = {
  400: 'Перевірте введені дані.',
  401: 'Потрібно увійти в акаунт.',
  403: 'Недостатньо прав для цієї дії.',
  409: 'Не вдалося зберегти зміни через конфлікт даних.',
  423: 'Акаунт тимчасово заблоковано.',
  429: 'Забагато запитів. Спробуйте пізніше.',
};

async function request(path, { body, method = 'GET', signal, csv = false } = {}) {
  const multipart = body instanceof FormData;
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'include',
      signal,
      headers: body === undefined || multipart ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined || multipart ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK', 'Не вдалося з’єднатися із сервером. Спробуйте ще раз.');
  }

  if (response.status === 204) return undefined;
  if (response.ok && csv) {
    if (!response.headers.get('content-type')?.startsWith('text/csv'))
      throw new ApiError(response.status, 'BAD_RESPONSE', 'Сервер не повернув файл CSV.');
    try {
      return await response.blob();
    } catch {
      throw new ApiError(0, 'NETWORK', 'Не вдалося завантажити CSV. Спробуйте ще раз.');
    }
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const { code, message, fields, details } = data?.error ?? {};
    throw new ApiError(
      response.status,
      code,
      message ?? fallback[response.status] ?? 'Сервер не зміг виконати запит. Спробуйте пізніше.',
      fields,
      details,
    );
  }
  if (data === null)
    throw new ApiError(response.status, 'BAD_RESPONSE', 'Сервер повернув некоректну відповідь.');
  return data;
}

export const authApi = {
  me: (signal) => request('/auth/me', { signal }),
  login: (body) => request('/auth/login', { method: 'POST', body }),
  register: (body) => request('/auth/register', { method: 'POST', body }),
  changePassword: (body) => request('/auth/change-password', { method: 'POST', body }),
  updateProfile: (body) => request('/auth/me', { method: 'PATCH', body }),
  logout: () => request('/auth/logout', { method: 'POST' }),
};

function read(path, params, signal) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== '' && value != null),
  );
  return request(query.size ? path + '?' + query : path, { signal });
}

async function allItems(path, params, signal) {
  const result = await read(path, { ...params, pageSize: 100 }, signal);
  const items = [...result.items];
  const finalPage = Math.ceil(result.total / result.pageSize);
  for (let page = result.page + 1; page <= finalPage; page += 1) {
    const next = await read(path, { ...params, page, pageSize: 100 }, signal);
    items.push(...next.items);
  }
  return items;
}

export const catalogApi = {
  categories: (signal) => allItems('/service-categories', {}, signal),
  services: (filters, signal) => read('/services', filters, signal),
  allServices: (signal) => allItems('/services', {}, signal),
  masters: (serviceIds, signal) =>
    allItems('/masters', { serviceIds: serviceIds.join(',') }, signal),
};

export const salonApi = (signal) => request('/salon', { signal });

export const reportsApi = {
  summary: (period, signal) => read('/admin/summary', period, signal),
  report: (type, period, signal) => read('/reports/' + type, period, signal),
  csv: (type, period) =>
    request('/reports/' + type + '?' + new URLSearchParams({ ...period, format: 'csv' }), {
      csv: true,
    }),
};

export const bookingApi = {
  slots: ({ serviceIds, masterId, date, appointmentId }, signal) =>
    read('/slots', { serviceIds: serviceIds?.join(','), masterId, date, appointmentId }, signal),
  list: (page, signal) => read('/appointments', { page }, signal),
  create: (body) => request('/appointments', { method: 'POST', body }),
  cancel: (id) =>
    request('/appointments/' + encodeURIComponent(id) + '/cancel', { method: 'POST' }),
  reschedule: (id, startAt, masterId) =>
    request('/appointments/' + encodeURIComponent(id) + '/reschedule', {
      method: 'POST',
      body: { startAt, masterId },
    }),
};

const appointmentsPath = '/appointments/';
const clientsPath = '/clients';
const mastersPath = '/masters';
const write = (path, method, body) => request(path, { method, body });

export const notificationsApi = {
  list: (filters, signal) => read('/notifications', filters, signal),
  read: (id) => write('/notifications/' + id + '/read', 'POST'),
  readAll: () => write('/notifications/read-all', 'POST'),
};

export const portfolioApi = {
  master: (id, signal) => request(mastersPath + '/' + id, { signal }),
  own: (signal) => request('/masters/me/portfolio', { signal }),
  bio: (bio) => write('/masters/me', 'PATCH', { bio }),
  upload: (body) => write('/masters/me/portfolio', 'POST', body),
  reorder: (photoIds) => write('/masters/me/portfolio/order', 'PATCH', { photoIds }),
  remove: (id) => write('/masters/me/portfolio/' + id, 'DELETE'),
};

export const materialsApi = {
  list: (filters, signal) => read('/materials', filters, signal),
  all: (signal) => allItems('/materials', {}, signal),
  save: (id, body) => write('/materials' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', body),
  move: (id, body) => write('/materials/' + id + '/movements', 'POST', body),
  history: (id, page, signal) => read('/materials/' + id + '/movements', { page }, signal),
  norms: (id, signal) => request('/services/' + id + '/materials', { signal }),
  saveNorms: (id, materials) => write('/services/' + id + '/materials', 'PUT', { materials }),
};

export const operationsApi = {
  journal: (filters, signal) => read('/appointments', filters, signal),
  visit: (id, signal) => request(appointmentsPath + id, { signal }),
  status: (id, status) => write(appointmentsPath + id + '/status', 'POST', { status }),
  previewPayment: (id, signal) => request(appointmentsPath + id + '/payment/preview', { signal }),
  pay: (id, method) => write(appointmentsPath + id + '/payment', 'POST', { method }),
};

export const clientsApi = {
  list: (filters, signal) => read(clientsPath, filters, signal),
  detail: (id, signal) => request(clientsPath + '/' + id, { signal }),
  history: (id, page, signal) => read(clientsPath + '/' + id + '/history', { page }, signal),
  create: (body) => write(clientsPath, 'POST', body),
  update: (id, body) => write(clientsPath + '/' + id, 'PATCH', body),
  discount: (id, discountPercent) =>
    write(clientsPath + '/' + id + '/discount', 'PATCH', { discountPercent }),
};

export const staffApi = {
  masters: (signal) => allItems(mastersPath, { includeInactive: true }, signal),
  schedule: (id, dates, signal) =>
    read(mastersPath + '/' + (id ?? 'me') + '/schedule', dates, signal),
  create: (body) => write(mastersPath, 'POST', body),
  update: (id, body) => write(mastersPath + '/' + id, 'PATCH', body),
  assign: (id, serviceIds) => write(mastersPath + '/' + id + '/services', 'PUT', { serviceIds }),
  deactivate: (id) => write(mastersPath + '/' + id + '/deactivate', 'POST'),
  reset: (id, temporaryPassword) =>
    write(mastersPath + '/' + id + '/reset-password', 'POST', { temporaryPassword }),
};

export const shiftsApi = {
  list: (id, filters, signal) => read(mastersPath + '/' + id + '/shifts', filters, signal),
  create: (body) => write('/shifts', 'POST', body),
  remove: (id, cancelAppointments = false) =>
    write('/shifts/' + id + (cancelAppointments ? '?cancelAppointments=true' : ''), 'DELETE'),
};

export const adminCatalogApi = {
  categories: (signal) => allItems('/service-categories', { includeInactive: true }, signal),
  services: (signal) => allItems('/services', { includeInactive: true }, signal),
  saveCategory: (id, body) =>
    write('/service-categories' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', body),
  saveService: (id, body) => write('/services' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', body),
};
