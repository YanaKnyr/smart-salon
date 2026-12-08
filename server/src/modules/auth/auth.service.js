const { randomBytes } = require('node:crypto');
const bcrypt = require('bcrypt');
const { AppError } = require('../../utils/AppError');
const { conflictError } = require('../../utils/userConflicts');

const invalidCredentials = () =>
  new AppError(401, 'INVALID_CREDENTIALS', 'Невірна електронна пошта або пароль');
const disabled = () => new AppError(403, 'ACCOUNT_DISABLED', 'Обліковий запис деактивовано');

function publicUser(user) {
  return {
    id: user.id,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    email: user.email,
    discountPercent: Number(user.discountPercent),
    mustChangePassword: user.mustChangePassword,
  };
}

async function createAuthService({ repository, config, now = Date.now }) {
  const rounds = config.BCRYPT_ROUNDS;
  const minute = 60 * 1000;
  const dummyHash = await bcrypt.hash(randomBytes(32).toString('hex'), rounds);
  const unlocked = { failedLoginCount: 0, lockedUntil: null };

  function lockedError(until, timestamp) {
    const remaining = Math.ceil((until - timestamp) / minute);
    return new AppError(
      423,
      'ACCOUNT_LOCKED',
      `Обліковий запис тимчасово заблоковано. Спробуйте через ${remaining} хв`,
    );
  }

  async function register({ password, ...details }) {
    const passwordHash = await bcrypt.hash(password, rounds);
    return repository.transaction(async (tx) => {
      const existing = await repository.findByPhone(details.phone, tx);
      if (existing && (existing.role !== 'client' || existing.passwordHash !== null)) {
        throw conflictError('phone');
      }
      if (existing && !existing.isActive) throw disabled();

      const owner = await repository.findByEmail(details.email, tx);
      if (owner && owner.id !== existing?.id) throw conflictError('email');

      const credentials = { ...details, passwordHash };
      const user = existing
        ? await repository.updateUser(existing, credentials, tx)
        : await repository.createUser({ ...credentials, role: 'client' }, tx);
      await repository.audit(existing ? 'register_claim' : 'register', user.id, tx);
      return publicUser(user);
    });
  }

  async function login({ email, password }) {
    const result = await repository.transaction(async (tx) => {
      const user = await repository.findByEmail(email, tx, true);
      const timestamp = now();

      async function fail(error) {
        await repository.audit('login_failed', user?.id, tx);
        return { error };
      }

      if (!user?.passwordHash) {
        await bcrypt.compare(password, dummyHash);
        return fail(invalidCredentials());
      }
      if (user.lockedUntil?.getTime() > timestamp) {
        return fail(lockedError(user.lockedUntil, timestamp));
      }

      const matches = await bcrypt.compare(password, user.passwordHash);
      if (!matches) {
        if (!user.isActive) return fail(invalidCredentials());

        const attempts = (user.lockedUntil ? 0 : user.failedLoginCount) + 1;
        if (attempts >= config.LOGIN_MAX_ATTEMPTS) {
          const lockedUntil = new Date(timestamp + config.LOGIN_LOCK_MINUTES * minute);
          await repository.updateUser(user, { failedLoginCount: 0, lockedUntil }, tx);
          return fail(lockedError(lockedUntil, timestamp));
        }

        await repository.updateUser(user, { failedLoginCount: attempts, lockedUntil: null }, tx);
        return fail(invalidCredentials());
      }
      if (!user.isActive) return fail(disabled());

      await repository.updateUser(user, unlocked, tx);
      await repository.audit('login', user.id, tx);
      return { user: publicUser(user) };
    });

    if (result.error) throw result.error;
    return result.user;
  }

  async function changePassword(id, { currentPassword, newPassword }) {
    const passwordHash = await bcrypt.hash(newPassword, rounds);
    await repository.transaction(async (tx) => {
      const user = await repository.findById(id, tx);
      if (!user) throw new AppError(401, 'UNAUTHORIZED', 'Потрібна авторизація');
      if (!user.isActive) throw disabled();
      if (!user.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
        throw invalidCredentials();
      }

      await repository.updateUser(user, { passwordHash, mustChangePassword: false }, tx);
      await repository.audit('password_change', user.id, tx);
    });
  }

  async function updateProfile(id, details) {
    return repository.transaction(async (tx) => {
      const user = await repository.findById(id, tx);
      if (!user) throw new AppError(401, 'UNAUTHORIZED', 'Потрібна авторизація');
      if (!user.isActive) throw disabled();
      if (user.role !== 'client') {
        throw new AppError(403, 'FORBIDDEN', 'Недостатньо прав для цієї дії');
      }
      if (user.mustChangePassword) {
        throw new AppError(403, 'PASSWORD_CHANGE_REQUIRED', 'Потрібно змінити тимчасовий пароль');
      }
      const updated = await repository.updateUser(user, details, tx);
      await repository.audit('user_update', id, tx);
      return publicUser(updated);
    });
  }

  async function findCurrentUser(id) {
    const user = await repository.findById(id);
    return user ? { profile: publicUser(user), isActive: user.isActive } : null;
  }

  return {
    register,
    login,
    changePassword,
    updateProfile,
    findCurrentUser,
    logout: (id) => repository.audit('logout', id),
  };
}

module.exports = { createAuthService };
