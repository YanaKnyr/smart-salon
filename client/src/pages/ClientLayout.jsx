import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import { formatDay, formatTime, fullName } from '../booking/format.js';
import { loadNextVisit } from '../booking/visitQueries.js';
import FormField from '../components/FormField.jsx';
import PageHeading from '../components/PageHeading.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { useFormRequest } from '../components/useFormRequest.js';
import WorkspaceLayout from '../components/WorkspaceLayout.jsx';

const navigation = [
  { to: '/client', label: 'Головна' },
  { to: '/client/book', label: 'Записатися' },
  { to: '/client/appointments', label: 'Мої записи' },
  { to: '/client/notifications', label: 'Сповіщення' },
  { to: '/client/profile', label: 'Профіль' },
];
const contactFields = [
  { name: 'firstName', label: 'Ім’я', autoComplete: 'given-name' },
  { name: 'lastName', label: 'Прізвище', autoComplete: 'family-name' },
  { name: 'phone', label: 'Телефон', type: 'tel', autoComplete: 'tel' },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
];

const profileContacts = (user) =>
  Object.fromEntries(contactFields.map(({ name }) => [name, user[name] ?? '']));

export default function ClientLayout() {
  return (
    <WorkspaceLayout label="Кабінет клієнта" navigation={navigation}>
      <Outlet />
    </WorkspaceLayout>
  );
}

export function ClientHomePage() {
  const { user } = useAuth();
  const nextVisit = useApiQuery(loadNextVisit);
  const visit = nextVisit.data;
  return (
    <section className="client-home">
      <PageHeading
        title="Кабінет клієнта"
        description={'Вітаємо, ' + user.firstName + '!'}
        action={
          <Link className="button" to="/client/book">
            Записатися
          </Link>
        }
      />
      <section className="next-visit" aria-labelledby="next-visit-title">
        <h2 id="next-visit-title">Найближчий запис</h2>
        <RequestState query={nextVisit} loading="Завантажуємо найближчий запис…" />
        {visit === null && <p className="muted">Запланованих візитів поки немає.</p>}
        {visit && (
          <div className="next-visit-details">
            <time dateTime={visit.startAt}>
              {formatDay(visit.startAt)}, {formatTime(visit.startAt)}
            </time>
            <p>
              <strong>{visit.items.map((item) => item.name).join(', ')}</strong>
            </p>
            <p className="muted">Майстер: {fullName(visit.master)}</p>
            <Link className="text-link" to="/client/appointments">
              Усі майбутні записи
            </Link>
          </div>
        )}
      </section>
      <div className="client-quick-links">
        <Link className="text-link" to="/client/appointments?tab=history">
          Історія візитів
        </Link>
        <Link className="text-link" to="/services">
          Каталог послуг
        </Link>
      </div>
    </section>
  );
}

export function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const { state } = useLocation();
  const [contacts, setContacts] = useState(() => profileContacts(user));
  const [saved, setSaved] = useState(false);
  const { busy, error, fields, submit } = useFormRequest();

  async function save(values) {
    const updated = await updateProfile(values);
    setContacts(profileContacts(updated));
    setSaved(true);
  }

  return (
    <section className="profile">
      <PageHeading title="Профіль" />
      {state?.passwordChanged && (
        <p className="notice" role="status">
          Пароль змінено.
        </p>
      )}
      <section className="profile-section" aria-labelledby="contacts-title">
        <h2 id="contacts-title">Контактні дані</h2>
        <form
          noValidate
          aria-labelledby="contacts-title"
          aria-busy={busy}
          onSubmit={(event) => {
            setSaved(false);
            void submit(event, save);
          }}
        >
          <div className="profile-fields">
            {contactFields.map((field) => (
              <FormField
                key={field.name}
                {...field}
                maxLength={field.name === 'email' ? 255 : 100}
                value={contacts[field.name]}
                readOnly={busy}
                error={fields[field.name]}
                onChange={(event) => {
                  setSaved(false);
                  setContacts({ ...contacts, [field.name]: event.target.value });
                }}
              />
            ))}
          </div>
          {error && (
            <p className="error" role="alert">
              {error.message}
            </p>
          )}
          {saved && (
            <p className="notice" role="status">
              Контактні дані збережено.
            </p>
          )}
          <button className="button" type="submit" disabled={busy}>
            {busy ? 'Зберігаємо…' : 'Зберегти зміни'}
          </button>
        </form>
        {Number.isFinite(user.discountPercent) && (
          <p>
            Персональна знижка <strong>{user.discountPercent}%</strong>
          </p>
        )}
      </section>
      <section className="profile-section" aria-labelledby="password-title">
        <h2 id="password-title">Пароль</h2>
        <Link className="button button-outline" to="/change-password?from=profile">
          Змінити пароль
        </Link>
      </section>
    </section>
  );
}
