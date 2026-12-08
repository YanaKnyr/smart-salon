const bcrypt = require('bcrypt');
const { AppError } = require('../../utils/AppError');

const notFound = () => new AppError(404, 'NOT_FOUND', 'Ресурс не знайдено');

function masterDto(row, services, includeInactive = false) {
  const profile = {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    bio: row.bio ?? null,
    services,
  };
  if (!includeInactive) return profile;
  return {
    ...profile,
    phone: row.phone,
    email: row.email,
    isActive: row.isActive,
    mustChangePassword: row.mustChangePassword,
  };
}

function groupServices(links, includeInactive) {
  const result = new Map();
  for (const { masterId, service } of links) {
    const id = String(masterId);
    const category = { id: service.category.id, name: service.category.name };
    const item = {
      id: service.id,
      name: service.name,
      durationMin: service.durationMin,
      price: Number(service.price),
      category,
    };
    if (includeInactive) {
      item.isActive = service.isActive;
      category.isActive = service.category.isActive;
    }
    if (!result.has(id)) result.set(id, []);
    result.get(id).push(item);
  }
  return result;
}

function createStaffService({ repository, portfolio, config, now = Date.now }) {
  async function requireMaster(id, transaction) {
    const master = await repository.lockMaster(id, transaction);
    if (!master) throw notFound();
    return master;
  }

  async function replaceServices(master, ids, previousIds, transaction) {
    const services = await repository.findServicesForAssignment(ids, transaction);
    const existing = new Set(previousIds);
    if (
      services.length !== ids.length ||
      services.some(
        (service) => !existing.has(service.id) && (!service.isActive || !service.category.isActive),
      )
    ) {
      throw new AppError(400, 'VALIDATION', 'Перевірте правильність введених даних', {
        serviceIds: 'Виберіть наявні активні послуги з активних категорій',
      });
    }
    await repository.replaceServices(master.id, ids, transaction);
  }

  async function profileWithServices(master, includeInactive, transaction) {
    const links = await repository.listServices([master.id], includeInactive, transaction);
    return masterDto(
      master,
      groupServices(links, includeInactive).get(String(master.id)) ?? [],
      includeInactive,
    );
  }

  return {
    async list({ page = 1, pageSize = config.PAGE_SIZE, includeInactive = false, serviceIds }) {
      const { rows, count, links } = await repository.listMasters({
        includeInactive,
        serviceIds,
        offset: (page - 1) * pageSize,
        limit: pageSize,
      });
      const services = groupServices(links, includeInactive);
      const thumbnails = await portfolio?.thumbnails(rows.map(({ id }) => id));
      return {
        items: rows.map((row) => {
          const thumbnailPath = thumbnails?.get(String(row.id));
          const dto = masterDto(row, services.get(String(row.id)) ?? [], includeInactive);
          return thumbnailPath ? { ...dto, thumbnailPath } : dto;
        }),
        page,
        pageSize,
        total: count,
      };
    },
    async view(id) {
      const master = await repository.findPublicMaster(id);
      if (!master) throw notFound();
      const profile = await profileWithServices(master, false);
      const photos = await portfolio?.photos(master.id);
      return photos?.length
        ? { ...profile, thumbnailPath: photos[0].thumbnailPath, photos }
        : profile;
    },
    async create({ temporaryPassword, serviceIds, ...details }, actor) {
      const passwordHash = await bcrypt.hash(temporaryPassword, config.BCRYPT_ROUNDS);
      return repository.transaction(async (transaction) => {
        const master = await repository.createMaster(
          {
            ...details,
            role: 'master',
            passwordHash,
            mustChangePassword: true,
          },
          transaction,
        );
        await replaceServices(master, serviceIds, [], transaction);
        await repository.audit('user_create', master.id, actor, transaction);
        return profileWithServices(master, true, transaction);
      });
    },
    update(id, values, actor) {
      return repository.transaction(async (transaction) => {
        const master = await requireMaster(id, transaction);
        await repository.updateMaster(master, values, transaction);
        await repository.audit('user_update', master.id, actor, transaction);
        return profileWithServices(master, true, transaction);
      });
    },
    setServices(id, ids, actor) {
      return repository.transaction(async (transaction) => {
        const master = await requireMaster(id, transaction);
        const previous = await repository.assignedServiceIds(master.id, transaction);
        await replaceServices(
          master,
          ids,
          previous.map(({ serviceId }) => serviceId),
          transaction,
        );
        await repository.audit('user_update', master.id, actor, transaction);
        return profileWithServices(master, true, transaction);
      });
    },
    deactivate(id, actor) {
      return repository.transaction(async (transaction) => {
        const master = await requireMaster(id, transaction);
        if (!master.isActive) return;
        if (await repository.hasFutureAppointments(master.id, new Date(now()), transaction)) {
          throw new AppError(
            409,
            'MASTER_HAS_APPOINTMENTS',
            'Майстер має майбутні записи. Спершу скасуйте або перенесіть їх',
          );
        }
        await repository.updateMaster(master, { isActive: false }, transaction);
        await repository.audit('user_deactivate', master.id, actor, transaction);
      });
    },
    async resetPassword(id, temporaryPassword, actor) {
      const passwordHash = await bcrypt.hash(temporaryPassword, config.BCRYPT_ROUNDS);
      await repository.transaction(async (transaction) => {
        const master = await requireMaster(id, transaction);
        await repository.updateMaster(
          master,
          {
            passwordHash,
            mustChangePassword: true,
            failedLoginCount: 0,
            lockedUntil: null,
          },
          transaction,
        );
        await repository.audit('password_reset', master.id, actor, transaction);
      });
    },
  };
}

module.exports = { createStaffService };
