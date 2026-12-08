import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../api.js';
import FormField from '../components/FormField.jsx';
import { useFormRequest } from '../components/useFormRequest.js';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { busy, error, fields, submit } = useFormRequest();

  async function register({ firstName, lastName, phone, email, password }) {
    await authApi.register({ firstName, lastName, phone, email, password });
    navigate('/login', { replace: true, state: { registered: true, returnTo: state?.returnTo } });
  }

  return (
    <main id="main-content" className="account-page" tabIndex="-1">
      <h1>Реєстрація клієнта</h1>
      <form noValidate onSubmit={(event) => submit(event, register)} aria-busy={busy}>
        <FormField
          name="firstName"
          label="Ім’я"
          autoComplete="given-name"
          error={fields.firstName}
        />
        <FormField
          name="lastName"
          label="Прізвище"
          autoComplete="family-name"
          error={fields.lastName}
        />
        <FormField
          name="phone"
          label="Телефон"
          type="tel"
          autoComplete="tel"
          hint="Наприклад, +380XXXXXXXXX."
          error={fields.phone}
        />
        <FormField
          name="email"
          label="Електронна пошта"
          type="email"
          autoComplete="email"
          error={fields.email}
        />
        <FormField
          name="password"
          label="Пароль"
          type="password"
          autoComplete="new-password"
          hint="Щонайменше 8 символів, літера й цифра."
          error={fields.password}
        />
        <div>
          <label className="check-row">
            <input
              name="consent"
              type="checkbox"
              required
              aria-invalid={fields.consent ? true : undefined}
              aria-describedby={fields.consent ? 'consent-error' : undefined}
            />
            Погоджуюся на обробку персональних даних
          </label>
          {fields.consent && (
            <small className="error" id="consent-error">
              {fields.consent}
            </small>
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error.message}
          </p>
        )}
        {busy && <p role="status">Створюємо акаунт…</p>}
        <button type="submit" disabled={busy}>
          Зареєструватися
        </button>
      </form>
      <p>
        <Link to="/login" state={{ returnTo: state?.returnTo }}>
          Уже є акаунт? Увійти
        </Link>
      </p>
    </main>
  );
}
