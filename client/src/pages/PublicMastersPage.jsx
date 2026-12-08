import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { catalogApi, portfolioApi } from '../api.js';
import { bookingLink, formatMoney, fullName } from '../booking/format.js';
import MasterTile, { MasterCover, masterSpecialties } from '../components/MasterTile.jsx';
import PageHeading from '../components/PageHeading.jsx';
import PortfolioGallery from '../components/PortfolioGallery.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';

const loadMasters = (signal) => catalogApi.masters([], signal);

export function PublicMastersPage() {
  const masters = useApiQuery(loadMasters);
  return (
    <main id="main-content" className="site-width page team-page" tabIndex="-1">
      <PageHeading title="Майстри салону" />
      <RequestState query={masters} loading="Завантажуємо майстрів…" />
      {masters.data &&
        (masters.data.length ? (
          <ul className="public-master-list">
            {masters.data.map((master) => (
              <MasterTile key={master.id} master={master} heading="h2" />
            ))}
          </ul>
        ) : (
          <p className="notice">Список майстрів поки порожній.</p>
        ))}
    </main>
  );
}

export function PublicMasterPage() {
  const { id } = useParams();
  const query = useApiQuery(useCallback((signal) => portfolioApi.master(id, signal), [id]));
  const master = query.data;
  return (
    <main id="main-content" className="site-width page public-master-profile" tabIndex="-1">
      <Link className="text-link" to="/masters">
        Усі майстри
      </Link>
      <RequestState query={query} loading="Завантажуємо профіль…" />
      {!master ? (
        <PageHeading title="Профіль майстра" />
      ) : (
        <>
          <div className="master-intro">
            <MasterCover master={master} source={master.photos?.[0]?.filePath} />
            <div>
              <PageHeading title={fullName(master)} description={masterSpecialties(master)} />
              {master.bio && <p className="master-bio">{master.bio}</p>}
              {master.services.length > 0 && (
                <a className="button" href="#master-services">
                  Обрати послугу для запису
                </a>
              )}
            </div>
          </div>
          <section aria-labelledby="master-portfolio">
            <h2 id="master-portfolio">Портфоліо</h2>
            <PortfolioGallery photos={master.photos} />
          </section>
          {master.services.length > 0 && (
            <section aria-labelledby="master-services">
              <h2 id="master-services">Послуги майстра</h2>
              <ul className="overview-list">
                {master.services.map((service) => (
                  <li key={service.id}>
                    <Link className="text-link" to={bookingLink(service.id)}>
                      {service.name}
                    </Link>
                    {service.durationMin != null && (
                      <span className="overview-duration">{service.durationMin} хв</span>
                    )}
                    {service.price != null && (
                      <strong className="overview-price">{formatMoney(service.price)}</strong>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
