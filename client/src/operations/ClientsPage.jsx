import { useCallback, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { clientsApi } from '../api.js';
import { fullName } from '../booking/format.js';
import BookingPage from '../booking/BookingPage.jsx';
import PageHeading from '../components/PageHeading.jsx';
import FormField from '../components/FormField.jsx';
import Pagination from '../components/Pagination.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { useFormRequest } from '../components/useFormRequest.js';
import VisitTable from './VisitTable.jsx';
import ContactFields from './ContactFields.jsx';

function ClientDirectory({ onSelect }) {
  const [filters, setFilters] = useState({ q: '', page: 1 });
  const query = useApiQuery(useCallback((signal) => clientsApi.list(filters, signal), [filters]));
  const back = onSelect ? '/admin/appointments/new' : undefined;
  return (
    <>
      <form
        className="ops-inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          setFilters({ q: new FormData(event.currentTarget).get('q').trim(), page: 1 });
        }}
      >
        <FormField
          name="q"
          label="Пошук клієнтів"
          type="search"
          maxLength={255}
          required={false}
          placeholder="Ім’я, прізвище або телефон"
        />
        <button className="button" type="submit">
          Знайти
        </button>
        {onSelect && (
          <Link
            className="button button-outline"
            to="/admin/clients/new"
            state={{ fromBooking: true }}
          >
            Створити клієнта
          </Link>
        )}
      </form>
      <RequestState query={query} loading="Завантажуємо клієнтів…" />
      {query.data && (
        <>
          {query.data.items.length ? (
            <div
              className="ops-table-wrap"
              role="region"
              aria-label="Перелік клієнтів"
              tabIndex={0}
            >
              <table className="ops-table">
                <caption className="ops-sr-only">Клієнти</caption>
                <thead>
                  <tr>
                    <th scope="col">Клієнт</th>
                    <th scope="col">Телефон</th>
                    <th scope="col">Email</th>
                    <th scope="col">Завершені візити</th>
                    <th scope="col">Знижка</th>
                    {onSelect && <th scope="col">Дія</th>}
                  </tr>
                </thead>
                <tbody>
                  {query.data.items.map((client) => (
                    <tr key={client.id}>
                      <td>
                        <Link
                          className="text-link"
                          to={'/admin/clients/' + client.id}
                          state={back ? { back } : undefined}
                        >
                          {fullName(client)}
                        </Link>
                      </td>
                      <td>{client.phone}</td>
                      <td>{client.email ?? '—'}</td>
                      <td>{client.visitCount}</td>
                      <td>{client.discountPercent}%</td>
                      {onSelect && (
                        <td>
                          <button
                            className="button button-outline"
                            disabled={!client.isActive}
                            type="button"
                            onClick={() => onSelect(client)}
                          >
                            {client.isActive ? 'Обрати' : 'Деактивовано'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="notice">Клієнтів не знайдено.</p>
          )}
          <Pagination result={query.data} onPage={(page) => setFilters({ ...filters, page })} />
        </>
      )}
    </>
  );
}

export default function ClientsPage() {
  return (
    <>
      <div className="ops-heading-row">
        <PageHeading label="КАБІНЕТ АДМІНІСТРАТОРА" title="Клієнти" />
        <Link className="button" to="/admin/clients/new">
          Створити клієнта
        </Link>
      </div>
      <ClientDirectory />
    </>
  );
}

function ClientEditor({ client }) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const form = useFormRequest();
  const title = client ? 'Редагування клієнта' : 'Створити клієнта';
  const back = client
    ? '/admin/clients/' + client.id
    : state?.fromBooking
      ? '/admin/appointments/new'
      : '/admin/clients';
  return (
    <>
      <Link className="text-link" to={back}>
        Назад
      </Link>
      <PageHeading label="КЛІЄНТИ" title={title} />
      <form
        className="ops-section ops-editor"
        noValidate
        aria-busy={form.busy}
        onSubmit={(event) =>
          form.submit(event, async (input) => {
            const fields = { ...input, email: input.email.trim() || null };
            const saved = client
              ? await clientsApi.update(client.id, fields)
              : await clientsApi.create(fields);
            if (state?.fromBooking)
              navigate('/admin/appointments/new', { replace: true, state: { client: saved } });
            else
              navigate('/admin/clients/' + saved.id, {
                replace: true,
                state: { notice: 'Картку збережено.' },
              });
          })
        }
      >
        <ContactFields contact={client} fields={form.fields} />
        {form.error && (
          <p className="notice notice-error" role="alert">
            {form.error.message}
          </p>
        )}
        <button className="button" type="submit" disabled={form.busy}>
          {form.busy ? 'Зберігаємо…' : 'Зберегти картку'}
        </button>
      </form>
    </>
  );
}

function DiscountForm({ client, onChange }) {
  const form = useFormRequest();
  return (
    <form
      className="ops-inline-form"
      noValidate
      aria-busy={form.busy}
      onSubmit={(event) =>
        form.submit(event, async ({ discountPercent }) => {
          await clientsApi.discount(client.id, discountPercent);
          onChange();
        })
      }
    >
      <FormField
        name="discountPercent"
        label="Персональна знижка, %"
        type="number"
        min="0"
        max="100"
        step="0.01"
        defaultValue={client.discountPercent}
        error={form.fields.discountPercent}
      />
      <button className="button" type="submit" disabled={form.busy}>
        {form.busy ? 'Зберігаємо…' : 'Зберегти знижку'}
      </button>
      {form.error && (
        <p className="notice notice-error" role="alert">
          {form.error.message}
        </p>
      )}
    </form>
  );
}

export function ClientPage({ edit = false }) {
  const { id } = useParams();
  const { state } = useLocation();
  const client = useApiQuery(useCallback((signal) => clientsApi.detail(id, signal), [id]));
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState(state?.notice ?? '');
  const history = useApiQuery(
    useCallback((signal) => clientsApi.history(id, page, signal), [id, page]),
    !edit && Boolean(client.data),
  );
  const entry = client.data;
  return (
    <>
      <RequestState query={client} loading="Завантажуємо картку клієнта…" />
      {entry &&
        (edit ? (
          <ClientEditor client={entry} />
        ) : (
          <>
            <Link className="text-link" to={state?.back ?? '/admin/clients'}>
              Назад до списку
            </Link>
            <div className="ops-heading-row">
              <PageHeading label="КАРТКА КЛІЄНТА" title={fullName(entry)} />
              <Link className="button button-outline" to={'/admin/clients/' + id + '/edit'}>
                Редагувати клієнта
              </Link>
            </div>
            {notice && (
              <p className="notice" role="status">
                {notice}
              </p>
            )}
            <section className="ops-section">
              <h2>Контактні дані</h2>
              <dl className="ops-description">
                <dt>Телефон</dt>
                <dd>{entry.phone}</dd>
                <dt>Email</dt>
                <dd>{entry.email ?? '—'}</dd>
                <dt>Обліковий запис</dt>
                <dd>{entry.hasAccount ? 'Є' : 'Картка без акаунта'}</dd>
              </dl>
              <DiscountForm
                client={entry}
                onChange={() => {
                  setNotice('Знижку збережено.');
                  client.retry();
                }}
              />
            </section>
            <section className="ops-section">
              <h2>Історія відвідувань</h2>
              <RequestState query={history} loading="Завантажуємо історію…" />
              {history.data && (
                <>
                  <VisitTable
                    items={history.data.items}
                    showClient={false}
                    back={'/admin/clients/' + id}
                  />
                  <Pagination result={history.data} onPage={setPage} />
                </>
              )}
            </section>
          </>
        ))}
    </>
  );
}

export function NewClientPage() {
  return <ClientEditor />;
}

export function ExpressBookingPage() {
  const { state } = useLocation();
  const [client, setClient] = useState(state?.client ?? null);
  return client ? (
    <BookingPage client={client} onChangeClient={() => setClient(null)} />
  ) : (
    <>
      <Link className="text-link" to="/admin/appointments">
        До журналу записів
      </Link>
      <PageHeading label="ЖУРНАЛ ЗАПИСІВ" title="Експрес-запис" />
      <h2>Оберіть або створіть клієнта</h2>
      <ClientDirectory onSelect={setClient} />
    </>
  );
}
