import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import FormField from '../components/FormField.jsx';
import { useFormRequest } from '../components/useFormRequest.js';

export default function LoginPage() {
  const { login, notice } = useAuth();
  const { state } = useLocation();
  const { busy, error, fields, submit } = useFormRequest();

  return (
    <main id="main-content" className="account-page" tabIndex="-1">
      <h1>Вхід</h1>
      {state?.registered && <p role="status">Акаунт створено. Увійдіть, щоб продовжити.</p>}
      {notice && <p role="alert">{notice}</p>}
      <form noValidate onSubmit={(event) => submit(event, login)} aria-busy={busy}>
        <FormField
          name="email"
          label="Електронна пошта"
          type="email"
          autoComplete="username"
          error={fields.email}
        />
        <FormField
          name="password"
          label="Пароль"
          type="password"
          autoComplete="current-password"
          error={fields.password}
        />
        {error && (
          <p className="error" role="alert">
            {error.message}
          </p>
        )}
        {busy && <p role="status">Виконуємо вхід…</p>}
        <button type="submit" disabled={busy}>
          Увійти
        </button>
      </form>
      <p>
        <Link to="/register" state={{ returnTo: state?.returnTo }}>
          Створити акаунт
        </Link>
      </p>
    </main>
  );
}
