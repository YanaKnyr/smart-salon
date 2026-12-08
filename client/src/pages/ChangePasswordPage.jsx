import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api.js';
import { useAuth } from '../auth/AuthProvider.jsx';
import { accountPath } from '../auth/roleRoutes.js';
import FormField from '../components/FormField.jsx';
import LogoutButton from '../components/LogoutButton.jsx';
import { useFormRequest } from '../components/useFormRequest.js';

export default function ChangePasswordPage() {
  const { user, changePassword } = useAuth();
  const { state, search } = useLocation();
  const navigate = useNavigate();
  const voluntary = user.role === 'client' && search === '?from=profile';
  const { busy, error, fields, submit } = useFormRequest();

  async function change({ currentPassword, newPassword, confirmPassword }) {
    if (newPassword !== confirmPassword) {
      throw new ApiError(400, 'VALIDATION', 'Перевірте підтвердження пароля.', {
        confirmPassword: 'Паролі не збігаються.',
      });
    }
    await changePassword({ currentPassword, newPassword });
    if (voluntary) navigate('/client/profile', { replace: true, state: { passwordChanged: true } });
  }

  if (!user.mustChangePassword && !voluntary)
    return <Navigate to={accountPath(user, state?.returnTo)} replace />;

  return (
    <main id="main-content" className="account-page" tabIndex="-1">
      <h1>Зміна пароля</h1>
      {user.mustChangePassword && <p>Змініть тимчасовий пароль, щоб продовжити.</p>}
      <form noValidate onSubmit={(event) => submit(event, change)} aria-busy={busy}>
        <FormField
          name="currentPassword"
          label="Поточний пароль"
          type="password"
          autoComplete="current-password"
          error={fields.currentPassword}
        />
        <FormField
          name="newPassword"
          label="Новий пароль"
          type="password"
          autoComplete="new-password"
          hint="Щонайменше 8 символів, літера й цифра."
          error={fields.newPassword}
        />
        <FormField
          name="confirmPassword"
          label="Підтвердьте новий пароль"
          type="password"
          autoComplete="new-password"
          error={fields.confirmPassword}
        />
        {error && (
          <p className="error" role="alert">
            {error.message}
          </p>
        )}
        {busy && <p role="status">Змінюємо пароль…</p>}
        <button type="submit" disabled={busy}>
          Змінити пароль
        </button>
      </form>
      <LogoutButton />
    </main>
  );
}
