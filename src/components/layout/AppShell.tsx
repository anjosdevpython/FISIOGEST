import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Building2,
  Calendar,
  ClipboardCheck,
  DollarSign,
  FileBarChart2,
  FileText,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/modules/auth/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/pacientes', label: 'Pacientes', icon: Users },
  { to: '/prontuarios', label: 'Prontuarios', icon: FileText },
  { to: '/agenda', label: 'Agenda', icon: Calendar },
  { to: '/atendimentos', label: 'Atendimentos', icon: ClipboardCheck },
  { to: '/acompanhamento', label: 'Acompanhamento Clinico', icon: LineChart },
  { to: '/instituicoes', label: 'Instituicoes', icon: Building2 },
  { to: '/financeiro', label: 'Financeiro', icon: DollarSign },
  { to: '/relatorios', label: 'Relatorios', icon: FileBarChart2 },
  { to: '/configuracoes', label: 'Configuracoes', icon: Settings },
];

export function AppShell() {
  const { profile, user, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const professionalName = profile?.full_name || user?.email || 'Fisioterapeuta';
  const crefito = profile?.crefito ? `CREFITO: ${profile.crefito}` : 'CREFITO pendente';

  const renderLinks = (onClick?: () => void) => (
    <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Navegacao principal">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onClick}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-sky-50 text-sky-700 border border-sky-100'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-600 text-white">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-slate-900">FisioGest</p>
            <p className="text-[11px] font-medium text-emerald-700">Saude e Gestao</p>
          </div>
        </div>

        {renderLinks()}

        <div className="border-t border-slate-100 p-4 space-y-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="truncate text-sm font-semibold text-slate-900">{professionalName}</p>
            <p className="truncate text-xs text-slate-500">{crefito}</p>
          </div>
          <Button variant="outline" size="sm" className="w-full justify-start" onClick={handleSignOut}>
            <LogOut className="h-4 w-4 text-slate-500" />
            Sair da sessao
          </Button>
          <p className="pt-1 text-center text-[11px] text-slate-400">
            Desenvolvido por{' '}
            <a
              href="https://allananjos.dev.br"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-sky-600 hover:underline"
            >
              Allan Anjos
            </a>
          </p>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white">
            <Activity className="h-4 w-4" />
          </div>
          <span className="font-bold text-slate-900">FisioGest</span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigate('/atendimentos')}
            className="text-xs px-2.5"
          >
            Registrar Sessao
          </Button>
          <button
            type="button"
            aria-label="Abrir menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative flex w-72 max-w-full flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-slate-100 px-4">
              <span className="font-bold text-slate-900">Menu FisioGest</span>
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderLinks(() => setMobileMenuOpen(false))}
            <div className="border-t border-slate-100 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Shield className="h-3.5 w-3.5 text-emerald-600" />
                <span className="truncate">{professionalName}</span>
              </div>
              <Button variant="outline" size="sm" className="w-full" onClick={handleSignOut}>
                <LogOut className="h-4 w-4" />
                Sair
              </Button>
              <p className="pt-1 text-center text-[11px] text-slate-400">
                Desenvolvido por{' '}
                <a
                  href="https://allananjos.dev.br"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-sky-600 hover:underline"
                >
                  Allan Anjos
                </a>
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Conteudo Principal */}
      <main className="flex-1 lg:pl-64 flex flex-col">
        <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 pb-24 lg:pb-8">
          <Outlet />
        </div>
        <footer className="hidden lg:block border-t border-slate-200/70 bg-white/60 px-8 py-3 text-center text-xs text-slate-500">
          FisioGest — Desenvolvido por{' '}
          <a
            href="https://allananjos.dev.br"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-sky-600 hover:underline"
          >
            Allan Anjos
          </a>{' '}
          (allananjos.dev.br)
        </footer>
      </main>

      {/* Barra rapida mobile para Home Care */}
      <nav
        aria-label="Atalhos rapidos mobile"
        className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white py-2 lg:hidden"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-0.5 text-[11px]', isActive ? 'text-sky-600 font-semibold' : 'text-slate-500')
          }
        >
          <LayoutDashboard className="h-4 w-4" />
          Inicio
        </NavLink>
        <NavLink
          to="/agenda"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-0.5 text-[11px]', isActive ? 'text-sky-600 font-semibold' : 'text-slate-500')
          }
        >
          <Calendar className="h-4 w-4" />
          Agenda
        </NavLink>
        <NavLink
          to="/atendimentos"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-0.5 text-[11px]', isActive ? 'text-emerald-600 font-semibold' : 'text-slate-500')
          }
        >
          <ClipboardCheck className="h-4 w-4" />
          Evoluir
        </NavLink>
        <NavLink
          to="/pacientes"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-0.5 text-[11px]', isActive ? 'text-sky-600 font-semibold' : 'text-slate-500')
          }
        >
          <Users className="h-4 w-4" />
          Pacientes
        </NavLink>
      </nav>
    </div>
  );
}
