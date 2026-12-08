import { useCallback, useId } from 'react';
import { portfolioApi } from '../api.js';
import RequestState from '../components/RequestState.jsx';
import PortfolioGallery from '../components/PortfolioGallery.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { useModalDialog } from '../components/useModalDialog.js';
import { fullName } from './format.js';

export default function MasterPreview({ master, onClose }) {
  const dialog = useModalDialog();
  const heading = useId();
  const query = useApiQuery(
    useCallback((signal) => portfolioApi.master(master.id, signal), [master.id]),
  );
  return (
    <dialog
      ref={dialog}
      className="visit-dialog visit-dialog-wide"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={heading}>{fullName(master)}</h2>
      <RequestState query={query} loading="Завантажуємо профіль…" />
      {query.data && (
        <>
          {query.data.bio && <p className="master-bio">{query.data.bio}</p>}
          <h3>Портфоліо</h3>
          <PortfolioGallery photos={query.data.photos} />
        </>
      )}
      <button className="button button-outline" type="button" onClick={onClose} autoFocus>
        Закрити профіль
      </button>
    </dialog>
  );
}
