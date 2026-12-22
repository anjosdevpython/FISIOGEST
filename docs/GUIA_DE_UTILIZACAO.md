# Guia de Utilizacao — FisioGest

## 1. Primeiro Acesso e Configuracoes Profissionais
1. Acesse `/login`, clique em **Primeiro acesso? Criar cadastro profissional** e informe Nome, CREFITO, E-mail e Senha.
2. Apos entrar, acesse **Configuracoes** (`/configuracoes`) para completar CPF/CNPJ, telefone, dados bancarios/PIX, logotipo e assinatura digitalizada (usados automaticamente nos cabecalhos e rodapes dos PDFs).

## 2. Cadastro de Pacientes e Prontuario (10 Abas)
1. Em **Pacientes** (`/pacientes`), clique em **Novo Paciente** e preencha as 3 etapas (Dados Pessoais, Dados Clinicos e Dados Administrativos).
2. Ao salvar, o sistema cria automaticamente o numero do prontuario (`clinical_records`).
3. Abra o perfil individual do paciente para navegar pelas 10 abas: Resumo, Dados Cadastrais (inclui Responsavel Legal e Contatos de Emergencia), Historico Clinico, Avaliacoes, Evolucoes, Atendimentos, Plano Terapeutico, Documentos/LGPD, Financeiro e Linha do Tempo.

## 3. Evolucoes Clinicas e Aditamentos
- Toda evolucao salva e **imutavel** (bloqueada no banco contra alteracao ou exclusao silenciosa).
- Para corrigir ou complementar um registro anterior, clique em **Registrar Aditamento**, informe a justificativa (minimo 10 caracteres) e o complemento. Ambos ficam visiveis na linha do tempo e nos PDFs.

## 4. Agenda e Atendimentos em Campo (Mobile / Home Care)
- Em **Agenda** (`/agenda`), alterne entre visao Diaria, Semanal e Mensal. O sistema impede conflitos de horario para o mesmo profissional.
- No celular, use a aba **Atendimentos** (`/atendimentos`) para concluir a sessao com um toque (`Concluir e Evoluir`). Ao concluir, o sistema gera automaticamente o titulo financeiro em **Contas a Receber** com status `A Receber` (nunca marcado como pago automaticamente) e abre o formulario rapido de evolucao.

## 5. Instituicoes / ILPIs e Financeiro
- Em **Instituicoes** (`/instituicoes`), cadastre casas de repouso/convenios, defina a regra de cobranca (por sessao, percentual, pacote, fixo ou acordo) e vincule os pacientes.
- Em **Financeiro** (`/financeiro`), registre recebimentos parciais ou totais em cada titulo, lance despesas por categoria, acompanhe inadimplencia e exporte fechamentos em CSV ou PDF.
