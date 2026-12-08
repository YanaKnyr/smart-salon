import { Link } from 'react-router-dom';
import { fullName } from '../booking/format.js';

export function MasterCover({ master, source = master.thumbnailPath }) {
  return (
    <div className="master-cover">
      {source ? (
        <img
          src={source}
          alt={`Фото профілю — ${fullName(master)}`}
          loading="lazy"
          width="480"
          height="540"
        />
      ) : (
        <span aria-hidden="true">
          {master.firstName[0]}
          {master.lastName[0]}
        </span>
      )}
    </div>
  );
}

export function masterSpecialties(master) {
  return [...new Set(master.services.map(({ category, name }) => category?.name || name))].join(
    ' · ',
  );
}

export default function MasterTile({ master, heading: Heading = 'h3' }) {
  const specialties = masterSpecialties(master);
  return (
    <li className="master-tile">
      <MasterCover master={master} />
      <Heading>
        <Link to={'/masters/' + master.id}>{fullName(master)}</Link>
      </Heading>
      {specialties && <p>{specialties}</p>}
    </li>
  );
}
