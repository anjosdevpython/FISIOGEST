# Instalacao e Configuracao — FisioGest

## 1. Pre-requisitos
- Node.js 20+ (testado em v26.14.0) e npm 10+
- Conta gratuita no [Supabase](https://supabase.com)

## 2. Configuracao do Banco de Dados (Supabase)
1. Crie um novo projeto no Supabase (regiao recomendada: South America - Sao Paulo `sa-east-1`).
2. No painel do Supabase, acesse **SQL Editor** (ou use a Supabase CLI) e execute as migrations em ordem estrita:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_and_security.sql`
   - `supabase/migrations/0003_functions_and_triggers.sql`
   - `supabase/migrations/0004_packages_and_enhancements.sql`
3. Verifique em **Storage** que os buckets `clinical-documents` e `professional-assets` foram criados como **Private** (`public = false`).
4. Em **Authentication -> Providers -> Email**, mantenha o login por e-mail/senha ativo e configure o URL de redirecionamento do site em **Authentication -> URL Configuration**.

## 3. Configuracao Local do Frontend
1. Copie `.env.example` para `.env`:
   ```bash
   cp .env.example .env
   ```
2. Preencha com as chaves publicas do seu projeto Supabase (**Project Settings -> API**):
   ```env
   VITE_SUPABASE_URL=https://<seu-projeto>.supabase.co
   VITE_SUPABASE_ANON_KEY=<sua-chave-anon-publica>
   ```
   **Regra critica:** Nunca insira `service_role` key em variaveis `VITE_*` ou no frontend.
3. Instale as dependencias e execute:
   ```bash
   npm install
   npm run dev
   ```

## 4. Validacao Local (Qualidade)
```bash
npm run typecheck
npm run lint
npm run test:run
npm run build
```
