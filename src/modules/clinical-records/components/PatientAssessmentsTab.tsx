import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FileDown, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal, ModalContent } from '@/components/ui/dialog';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/formatters';
import { ASSESSMENT_TYPE_LABELS } from '@/lib/labels';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  assessmentSchema,
  createAssessment,
  type AssessmentFormValues,
} from '@/modules/clinical-records/clinicalService';
import { getAssetDataUrl } from '@/modules/settings/settingsService';
import type { Assessment, ClinicalRecord, Patient } from '@/types/database';

export function PatientAssessmentsTab({
  patient,
  clinicalRecord,
  assessments,
}: {
  patient: Patient;
  clinicalRecord: ClinicalRecord | null;
  assessments: Assessment[];
}) {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<AssessmentFormValues>({
    resolver: zodResolver(assessmentSchema),
    defaultValues: {
      assessment_type: assessments.length === 0 ? 'initial' : 'reassessment',
      assessment_date: new Date().toISOString().slice(0, 16),
      anamnesis_complaint: patient.chief_complaint ?? '',
      anamnesis_hda: '',
      functional_summary: '',
      mobility_summary: '',
      strength_summary: '',
      balance_summary: '',
      gait_summary: '',
      rom_summary: '',
      pain_eva: undefined,
      pain_location: '',
      clinical_observations: '',
      clinical_hypotheses: '',
      observed_results: '',
      therapeutic_objectives: patient.therapeutic_objectives ?? '',
      treatment_plan_summary: '',
    },
  });

  const mutation = useMutation({
    mutationFn: (vals: AssessmentFormValues) => {
      if (!clinicalRecord) throw new Error('Prontuario nao encontrado.');
      return createAssessment({
        professionalId: profId,
        clinicalRecordId: clinicalRecord.id,
        patientId: patient.id,
        professionalName: profile?.full_name || user?.email || 'Fisioterapeuta',
        professionalCrefito: profile?.crefito || 'CREFITO nao informado',
        values: vals,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['assessments', profId, patient.id] });
      void queryClient.invalidateQueries({ queryKey: ['clinical_record', profId, patient.id] });
      void queryClient.invalidateQueries({ queryKey: ['measurements', profId, patient.id] });
      form.reset();
      setModalOpen(false);
      setFormError(null);
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const handleDownloadPdf = async (assessment: Assessment) => {
    const [{ generateAssessmentPdf }, logoDataUrl, signatureDataUrl] = await Promise.all([
      import('@/lib/pdf/pdfGenerator'),
      getAssetDataUrl('professional-assets', profile?.logo_path ?? null),
      getAssetDataUrl('professional-assets', profile?.signature_path ?? null),
    ]);
    generateAssessmentPdf(patient, assessment, { profile, logoDataUrl, signatureDataUrl });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Avaliacoes, Reavaliacoes e Alta</h3>
          <p className="text-sm text-slate-500">
            Registro estruturado de anamnese, mobilidade, forca, equilibrio, marcha, ADM e dor.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)} disabled={!clinicalRecord}>
          <Plus className="h-4 w-4" />
          Nova Avaliacao
        </Button>
      </div>

      {assessments.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-slate-500">
            Nenhuma avaliacao registrada ainda. Realize a Avaliacao Inicial para iniciar o historico comparativo.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {assessments.map((a) => (
            <Card key={a.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle>{ASSESSMENT_TYPE_LABELS[a.assessment_type]}</CardTitle>
                      <Badge variant={a.assessment_type === 'discharge' ? 'warning' : 'default'}>
                        {formatDateTime(a.assessment_date)}
                      </Badge>
                    </div>
                    <CardDescription className="mt-1">
                      Profissional: {a.professional_name} ({a.professional_crefito})
                    </CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => void handleDownloadPdf(a)}>
                    <FileDown className="h-4 w-4" />
                    Exportar PDF
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs font-semibold uppercase text-slate-500">Observacoes Clinicas</p>
                  <p className="mt-1 text-slate-800">{a.clinical_observations || '-'}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs font-semibold uppercase text-slate-500">Hipoteses Fisioterapeuticas</p>
                  <p className="mt-1 text-slate-800">{a.clinical_hypotheses || '-'}</p>
                </div>
                <div>
                  <span className="font-medium text-slate-700">Mobilidade: </span>
                  <span className="text-slate-600">{String(a.mobility_assessment?.summary || '-')}</span>
                </div>
                <div>
                  <span className="font-medium text-slate-700">Forca Muscular: </span>
                  <span className="text-slate-600">{String(a.muscle_strength?.summary || '-')}</span>
                </div>
                <div>
                  <span className="font-medium text-slate-700">Equilibrio / Marcha: </span>
                  <span className="text-slate-600">
                    {String(a.balance_assessment?.summary || '-')} | {String(a.gait_assessment?.summary || '-')}
                  </span>
                </div>
                <div>
                  <span className="font-medium text-slate-700">ADM / Dor (EVA): </span>
                  <span className="text-slate-600">
                    {String(a.range_of_motion?.summary || '-')} | EVA:{' '}
                    {a.pain_assessment?.eva !== null && a.pain_assessment?.eva !== undefined
                      ? `${String(a.pain_assessment.eva)}/10`
                      : '-'}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onOpenChange={setModalOpen}>
        <ModalContent
          title="Registrar Avaliacao Fisioterapeutica"
          description="Diferencie observacoes clinicas, hipoteses e resultados observados."
          maxWidthClass="max-w-3xl"
        >
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          ) : null}

          <form onSubmit={form.handleSubmit((vals) => mutation.mutate(vals))} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tipo de Avaliacao</Label>
                <NativeSelect {...form.register('assessment_type')}>
                  <option value="initial">Avaliacao Inicial</option>
                  <option value="reassessment">Reavaliacao</option>
                  <option value="discharge">Avaliacao de Alta Fisioterapeutica</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Data e Hora</Label>
                <Input type="datetime-local" {...form.register('assessment_date')} />
              </div>
              <div className="space-y-1.5">
                <Label>Anamnese / Queixa</Label>
                <Textarea rows={2} {...form.register('anamnesis_complaint')} />
              </div>
              <div className="space-y-1.5">
                <Label>Avaliacao Funcional (AVDs)</Label>
                <Textarea rows={2} {...form.register('functional_summary')} />
              </div>
              <div className="space-y-1.5">
                <Label>Mobilidade</Label>
                <Input {...form.register('mobility_summary')} />
              </div>
              <div className="space-y-1.5">
                <Label>Forca Muscular (MRC)</Label>
                <Input {...form.register('strength_summary')} />
              </div>
              <div className="space-y-1.5">
                <Label>Equilibrio</Label>
                <Input {...form.register('balance_summary')} />
              </div>
              <div className="space-y-1.5">
                <Label>Marcha</Label>
                <Input {...form.register('gait_summary')} />
              </div>
              <div className="space-y-1.5">
                <Label>Amplitude de Movimento (ADM)</Label>
                <Input {...form.register('rom_summary')} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label>Dor EVA (0-10)</Label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    {...form.register('pain_eva', { setValueAs: (v: string) => (v === '' ? undefined : Number(v)) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Local da Dor</Label>
                  <Input {...form.register('pain_location')} />
                </div>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Observacoes Clinicas (Fatos observados) *</Label>
                <Textarea rows={2} {...form.register('clinical_observations')} />
              </div>
              <div className="space-y-1.5">
                <Label>Hipoteses Fisioterapeuticas</Label>
                <Textarea rows={2} {...form.register('clinical_hypotheses')} />
              </div>
              <div className="space-y-1.5">
                <Label>Resultados Observados</Label>
                <Textarea rows={2} {...form.register('observed_results')} />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? 'Salvando...' : 'Salvar Avaliacao'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
