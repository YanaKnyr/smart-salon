import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import { accountPath } from '../auth/roleRoutes.js';
import { salonApi } from '../api.js';
import { useApiQuery } from './useApiQuery.js';

export default function SiteShell() {
  const { status, user } = useAuth();
  const { data: salon } = useApiQuery(salonApi);
  const canBook = status === 'guest' || user?.role === 'client';
  return (
    <>
      <a className="skip-link" href="#main-content">
        До основного вмісту
      </a>
      <header className="site-header public-header">
        <div className="site-width header-inner">
          <Link className="wordmark public-wordmark" to="/">
            smart salon.
          </Link>
          <nav aria-label="Публічна навігація">
            <div className="public-menu">
              <NavLink to="/services">Послуги</NavLink>
              <NavLink to="/masters">Майстри</NavLink>
            </div>
            <div className="public-account">
              {user ? (
                <Link to={accountPath(user)}>Кабінет</Link>
              ) : (
                status !== 'checking' && (
                  <>
                    <Link to="/login">Увійти</Link>
                    <Link to="/register">Зареєструватися</Link>
                  </>
                )
              )}
            </div>
          </nav>
          {canBook && (
            <Link className="button header-booking" to="/client/book">
              Записатися
            </Link>
          )}
        </div>
      </header>
      <Outlet />
      <footer className="site-footer">
        <div className="site-width footer-inner">
          <span>© {salon?.name || 'Smart Salon'}</span>
          {salon?.address && <span>{salon.address}</span>}
          {salon?.phone && <span>{salon.phone}</span>}
          {salon?.hours && <span>{salon.hours}</span>}
          <Link to="/services">Каталог послуг</Link>
        </div>
      </footer>
    </>
  );
}
