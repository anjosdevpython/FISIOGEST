# Estrategia de Deploy Gratuito e Limites de Planos

## 1. Comparativo de Hospedagem Frontend

### Opcao Recomendada para Uso Profissional/Comercial: Cloudflare Pages
- **Custo:** R\$ 0,00 (Plano Free).
- **Licenciamento comercial:** Permitido para aplicacoes comerciais e SaaS.
- **Limites:** Largura de banda ilimitada, 500 builds/mes, 1 build concorrente, SSL automatico.
- **Configuracao no Cloudflare Pages:**
  - Conectar repositorio GitHub.
  - Build command: `npm run build`
  - Build output directory: `dist`
  - Environment variables: `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
  - Redirecionamento SPA (`_redirects` ou regra de fallback para `index.html`).

### Alternativa: Vercel Hobby
- **Atencao:** O plano **Vercel Hobby** gratuito e destinado apenas a uso pessoal/nao-comercial conforme os termos da Vercel. Caso utilize o FisioGest em operacao comercial de clinica/consultorio sem contratar o plano Pro, utilize **Cloudflare Pages** em vez da Vercel Hobby.

## 2. Backend Gratuito: Supabase Free
- **Banco PostgreSQL:** ate 500 MB.
- **Storage:** ate 1 GB (por isso uploads sao limitados a 5 MB/arquivo para documentos clinicos e 2 MB para logo/assinatura).
- **Autenticacao:** ate 50.000 usuarios ativos mensais (MAU).
- **Egress (trafego de saida):** 5 GB/mes.
- **Pausa por inatividade:** Projetos no plano Free pausam apos 7 dias sem requisicoes. Em uso diario de consultorio nao ocorre; em ambientes de homologacao, basta reativar pelo painel Supabase.
