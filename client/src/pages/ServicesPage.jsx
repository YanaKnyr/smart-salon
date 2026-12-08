import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { catalogApi } from '../api.js';
import { bookingLink, formatMoney } from '../booking/format.js';
import PageHeading from '../components/PageHeading.jsx';
import Pagination from '../components/Pagination.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';

const loadCategories = (signal) => catalogApi.categories(signal);

export default function ServicesPage() {
  const [params] = useSearchParams();
  const [filters, setFilters] = useState(() => ({ categoryId: params.get('categoryId') ?? '' }));
  const [category, setCategory] = useState(filters.categoryId);
  const [page, setPage] = useState(1);
  const categories = useApiQuery(loadCategories);
  const load = useCallback(
    (signal) => catalogApi.services({ ...filters, page }, signal),
    [filters, page],
  );
  const services = useApiQuery(load);

  function apply(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setFilters({ ...values, q: values.q.trim() });
    setPage(1);
  }

  return (
    <main id="main-content" className="site-width page catalog-page" tabIndex="-1">
      <PageHeading title="Наші послуги" />
      <div className="catalog-layout">
        <aside className="catalog-sidebar" aria-labelledby="catalog-filters-title">
          <h2 id="catalog-filters-title">Фільтри</h2>
          <form className="catalog-filters" onSubmit={apply}>
            <label className="field">
              Назва послуги
              <input type="search" name="q" maxLength="150" placeholder="Пошук за назвою" />
            </label>
            <div className="field">
              <label htmlFor="catalog-category">Категорія</label>
              <select
                id="catalog-category"
                name="categoryId"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="">Усі категорії</option>
                {categories.data?.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="catalog-duration">Тривалість</label>
              <select id="catalog-duration" name="durationMax">
                <option value="">Будь-яка</option>
                <option value="30">До 30 хв</option>
                <option value="60">До 60 хв</option>
                <option value="90">До 90 хв</option>
                <option value="120">До 120 хв</option>
              </select>
            </div>
            <label className="field">
              Вартість, до ₴
              <input
                name="priceMax"
                type="number"
                min="0"
                max="1000000"
                step="0.01"
                placeholder="Будь-яка"
              />
            </label>
            <button className="button" type="submit">
              Застосувати
            </button>
          </form>
          <RequestState query={categories} loading="Завантажуємо категорії…" />
        </aside>
        <section className="catalog-results" aria-label="Результати пошуку">
          <RequestState query={services} loading="Завантажуємо послуги…" />
          {services.data && (
            <>
              <p className="result-count" role="status">
                Знайдено послуг: {services.data.total}
              </p>
              {services.data.items.length === 0 && (
                <p className="notice">За цими фільтрами нічого не знайдено.</p>
              )}
              <ul className="service-list">
                {services.data.items.map((service) => (
                  <li className="service-row" key={service.id}>
                    <div>
                      <p className="muted category-label">{service.category.name}</p>
                      <h2>{service.name}</h2>
                      {service.description && <p>{service.description}</p>}
                    </div>
                    <span className="service-meta">
                      {service.durationMin} хв <strong>{formatMoney(service.price)}</strong>
                    </span>
                    {service.isActive === false ? (
                      <span>Недоступно</span>
                    ) : (
                      <Link
                        className="button button-outline"
                        to={bookingLink(service.id)}
                        aria-label={'Записатися: ' + service.name}
                      >
                        Записатися
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
              <Pagination result={services.data} onPage={setPage} />
            </>
          )}
        </section>
      </div>
    </main>
  );
}
