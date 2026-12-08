import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { operationsApi, staffApi } from '../api.js';
import { fullName } from '../booking/format.js';
import PageHeading from '../components/PageHeading.jsx';
import FormField from '../components/FormField.jsx';
import Pagination from '../components/Pagination.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import VisitTable from './VisitTable.jsx';
import { visitStatuses } from './calendar.js';

const loadMasters = (signal) => staffApi.masters(signal);

export default function JournalPage() {
  const [params, setParams] = useSearchParams();
  const key = params.toString();
  const load = useCallback(
    (signal) => operationsApi.journal(Object.fromEntries(new URLSearchParams(key)), signal),
    [key],
  );
  const query = useApiQuery(load);
  const masters = useApiQuery(loadMasters);

  function filter(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    fields.q = fields.q.trim();
    setParams(Object.entries(fields).filter(([, value]) => value));
  }

  return (
    <>
      <div className="ops-heading-row">
        <PageHeading label="КАБІНЕТ АДМІНІСТРАТОРА" title="Журнал записів" />
        <Link className="button" to="/admin/appointments/new">
          Експрес-запис
        </Link>
      </div>
      <form className="ops-filter" key={key} onSubmit={filter} aria-label="Фільтри записів">
        <FormField
          name="q"
          label="Клієнт"
          type="search"
          defaultValue={params.get('q') ?? ''}
          placeholder="Ім’я, прізвище, телефон"
          maxLength={255}
          required={false}
        />
        <div className="field">
          <label htmlFor="journal-master">Майстер</label>
          <select id="journal-master" name="masterId" defaultValue={params.get('masterId') ?? ''}>
            <option value="">Усі майстри</option>
            {masters.data?.map((master) => (
              <option key={master.id} value={master.id}>
                {fullName(master)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="journal-status">Статус</label>
          <select id="journal-status" name="status" defaultValue={params.get('status') ?? ''}>
            <option value="">Усі статуси</option>
            {Object.entries(visitStatuses).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <FormField
          name="from"
          label="Дата від"
          type="date"
          defaultValue={params.get('from') ?? ''}
          required={false}
        />
        <FormField
          name="to"
          label="Дата до"
          type="date"
          defaultValue={params.get('to') ?? ''}
          required={false}
        />
        <div className="field">
          <label htmlFor="journal-order">Сортування</label>
          <select id="journal-order" name="order" defaultValue={params.get('order') ?? 'desc'}>
            <option value="desc">Від пізніших</option>
            <option value="asc">Від раніших</option>
          </select>
        </div>
        <div className="button-row">
          <button className="button" type="submit">
            Застосувати
          </button>
          <button
            className="button button-outline"
            type="button"
            onClick={(event) => {
              event.currentTarget.form.reset();
              setParams({});
            }}
          >
            Скинути
          </button>
        </div>
      </form>
      <RequestState query={masters} loading="Завантажуємо майстрів…" />
      <RequestState query={query} loading="Завантажуємо записи…" />
      {query.data && (
        <>
          <VisitTable
            items={query.data.items}
            back={key ? '/admin/appointments?' + key : '/admin/appointments'}
          />
          <Pagination
            result={query.data}
            onPage={(page) => setParams({ ...Object.fromEntries(params), page })}
          />
        </>
      )}
    </>
  );
}
