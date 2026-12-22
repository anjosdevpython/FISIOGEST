# Seguranca da Informacao, LGPD e Auditoria

## 1. Classificacao dos Dados
Todos os dados de saude cadastrados (diagnosticos, anamneses, avaliacoes, evolucoes clinicas, anexos de exames) sao **Dados Pessoais Sensiveis** nos termos do Art. 5, II e Art. 11 da Lei Geral de Protecao de Dados (Lei n. 13.709/2018 — LGPD).

## 2. Responsabilidades: Controlador vs. Operador
- **Controlador de Dados:** O fisioterapeuta usuario da conta (responsavel pela coleta, finalidade clinica, base legal, guarda do prontuario e atendimento aos direitos do titular/paciente).
- **Operador / Infraestrutura:** Os provedores de banco e hospedagem (Supabase / Cloudflare) atuam apenas como suboperadores tecnicos de infraestrutura, regidos pelos respectivos Termos de Processamento de Dados (DPA).

## 3. Controles Tecnicos Implementados
1. **Isolamento Multi-Tenant (RLS):** Todas as 19 tabelas possuem `ENABLE ROW LEVEL SECURITY` e politicas estritas vinculadas a `auth.uid() = professional_id`. Um profissional nao consegue ler, editar ou excluir registros de outro profissional mesmo via requisicoes diretas a API.
2. **Storage Privado e URLs Temporarias:** Os buckets `clinical-documents` e `professional-assets` sao privados. O acesso a anexos usa `createSignedUrl` com expiracao de 60 segundos e gera registro automatico em `audit_logs` (`VIEW_DOCUMENT`).
3. **Imutabilidade de Evolucoes Clinicas:** Triggers `BEFORE UPDATE OR DELETE` impedem alteracao ou exclusao silenciosa de `clinical_evolutions` e `clinical_evolution_amendments`. Retificacoes exigem novo aditamento formal com justificativa minima de 10 caracteres, data/hora e registro profissional.
4. **Trilha de Auditoria (`audit_logs`):** Triggers registram automaticamente `INSERT`, `UPDATE` e `DELETE` em tabelas sensiveis, alem de acoes explicitas de `EXPORT` e `VIEW_DOCUMENT`.
5. **PWA Seguro Offline:** O Service Worker em `vite.config.ts` faz cache apenas de assets estaticos (`js`, `css`, `html`, `svg`) e aplica estrategia `NetworkOnly` para URLs do Supabase, evitando exposicao de prontuarios sensiveis em cache local nao criptografado.
6. **Direitos do Titular e Retencao:**
   - **Portabilidade / Exportacao:** RPC `export_patient_lgpd_data` exporta integralmente os dados do paciente em JSON estruturado (com registro na auditoria).
   - **Exclusao e Retencao Legal:** Pacientes possuem campo `deleted_at` (arquivamento logico) e o profissional configura o prazo de retencao (padrao 20 anos, conforme resolucoes do COFFITO/Conselhos de Saude) sem violar a obrigacao legal de guarda de prontuario.
   - **Consentimentos:** Tabela `consent_records` registra base legal (tutela da saude, consentimento explicito, contrato ou obrigacao legal) e revogacoes.
