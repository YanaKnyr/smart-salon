import { useState } from 'react';
import { Link } from 'react-router-dom';
import { adminCatalogApi, staffApi } from '../api.js';
import { fullName } from '../booking/format.js';
import FormField from '../components/FormField.jsx';
import PageHeading from '../components/PageHeading.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { useFormRequest } from '../components/useFormRequest.js';
import ContactFields from './ContactFields.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { useOperation } from './useOperation.js';

const loadMasters = (signal) => staffApi.masters(signal);
const loadServices = (signal) => adminCatalogApi.services(signal);

function MasterEditor({ editor, onSave, onClose }) {
  const { master, action } = editor;
  const form = useFormRequest();
  const showServices = action === 'create' || action === 'services';
  const showContacts = action === 'create' || action === 'edit';
  const showPassword = action === 'create' || action === 'password';
  const services = useApiQuery(loadServices, showServices);
  const selected = new Set(master?.services.map(({ id }) => id));
  const actionTitle = {
    create: 'Створити майстра',
    edit: 'Редагувати майстра',
    services: 'Призначити послуги',
    password: 'Скинути пароль',
  };

  return (
    <section className="ops-section" aria-labelledby="master-editor">
      <h2 id="master-editor">
        {actionTitle[action]}
        {master ? ' · ' + fullName(master) : ''}
      </h2>
      <form
        className="ops-editor"
        noValidate
        aria-busy={form.busy}
        onSubmit={(event) => {
          const ids = new FormData(event.currentTarget).getAll('masterServiceIds').map(Number);
          return form.submit(event, async (input) => {
            const fields = { ...input };
            delete fields.masterServiceIds;
            if (action === 'create') await staffApi.create({ ...fields, serviceIds: ids });
            if (action === 'edit') await staffApi.update(master.id, fields);
            if (action === 'services') await staffApi.assign(master.id, ids);
            if (action === 'password') await staffApi.reset(master.id, fields.temporaryPassword);
            onSave(action === 'password' ? 'Тимчасовий пароль встановлено.' : 'Зміни збережено.');
          });
        }}
      >
        {showContacts && (
          <ContactFields contact={master} fields={form.fields} optionalEmail={false} />
        )}
        {showPassword && (
          <FormField
            name="temporaryPassword"
            label="Тимчасовий пароль"
            type="password"
            autoComplete="new-password"
            minLength={8}
            error={form.fields.temporaryPassword}
          />
        )}
        {showServices && (
          <>
            <RequestState query={services} loading="Завантажуємо послуги…" />
            {services.data && (
              <fieldset className="ops-choices">
                <legend>Послуги майстра</legend>
                {services.data
                  .filter(
                    (service) =>
                      (service.isActive && service.category.isActive) || selected.has(service.id),
                  )
                  .map((service) => (
                    <label key={service.id}>
                      <input
                        type="checkbox"
                        name="masterServiceIds"
                        value={service.id}
                        defaultChecked={selected.has(service.id)}
                      />
                      {service.name}
                      {!service.isActive || !service.category.isActive ? ' (недоступна)' : ''}
                    </label>
                  ))}
              </fieldset>
            )}
            {form.fields.serviceIds && <p className="error">{form.fields.serviceIds}</p>}
          </>
        )}
        {form.error && (
          <p className="notice notice-error" role="alert">
            {form.error.message}
          </p>
        )}
        <div className="button-row">
          <button
            className="button"
            type="submit"
            disabled={form.busy || (showServices && !services.data)}
          >
            {form.busy ? 'Зберігаємо…' : 'Зберегти'}
          </button>
          <button
            className="button button-outline"
            type="button"
            disabled={form.busy}
            onClick={onClose}
          >
            Назад
          </button>
        </div>
      </form>
    </section>
  );
}

export default function MastersPage() {
  const query = useApiQuery(loadMasters);
  const [editor, setEditor] = useState(null);
  const [deactivate, setDeactivate] = useState(null);
  const [notice, setNotice] = useState('');
  const operation = useOperation();

  function saved(message) {
    setEditor(null);
    setDeactivate(null);
    setNotice(message);
    query.retry();
  }

  return (
    <>
      <div className="ops-heading-row">
        <PageHeading label="КАБІНЕТ АДМІНІСТРАТОРА" title="Майстри" />
        <button className="button" onClick={() => setEditor({ action: 'create' })}>
          Створити майстра
        </button>
      </div>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {editor && (
        <MasterEditor
          key={editor.action + (editor.master?.id ?? '')}
          editor={editor}
          onSave={saved}
          onClose={() => setEditor(null)}
        />
      )}
      <RequestState query={query} loading="Завантажуємо майстрів…" />
      {query.data?.length === 0 && <p className="notice">Майстрів поки немає.</p>}
      {query.data?.length > 0 && (
        <div className="ops-table-wrap" role="region" aria-label="Перелік майстрів" tabIndex={0}>
          <table className="ops-table">
            <caption className="ops-sr-only">Майстри</caption>
            <thead>
              <tr>
                <th scope="col">Майстер</th>
                <th scope="col">Послуги</th>
                <th scope="col">Стан</th>
                <th scope="col">Дії</th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((master) => (
                <tr key={master.id}>
                  <td>
                    <strong>{fullName(master)}</strong>
                    <br />
                    {master.phone}
                    <br />
                    {master.email}
                  </td>
                  <td>{master.services.map(({ name }) => name).join(', ') || '—'}</td>
                  <td>{master.isActive ? 'Активний' : 'Деактивовано'}</td>
                  <td>
                    <div className="ops-actions">
                      <Link className="text-link" to={'/admin/masters/' + master.id + '/schedule'}>
                        Розклад
                      </Link>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setEditor({ action: 'edit', master })}
                      >
                        Редагувати
                      </button>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setEditor({ action: 'services', master })}
                      >
                        Послуги
                      </button>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setEditor({ action: 'password', master })}
                      >
                        Скинути пароль
                      </button>
                      {master.isActive && (
                        <button
                          type="button"
                          className="text-link"
                          onClick={(event) => {
                            event.currentTarget.focus({ preventScroll: true });
                            operation.clear();
                            setDeactivate(master);
                          }}
                        >
                          Деактивувати
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {deactivate && (
        <ConfirmDialog
          title="Деактивувати майстра?"
          label="Деактивувати"
          busy={operation.busy}
          error={operation.error}
          onClose={() => setDeactivate(null)}
          onConfirm={() =>
            operation.run(async () => {
              await staffApi.deactivate(deactivate.id);
              saved('Майстра деактивовано.');
            })
          }
        >
          <p>{fullName(deactivate)}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
