import { useState } from 'react';
import { portfolioApi } from '../api.js';
import FormField from '../components/FormField.jsx';
import PageHeading from '../components/PageHeading.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { useFormRequest } from '../components/useFormRequest.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import { useOperation } from './useOperation.js';

const loadProfile = (signal) => portfolioApi.own(signal);

function BioForm({ profile, onSaved }) {
  const form = useFormRequest();
  return (
    <form
      className="ops-editor"
      noValidate
      onSubmit={(event) =>
        form.submit(event, async ({ bio }) => {
          await portfolioApi.bio(bio);
          onSaved('Біографію збережено.');
        })
      }
    >
      <div className="field">
        <label htmlFor="master-bio">Біографія</label>
        <textarea
          id="master-bio"
          name="bio"
          rows={5}
          maxLength={2000}
          defaultValue={profile.bio ?? ''}
        />
      </div>
      {form.error && (
        <p className="notice notice-error" role="alert">
          {form.error.message}
        </p>
      )}
      <button className="button" type="submit" disabled={form.busy}>
        Зберегти біографію
      </button>
    </form>
  );
}

function PhotoEditor({ photos, onSaved }) {
  const operation = useOperation();
  const [deleting, setDeleting] = useState(null);
  function move(index, direction) {
    const ordered = photos.map(({ id }) => String(id));
    const target = index + direction;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    return operation.run(async () => {
      await portfolioApi.reorder(ordered);
      onSaved('Порядок фото збережено.');
    });
  }
  return (
    <section className="ops-section">
      <h2>Портфоліо</h2>
      <p className="muted">{photos.length} з 50 фото</p>
      {photos.length === 0 && <p className="muted">Фотографій поки немає.</p>}
      <form
        className="ops-inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void operation.run(async () => {
            await portfolioApi.upload(data);
            onSaved('Фото додано.');
          });
        }}
      >
        <FormField
          name="photo"
          label="Фото портфоліо"
          type="file"
          accept=".jpg,.jpeg,.png,.webp"
          hint="JPEG, PNG або WebP до 5 МБ."
          disabled={photos.length >= 50 || operation.busy}
        />
        <button className="button" type="submit" disabled={photos.length >= 50 || operation.busy}>
          Завантажити фото
        </button>
      </form>
      {operation.error && !deleting && (
        <p className="notice notice-error" role="alert">
          {operation.error.message}
        </p>
      )}
      <ul className="portfolio-grid">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            <img src={photo.thumbnailPath} alt={'Робота ' + (index + 1)} loading="lazy" />
            <div className="ops-actions">
              <button
                className="text-link"
                type="button"
                disabled={index === 0 || operation.busy}
                onClick={() => move(index, -1)}
                aria-label={'Перемістити фото ' + (index + 1) + ' раніше'}
              >
                Раніше
              </button>
              <button
                className="text-link"
                type="button"
                disabled={index === photos.length - 1 || operation.busy}
                onClick={() => move(index, 1)}
                aria-label={'Перемістити фото ' + (index + 1) + ' пізніше'}
              >
                Пізніше
              </button>
              <button
                className="text-link"
                type="button"
                disabled={operation.busy}
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  operation.clear();
                  setDeleting({ photo, position: index + 1 });
                }}
              >
                Видалити
              </button>
            </div>
          </li>
        ))}
      </ul>
      {deleting && (
        <ConfirmDialog
          title="Видалити фото з портфоліо?"
          label="Видалити фото"
          onClose={() => setDeleting(null)}
          onConfirm={() =>
            operation.run(async () => {
              await portfolioApi.remove(deleting.photo.id);
              setDeleting(null);
              onSaved('Фото видалено.');
            })
          }
          busy={operation.busy}
          error={operation.error}
        >
          <p>Робота {deleting.position}</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

export default function MasterProfilePage() {
  const profile = useApiQuery(loadProfile);
  const [notice, setNotice] = useState('');
  const saved = (message) => {
    setNotice(message);
    profile.retry();
  };
  return (
    <>
      <PageHeading label="КАБІНЕТ МАЙСТРА" title="Мій профіль" />
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <RequestState query={profile} loading="Завантажуємо профіль…" />
      {profile.data && (
        <>
          <BioForm profile={profile.data} onSaved={saved} />
          <PhotoEditor photos={profile.data.photos} onSaved={saved} />
        </>
      )}
    </>
  );
}
