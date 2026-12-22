import { useState, type ChangeEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Download, ExternalLink, FileDown, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/formatters';
import { DOCUMENT_TYPE_LABELS, LGPD_BASIS_LABELS } from '@/lib/labels';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  deletePrivateDocument,
  getTemporarySignedDocumentUrl,
  uploadPrivateDocument,
} from '@/modules/documents/documentService';
import {
  consentSchema,
  createConsentRecord,
  exportPatientLgpdBundle,
  revokeConsentRecord,
  type ConsentFormValues,
} from '@/modules/lgpd/lgpdService';
import { getAssetDataUrl } from '@/modules/settings/settingsService';
import type { ClinicalDocument, ConsentRecord, DocumentType, Patient } from '@/types/database';

export function PatientDocumentsTab({
  patient,
  documents,
  consents,
}: {
  patient: Patient;
  documents: ClinicalDocument[];
  consents: ConsentRecord[];
}) {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();

  const [docType, setDocType] = useState<DocumentType>('exam_attachment');
  const [docTitle, setDocTitle] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const consentForm = useForm<ConsentFormValues>({
    resolver: zodResolver(consentSchema),
    defaultValues: {
      legal_basis: 'health_protection',
      purpose: 'Atendimento fisioterapeutico, prontuario clinico e acompanhamento evolutivo',
      granted_by: patient.full_name,
      notes: '',
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) =>
      uploadPrivateDocument({
        professionalId: profId,
        patientId: patient.id,
        documentType: docType,
        title: docTitle || file.name,
        file,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documents', profId, patient.id] });
      setDocTitle('');
      setErrorMsg(null);
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (doc: ClinicalDocument) => deletePrivateDocument(profId, doc),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documents', profId, patient.id] });
    },
  });

  const consentMutation = useMutation({
    mutationFn: (vals: ConsentFormValues) => createConsentRecord(profId, patient.id, vals),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['consents', profId, patient.id] });
      consentForm.reset();
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => revokeConsentRecord(profId, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['consents', profId, patient.id] });
    },
  });

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadMutation.mutate(file);
    }
  };

  const handleOpenPrivateDoc = async (doc: ClinicalDocument) => {
    try {
      const signedUrl = await getTemporarySignedDocumentUrl({
        professionalId: profId,
        document: doc,
        expiresInSeconds: 60,
      });
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    }
  };

  const handleExportLgpd = async () => {
    try {
      const data = await exportPatientLgpdBundle(patient.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lgpd-portabilidade-${patient.full_name.toLowerCase().replace(/\s+/g, '-')}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    }
  };

  const handleGenerateFichaPdf = async () => {
    const [{ generatePatientRegistrationPdf }, logoDataUrl, signatureDataUrl] = await Promise.all([
      import('@/lib/pdf/pdfGenerator'),
      getAssetDataUrl('professional-assets', profile?.logo_path ?? null),
      getAssetDataUrl('professional-assets', profile?.signature_path ?? null),
    ]);
    generatePatientRegistrationPdf(patient, { profile, logoDataUrl, signatureDataUrl });
  };

  return (
    <div className="space-y-6">
      {errorMsg ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorMsg}</div>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Documentos Privados (Storage Seguro)</CardTitle>
              <CardDescription>
                Arquivos armazenados em bucket privado. Acesso via URL temporaria assinada (60s) com log de auditoria.
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => void handleGenerateFichaPdf()}>
                <FileDown className="h-4 w-4" />
                PDF Ficha Cadastral
              </Button>
              <Button variant="outline" size="sm" onClick={() => void handleExportLgpd()}>
                <Download className="h-4 w-4" />
                Exportar Dados (LGPD)
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>Tipo de Documento</Label>
              <NativeSelect value={docType} onChange={(e) => setDocType(e.target.value as DocumentType)}>
                <option value="exam_attachment">Exame / Laudo Anexo</option>
                <option value="consent_form">Termo de Consentimento</option>
                <option value="physio_report">Relatorio Fisioterapeutico</option>
                <option value="other">Outro</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Titulo do Documento</Label>
              <Input
                placeholder="Ex: Ressonancia Joelho Direito"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <label className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-medium text-white hover:bg-sky-700">
                <Upload className="h-4 w-4" />
                {uploadMutation.isPending ? 'Enviando...' : 'Enviar Arquivo (max 5MB)'}
                <input type="file" accept=".pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={handleFileChange} />
              </label>
            </div>
          </div>

          {documents.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum anexo enviado para este paciente.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {documents.map((doc) => (
                <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{doc.title}</p>
                    <p className="text-xs text-slate-500">
                      {DOCUMENT_TYPE_LABELS[doc.document_type]} | {formatDateTime(doc.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => void handleOpenPrivateDoc(doc)}>
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir (URL 60s)
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => deleteMutation.mutate(doc)}>
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Consentimentos e Bases Legais LGPD */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Registros de Consentimento e Bases Legais (LGPD)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {consents.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum registro de base legal ou consentimento lancado.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {consents.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant={c.granted ? 'success' : 'danger'}>
                        {c.granted ? 'Ativo' : 'Revogado'}
                      </Badge>
                      <span className="font-medium text-slate-900">{LGPD_BASIS_LABELS[c.legal_basis]}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Finalidade: {c.purpose} | Concedido por: {c.granted_by} em {formatDateTime(c.granted_at)}
                    </p>
                  </div>
                  {c.granted ? (
                    <Button variant="outline" size="sm" onClick={() => revokeMutation.mutate(c.id)}>
                      Revogar
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={consentForm.handleSubmit((v) => consentMutation.mutate(v))}
            className="grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-3"
          >
            <NativeSelect {...consentForm.register('legal_basis')}>
              <option value="health_protection">Tutela da Saude (LGPD Art. 11)</option>
              <option value="explicit_consent">Consentimento Explicito</option>
              <option value="contract_execution">Execucao de Contrato</option>
              <option value="legal_obligation">Obrigacao Legal/Regulatoria</option>
            </NativeSelect>
            <Input placeholder="Concedido por (titular/responsavel)" {...consentForm.register('granted_by')} />
            <div className="flex gap-2">
              <Input placeholder="Finalidade *" {...consentForm.register('purpose')} />
              <Button type="submit" variant="secondary" size="sm" disabled={consentMutation.isPending}>
                Registrar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
