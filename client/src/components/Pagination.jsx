export default function Pagination({ result, onPage }) {
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  if (pages < 2 && result.page === 1) return null;
  return (
    <nav className="pagination" aria-label="Сторінки результатів">
      <button
        className="button button-outline"
        type="button"
        disabled={result.page <= 1}
        onClick={() => onPage(result.page - 1)}
      >
        Попередня
      </button>
      <span>
        Сторінка {result.page} з {pages}
      </span>
      <button
        className="button button-outline"
        type="button"
        disabled={result.page >= pages}
        onClick={() => onPage(result.page + 1)}
      >
        Наступна
      </button>
    </nav>
  );
}
