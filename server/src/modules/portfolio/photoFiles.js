const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const { AppError } = require('../../utils/AppError');

const maxPhotoBytes = 5 * 1024 * 1024;
const publicPhoto = /^\/uploads\/portfolio\/[a-f0-9-]{36}(?:-thumb)?\.webp$/;
const invalidPhoto = () =>
  new AppError(400, 'FILE_INVALID', 'Дозволені лише справні JPEG, PNG або WebP до 5 МБ');

async function decodePhoto(buffer) {
  if (!buffer?.length || buffer.length > maxPhotoBytes) throw invalidPhoto();
  try {
    const image = sharp(buffer, { limitInputPixels: 24_000_000, failOn: 'warning' });
    const { format, width, height } = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format) || !width || !height) throw invalidPhoto();
    const full = await image
      .rotate()
      .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    const thumb = await sharp(full)
      .resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    return { full, thumb };
  } catch {
    throw invalidPhoto();
  }
}

function createPhotoFiles(root, log = console) {
  const directory = path.resolve(root, 'portfolio');
  function localFile(publicPath) {
    if (!publicPhoto.test(publicPath)) throw new Error('Некоректний шлях портфоліо');
    return path.join(directory, path.posix.basename(publicPath));
  }
  async function remove(files) {
    const results = await Promise.allSettled(files.map((file) => fs.rm(file, { force: true })));
    if (results.some(({ status }) => status === 'rejected'))
      log.error('Не вдалося очистити файли портфоліо.');
  }
  async function restore(moves) {
    const results = await Promise.allSettled(
      moves.map(([from, staged]) => fs.rename(staged, from)),
    );
    if (results.some(({ status }) => status === 'rejected'))
      log.error('Не вдалося відновити файли портфоліо.');
  }

  return {
    async save({ full, thumb }) {
      await fs.mkdir(directory, { recursive: true });
      const id = randomUUID();
      const filePath = '/uploads/portfolio/' + id + '.webp';
      const thumbnailPath = '/uploads/portfolio/' + id + '-thumb.webp';
      const created = [];
      try {
        for (const [name, data] of [
          [filePath, full],
          [thumbnailPath, thumb],
        ]) {
          const file = localFile(name);
          const handle = await fs.open(file, 'wx', 0o644);
          created.push(file);
          try {
            await handle.writeFile(data);
          } finally {
            await handle.close();
          }
        }
        return { filePath, thumbnailPath };
      } catch (error) {
        await remove(created);
        throw error;
      }
    },
    discard: ({ filePath, thumbnailPath }) => remove([filePath, thumbnailPath].map(localFile)),
    async stageRemoval({ filePath, thumbnailPath }) {
      const moves = [];
      try {
        for (const name of [filePath, thumbnailPath]) {
          const source = localFile(name);
          const staged = source + '.pending-' + randomUUID();
          try {
            await fs.rename(source, staged);
            moves.push([source, staged]);
          } catch (error) {
            if (error.code !== 'ENOENT') throw error;
          }
        }
      } catch (error) {
        await restore(moves);
        throw error;
      }
      return {
        restore: () => restore(moves),
        discard: () => remove(moves.map(([, staged]) => staged)),
      };
    },
  };
}

module.exports = { createPhotoFiles, decodePhoto, invalidPhoto, maxPhotoBytes };
