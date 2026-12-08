import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <main id="main-content" className="account-page" tabIndex="-1">
      <h1>Сторінку не знайдено</h1>
      <Link className="text-link" to="/">
        На головну
      </Link>
    </main>
  );
}
