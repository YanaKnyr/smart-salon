import { useState } from 'react';
import { adminCatalogApi } from '../api.js';
import { formatMoney } from '../booking/format.js';
import FormField from '../components/FormField.jsx';
import PageHeading from '../components/PageHeading.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { useFormRequest } from '../components/useFormRequest.js';
import MaterialNorms from './MaterialNorms.jsx';

const loadCategories = (signal) => adminCatalogApi.categories(signal);
const loadServices = (signal) => adminCatalogApi.services(signal);

function CatalogEditor({ editor, categories, onClose, onSave }) {
  const { item, kind } = editor;
  const service = kind === 'service';
  const form = useFormRequest();
  return (
    <section className="ops-section" aria-labelledby="catalog-editor">
      <h2 id="catalog-editor">
        {item ? 'Редагування' : 'Створення'} {service ? 'послуги' : 'категорії'}
      </h2>
      <form
        className="ops-editor"
        noValidate
        aria-busy={form.busy}
        onSubmit={(event) =>
          form.submit(event, async (fields) => {
            const body = { name: fields.name, isActive: fields.isActive === 'on' };
            if (service)
              await adminCatalogApi.saveService(item?.id, {
                ...body,
                description: fields.description.trim() || null,
                categoryId: Number(fields.categoryId),
                durationMin: Number(fields.durationMin),
                price: Number(fields.price),
              });
            else await adminCatalogApi.saveCategory(item?.id, body);
            onSave();
          })
        }
      >
        <FormField
          name="name"
          label="Назва"
          defaultValue={item?.name}
          maxLength={service ? 150 : 100}
          error={form.fields.name}
        />
        {service && (
          <>
            <div className="field">
              <label htmlFor="catalog-category">Категорія</label>
              <select
                name="categoryId"
                id="catalog-category"
                defaultValue={item?.categoryId ?? item?.category?.id ?? ''}
                required
                aria-invalid={Boolean(form.fields.categoryId)}
                aria-describedby={form.fields.categoryId ? 'category-error' : undefined}
              >
                <option value="">Оберіть категорію</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                    {category.isActive ? '' : ' (неактивна)'}
                  </option>
                ))}
              </select>
              {form.fields.categoryId && (
                <small className="error" id="category-error">
                  {form.fields.categoryId}
                </small>
              )}
            </div>
            <div className="field">
              <label htmlFor="catalog-description">Опис</label>
              <textarea
                id="catalog-description"
                name="description"
                defaultValue={item?.description}
                maxLength={2000}
                rows={3}
              />
            </div>
            <FormField
              name="durationMin"
              label="Тривалість, хв"
              type="number"
              min="15"
              max="600"
              step="15"
              defaultValue={item?.durationMin}
              error={form.fields.durationMin}
            />
            <FormField
              name="price"
              label="Ціна, грн"
              type="number"
              min="0"
              max="1000000"
              step="0.01"
              defaultValue={item?.price}
              error={form.fields.price}
            />
          </>
        )}
        <label className="ops-check">
          <input type="checkbox" name="isActive" defaultChecked={item?.isActive ?? true} /> Активна
        </label>
        {form.error && (
          <p className="notice notice-error" role="alert">
            {form.error.message}
          </p>
        )}
        <div className="button-row">
          <button className="button" type="submit" disabled={form.busy}>
            {form.busy ? 'Зберігаємо…' : 'Зберегти'}
          </button>
          <button
            className="button button-outline"
            type="button"
            disabled={form.busy}
            onClick={onClose}
          >
            Назад
          </button>
        </div>
      </form>
    </section>
  );
}

export default function CatalogAdminPage() {
  const categories = useApiQuery(loadCategories);
  const services = useApiQuery(loadServices);
  const [editor, setEditor] = useState(null);
  const [notice, setNotice] = useState('');
  return (
    <>
      <PageHeading label="КАБІНЕТ АДМІНІСТРАТОРА" title="Послуги" />
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {editor?.kind === 'norms' && (
        <MaterialNorms
          key={editor.item.id}
          item={editor.item}
          onClose={() => setEditor(null)}
          onSave={() => {
            setEditor(null);
            setNotice('Норми витрат збережено.');
          }}
        />
      )}
      {editor && editor.kind !== 'norms' && (
        <CatalogEditor
          editor={editor}
          key={editor.kind + (editor.item?.id ?? '')}
          categories={categories.data ?? []}
          onClose={() => setEditor(null)}
          onSave={() => {
            setEditor(null);
            setNotice('Зміни збережено.');
            categories.retry();
            services.retry();
          }}
        />
      )}
      <section className="ops-section">
        <div className="ops-heading-row">
          <h2>Категорії</h2>
          <button className="button button-outline" onClick={() => setEditor({ kind: 'category' })}>
            Додати категорію
          </button>
        </div>
        <RequestState query={categories} loading="Завантажуємо категорії…" />
        {categories.data?.length === 0 && <p className="muted">Категорій поки немає.</p>}
        {categories.data?.length > 0 && (
          <ul className="ops-line-list">
            {categories.data.map((item) => (
              <li key={item.id}>
                <span>
                  {item.name}
                  {item.isActive ? '' : ' · Неактивна'}
                </span>
                <button className="text-link" onClick={() => setEditor({ kind: 'category', item })}>
                  Редагувати
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="ops-section">
        <div className="ops-heading-row">
          <h2>Перелік послуг</h2>
          <button
            className="button"
            disabled={!categories.data?.length}
            onClick={() => setEditor({ kind: 'service' })}
          >
            Додати послугу
          </button>
        </div>
        <RequestState query={services} loading="Завантажуємо послуги…" />
        {services.data?.length === 0 && <p className="muted">Послуг поки немає.</p>}
        {services.data?.length > 0 && (
          <div className="ops-table-wrap" role="region" aria-label="Перелік послуг" tabIndex={0}>
            <table className="ops-table">
              <caption className="ops-sr-only">Перелік послуг</caption>
              <thead>
                <tr>
                  <th scope="col">Послуга</th>
                  <th scope="col">Категорія</th>
                  <th scope="col">Тривалість</th>
                  <th scope="col">Ціна</th>
                  <th scope="col">Статус</th>
                  <th scope="col">Дія</th>
                </tr>
              </thead>
              <tbody>
                {services.data.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.category.name}</td>
                    <td>{item.durationMin} хв</td>
                    <td>{formatMoney(item.price)}</td>
                    <td>
                      {item.isActive
                        ? item.category.isActive
                          ? 'Активна'
                          : 'Категорія неактивна'
                        : 'Неактивна'}
                    </td>
                    <td>
                      <button
                        className="text-link"
                        disabled={!categories.data}
                        onClick={() => setEditor({ kind: 'service', item })}
                      >
                        Редагувати
                      </button>
                      <button
                        className="text-link"
                        onClick={() => setEditor({ kind: 'norms', item })}
                      >
                        Норми витрат
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
