import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { GuestOnly, RequireAuth, RequireRole } from '@/components/RouteGuards';
import { FullPageSpinner } from '@/components/ui/spinner';
const AcceptInvitationPage = lazy(() => import('@/pages/auth/AcceptInvitationPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage'));
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/auth/RegisterPage'));
const ResetPasswordPage = lazy(() => import('@/pages/auth/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('@/pages/auth/VerifyEmailPage'));
const HomePage = lazy(() => import('@/pages/app/HomePage'));
const SettingsPage = lazy(() => import('@/pages/app/SettingsPage'));
const AppointmentsPage = lazy(() => import('@/pages/medic/AppointmentsPage'));
const AvailabilityPage = lazy(() => import('@/pages/medic/AvailabilityPage'));
const PatientsPage = lazy(() => import('@/pages/medic/PatientsPage'));
const PatientDetailPage = lazy(() => import('@/pages/medic/PatientDetailPage'));
const PaymentsPage = lazy(() => import('@/pages/medic/PaymentsPage'));
const ChatPage = lazy(() => import('@/pages/app/ChatPage'));
const AdminPage = lazy(() => import('@/pages/admin/AdminPage'));
const StockPage = lazy(() => import('@/pages/medic/StockPage'));
const ReportsPage = lazy(() => import('@/pages/medic/ReportsPage'));
const BookAppointmentPage = lazy(() => import('@/pages/patient/BookAppointmentPage'));
const MyAppointmentsPage = lazy(() => import('@/pages/patient/MyAppointmentsPage'));
const MyRecordPage = lazy(() => import('@/pages/patient/MyRecordPage'));
const PricesPage = lazy(() => import('@/pages/patient/PricesPage'));
const PaymentResultPage = lazy(() => import('@/pages/patient/PaymentResultPage'));
const MockCheckoutPage = lazy(() => import('@/pages/patient/MockCheckoutPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

export default function App() {
  const { t } = useTranslation();
  return (
    <Suspense fallback={<FullPageSpinner label={t('common.loading')} />}>
      <Routes>
        {/* Only for visitors who are not signed in */}
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>

        {/* Reached from email links, whether or not someone is signed in */}
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/accept-invitation" element={<AcceptInvitationPage />} />

        {/* Signed-in area. Role modules add their routes here. */}
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route path="/settings" element={<SettingsPage />} />

            {/* Clinic staff. The API checks the same roles; this only hides screens that would fail. */}
            <Route element={<RequireRole roles={['DOCTOR', 'ASSISTANT', 'ADMIN']} />}>
              <Route path="/appointments" element={<AppointmentsPage />} />
              <Route path="/patients" element={<PatientsPage />} />
              <Route path="/patients/:id" element={<PatientDetailPage />} />
            </Route>
            <Route element={<RequireRole roles={['DOCTOR']} />}>
              <Route path="/availability" element={<AvailabilityPage />} />
            </Route>

            {/* Patients */}
            <Route element={<RequireRole roles={['PATIENT']} />}>
              <Route path="/book" element={<BookAppointmentPage />} />
              <Route path="/my/appointments" element={<MyAppointmentsPage />} />
              <Route path="/my/record" element={<MyRecordPage />} />
              <Route path="/payments/mock-checkout" element={<MockCheckoutPage />} />
              <Route path="/payments/result" element={<PaymentResultPage />} />
              <Route path="/prices" element={<PricesPage />} />
            </Route>

            {/* The payments list is shared: staff see the ledger, a patient sees their own payments. */}
            <Route element={<RequireRole roles={['DOCTOR', 'ADMIN', 'PATIENT']} />}>
              <Route path="/payments" element={<PaymentsPage />} />
            </Route>
            <Route element={<RequireRole roles={['PATIENT', 'DOCTOR', 'ASSISTANT']} />}>
              <Route path="/chat" element={<ChatPage />} />
            </Route>
            <Route element={<RequireRole roles={['ADMIN']} />}>
              <Route path="/admin" element={<AdminPage />} />
            </Route>
            <Route element={<RequireRole roles={['DOCTOR', 'ADMIN']} />}>
              <Route path="/stock" element={<StockPage />} />
              <Route path="/reports" element={<ReportsPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
