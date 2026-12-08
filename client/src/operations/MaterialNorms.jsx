import { useCallback, useState } from 'react';
import { materialsApi } from '../api.js';
import FormField from '../components/FormField.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { useOperation } from './useOperation.js';

const loadMaterials = (signal) => materialsApi.all(signal);

function NormsForm({ item, initial, materials, onSave, onClose }) {
  const [norms, setNorms] = useState(
    initial.map(({ materialId, quantityPerService }) => ({ materialId, quantityPerService })),
  );
  const [selected, setSelected] = useState('');
  const [quantity, setQuantity] = useState('');
  const operation = useOperation();
  const picked = new Set(norms.map(({ materialId }) => materialId));
  const options = materials.filter(({ id, isActive }) => isActive && !picked.has(id));
  const byId = new Map(materials.map((material) => [material.id, material]));
  return (
    <form
      className="ops-editor"
      onSubmit={(event) => {
        event.preventDefault();
        void operation.run(async () => {
          await materialsApi.saveNorms(item.id, norms);
          onSave();
        });
      }}
    >
      {norms.length === 0 && <p className="muted">Норми для цієї послуги поки не задано.</p>}
      {norms.map(({ materialId, quantityPerService }) => {
        const material = byId.get(materialId);
        return (
          <div className="ops-inline-form" key={materialId}>
            <FormField
              name={'norm-' + materialId}
              label={material ? material.name + ', ' + material.unit : 'Матеріал №' + materialId}
              type="number"
              step="0.001"
              min="0.001"
              max="999999999.999"
              value={quantityPerService}
              onChange={(event) =>
                setNorms((values) =>
                  values.map((row) =>
                    row.materialId === materialId
                      ? { ...row, quantityPerService: event.target.value }
                      : row,
                  ),
                )
              }
            />
            <button
              className="button button-outline"
              type="button"
              onClick={() =>
                setNorms((values) => values.filter((row) => row.materialId !== materialId))
              }
              aria-label={'Прибрати ' + (material?.name ?? materialId)}
            >
              Прибрати
            </button>
          </div>
        );
      })}
      {options.length > 0 && (
        <div className="ops-inline-form">
          <div className="field">
            <label htmlFor="norm-material">Матеріал</label>
            <select
              id="norm-material"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              <option value="">Оберіть матеріал</option>
              {options.map(({ id, name, unit }) => (
                <option key={id} value={id}>
                  {name}, {unit}
                </option>
              ))}
            </select>
          </div>
          <FormField
            name="new-quantity"
            label="Кількість на послугу"
            type="number"
            step="0.001"
            min="0.001"
            max="999999999.999"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            required={false}
          />
          <button
            className="button button-outline"
            type="button"
            disabled={!selected || Number(quantity) <= 0}
            onClick={() => {
              setNorms((values) => [
                ...values,
                { materialId: Number(selected), quantityPerService: quantity },
              ]);
              setSelected('');
              setQuantity('');
            }}
          >
            Додати норму
          </button>
        </div>
      )}
      {operation.error && (
        <p className="notice notice-error" role="alert">
          {operation.error.message}
        </p>
      )}
      <div className="button-row">
        <button className="button" type="submit" disabled={operation.busy}>
          Зберегти норми
        </button>
        <button
          className="button button-outline"
          type="button"
          onClick={onClose}
          disabled={operation.busy}
        >
          Назад
        </button>
      </div>
    </form>
  );
}

export default function MaterialNorms({ item, onSave, onClose }) {
  const norms = useApiQuery(
    useCallback((signal) => materialsApi.norms(item.id, signal), [item.id]),
  );
  const materials = useApiQuery(loadMaterials);
  return (
    <section className="ops-section">
      <h2>Норми витрат · {item.name}</h2>
      <RequestState query={norms} loading="Завантажуємо норми…" />
      <RequestState query={materials} loading="Завантажуємо матеріали…" />
      {norms.data && materials.data && (
        <NormsForm
          item={item}
          initial={norms.data}
          materials={materials.data}
          onSave={onSave}
          onClose={onClose}
        />
      )}
    </section>
  );
}
