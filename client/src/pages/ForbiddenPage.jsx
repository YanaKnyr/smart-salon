import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import { accountPath } from '../auth/roleRoutes.js';

export default function ForbiddenPage() {
  const { user } = useAuth();
  return (
    <main id="main-content" className="account-page" tabIndex="-1">
      <h1>Немає доступу</h1>
      <p>Ця сторінка недоступна для вашої ролі.</p>
      <Link className="text-link" to={accountPath(user)}>
        До свого кабінету
      </Link>
    </main>
  );
}
