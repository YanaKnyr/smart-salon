import { useCallback, useState } from 'react';
import { materialsApi } from '../api.js';
import { formatTime } from '../booking/format.js';
import FormField from '../components/FormField.jsx';
import PageHeading from '../components/PageHeading.jsx';
import Pagination from '../components/Pagination.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { useFormRequest } from '../components/useFormRequest.js';
import { visitDate } from './calendar.js';

const movementLabels = { receipt: 'Надходження', adjustment: 'Коригування', write_off: 'Списання' };
const quantityLabel = (value) => String(value).replace('.', ',');

function MaterialForm({ item, kind, onSave, onClose }) {
  const form = useFormRequest();
  const movement = kind === 'movement';
  return (
    <section className="ops-section">
      <h2>
        {movement
          ? 'Рух матеріалу · ' + item.name
          : item
            ? 'Редагувати матеріал'
            : 'Створити матеріал'}
      </h2>
      <form
        className="ops-editor"
        noValidate
        aria-busy={form.busy}
        onSubmit={(event) =>
          form.submit(event, async (fields) => {
            if (movement) await materialsApi.move(item.id, fields);
            else {
              const body = {
                name: fields.name,
                unit: fields.unit,
                isActive: fields.isActive === 'on',
              };
              await materialsApi.save(item?.id, body);
            }
            onSave();
          })
        }
      >
        {movement ? (
          <>
            <div className="field">
              <label htmlFor="type">Тип руху</label>
              <select id="type" name="type">
                <option value="receipt">Надходження</option>
                <option value="adjustment">Коригування</option>
              </select>
            </div>
            <FormField
              name="quantity"
              label={'Кількість, ' + item.unit}
              type="number"
              step="0.001"
              error={form.fields.quantity}
              hint="Для зменшення залишку оберіть коригування і вкажіть від’ємне значення."
            />
          </>
        ) : (
          <>
            <FormField
              name="name"
              label="Назва"
              maxLength={150}
              defaultValue={item?.name}
              error={form.fields.name}
            />
            <FormField
              name="unit"
              label="Одиниця вимірювання"
              maxLength={20}
              defaultValue={item?.unit}
              error={form.fields.unit}
            />
            <label className="ops-check">
              <input type="checkbox" name="isActive" defaultChecked={item?.isActive ?? true} />{' '}
              Активний
            </label>
          </>
        )}
        {form.error && (
          <p className="notice notice-error" role="alert">
            {form.error.message}
          </p>
        )}
        <div className="button-row">
          <button className="button" type="submit" disabled={form.busy}>
            Зберегти
          </button>
          <button
            className="button button-outline"
            type="button"
            onClick={onClose}
            disabled={form.busy}
          >
            Назад
          </button>
        </div>
      </form>
    </section>
  );
}

function MaterialHistory({ item }) {
  const [page, setPage] = useState(1);
  const query = useApiQuery(
    useCallback((signal) => materialsApi.history(item.id, page, signal), [item.id, page]),
  );
  return (
    <section className="ops-section">
      <h2>Історія руху · {item.name}</h2>
      <RequestState query={query} loading="Завантажуємо історію…" />
      {query.data?.items.length === 0 && <p className="muted">Рухів поки немає.</p>}
      {query.data && (
        <>
          <ul className="ops-line-list">
            {query.data.items.map((entry) => (
              <li key={entry.id}>
                <span>
                  <strong>{movementLabels[entry.type]}</strong> · {visitDate(entry.createdAt)},{' '}
                  {formatTime(entry.createdAt)}
                  {entry.appointmentId && ' · запис №' + entry.appointmentId}
                </span>
                <span>
                  {entry.type === 'write_off' ? '−' : ''}
                  {quantityLabel(entry.quantity)} {item.unit}
                </span>
              </li>
            ))}
          </ul>
          <Pagination result={query.data} onPage={setPage} />
        </>
      )}
    </section>
  );
}

export default function MaterialsPage() {
  const [filters, setFilters] = useState({ q: '', page: 1 });
  const [editor, setEditor] = useState(null);
  const [history, setHistory] = useState(null);
  const [notice, setNotice] = useState('');
  const query = useApiQuery(useCallback((signal) => materialsApi.list(filters, signal), [filters]));
  return (
    <>
      <div className="ops-heading-row">
        <PageHeading label="КАБІНЕТ АДМІНІСТРАТОРА" title="Матеріали" />
        <button
          className="button"
          onClick={() => {
            setHistory(null);
            setEditor({ kind: 'create' });
          }}
        >
          Додати матеріал
        </button>
      </div>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <form
        className="ops-inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          setFilters({ q: new FormData(event.currentTarget).get('q').trim(), page: 1 });
        }}
      >
        <FormField
          name="q"
          label="Пошук матеріалів"
          type="search"
          required={false}
          maxLength={255}
        />
        <button className="button button-outline" type="submit">
          Знайти
        </button>
      </form>
      {editor && (
        <MaterialForm
          key={editor.kind + (editor.item?.id ?? '')}
          {...editor}
          onClose={() => setEditor(null)}
          onSave={() => {
            setEditor(null);
            setNotice('Зміни збережено.');
            query.retry();
          }}
        />
      )}
      {history && <MaterialHistory item={history} key={history.id} />}
      <RequestState query={query} loading="Завантажуємо матеріали…" />
      {query.data?.items.length === 0 && <p className="notice">Матеріалів не знайдено.</p>}
      {query.data && (
        <>
          {query.data.items.length > 0 && (
            <div
              className="ops-table-wrap"
              role="region"
              aria-label="Список матеріалів"
              tabIndex={0}
            >
              <table className="ops-table">
                <thead>
                  <tr>
                    <th scope="col">Матеріал</th>
                    <th scope="col">Залишок</th>
                    <th scope="col">Стан</th>
                    <th scope="col">Дії</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td
                        className={item.stockQty.startsWith('-') ? 'material-negative' : undefined}
                      >
                        {quantityLabel(item.stockQty)} {item.unit}
                        {item.stockQty.startsWith('-') && <small>Недостача</small>}
                      </td>
                      <td>{item.isActive ? 'Активний' : 'Деактивовано'}</td>
                      <td>
                        <div className="ops-actions">
                          <button
                            className="text-link"
                            onClick={() => {
                              setHistory(null);
                              setEditor({ kind: 'edit', item });
                            }}
                          >
                            Редагувати
                          </button>
                          <button
                            className="text-link"
                            onClick={() => {
                              setHistory(null);
                              setEditor({ kind: 'movement', item });
                            }}
                          >
                            Додати рух
                          </button>
                          <button
                            className="text-link"
                            onClick={() => {
                              setEditor(null);
                              setHistory(item);
                            }}
                          >
                            Історія
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination result={query.data} onPage={(page) => setFilters({ ...filters, page })} />
        </>
      )}
    </>
  );
}
