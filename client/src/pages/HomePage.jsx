import { Link } from 'react-router-dom';
import { catalogApi } from '../api.js';
import { useApiQuery } from '../components/useApiQuery.js';
import RequestState from '../components/RequestState.jsx';
import { formatMoney } from '../booking/format.js';
import MasterTile from '../components/MasterTile.jsx';

const loadOverview = (signal) => catalogApi.services({ pageSize: 3 }, signal);
const loadCategories = (signal) => catalogApi.categories(signal);
const loadMasters = (signal) => catalogApi.masters([], signal);

export default function HomePage() {
  const overview = useApiQuery(loadOverview);
  const categories = useApiQuery(loadCategories);
  const masters = useApiQuery(loadMasters);

  return (
    <main id="main-content" className="public-main" tabIndex="-1">
      <section className="site-width editorial-hero" aria-labelledby="home-title">
        <div className="hero-copy">
          <p className="studio-label">Салон краси</p>
          <h1 id="home-title">Smart Salon</h1>
          <p className="studio-description">
            Стрижки, укладки та догляд. Обирайте послугу й записуйтеся на зручний для вас час.
          </p>
          <div className="home-actions">
            <Link className="button" to="/client/book">
              Записатися онлайн
            </Link>
            <Link className="text-link" to="/services">
              Обрати послугу
            </Link>
          </div>
        </div>
        <img
          className="editorial-photo"
          src="/images/editorial-beauty-1600.webp"
          srcSet="/images/editorial-beauty-800.webp 800w, /images/editorial-beauty-1600.webp 1600w"
          sizes="(min-width: 1240px) 635px, (min-width: 701px) 52vw, 94vw"
          width="1600"
          height="1067"
          fetchpriority="high"
          alt="Флакон засобу догляду, рожевий масажний ролер і гілочки розмарину"
        />
      </section>
      <div className="editorial-quote">
        <figure className="site-width">
          <blockquote cite="https://www.theguardian.com/theguardian/2007/sep/14/greatinterviews">
            «Краса та жіночність не мають віку, і їх неможливо створити штучно».
          </blockquote>
          <figcaption>Мерилін Монро</figcaption>
        </figure>
      </div>
      <section className="site-width home-section" aria-labelledby="home-services-title">
        <div className="section-bar">
          <h2 id="home-services-title">Послуги салону</h2>
          <Link className="text-link" to="/services">
            Усі послуги
          </Link>
        </div>
        <RequestState query={categories} loading="Завантажуємо категорії…" />
        {categories.data?.length > 0 && (
          <ul className="home-category-list" aria-label="Категорії послуг">
            {categories.data.map(({ id, name }) => (
              <li key={id}>
                <Link className="text-link" to={'/services?categoryId=' + id}>
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <RequestState query={overview} loading="Завантажуємо послуги…" />
        {overview.data &&
          (overview.data.items.length ? (
            <ul className="overview-list">
              {overview.data.items.map((service) => (
                <li key={service.id}>
                  <h3>{service.name}</h3>
                  <span className="overview-duration">{service.durationMin} хв</span>
                  <span className="overview-price">{formatMoney(service.price)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="notice">У каталозі поки немає доступних послуг.</p>
          ))}
      </section>
      <section className="home-team" aria-labelledby="home-team-title">
        <div className="site-width home-section">
          <div className="section-bar">
            <h2 id="home-team-title">Майстри салону</h2>
            <Link className="text-link" to="/masters">
              Усі майстри
            </Link>
          </div>
          <RequestState query={masters} loading="Завантажуємо майстрів…" />
          {masters.data &&
            (masters.data.length ? (
              <ul className="public-master-list">
                {masters.data.slice(0, 4).map((master) => (
                  <MasterTile key={master.id} master={master} />
                ))}
              </ul>
            ) : (
              <p className="notice">Список майстрів поки порожній.</p>
            ))}
        </div>
      </section>
    </main>
  );
}
