import { useState, type ChangeEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Shield, Upload } from 'lucide-react';
import { ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { DataTableWrapper, TableBody, TableCell, TableHead, TableHeaderCell } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/formatters';
import { useAuth } from '@/modules/auth/AuthContext';
import { listAuditLogs } from '@/modules/lgpd/lgpdService';
import {
  profileSettingsSchema,
  updateProfessionalProfile,
  uploadProfessionalAsset,
  type ProfileSettingsValues,
} from '@/modules/settings/settingsService';

export function SettingsPage() {
  const { user, profile, refreshProfile } = useAuth();
  const profId = user?.id ?? '';
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const auditQuery = useQuery({
    queryKey: ['audit_logs', profId],
    queryFn: () => listAuditLogs(profId, 50),
    enabled: Boolean(profId),
  });

  const form = useForm<ProfileSettingsValues>({
    resolver: zodResolver(profileSettingsSchema),
    values: {
      full_name: profile?.full_name ?? '',
      cpf_cnpj: profile?.cpf_cnpj ?? '',
      crefito: profile?.crefito ?? '',
      phone: profile?.phone ?? '',
      email: profile?.email ?? user?.email ?? '',
      address: {
        street: profile?.address?.street ?? '',
        number: profile?.address?.number ?? '',
        neighborhood: profile?.address?.neighborhood ?? '',
        city: profile?.address?.city ?? '',
        state: profile?.address?.state ?? '',
        zip_code: profile?.address?.zip_code ?? '',
      },
      bank_details: {
        bank_name: profile?.bank_details?.bank_name ?? '',
        agency: profile?.bank_details?.agency ?? '',
        account: profile?.bank_details?.account ?? '',
        account_type: profile?.bank_details?.account_type ?? '',
        pix_key: profile?.bank_details?.pix_key ?? '',
      },
      preferences: {
        default_duration_minutes: Number(profile?.preferences?.default_duration_minutes ?? 50),
        default_session_value: Number(profile?.preferences?.default_session_value ?? 150),
        reassessment_interval_days: Number(profile?.preferences?.reassessment_interval_days ?? 30),
        report_primary_color: String(profile?.preferences?.report_primary_color ?? '#0284c7'),
        report_secondary_color: String(profile?.preferences?.report_secondary_color ?? '#059669'),
        report_footer_text: String(
          profile?.preferences?.report_footer_text ?? 'Documento emitido eletronicamente via FisioGest.'
        ),
        retention_years: Number(profile?.preferences?.retention_years ?? 20),
      },
    },
  });

  const updateMutation = useMutation({
    mutationFn: (vals: ProfileSettingsValues) => updateProfessionalProfile(profId, vals),
    onSuccess: async () => {
      await refreshProfile();
      setErrorMsg(null);
      setFeedback('Configuracoes profissionais atualizadas com sucesso.');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const assetMutation = useMutation({
    mutationFn: ({ kind, file }: { kind: 'logo' | 'signature'; file: File }) =>
      uploadProfessionalAsset({ professionalId: profId, assetKind: kind, file }),
    onSuccess: async (_path, vars) => {
      await refreshProfile();
      setErrorMsg(null);
      setFeedback(
        vars.kind === 'logo'
          ? 'Logotipo enviado para o storage privado.'
          : 'Assinatura enviada para o storage privado.'
      );
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const handleAssetUpload = (kind: 'logo' | 'signature') => (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      assetMutation.mutate({ kind, file });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configuracoes Profissionais e Seguranca"
        subtitle="Gerencie dados do CREFITO, identidade visual dos relatorios, dados bancarios e auditoria LGPD."
      />

      {feedback ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{feedback}</div>
      ) : null}
      {errorMsg ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorMsg}</div>
      ) : null}

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Dados Profissionais e Bancarios</TabsTrigger>
          <TabsTrigger value="branding">Identidade Visual e Assinatura</TabsTrigger>
          <TabsTrigger value="audit">Auditoria e LGPD</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>Cadastro Profissional</CardTitle>
              <CardDescription>Estas informacoes compoem o cabecalho de todos os PDFs e documentos.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={form.handleSubmit((v) => updateMutation.mutate(v))} className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Nome Completo *</Label>
                    <Input {...form.register('full_name')} />
                  </div>
                  <div className="space-y-1">
                    <Label>CREFITO *</Label>
                    <Input {...form.register('crefito')} />
                  </div>
                  <div className="space-y-1">
                    <Label>CPF / CNPJ</Label>
                    <Input {...form.register('cpf_cnpj')} />
                  </div>
                  <div className="space-y-1">
                    <Label>Telefone</Label>
                    <Input {...form.register('phone')} />
                  </div>
                  <div className="space-y-1">
                    <Label>E-mail Profissional</Label>
                    <Input type="email" {...form.register('email')} />
                  </div>
                  <div className="space-y-1">
                    <Label>Cidade / UF</Label>
                    <div className="grid grid-cols-3 gap-2">
                      <Input className="col-span-2" placeholder="Cidade" {...form.register('address.city')} />
                      <Input placeholder="UF" {...form.register('address.state')} />
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <h4 className="mb-3 text-sm font-semibold text-slate-900">Dados Bancarios / Recebimento</h4>
                  <div className="grid gap-4 sm:grid-cols-4">
                    <div className="space-y-1">
                      <Label>Banco</Label>
                      <Input {...form.register('bank_details.bank_name')} />
                    </div>
                    <div className="space-y-1">
                      <Label>Agencia</Label>
                      <Input {...form.register('bank_details.agency')} />
                    </div>
                    <div className="space-y-1">
                      <Label>Conta</Label>
                      <Input {...form.register('bank_details.account')} />
                    </div>
                    <div className="space-y-1">
                      <Label>Chave PIX</Label>
                      <Input {...form.register('bank_details.pix_key')} />
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <h4 className="mb-3 text-sm font-semibold text-slate-900">Preferencias Operacionais</h4>
                  <div className="grid gap-4 sm:grid-cols-4">
                    <div className="space-y-1">
                      <Label>Duracao Padrao (min)</Label>
                      <Input type="number" {...form.register('preferences.default_duration_minutes', { valueAsNumber: true })} />
                    </div>
                    <div className="space-y-1">
                      <Label>Valor Padrao Sessao (R$)</Label>
                      <Input type="number" step="0.01" {...form.register('preferences.default_session_value', { valueAsNumber: true })} />
                    </div>
                    <div className="space-y-1">
                      <Label>Reavaliacao (dias)</Label>
                      <Input type="number" {...form.register('preferences.reassessment_interval_days', { valueAsNumber: true })} />
                    </div>
                    <div className="space-y-1">
                      <Label>Retencao Legal (anos)</Label>
                      <Input type="number" {...form.register('preferences.retention_years', { valueAsNumber: true })} />
                    </div>
                  </div>
                </div>

                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? 'Salvando...' : 'Salvar Configuracoes'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="branding">
          <Card>
            <CardHeader>
              <CardTitle>Logotipo, Assinatura e Identidade Visual de Relatorios</CardTitle>
              <CardDescription>Arquivos salvos em bucket privado e aplicados na geracao de PDFs.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                  <p className="font-semibold text-slate-900">Logotipo Profissional</p>
                  <p className="text-xs text-slate-500">
                    Status atual: {profile?.logo_path ? 'Configurado no storage privado' : 'Nao enviado'}
                  </p>
                  <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium hover:bg-slate-50">
                    <Upload className="h-4 w-4 text-sky-600" />
                    Enviar Logotipo (PNG/JPG)
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleAssetUpload('logo')} />
                  </label>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                  <p className="font-semibold text-slate-900">Assinatura Digitalizada</p>
                  <p className="text-xs text-slate-500">
                    Status atual: {profile?.signature_path ? 'Configurada no storage privado' : 'Nao enviada'}
                  </p>
                  <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium hover:bg-slate-50">
                    <Upload className="h-4 w-4 text-emerald-600" />
                    Enviar Assinatura (PNG transparente)
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleAssetUpload('signature')} />
                  </label>
                </div>
              </div>

              <form onSubmit={form.handleSubmit((v) => updateMutation.mutate(v))} className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Cor Primaria dos Relatorios</Label>
                  <Input type="color" {...form.register('preferences.report_primary_color')} className="h-10 p-1" />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label>Rodape Personalizado dos PDFs</Label>
                  <Input {...form.register('preferences.report_footer_text')} />
                </div>
                <div>
                  <Button type="submit" disabled={updateMutation.isPending}>
                    Salvar Identidade Visual
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-600" />
                Trilha de Auditoria e Conformidade LGPD
              </CardTitle>
              <CardDescription>
                Ultimos 50 eventos auditados automaticamente em prontuarios, documentos, financeiro e consentimentos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {auditQuery.isLoading ? (
                <LoadingState label="Carregando trilha de auditoria..." />
              ) : auditQuery.error ? (
                <ErrorState error={auditQuery.error} />
              ) : (auditQuery.data ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">Nenhum evento registrado na auditoria ainda.</p>
              ) : (
                <DataTableWrapper>
                  <TableHead>
                    <tr>
                      <TableHeaderCell>Data/Hora</TableHeaderCell>
                      <TableHeaderCell>Acao</TableHeaderCell>
                      <TableHeaderCell>Tabela / Recurso</TableHeaderCell>
                      <TableHeaderCell>Registro</TableHeaderCell>
                    </tr>
                  </TableHead>
                  <TableBody>
                    {(auditQuery.data ?? []).map((log) => (
                      <tr key={log.id}>
                        <TableCell className="text-xs">{formatDateTime(log.created_at)}</TableCell>
                        <TableCell>
                          <Badge variant={log.action === 'DELETE' ? 'danger' : 'default'}>{log.action}</Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{log.table_name}</TableCell>
                        <TableCell className="font-mono text-xs text-slate-500">{log.record_id ?? '-'}</TableCell>
                      </tr>
                    ))}
                  </TableBody>
                </DataTableWrapper>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
