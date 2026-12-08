const { AppError } = require('../../utils/AppError');
const { quantityUnits, quantityDecimal, maxQuantity } = require('./quantity');

const notFound = () => new AppError(404, 'NOT_FOUND', 'Ресурс не знайдено');

function toMaterial({ id, name, unit, stockQty, isActive }) {
  return { id, name, unit, stockQty: quantityDecimal(quantityUnits(stockQty)), isActive };
}

function toMovement({ id, appointmentId, type, quantity, createdAt }) {
  return { id, appointmentId, type, quantity: quantityDecimal(quantityUnits(quantity)), createdAt };
}

function toNorm({ materialId, quantityPerService, material }) {
  return {
    materialId,
    quantityPerService: quantityDecimal(quantityUnits(quantityPerService)),
    material: toMaterial(material),
  };
}

function createMaterialsService({ repository, config }) {
  async function requireMaterial(id, tx) {
    const row = await repository.material(id, tx);
    if (!row) throw notFound();
    return row;
  }

  async function record(material, units, type, userId, appointmentId, tx) {
    const stock = quantityUnits(material.stockQty) + (type === 'write_off' ? -units : units);
    if (
      stock < -maxQuantity ||
      stock > maxQuantity ||
      units > maxQuantity ||
      units < -maxQuantity
    ) {
      throw new AppError(409, 'MATERIAL_STOCK_LIMIT', 'Кількість перевищує допустиму межу обліку');
    }
    const movement = await repository.movement(
      {
        type,
        materialId: material.id,
        userId,
        appointmentId,
        createdAt: new Date(Math.floor(Date.now() / 1000) * 1000),
        quantity: quantityDecimal(units),
      },
      tx,
    );
    await repository.update(material, { stockQty: quantityDecimal(stock) }, tx);
    await repository.audit('material_' + type, 'material', material.id, userId, tx);
    return movement;
  }

  return {
    async list({ q, page = 1, pageSize = config.PAGE_SIZE }) {
      const { rows, count } = await repository.list(q, (page - 1) * pageSize, pageSize);
      return { items: rows.map(toMaterial), total: count, page, pageSize };
    },
    create(fields, actor) {
      return repository.transaction(async (tx) => {
        const material = await repository.create(fields, tx);
        await repository.audit('material_create', 'material', material.id, actor, tx);
        return toMaterial(material);
      });
    },
    update(id, fields, actor) {
      return repository.transaction(async (tx) => {
        const material = await requireMaterial(id, tx);
        await repository.update(material, fields, tx);
        await repository.audit('material_update', 'material', id, actor, tx);
        return toMaterial(material);
      });
    },
    async history(id, { page = 1, pageSize = config.PAGE_SIZE }) {
      await requireMaterial(id);
      const { rows, count } = await repository.history(id, (page - 1) * pageSize, pageSize);
      return { items: rows.map(toMovement), total: count, page, pageSize };
    },
    move(id, input, actor) {
      return repository.transaction(async (tx) => {
        const material = await requireMaterial(id, tx);
        const movement = await record(
          material,
          quantityUnits(input.quantity),
          input.type,
          actor,
          null,
          tx,
        );
        return { ...toMovement(movement), material: toMaterial(material) };
      });
    },
    async norms(serviceId) {
      if (!(await repository.service(serviceId))) throw notFound();
      return (await repository.norms(serviceId)).map(toNorm);
    },
    replaceNorms(serviceId, entries, actor) {
      return repository.transaction(async (tx) => {
        if (!(await repository.service(serviceId, tx))) throw notFound();
        const previous = new Set(
          (await repository.norms(serviceId, tx)).map(({ materialId }) => materialId),
        );
        for (const { materialId } of [...entries].sort((a, b) => a.materialId - b.materialId)) {
          const material = await repository.material(materialId, tx);
          if (!material || (!material.isActive && !previous.has(materialId))) {
            throw new AppError(400, 'VALIDATION', 'Оберіть наявні активні матеріали', {
              materials: 'Недоступний матеріал',
            });
          }
        }
        await repository.replaceNorms(serviceId, entries, tx);
        await repository.audit('service_update', 'service', serviceId, actor, tx);
        return (await repository.norms(serviceId, tx)).map(toNorm);
      });
    },
    async writeOff(appointmentId, actor, tx) {
      const totals = new Map();
      for (const { materialId, quantityPerService } of await repository.visitNorms(
        appointmentId,
        tx,
      )) {
        totals.set(materialId, (totals.get(materialId) ?? 0n) + quantityUnits(quantityPerService));
      }
      for (const id of [...totals.keys()].sort((a, b) => a - b)) {
        const material = await requireMaterial(id, tx);
        await record(material, totals.get(id), 'write_off', actor, appointmentId, tx);
      }
    },
  };
}

module.exports = { createMaterialsService };
