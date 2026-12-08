export default function PortfolioGallery({ photos }) {
  if (!photos?.length) return <p className="muted">Фотографій поки немає.</p>;
  return (
    <ul className="portfolio-grid">
      {photos.map((photo, index) => (
        <li key={photo.id}>
          <a
            href={photo.filePath}
            target="_blank"
            rel="noreferrer"
            aria-label={'Відкрити роботу ' + (index + 1) + ' у новій вкладці'}
          >
            <img src={photo.thumbnailPath} alt={'Робота ' + (index + 1)} loading="lazy" />
          </a>
        </li>
      ))}
    </ul>
  );
}
