const { DataTypes, literal } = require('sequelize');

const { BIGINT, INTEGER, SMALLINT, TINYINT, BOOLEAN, DATE, DATEONLY, TIME, STRING, TEXT, DECIMAL } =
  DataTypes;

const required = (type, options = {}) => ({ type, allowNull: false, ...options });
const id = (type = BIGINT.UNSIGNED) => required(type, { primaryKey: true, autoIncrement: true });
const key = (type = BIGINT.UNSIGNED) => required(type);
const joinKey = (type) => required(type, { primaryKey: true });
const timestamp = () => required(DATE, { defaultValue: literal('CURRENT_TIMESTAMP') });
const flag = (defaultValue) => required(BOOLEAN, { defaultValue });
const money = () => required(DECIMAL(10, 2));

function defineModels(sequelize) {
  const define = (name, tableName, attributes) =>
    sequelize.define(name, attributes, { tableName, underscored: true, timestamps: false });

  const User = define('User', 'users', {
    id: id(),
    role: required(DataTypes.ENUM('client', 'master', 'admin')),
    firstName: required(STRING(100)),
    lastName: required(STRING(100)),
    phone: required(STRING(20)),
    email: STRING(255),
    passwordHash: STRING(255),
    discountPercent: required(DECIMAL(5, 2), { defaultValue: 0 }),
    bio: TEXT,
    isActive: flag(true),
    failedLoginCount: required(TINYINT.UNSIGNED, { defaultValue: 0 }),
    lockedUntil: DATE,
    mustChangePassword: flag(false),
    createdAt: timestamp(),
  });

  const ServiceCategory = define('ServiceCategory', 'service_categories', {
    id: id(INTEGER.UNSIGNED),
    name: required(STRING(100)),
    isActive: flag(true),
  });

  const Service = define('Service', 'services', {
    id: id(INTEGER.UNSIGNED),
    categoryId: key(INTEGER.UNSIGNED),
    name: required(STRING(150)),
    description: TEXT,
    durationMin: required(SMALLINT.UNSIGNED),
    price: money(),
    isActive: flag(true),
  });

  const MasterService = define('MasterService', 'master_services', {
    masterId: joinKey(BIGINT.UNSIGNED),
    serviceId: joinKey(INTEGER.UNSIGNED),
  });

  const WorkShift = define('WorkShift', 'work_shifts', {
    id: id(),
    masterId: key(),
    workDate: required(DATEONLY),
    type: required(DataTypes.ENUM('working', 'day_off', 'vacation', 'sick_leave'), {
      defaultValue: 'working',
    }),
    startTime: TIME,
    endTime: TIME,
  });

  const Appointment = define('Appointment', 'appointments', {
    id: id(),
    clientId: key(),
    masterId: key(),
    startAt: required(DATE),
    endAt: required(DATE),
    status: required(DataTypes.ENUM('planned', 'in_progress', 'done', 'no_show', 'cancelled'), {
      defaultValue: 'planned',
    }),
    price: money(),
    actualStartAt: DATE,
    actualEndAt: DATE,
    reminder24Sent: flag(false),
    reminder1Sent: flag(false),
    activeStart: {
      type: DATE,
      set() {
        throw new Error('Активний час запису обчислює база даних.');
      },
    },
    createdAt: timestamp(),
  });

  const AppointmentItem = define('AppointmentItem', 'appointment_items', {
    id: id(),
    appointmentId: key(),
    serviceId: key(INTEGER.UNSIGNED),
    durationMin: required(SMALLINT.UNSIGNED),
    price: money(),
    position: required(TINYINT.UNSIGNED),
  });

  const Payment = define('Payment', 'payments', {
    id: id(),
    appointmentId: key(),
    subtotal: money(),
    discountPercent: required(DECIMAL(5, 2)),
    amount: money(),
    method: required(DataTypes.ENUM('cash', 'card')),
    paidAt: timestamp(),
    adminId: key(),
  });

  const Material = define('Material', 'materials', {
    id: id(INTEGER.UNSIGNED),
    name: required(STRING(150)),
    unit: required(STRING(20)),
    stockQty: required(DECIMAL(12, 3), { defaultValue: 0 }),
    isActive: flag(true),
  });

  const ServiceMaterial = define('ServiceMaterial', 'service_materials', {
    serviceId: joinKey(INTEGER.UNSIGNED),
    materialId: joinKey(INTEGER.UNSIGNED),
    quantityPerService: required(DECIMAL(12, 3)),
  });

  const MaterialMovement = define('MaterialMovement', 'material_movements', {
    id: id(),
    materialId: key(INTEGER.UNSIGNED),
    appointmentId: BIGINT.UNSIGNED,
    userId: key(),
    type: required(DataTypes.ENUM('receipt', 'write_off', 'adjustment')),
    quantity: required(DECIMAL(12, 3)),
    createdAt: timestamp(),
  });

  const PortfolioPhoto = define('PortfolioPhoto', 'portfolio_photos', {
    id: id(),
    masterId: key(),
    filePath: required(STRING(255)),
    thumbnailPath: required(STRING(255)),
    sortOrder: required(SMALLINT.UNSIGNED, { defaultValue: 0 }),
    createdAt: timestamp(),
  });

  const Notification = define('Notification', 'notifications', {
    id: id(),
    userId: key(),
    appointmentId: BIGINT.UNSIGNED,
    type: required(DataTypes.ENUM('reminder', 'confirmation', 'cancellation')),
    message: required(TEXT),
    isRead: flag(false),
    createdAt: timestamp(),
  });

  const AuditLog = define('AuditLog', 'audit_log', {
    id: id(),
    userId: BIGINT.UNSIGNED,
    action: required(STRING(50)),
    entity: required(STRING(50)),
    entityId: BIGINT.UNSIGNED,
    createdAt: timestamp(),
  });

  const actions = { onDelete: 'RESTRICT', onUpdate: 'NO ACTION' };

  function oneToMany(parent, child, foreignKey, singular, plural) {
    parent.hasMany(child, { foreignKey, as: plural, ...actions });
    child.belongsTo(parent, { foreignKey, as: singular, ...actions });
  }

  oneToMany(ServiceCategory, Service, 'categoryId', 'category', 'services');
  oneToMany(User, MasterService, 'masterId', 'master', 'masterServices');
  oneToMany(Service, MasterService, 'serviceId', 'service', 'masterServices');
  oneToMany(User, WorkShift, 'masterId', 'master', 'workShifts');
  oneToMany(User, Appointment, 'clientId', 'client', 'clientAppointments');
  oneToMany(User, Appointment, 'masterId', 'master', 'masterAppointments');
  oneToMany(Appointment, AppointmentItem, 'appointmentId', 'appointment', 'items');
  oneToMany(Service, AppointmentItem, 'serviceId', 'service', 'appointmentItems');
  oneToMany(User, Payment, 'adminId', 'admin', 'registeredPayments');
  oneToMany(Service, ServiceMaterial, 'serviceId', 'service', 'serviceMaterials');
  oneToMany(Material, ServiceMaterial, 'materialId', 'material', 'serviceMaterials');
  oneToMany(Material, MaterialMovement, 'materialId', 'material', 'movements');
  oneToMany(Appointment, MaterialMovement, 'appointmentId', 'appointment', 'materialMovements');
  oneToMany(User, MaterialMovement, 'userId', 'user', 'materialMovements');
  oneToMany(User, PortfolioPhoto, 'masterId', 'master', 'portfolioPhotos');
  oneToMany(User, Notification, 'userId', 'user', 'notifications');
  oneToMany(Appointment, Notification, 'appointmentId', 'appointment', 'notifications');
  oneToMany(User, AuditLog, 'userId', 'user', 'auditEntries');

  Appointment.hasOne(Payment, { foreignKey: 'appointmentId', as: 'payment', ...actions });
  Payment.belongsTo(Appointment, { foreignKey: 'appointmentId', as: 'appointment', ...actions });

  User.belongsToMany(Service, {
    through: MasterService,
    foreignKey: 'masterId',
    otherKey: 'serviceId',
    as: 'services',
    ...actions,
  });
  Service.belongsToMany(User, {
    through: MasterService,
    foreignKey: 'serviceId',
    otherKey: 'masterId',
    as: 'masters',
    ...actions,
  });
  Service.belongsToMany(Material, {
    through: ServiceMaterial,
    foreignKey: 'serviceId',
    otherKey: 'materialId',
    as: 'materials',
    ...actions,
  });
  Material.belongsToMany(Service, {
    through: ServiceMaterial,
    foreignKey: 'materialId',
    otherKey: 'serviceId',
    as: 'services',
    ...actions,
  });

  return {
    User,
    ServiceCategory,
    Service,
    MasterService,
    WorkShift,
    Appointment,
    AppointmentItem,
    Payment,
    Material,
    ServiceMaterial,
    MaterialMovement,
    PortfolioPhoto,
    Notification,
    AuditLog,
  };
}

module.exports = { defineModels };
