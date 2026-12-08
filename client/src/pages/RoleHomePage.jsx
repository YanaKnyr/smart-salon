import { useAuth } from '../auth/AuthProvider.jsx';
import LogoutButton from '../components/LogoutButton.jsx';

const titles = {
  client: 'Кабінет клієнта',
  master: 'Кабінет майстра',
  admin: 'Кабінет адміністратора',
};

export default function RoleHomePage({ role }) {
  const { user } = useAuth();
  return (
    <main id="main-content" className="account-page">
      <h1>{titles[role]}</h1>
      <p>
        {user.firstName} {user.lastName}
      </p>
      <LogoutButton />
    </main>
  );
}
