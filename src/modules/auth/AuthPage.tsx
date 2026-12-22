import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Activity, AlertTriangle, Lock, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/modules/auth/AuthContext';

const loginSchema = z.object({
  email: z.string().email('Informe um e-mail valido.'),
  password: z.string().min(6, 'A senha deve ter no minimo 6 caracteres.'),
});

const registerSchema = loginSchema.extend({
  fullName: z.string().min(3, 'Informe seu nome completo.'),
  crefito: z.string().min(4, 'Informe seu registro CREFITO.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type RegisterFormValues = z.infer<typeof registerSchema>;

export function AuthPage() {
  const { user, signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', crefito: '', email: '', password: '' },
  });

  if (user) {
    return <Navigate to="/" replace />;
  }

  const onLoginSubmit = async (values: LoginFormValues) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await signIn(values.email, values.password);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nao foi possivel entrar.');
    }
  };

  const onRegisterSubmit = async (values: RegisterFormValues) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const result = await signUp(values);
      if (result.needsEmailConfirmation) {
        setSuccessMsg('Conta criada. Verifique seu e-mail para confirmar o cadastro antes de entrar.');
        setMode('login');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nao foi possivel criar a conta.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-emerald-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
            <Activity className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">FisioGest</h1>
          <p className="mt-1 text-sm text-slate-600">
            Gestao clinica, prontuario eletronico e controle financeiro para fisioterapeutas.
          </p>
        </div>

        {!isSupabaseConfigured ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">Configuracao do Supabase pendente</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Defina <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_URL</code> e{' '}
                  <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_ANON_KEY</code> no arquivo{' '}
                  <code className="rounded bg-amber-100 px-1">.env</code> e aplique as migrations SQL em{' '}
                  <code className="rounded bg-amber-100 px-1">supabase/migrations</code>.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>{mode === 'login' ? 'Acessar Conta' : 'Cadastro Profissional'}</CardTitle>
                <CardDescription>
                  {mode === 'login'
                    ? 'Entre com suas credenciais para acessar seus prontuarios.'
                    : 'Crie sua conta isolada por perfil profissional e CREFITO.'}
                </CardDescription>
              </div>
              <Lock className="h-5 w-5 text-sky-600" />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {errorMsg ? (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {errorMsg}
              </div>
            ) : null}
            {successMsg ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                {successMsg}
              </div>
            ) : null}

            {mode === 'login' ? (
              <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-email">E-mail</Label>
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="fisio@exemplo.com"
                    {...loginForm.register('email')}
                  />
                  {loginForm.formState.errors.email ? (
                    <p className="text-xs text-red-600">{loginForm.formState.errors.email.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Senha</Label>
                  <Input id="login-password" type="password" placeholder="******" {...loginForm.register('password')} />
                  {loginForm.formState.errors.password ? (
                    <p className="text-xs text-red-600">{loginForm.formState.errors.password.message}</p>
                  ) : null}
                </div>

                <Button type="submit" className="w-full" disabled={loginForm.formState.isSubmitting}>
                  {loginForm.formState.isSubmitting ? 'Entrando...' : 'Entrar no FisioGest'}
                </Button>
              </form>
            ) : (
              <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-name">Nome Completo</Label>
                  <Input id="reg-name" placeholder="Dra. Maria Silva" {...registerForm.register('fullName')} />
                  {registerForm.formState.errors.fullName ? (
                    <p className="text-xs text-red-600">{registerForm.formState.errors.fullName.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reg-crefito">CREFITO</Label>
                  <Input id="reg-crefito" placeholder="CREFITO-3/123456-F" {...registerForm.register('crefito')} />
                  {registerForm.formState.errors.crefito ? (
                    <p className="text-xs text-red-600">{registerForm.formState.errors.crefito.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reg-email">E-mail</Label>
                  <Input
                    id="reg-email"
                    type="email"
                    placeholder="fisio@exemplo.com"
                    {...registerForm.register('email')}
                  />
                  {registerForm.formState.errors.email ? (
                    <p className="text-xs text-red-600">{registerForm.formState.errors.email.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reg-password">Senha</Label>
                  <Input id="reg-password" type="password" placeholder="Minimo 6 caracteres" {...registerForm.register('password')} />
                  {registerForm.formState.errors.password ? (
                    <p className="text-xs text-red-600">{registerForm.formState.errors.password.message}</p>
                  ) : null}
                </div>

                <Button type="submit" variant="secondary" className="w-full" disabled={registerForm.formState.isSubmitting}>
                  {registerForm.formState.isSubmitting ? 'Criando conta...' : 'Criar Conta Profissional'}
                </Button>
              </form>
            )}

            <div className="border-t border-slate-100 pt-3 text-center text-sm">
              {mode === 'login' ? (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('register');
                  }}
                  className="font-medium text-sky-600 hover:text-sky-700 cursor-pointer"
                >
                  Primeiro acesso? Criar cadastro profissional
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('login');
                  }}
                  className="font-medium text-sky-600 hover:text-sky-700 cursor-pointer"
                >
                  Ja possui conta? Fazer login
                </button>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>Dados sensiveis isolados por RLS (Row Level Security) em conformidade LGPD.</span>
        </div>

        <p className="text-center text-xs text-slate-500">
          Desenvolvido por{' '}
          <a
            href="https://allananjos.dev.br"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-sky-600 hover:underline"
          >
            Allan Anjos
          </a>{' '}
          — allananjos.dev.br
        </p>
      </div>
    </div>
  );
}
