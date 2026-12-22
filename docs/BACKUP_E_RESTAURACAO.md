# Estrategia de Backup Independente e Teste de Restauracao

Para nao depender exclusivamente dos snapshots internos do plano gratuito do Supabase, o FisioGest implementa backup logico independente via `pg_dump`.

## 1. Backup Automatizado Diario (.github/workflows/backup-supabase.yml)
1. No repositorio GitHub, cadastre os **Repository Secrets**:
   - `SUPABASE_DB_URL`: Connection string PostgreSQL (Direct Connection ou Session Pooler, disponivel em *Supabase -> Project Settings -> Database*).
   - `BACKUP_ENCRYPTION_PASSPHRASE`: Senha forte para criptografia AES-256-CBC do arquivo `.sql.gz.enc`.
2. O workflow executa diariamente as 03:00 UTC (ou manualmente via `workflow_dispatch`), gera o dump do schema `public`, compacta com `gzip`, criptografa com `openssl` e armazena o artefato por 30 dias.

## 2. Backup Manual via Linha de Comando
```bash
pg_dump "$SUPABASE_DB_URL" --no-owner --no-acl --schema=public -f backup_fisiogest.sql
```

## 3. Procedimento de Teste Efetivo de Restauracao
Recomenda-se validar a restauracao mensalmente em um banco PostgreSQL de homologacao (local via Docker ou segundo projeto Supabase de staging):

1. Caso o arquivo esteja criptografado pelo GitHub Actions, descriptografe:
   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -in fisiogest_public_YYYYMMDD.sql.gz.enc -out backup.sql.gz
   gunzip backup.sql.gz
   ```
2. Em um banco PostgreSQL limpo (com extensoes `pgcrypto` e `btree_gist` habilitadas):
   ```bash
   psql "$STAGING_DB_URL" -f backup.sql
   ```
3. Valide a integridade referencial e contagens:
   ```sql
   SELECT 'patients' AS tabela, count(*) FROM public.patients
   UNION ALL
   SELECT 'clinical_evolutions', count(*) FROM public.clinical_evolutions
   UNION ALL
   SELECT 'financial_transactions', count(*) FROM public.financial_transactions;
   ```
4. Verifique que `clinical_evolutions` permanece protegida pelo trigger de imutabilidade apos o restore.
