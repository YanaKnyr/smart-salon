import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { bookingApi, catalogApi } from '../api.js';
import PageHeading from '../components/PageHeading.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import SlotPicker from './SlotPicker.jsx';
import MasterPreview from './MasterPreview.jsx';
import { formatDay, formatMoney, formatTime, fullName, serviceTotals } from './format.js';

const steps = ['Послуги', 'Майстер, дата та час', 'Підтвердження'];
const loadServices = (signal) => catalogApi.allServices(signal);

function ServicesStep({ services, selected, onChange }) {
  return (
    <fieldset className="choice-list">
      <legend>Можна обрати кілька послуг</legend>
      {services.map((service) => (
        <label className="service-option" key={service.id}>
          <input
            type="checkbox"
            checked={selected.includes(service.id)}
            onChange={() => onChange(service.id)}
          />
          <span>
            <strong>{service.name}</strong>
            <small>{service.category.name}</small>
          </span>
          <span className="option-meta">
            {service.durationMin} хв<strong>{formatMoney(service.price)}</strong>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function MastersStep({ masters, chosen, onChange }) {
  const [profile, setProfile] = useState(null);
  return (
    <fieldset className="master-list">
      <legend>Оберіть майстра</legend>
      <label className="master-option">
        <input
          type="radio"
          name="master"
          value=""
          checked={!chosen}
          onChange={() => onChange('')}
        />
        <span>
          <strong>Будь-який доступний</strong>
          <small>Покажемо час усіх майстрів, які виконують обрані послуги.</small>
        </span>
      </label>
      {masters.map((master) => (
        <div className="master-profile-choice" key={master.id}>
          <label className="master-option">
            <input
              type="radio"
              name="master"
              value={master.id}
              checked={chosen === String(master.id)}
              onChange={() => onChange(String(master.id))}
            />
            {master.thumbnailPath ? (
              <img className="master-thumbnail" src={master.thumbnailPath} alt="" loading="lazy" />
            ) : (
              <span className="initials" aria-hidden="true">
                {master.firstName[0]}
                {master.lastName[0]}
              </span>
            )}
            <span>
              <strong>{fullName(master)}</strong>
              {master.bio && <small>{master.bio}</small>}
              {master.services.length > 0 && (
                <small>
                  {[...new Set(master.services.map((service) => service.category.name))].join(', ')}
                </small>
              )}
            </span>
          </label>
          <button
            className="button button-outline"
            type="button"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setProfile(master);
            }}
            aria-label={'Профіль майстра ' + fullName(master)}
          >
            Профіль майстра
          </button>
        </div>
      ))}
      {profile && <MasterPreview master={profile} onClose={() => setProfile(null)} />}
    </fieldset>
  );
}

function Summary({ services, master, startAt }) {
  const { duration, cents } = serviceTotals(services);
  return (
    <aside className="booking-summary" aria-label="Підсумок запису">
      <h2 className="studio-label">ВАШ ЗАПИС</h2>
      {services.length ? (
        <ul>
          {services.map((service) => (
            <li key={service.id}>
              <span>{service.name}</span>
              <span>{formatMoney(service.price)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>Послуги ще не обрано.</p>
      )}
      {services.length > 0 && (
        <dl aria-live="polite">
          <div>
            <dt>Тривалість</dt>
            <dd>{duration} хв</dd>
          </div>
          {master && (
            <div>
              <dt>Майстер</dt>
              <dd>{master}</dd>
            </div>
          )}
          {startAt && (
            <div>
              <dt>Дата й час</dt>
              <dd>
                {formatDay(startAt)}, {formatTime(startAt, true)}
              </dd>
            </div>
          )}
          <div className="summary-total">
            <dt>Загальна сума</dt>
            <dd>{formatMoney(cents / 100)}</dd>
          </div>
        </dl>
      )}
    </aside>
  );
}

export default function BookingPage({ client, onChangeClient }) {
  const [params] = useSearchParams();
  const [selected, setSelected] = useState(() => {
    const id = Number(params.get('service'));
    return Number.isInteger(id) && id > 0 && id <= 4294967295 ? [id] : [];
  });
  const [step, setStep] = useState(0);
  const [masterId, setMasterId] = useState('');
  const [date, setDate] = useState('');
  const [startAt, setStartAt] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const [created, setCreated] = useState(null);
  const sending = useRef(false);
  const heading = useRef(null);
  const services = useApiQuery(loadServices);
  const byId = new Map(
    services.data
      ?.filter((service) => service.isActive !== false)
      .map((service) => [service.id, service]),
  );
  const chosen = selected.map((id) => byId.get(id)).filter(Boolean);
  const serviceKey = chosen.map(({ id }) => id).join(',');
  const serviceIds = chosen.map(({ id }) => id);
  const loadMasters = useCallback(
    (signal) => catalogApi.masters(serviceKey.split(','), signal),
    [serviceKey],
  );
  const masters = useApiQuery(loadMasters, step > 0 && Boolean(serviceKey) && !created);
  const master = masters.data?.find(({ id }) => String(id) === masterId);

  useEffect(() => {
    if (step > 0 || created) heading.current?.focus();
  }, [step, created]);

  function chooseService(id) {
    setSelected((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]));
    setMasterId('');
    setDate('');
    setStartAt('');
  }

  function chooseDate(day) {
    setDate(day);
    setStartAt('');
  }

  function changeStep(next) {
    setIssue('');
    setStep(next);
  }

  async function confirm(event) {
    event.preventDefault();
    if (sending.current || !startAt) return;
    sending.current = true;
    setBusy(true);
    setIssue('');
    try {
      setCreated(
        await bookingApi.create({
          serviceIds,
          masterId: masterId || null,
          startAt,
          clientId: client?.id,
        }),
      );
    } catch (error) {
      if (error.code === 'SLOT_TAKEN') {
        setStep(1);
        setStartAt('');
        setRevision((value) => value + 1);
        setIssue('Цей час щойно зайняли. Ми оновили слоти. Оберіть інший час.');
      } else {
        setIssue(error.message);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (created) {
    return (
      <section className="success-panel">
        <h1 tabIndex="-1" ref={heading}>
          Запис підтверджено
        </h1>
        <p>
          {formatDay(created.startAt)}, {formatTime(created.startAt)} за Києвом
        </p>
        <p>Майстер: {fullName(created.master)}</p>
        <Link
          className="button"
          to={client ? '/admin/appointments/' + created.id : '/client/appointments'}
        >
          {client ? 'Відкрити деталі запису' : 'Перейти до моїх записів'}
        </Link>
      </section>
    );
  }

  return (
    <>
      <PageHeading
        label={client ? 'ЖУРНАЛ ЗАПИСІВ' : 'КАБІНЕТ КЛІЄНТА'}
        title={client ? 'Експрес-запис' : 'Новий запис'}
      />
      {client && (
        <div className="ops-inline-form">
          <span>
            Клієнт: <strong>{fullName(client)}</strong>
          </span>
          <button
            className="button button-outline"
            type="button"
            disabled={busy}
            onClick={onChangeClient}
          >
            Змінити клієнта
          </button>
        </div>
      )}
      <ol className="booking-steps" aria-label="Кроки запису">
        {steps.map((label, index) => (
          <li key={label} aria-current={step === index ? 'step' : undefined}>
            <span>{index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <div className="booking-layout">
        <section className="booking-body" aria-labelledby="booking-step">
          <h2 id="booking-step" tabIndex="-1" ref={heading}>
            {steps[step]}
          </h2>
          {issue && (
            <p className="notice notice-error" role="alert">
              {issue}
            </p>
          )}
          {step === 0 && (
            <>
              <RequestState query={services} loading="Завантажуємо послуги…" />
              {services.data &&
                (byId.size ? (
                  <ServicesStep
                    services={[...byId.values()]}
                    selected={selected}
                    onChange={chooseService}
                  />
                ) : (
                  <p className="notice">Доступних послуг поки немає.</p>
                ))}
              <button
                className="button"
                type="button"
                disabled={!chosen.length}
                onClick={() => changeStep(1)}
              >
                Продовжити
              </button>
            </>
          )}
          {step > 0 && (
            <div hidden={step !== 1}>
              <RequestState query={masters} loading="Шукаємо майстрів для обраних послуг…" />
              {masters.data?.length === 0 && (
                <p className="notice">Немає майстра, який виконує всі обрані послуги.</p>
              )}
              {masters.data?.length > 0 && (
                <>
                  <MastersStep
                    masters={masters.data}
                    chosen={masterId}
                    onChange={(id) => {
                      setMasterId(id);
                      setStartAt('');
                    }}
                  />
                  <SlotPicker
                    serviceIds={serviceIds}
                    masterId={masterId}
                    date={date}
                    startAt={startAt}
                    onDate={chooseDate}
                    onTime={setStartAt}
                    revision={revision}
                  />
                </>
              )}
              <div className="button-row">
                <button
                  className="button button-outline"
                  type="button"
                  onClick={() => changeStep(0)}
                >
                  До послуг
                </button>
                <button
                  className="button"
                  type="button"
                  disabled={!startAt}
                  onClick={() => changeStep(2)}
                >
                  Продовжити
                </button>
              </div>
            </div>
          )}
          {step === 2 && (
            <form onSubmit={confirm} aria-busy={busy}>
              <p>Перевірте послуги, майстра й час у підсумку.</p>
              <div className="button-row">
                <button
                  className="button button-outline"
                  type="button"
                  disabled={busy}
                  onClick={() => changeStep(1)}
                >
                  Змінити час
                </button>
                <button className="button" type="submit" disabled={busy}>
                  {busy ? 'Підтверджуємо…' : 'Підтвердити запис'}
                </button>
              </div>
            </form>
          )}
        </section>
        <Summary
          services={chosen}
          master={step ? (master ? fullName(master) : 'Будь-який доступний') : null}
          startAt={startAt}
        />
      </div>
    </>
  );
}
