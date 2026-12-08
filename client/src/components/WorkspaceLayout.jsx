import { Link, NavLink } from 'react-router-dom';
import LogoutButton from './LogoutButton.jsx';

export default function WorkspaceLayout({ label, navigation, children }) {
  return (
    <div className="workspace">
      <a className="skip-link" href="#main-content">
        До основного вмісту
      </a>
      <aside className="workspace-sidebar" aria-label={label}>
        <Link className="wordmark public-wordmark workspace-brand" to="/">
          smart salon.
        </Link>
        <nav className="workspace-nav" aria-label={label}>
          {navigation.map(({ to, label: item, end = true }) => (
            <NavLink key={to} end={end} to={to}>
              {item}
            </NavLink>
          ))}
        </nav>
        <div className="workspace-exit">
          <LogoutButton />
        </div>
      </aside>
      <main id="main-content" className="workspace-main" tabIndex="-1">
        {children}
      </main>
    </div>
  );
}
