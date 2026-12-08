const { AppError } = require('../../utils/AppError');

function clientDto(client) {
  const { id, firstName, lastName, phone, email, discountPercent, passwordHash, isActive } = client;
  return {
    id,
    firstName,
    lastName,
    phone,
    email: email ?? null,
    discountPercent: Number(discountPercent),
    hasAccount: Boolean(passwordHash),
    isActive,
  };
}

function createClientsService({ repository, appointments, config }) {
  async function find(id, tx) {
    const client = await repository.find(id, tx);
    if (!client) throw new AppError(404, 'NOT_FOUND', 'Клієнта не знайдено');
    return client;
  }
  return {
    async list({ q, page = 1, pageSize = config.PAGE_SIZE }) {
      const { rows, count, counts } = await repository.list(q, (page - 1) * pageSize, pageSize);
      const items = rows.map((row) => ({
        ...clientDto(row),
        visitCount: counts.get(String(row.id)) ?? 0,
      }));
      return { items, page, pageSize, total: count };
    },
    async detail(id) {
      return clientDto(await find(id));
    },
    async history(id, query) {
      await find(id);
      return appointments.list(query, { id, role: 'client' });
    },
    create(fields, actorId) {
      return repository.transaction(async (tx) => {
        const client = await repository.create(fields, tx);
        await repository.audit('user_create', client.id, actorId, tx);
        return clientDto(client);
      });
    },
    update(id, fields, actorId, action = 'user_update') {
      return repository.transaction(async (tx) => {
        const client = await find(id, tx);
        await repository.update(client, fields, tx);
        await repository.audit(action, client.id, actorId, tx);
        return clientDto(client);
      });
    },
  };
}

module.exports = { createClientsService };
