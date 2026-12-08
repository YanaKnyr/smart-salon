import { useAuth } from '../auth/AuthProvider.jsx';
import { useFormRequest } from './useFormRequest.js';

export default function LogoutButton() {
  const { logout } = useAuth();
  const { busy, error, submit } = useFormRequest();
  return (
    <form onSubmit={(event) => submit(event, logout)}>
      <button type="submit" disabled={busy}>
        {busy ? 'Виходимо…' : 'Вийти'}
      </button>
      {error && (
        <p className="error" role="alert">
          {error.message}
        </p>
      )}
    </form>
  );
}
