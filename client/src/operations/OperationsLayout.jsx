import { Outlet } from 'react-router-dom';
import WorkspaceLayout from '../components/WorkspaceLayout.jsx';
import './operations.css';

const masterNavigation = [
  { to: '/master', label: 'Мій розклад' },
  { to: '/master/profile', label: 'Мій профіль' },
];
const adminNavigation = [
  { to: '/admin', label: 'Огляд' },
  { to: '/admin/appointments', label: 'Записи', end: false },
  { to: '/admin/reports', label: 'Звіти', end: false },
  { to: '/admin/clients', label: 'Клієнти', end: false },
  { to: '/admin/masters', label: 'Майстри', end: false },
  { to: '/admin/shifts', label: 'Робочі зміни' },
  { to: '/admin/services', label: 'Послуги' },
  { to: '/admin/materials', label: 'Матеріали' },
];

export default function OperationsLayout({ admin = false }) {
  return (
    <WorkspaceLayout
      label={admin ? 'Кабінет адміністратора' : 'Кабінет майстра'}
      navigation={admin ? adminNavigation : masterNavigation}
    >
      <div className="operations">
        <Outlet />
      </div>
    </WorkspaceLayout>
  );
}
