const path = require('node:path');
const { readFile } = require('node:fs/promises');
const { execFileSync } = require('node:child_process');

const portfolioNames = ['nails', 'hair', 'brows', 'skin'];
const portraitNames = [
  'olena-melnyk',
  'mariia-koval',
  'sofiia-bondar',
  'anna-shevchenko',
  'iryna-hordiienko',
  'daryna-klymenko',
  'veronika-savchuk',
  'kateryna-moroz',
];
const createFiles = "require('./src/modules/portfolio/photoFiles')";

function containerNode(api, script, input) {
  return execFileSync('docker', ['exec', '-i', '-w', '/app', api, 'node', '-e', script], {
    input,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'ignore'],
  });
}

async function loadPhotos() {
  const work = await Promise.all(
    portfolioNames.map((name) =>
      Promise.all(
        [1, 2].map((number) =>
          readFile(path.join(__dirname, 'demo-portfolio', name + '-' + number + '.webp')),
        ),
      ),
    ),
  );
  const portraits = await Promise.all(
    portraitNames.map((name) => readFile(path.join(__dirname, 'demo-portraits', name + '.webp'))),
  );
  return { work, portraits };
}

function savePhoto(api, data) {
  const result = containerNode(
    api,
    `const { createPhotoFiles, decodePhoto } = ${createFiles};
    const data = require('node:fs').readFileSync(0);
    decodePhoto(data).then(image => createPhotoFiles('/app/uploads').save(image))
      .then(photo => console.log(JSON.stringify(photo)))
      .catch(() => { process.exitCode = 1; });`,
    data,
  );
  return JSON.parse(result);
}

function discardPhotos(api, photos) {
  if (!photos.length) return;
  containerNode(
    api,
    `const files = ${createFiles}.createPhotoFiles('/app/uploads');
    const photos = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
    Promise.all(photos.map(photo => files.discard(photo))).catch(() => { process.exitCode = 1; });`,
    JSON.stringify(photos),
  );
}

module.exports = { loadPhotos, savePhoto, discardPhotos };
