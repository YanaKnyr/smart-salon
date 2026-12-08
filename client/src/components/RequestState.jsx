export default function RequestState({ query, loading = 'Завантажуємо…' }) {
  if (query.loading)
    return (
      <p className="notice" role="status">
        {loading}
      </p>
    );
  if (!query.error) return null;
  return (
    <div className="notice notice-error">
      <p role="alert">{query.error.message}</p>
      <button className="button button-outline" type="button" onClick={query.retry}>
        Спробувати ще раз
      </button>
    </div>
  );
}
