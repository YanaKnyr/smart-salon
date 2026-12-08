const bcrypt = require('bcrypt');

async function bootstrapAdmin(repository, config) {
  const admin = config.admin;
  if (!admin) return;

  await repository.withBootstrapLock(async (tx) => {
    if (await repository.findAdmin(tx)) return;
    const { password, ...details } = admin;
    const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);
    await repository.createUser(
      { ...details, role: 'admin', passwordHash, mustChangePassword: true },
      tx,
    );
  });
}

module.exports = { bootstrapAdmin };
