export default function PageHeading({ title, label, description, action }) {
  return (
    <header className="page-title editorial-heading">
      <div>
        {label && <p className="studio-label">{label}</p>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}
