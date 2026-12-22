import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FileDown, FilePlus2, Lock, Plus, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal, ModalContent } from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/formatters';
import { EVOLUTION_SNIPPETS } from '@/lib/quickActions';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  amendmentSchema,
  createAmendment,
  createEvolution,
  evolutionSchema,
  type AmendmentFormValues,
  type EvolutionFormValues,
} from '@/modules/clinical-records/clinicalService';
import { getAssetDataUrl } from '@/modules/settings/settingsService';
import type {
  ClinicalEvolution,
  ClinicalEvolutionAmendment,
  ClinicalRecord,
  Patient,
} from '@/types/database';

export function PatientEvolutionsTab({
  patient,
  clinicalRecord,
  evolutions,
  amendments,
}: {
  patient: Patient;
  clinicalRecord: ClinicalRecord | null;
  evolutions: ClinicalEvolution[];
  amendments: ClinicalEvolutionAmendment[];
}) {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();

  const [newOpen, setNewOpen] = useState(false);
  const [amendTarget, setAmendTarget] = useState<ClinicalEvolution | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const evoForm = useForm<EvolutionFormValues>({
    resolver: zodResolver(evolutionSchema),
    defaultValues: {
      session_datetime: new Date().toISOString().slice(0, 16),
      reported_complaints: '',
      observed_condition: '',
      procedures_performed: '',
      exercises_applied: '',
      attendance_response: '',
      intercurrences: '',
      conducts: '',
      orientations: '',
      next_session_plan: '',
      clinical_observations: '',
      clinical_hypotheses: '',
      observed_results: '',
    },
  });

  const amendForm = useForm<AmendmentFormValues>({
    resolver: zodResolver(amendmentSchema),
    defaultValues: { justification: '', additional_notes: '' },
  });

  const createEvoMutation = useMutation({
    mutationFn: (vals: EvolutionFormValues) => {
      if (!clinicalRecord) throw new Error('Prontuario nao encontrado.');
      return createEvolution({
        professionalId: profId,
        clinicalRecordId: clinicalRecord.id,
        patientId: patient.id,
        professionalName: profile?.full_name || user?.email || 'Fisioterapeuta',
        professionalCrefito: profile?.crefito || 'CREFITO nao informado',
        values: vals,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['evolutions', profId, patient.id] });
      void queryClient.invalidateQueries({ queryKey: ['evolutions', profId] });
      evoForm.reset();
      setNewOpen(false);
      setFormError(null);
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const createAmendMutation = useMutation({
    mutationFn: (vals: AmendmentFormValues) => {
      if (!amendTarget) throw new Error('Evolucao nao selecionada.');
      return createAmendment({
        professionalId: profId,
        evolutionId: amendTarget.id,
        patientId: patient.id,
        professionalName: profile?.full_name || user?.email || 'Fisioterapeuta',
        professionalCrefito: profile?.crefito || 'CREFITO nao informado',
        values: vals,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['amendments', profId, patient.id] });
      amendForm.reset();
      setAmendTarget(null);
      setFormError(null);
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const handleExportPdf = async () => {
    const [{ generateEvolutionsPdf }, logoDataUrl, signatureDataUrl] = await Promise.all([
      import('@/lib/pdf/pdfGenerator'),
      getAssetDataUrl('professional-assets', profile?.logo_path ?? null),
      getAssetDataUrl('professional-assets', profile?.signature_path ?? null),
    ]);
    generateEvolutionsPdf(patient, evolutions, amendments, { profile, logoDataUrl, signatureDataUrl });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Evolucoes Clinicas (Registro Imutavel)</h3>
          <p className="text-sm text-slate-500">
            Evolucoes salvas nao podem ser sobrescritas ou excluidas. Alteracoes exigem aditamento formal.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleExportPdf()}>
            <FileDown className="h-4 w-4" />
            PDF Evolucoes
          </Button>
          <Button onClick={() => setNewOpen(true)} disabled={!clinicalRecord}>
            <Plus className="h-4 w-4" />
            Nova Evolucao
          </Button>
        </div>
      </div>

      {evolutions.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-slate-500">
            Nenhuma evolucao clinica registrada para este paciente ainda.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {evolutions.map((ev) => {
            const evAmendments = amendments.filter((a) => a.evolution_id === ev.id);
            return (
              <Card key={ev.id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <CardTitle>{formatDateTime(ev.session_datetime)}</CardTitle>
                        <Badge variant="success">
                          <Lock className="mr-1 h-3 w-3" />
                          Imutavel
                        </Badge>
                      </div>
                      <CardDescription className="mt-1">
                        {ev.professional_name} ({ev.professional_crefito})
                      </CardDescription>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setFormError(null);
                        setAmendTarget(ev);
                      }}
                    >
                      <FilePlus2 className="h-4 w-4" />
                      Registrar Aditamento
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="font-semibold text-slate-700">Queixas Relatadas</p>
                      <p className="text-slate-600">{ev.reported_complaints}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-700">Condicao Observada</p>
                      <p className="text-slate-600">{ev.observed_condition}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-700">Procedimentos Realizados</p>
                      <p className="text-slate-600">{ev.procedures_performed}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-700">Exercicios Aplicados</p>
                      <p className="text-slate-600">{ev.exercises_applied}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-700">Resposta ao Atendimento</p>
                      <p className="text-slate-600">{ev.attendance_response}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-700">Condutas</p>
                      <p className="text-slate-600">{ev.conducts}</p>
                    </div>
                    {ev.intercurrences ? (
                      <div className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                        <span className="font-semibold">Intercorrencias: </span>
                        {ev.intercurrences}
                      </div>
                    ) : null}
                  </div>

                  {evAmendments.length > 0 ? (
                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-sky-700">
                        Historico de Aditamentos Preservados ({evAmendments.length})
                      </p>
                      {evAmendments.map((am) => (
                        <div key={am.id} className="rounded-lg border border-sky-100 bg-sky-50/70 p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-sky-900">
                            <span>
                              Aditamento #{am.amendment_number} — {am.professional_name} ({am.professional_crefito})
                            </span>
                            <span>{formatDateTime(am.created_at)}</span>
                          </div>
                          <p className="mt-1 text-slate-700">
                            <span className="font-semibold">Justificativa:</span> {am.justification}
                          </p>
                          <p className="mt-1 text-slate-800">
                            <span className="font-semibold">Conteudo aditado:</span> {am.additional_notes}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Nova Evolucao */}
      <Modal open={newOpen} onOpenChange={setNewOpen}>
        <ModalContent
          title="Registrar Evolucao Clinica"
          description="Apos salvar, o registro original sera bloqueado contra edicao direta."
          maxWidthClass="max-w-3xl"
        >
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          ) : null}
          <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 p-2">
            <span className="flex items-center gap-1 text-xs font-semibold text-slate-600 mr-1">
              <Sparkles className="h-3.5 w-3.5 text-sky-600" />
              Inserir rapido:
            </span>
            {EVOLUTION_SNIPPETS.map((sn) => (
              <button
                key={sn.label}
                type="button"
                onClick={() => {
                  const cur = evoForm.getValues(sn.field) || '';
                  evoForm.setValue(sn.field, cur ? `${cur}\n${sn.text}` : sn.text, { shouldDirty: true });
                }}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
              >
                + {sn.label}
              </button>
            ))}
          </div>
          <form onSubmit={evoForm.handleSubmit((vals) => createEvoMutation.mutate(vals))} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Data e Horario *</Label>
                <Input type="datetime-local" {...evoForm.register('session_datetime')} />
              </div>
              <div className="space-y-1">
                <Label>Intercorrencias (se houver)</Label>
                <Input {...evoForm.register('intercurrences')} />
              </div>
              <div className="space-y-1">
                <Label>Queixas Relatadas *</Label>
                <Textarea rows={2} {...evoForm.register('reported_complaints')} />
              </div>
              <div className="space-y-1">
                <Label>Condicao Observada *</Label>
                <Textarea rows={2} {...evoForm.register('observed_condition')} />
              </div>
              <div className="space-y-1">
                <Label>Procedimentos Realizados *</Label>
                <Textarea rows={2} {...evoForm.register('procedures_performed')} />
              </div>
              <div className="space-y-1">
                <Label>Exercicios Aplicados *</Label>
                <Textarea rows={2} {...evoForm.register('exercises_applied')} />
              </div>
              <div className="space-y-1">
                <Label>Resposta ao Atendimento *</Label>
                <Textarea rows={2} {...evoForm.register('attendance_response')} />
              </div>
              <div className="space-y-1">
                <Label>Condutas *</Label>
                <Textarea rows={2} {...evoForm.register('conducts')} />
              </div>
              <div className="space-y-1">
                <Label>Orientacoes</Label>
                <Input {...evoForm.register('orientations')} />
              </div>
              <div className="space-y-1">
                <Label>Planejamento da Proxima Sessao</Label>
                <Input {...evoForm.register('next_session_plan')} />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button type="button" variant="outline" onClick={() => setNewOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="secondary" disabled={createEvoMutation.isPending}>
                {createEvoMutation.isPending ? 'Registrando...' : 'Salvar Evolucao Imutavel'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      {/* Modal Aditamento */}
      <Modal open={Boolean(amendTarget)} onOpenChange={(open) => !open && setAmendTarget(null)}>
        <ModalContent
          title="Registrar Aditamento Formal"
          description="O registro original permanecera intacto. Informe a justificativa e os dados complementares."
        >
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          ) : null}
          <form onSubmit={amendForm.handleSubmit((vals) => createAmendMutation.mutate(vals))} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Justificativa da Alteracao / Aditamento *</Label>
              <Input
                placeholder="Ex: Complemento de parametro de carga de exercicio"
                {...amendForm.register('justification')}
              />
              {amendForm.formState.errors.justification ? (
                <p className="text-xs text-red-600">{amendForm.formState.errors.justification.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label>Conteudo Aditado / Retificacao *</Label>
              <Textarea rows={4} {...amendForm.register('additional_notes')} />
              {amendForm.formState.errors.additional_notes ? (
                <p className="text-xs text-red-600">{amendForm.formState.errors.additional_notes.message}</p>
              ) : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAmendTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createAmendMutation.isPending}>
                {createAmendMutation.isPending ? 'Registrando...' : 'Registrar Aditamento'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
