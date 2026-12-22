import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppShell } from '@/components/layout/AppShell';
import { LoadingState } from '@/components/shared/FeedbackStates';
import { ToastProvider } from '@/components/ui/toast';
import { AuthPage } from '@/modules/auth/AuthPage';
import { AuthProvider } from '@/modules/auth/AuthContext';
import { ProtectedRoute } from '@/modules/auth/ProtectedRoute';

const DashboardPage = lazy(() => import('@/modules/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const PatientsPage = lazy(() => import('@/modules/patients/PatientsPage').then((m) => ({ default: m.PatientsPage })));
const PatientProfilePage = lazy(() =>
  import('@/modules/patients/PatientProfilePage').then((m) => ({ default: m.PatientProfilePage }))
);
const ProntuariosPage = lazy(() =>
  import('@/modules/clinical-records/ProntuariosPage').then((m) => ({ default: m.ProntuariosPage }))
);
const ClinicalTrackingPage = lazy(() =>
  import('@/modules/clinical-records/ClinicalTrackingPage').then((m) => ({ default: m.ClinicalTrackingPage }))
);
const AgendaPage = lazy(() => import('@/modules/appointments/AgendaPage').then((m) => ({ default: m.AgendaPage })));
const AtendimentosPage = lazy(() =>
  import('@/modules/appointments/AtendimentosPage').then((m) => ({ default: m.AtendimentosPage }))
);
const InstitutionsPage = lazy(() =>
  import('@/modules/institutions/InstitutionsPage').then((m) => ({ default: m.InstitutionsPage }))
);
const FinancialPage = lazy(() =>
  import('@/modules/financial/FinancialPage').then((m) => ({ default: m.FinancialPage }))
);
const ReportsPage = lazy(() => import('@/modules/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import('@/modules/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PageLoader() {
  return (
    <div className="py-12">
      <LoadingState label="Carregando modulo..." />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/login" element={<AuthPage />} />
                <Route element={<ProtectedRoute />}>
                  <Route element={<AppShell />}>
                    <Route index element={<DashboardPage />} />
                    <Route path="/pacientes" element={<PatientsPage />} />
                    <Route path="/pacientes/:id" element={<PatientProfilePage />} />
                    <Route path="/prontuarios" element={<ProntuariosPage />} />
                    <Route path="/agenda" element={<AgendaPage />} />
                    <Route path="/atendimentos" element={<AtendimentosPage />} />
                    <Route path="/acompanhamento" element={<ClinicalTrackingPage />} />
                    <Route path="/instituicoes" element={<InstitutionsPage />} />
                    <Route path="/financeiro" element={<FinancialPage />} />
                    <Route path="/relatorios" element={<ReportsPage />} />
                    <Route path="/configuracoes" element={<SettingsPage />} />
                  </Route>
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
