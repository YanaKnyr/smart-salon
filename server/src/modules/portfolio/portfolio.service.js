const { AppError } = require('../../utils/AppError');
const { decodePhoto } = require('./photoFiles');

const photoLimit = 50;
const missing = () => new AppError(404, 'NOT_FOUND', 'Ресурс не знайдено');
const photoDto = ({ id, thumbnailPath, filePath, sortOrder }) => ({
  id,
  thumbnailPath,
  filePath,
  sortOrder,
});

function createPortfolioService({ repository, files }) {
  async function lock(id, tx) {
    const master = await repository.lockMaster(id, tx);
    if (!master?.isActive) throw missing();
  }

  async function setOrder(masterId, ids, tx) {
    for (const [position, photoId] of ids.entries()) {
      await repository.reorder(masterId, photoId, position, tx);
    }
  }

  return {
    photos: async (masterId) => (await repository.list(masterId)).map(photoDto),
    thumbnails: repository.thumbnails,
    async profile(masterId) {
      const master = await repository.profile(masterId);
      if (!master) throw missing();
      return { bio: master.bio, photos: (await repository.list(masterId)).map(photoDto) };
    },
    bio(masterId, bio) {
      return repository.transaction(async (tx) => {
        await lock(masterId, tx);
        await repository.updateBio(masterId, bio || null, tx);
        await repository.audit('user_update', 'user', masterId, masterId, tx);
        return { bio: bio || null };
      });
    },
    async add(masterId, buffer) {
      const image = await decodePhoto(buffer);
      let saved;
      try {
        return await repository.transaction(async (tx) => {
          await lock(masterId, tx);
          const photos = await repository.list(masterId, tx);
          if (photos.length >= photoLimit)
            throw new AppError(409, 'PORTFOLIO_LIMIT', 'Досягнуто ліміту в 50 фото');
          saved = await files.save(image);
          const photo = await repository.create(
            { masterId, ...saved, sortOrder: photos.length },
            tx,
          );
          await repository.audit('portfolio_add', 'portfolio_photo', photo.id, masterId, tx);
          return photoDto(photo);
        });
      } catch (error) {
        if (saved) await files.discard(saved);
        throw error;
      }
    },
    reorder(masterId, ids) {
      return repository.transaction(async (tx) => {
        await lock(masterId, tx);
        const photos = await repository.list(masterId, tx);
        const owned = new Set(photos.map(({ id }) => String(id)));
        if (ids.length !== owned.size || ids.some((id) => !owned.has(id))) {
          throw new AppError(400, 'VALIDATION', 'Вкажіть усі фото власного портфоліо');
        }
        await setOrder(masterId, ids, tx);
        return (await repository.list(masterId, tx)).map(photoDto);
      });
    },
    async remove(masterId, photoId) {
      let staged;
      try {
        await repository.transaction(async (tx) => {
          await lock(masterId, tx);
          const photos = await repository.list(masterId, tx);
          const photo = photos.find(({ id }) => String(id) === photoId);
          if (!photo) throw missing();
          staged = await files.stageRemoval(photo);
          await repository.remove(masterId, photoId, tx);
          await setOrder(
            masterId,
            photos.filter(({ id }) => String(id) !== photoId).map(({ id }) => id),
            tx,
          );
          await repository.audit('portfolio_delete', 'portfolio_photo', photoId, masterId, tx);
        });
      } catch (error) {
        await staged?.restore();
        throw error;
      }
      await staged.discard();
    },
  };
}

module.exports = { createPortfolioService, photoLimit };
