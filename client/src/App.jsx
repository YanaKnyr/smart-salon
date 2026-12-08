import { Route, Routes } from 'react-router-dom';
import { GuestOnly, RequireAuth } from './auth/RequireAuth.jsx';
import HomePage from './pages/HomePage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import ChangePasswordPage from './pages/ChangePasswordPage.jsx';
import ForbiddenPage from './pages/ForbiddenPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ServicesPage from './pages/ServicesPage.jsx';
import { PublicMasterPage, PublicMastersPage } from './pages/PublicMastersPage.jsx';
import SiteShell from './components/SiteShell.jsx';
import ClientLayout, { ClientHomePage, ProfilePage } from './pages/ClientLayout.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';
import BookingPage from './booking/BookingPage.jsx';
import AppointmentsPage from './booking/AppointmentsPage.jsx';
import OperationsLayout from './operations/OperationsLayout.jsx';
import SchedulePage from './operations/SchedulePage.jsx';
import VisitPage from './operations/VisitPage.jsx';
import JournalPage from './operations/JournalPage.jsx';
import ClientsPage, {
  ClientPage,
  NewClientPage,
  ExpressBookingPage,
} from './operations/ClientsPage.jsx';
import MastersPage from './operations/MastersPage.jsx';
import CatalogAdminPage from './operations/CatalogAdminPage.jsx';
import ShiftsPage from './operations/ShiftsPage.jsx';
import MaterialsPage from './operations/MaterialsPage.jsx';
import MasterProfilePage from './operations/MasterProfilePage.jsx';
import DashboardPage from './reports/DashboardPage.jsx';
import ReportsPage from './reports/ReportsPage.jsx';
import './components/portfolio.css';

export default function App() {
  return (
    <Routes>
      <Route element={<SiteShell />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/masters" element={<PublicMastersPage />} />
        <Route path="/masters/:id" element={<PublicMasterPage />} />
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<RequireAuth allowPasswordChange />}>
          <Route path="/change-password" element={<ChangePasswordPage />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route path="/forbidden" element={<ForbiddenPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route element={<RequireAuth role="master" />}>
        <Route path="/master" element={<OperationsLayout />}>
          <Route index element={<SchedulePage />} />
          <Route path="profile" element={<MasterProfilePage />} />
          <Route path="appointments/:id" element={<VisitPage />} />
        </Route>
      </Route>
      <Route element={<RequireAuth role="admin" />}>
        <Route path="/admin" element={<OperationsLayout admin />}>
          <Route index element={<DashboardPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="reports/:type" element={<ReportsPage />} />
          <Route path="appointments" element={<JournalPage />} />
          <Route path="appointments/new" element={<ExpressBookingPage />} />
          <Route path="appointments/:id" element={<VisitPage admin />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="clients/new" element={<NewClientPage />} />
          <Route path="clients/:id" element={<ClientPage />} />
          <Route path="clients/:id/edit" element={<ClientPage edit />} />
          <Route path="masters" element={<MastersPage />} />
          <Route path="masters/:id/schedule" element={<SchedulePage admin />} />
          <Route path="shifts" element={<ShiftsPage />} />
          <Route path="services" element={<CatalogAdminPage />} />
          <Route path="materials" element={<MaterialsPage />} />
        </Route>
      </Route>
      <Route element={<RequireAuth role="client" />}>
        <Route path="/client" element={<ClientLayout />}>
          <Route index element={<ClientHomePage />} />
          <Route path="book" element={<BookingPage />} />
          <Route path="appointments" element={<AppointmentsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
      </Route>
    </Routes>
  );
}
