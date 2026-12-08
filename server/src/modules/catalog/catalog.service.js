const { AppError } = require('../../utils/AppError');

function decimalPrice(cents) {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

function categoryDto({ id, name, isActive }) {
  return { id, name, isActive };
}

function serviceDto(
  { id, name, description, durationMin, price, isActive, category },
  admin = false,
) {
  return {
    id,
    category: {
      id: category.id,
      name: category.name,
      ...(admin && { isActive: category.isActive }),
    },
    name,
    description,
    durationMin,
    price: Number(price),
    isActive,
  };
}

function serviceValues(values) {
  return values.price === undefined ? values : { ...values, price: decimalPrice(values.price) };
}

function changeAction(entity, wasActive, values) {
  return wasActive && values.isActive === false ? `${entity}_deactivate` : `${entity}_update`;
}

const notFound = () => new AppError(404, 'NOT_FOUND', 'Ресурс не знайдено');

function createCatalogService({ repository, config }) {
  async function list(find, dto, { page = 1, pageSize = config.PAGE_SIZE, ...filters }) {
    const { rows, count } = await find({
      ...filters,
      offset: (page - 1) * pageSize,
      limit: pageSize,
    });
    return { items: rows.map(dto), page, pageSize, total: count };
  }

  async function requireCategory(id, transaction) {
    if (await repository.findCategory(id, transaction)) return;
    throw new AppError(400, 'VALIDATION', 'Перевірте правильність введених даних', {
      categoryId: 'Категорію не знайдено',
    });
  }

  return {
    listCategories: (query) => list(repository.findCategories, categoryDto, query),
    listServices(query) {
      const { priceMax, ...filters } = query;
      return list(repository.findServices, (row) => serviceDto(row, filters.includeInactive), {
        ...filters,
        priceMax: priceMax === undefined ? undefined : decimalPrice(priceMax),
      });
    },
    createCategory(values, userId) {
      return repository.transaction(async (tx) => {
        const row = await repository.createCategory(values, tx);
        await repository.audit('service_category_create', 'service_category', row.id, userId, tx);
        return categoryDto(row);
      });
    },
    updateCategory(id, values, userId) {
      return repository.transaction(async (tx) => {
        const row = await repository.findCategory(id, tx, true);
        if (!row) throw notFound();
        const action = changeAction('service_category', row.isActive, values);
        await repository.updateCategory(row, values, tx);
        await repository.audit(action, 'service_category', id, userId, tx);
        return categoryDto(row);
      });
    },
    createService(values, userId) {
      return repository.transaction(async (tx) => {
        await requireCategory(values.categoryId, tx);
        const row = await repository.createService(serviceValues(values), tx);
        await repository.audit('service_create', 'service', row.id, userId, tx);
        return serviceDto(await repository.findService(row.id, tx));
      });
    },
    updateService(id, values, userId) {
      return repository.transaction(async (tx) => {
        const row = await repository.findService(id, tx, true);
        if (!row) throw notFound();
        if (values.categoryId !== undefined) await requireCategory(values.categoryId, tx);
        const action = changeAction('service', row.isActive, values);
        await repository.updateService(row, serviceValues(values), tx);
        await repository.audit(action, 'service', id, userId, tx);
        return serviceDto(await repository.findService(id, tx));
      });
    },
  };
}

module.exports = { createCatalogService };
