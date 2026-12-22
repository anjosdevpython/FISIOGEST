import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, FileDown, Plus, Target } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Textarea } from '@/components/ui/input';
import { formatDate } from '@/lib/formatters';
import { TREATMENT_GOAL_STATUS_LABELS, TREATMENT_PLAN_STATUS_LABELS } from '@/lib/labels';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  createTreatmentGoal,
  createTreatmentPlan,
  treatmentGoalSchema,
  treatmentPlanSchema,
  updateTreatmentGoalStatus,
  type TreatmentGoalFormValues,
  type TreatmentPlanFormValues,
} from '@/modules/clinical-records/clinicalService';
import { getAssetDataUrl } from '@/modules/settings/settingsService';
import type { ClinicalRecord, Patient, TreatmentGoal, TreatmentPlan } from '@/types/database';

export function PatientTreatmentPlanTab({
  patient,
  clinicalRecord,
  plans,
  goals,
}: {
  patient: Patient;
  clinicalRecord: ClinicalRecord | null;
  plans: TreatmentPlan[];
  goals: TreatmentGoal[];
}) {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();
  const [showPlanForm, setShowPlanForm] = useState(false);

  const planForm = useForm<TreatmentPlanFormValues>({
    resolver: zodResolver(treatmentPlanSchema),
    defaultValues: {
      title: 'Plano Terapeutico Fisioterapeutico',
      clinical_objectives: patient.therapeutic_objectives ?? '',
      conducts: '',
      frequency_description: patient.attendance_frequency ?? '2x por semana',
      start_date: new Date().toISOString().slice(0, 10),
      expected_end_date: '',
    },
  });

  const goalForm = useForm<TreatmentGoalFormValues>({
    resolver: zodResolver(treatmentGoalSchema),
    defaultValues: {
      treatment_plan_id: plans[0]?.id ?? '',
      title: '',
      description: '',
      target_date: '',
      status: 'pending',
      progress_notes: '',
    },
  });

  const createPlanMutation = useMutation({
    mutationFn: (vals: TreatmentPlanFormValues) => {
      if (!clinicalRecord) throw new Error('Prontuario nao encontrado.');
      return createTreatmentPlan({
        professionalId: profId,
        clinicalRecordId: clinicalRecord.id,
        patientId: patient.id,
        values: vals,
      });
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['treatment_plans', profId, patient.id] });
      goalForm.setValue('treatment_plan_id', created.id);
      setShowPlanForm(false);
      planForm.reset();
    },
  });

  const createGoalMutation = useMutation({
    mutationFn: (vals: TreatmentGoalFormValues) =>
      createTreatmentGoal({
        professionalId: profId,
        patientId: patient.id,
        values: vals,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['treatment_goals', profId, patient.id] });
      goalForm.reset({
        treatment_plan_id: plans[0]?.id ?? '',
        title: '',
        description: '',
        target_date: '',
        status: 'pending',
        progress_notes: '',
      });
    },
  });

  const toggleGoalMutation = useMutation({
    mutationFn: ({ goalId, status }: { goalId: string; status: TreatmentGoal['status'] }) =>
      updateTreatmentGoalStatus(profId, goalId, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['treatment_goals', profId, patient.id] });
    },
  });

  const handleDownloadPdf = async () => {
    const [{ generateTherapeuticPlanPdf }, logoDataUrl, signatureDataUrl] = await Promise.all([
      import('@/lib/pdf/pdfGenerator'),
      getAssetDataUrl('professional-assets', profile?.logo_path ?? null),
      getAssetDataUrl('professional-assets', profile?.signature_path ?? null),
    ]);
    generateTherapeuticPlanPdf(patient, plans, goals, { profile, logoDataUrl, signatureDataUrl });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Planos Terapeuticos e Metas</h3>
          <p className="text-sm text-slate-500">Defina objetivos mensuraveis, condutas e acompanhe metas alcancadas.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleDownloadPdf()}>
            <FileDown className="h-4 w-4" />
            PDF Plano Terapeutico
          </Button>
          <Button size="sm" onClick={() => setShowPlanForm((v) => !v)}>
            <Plus className="h-4 w-4" />
            Novo Plano
          </Button>
        </div>
      </div>

      {showPlanForm ? (
        <Card>
          <CardHeader>
            <CardTitle>Criar Plano Terapeutico</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={planForm.handleSubmit((v) => createPlanMutation.mutate(v))} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Titulo *</Label>
                  <Input {...planForm.register('title')} />
                </div>
                <div className="space-y-1">
                  <Label>Frequencia</Label>
                  <Input {...planForm.register('frequency_description')} />
                </div>
                <div className="space-y-1">
                  <Label>Data de Inicio</Label>
                  <Input type="date" {...planForm.register('start_date')} />
                </div>
                <div className="space-y-1">
                  <Label>Previsao de Termino</Label>
                  <Input type="date" {...planForm.register('expected_end_date')} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label>Objetivos Terapeuticos *</Label>
                  <Textarea rows={2} {...planForm.register('clinical_objectives')} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label>Condutas Planejadas *</Label>
                  <Textarea rows={2} {...planForm.register('conducts')} />
                </div>
              </div>
              <Button type="submit" disabled={createPlanMutation.isPending}>
                {createPlanMutation.isPending ? 'Salvando...' : 'Salvar Plano'}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {plans.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-slate-500">
            Nenhum plano terapeutico criado ainda. Clique em "Novo Plano" para estruturar as metas.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {plans.map((plan) => {
            const planGoals = goals.filter((g) => g.treatment_plan_id === plan.id);
            return (
              <Card key={plan.id}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>{plan.title}</CardTitle>
                      <CardDescription>
                        Inicio: {formatDate(plan.start_date)} | Frequencia: {plan.frequency_description || '-'}
                      </CardDescription>
                    </div>
                    <Badge variant="success">{TREATMENT_PLAN_STATUS_LABELS[plan.status]}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="font-semibold text-slate-700">Objetivos</p>
                      <p className="mt-1 text-slate-600">{plan.clinical_objectives}</p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="font-semibold text-slate-700">Condutas</p>
                      <p className="mt-1 text-slate-600">{plan.conducts}</p>
                    </div>
                  </div>

                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <Target className="h-3.5 w-3.5 text-emerald-600" />
                      Metas Terapeuticas ({planGoals.length})
                    </h4>

                    {planGoals.length > 0 ? (
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {planGoals.map((goal) => (
                          <div key={goal.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                            <div>
                              <p className="font-medium text-slate-900">{goal.title}</p>
                              <p className="text-xs text-slate-500">
                                Prazo: {formatDate(goal.target_date)} | Status:{' '}
                                {TREATMENT_GOAL_STATUS_LABELS[goal.status]}
                              </p>
                            </div>
                            <div className="flex gap-1.5">
                              {goal.status !== 'achieved' ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() =>
                                    toggleGoalMutation.mutate({ goalId: goal.id, status: 'achieved' })
                                  }
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Marcar Alcancada
                                </Button>
                              ) : (
                                <Badge variant="success">Alcancada em {formatDate(goal.achieved_at)}</Badge>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    <form
                      onSubmit={goalForm.handleSubmit((vals) =>
                        createGoalMutation.mutate({ ...vals, treatment_plan_id: plan.id })
                      )}
                      className="mt-3 grid gap-2 sm:grid-cols-4"
                    >
                      <Input
                        placeholder="Nova meta terapeutica *"
                        className="sm:col-span-2"
                        {...goalForm.register('title')}
                      />
                      <Input type="date" {...goalForm.register('target_date')} />
                      <Button type="submit" variant="outline" size="sm" disabled={createGoalMutation.isPending}>
                        <Plus className="h-4 w-4" />
                        Adicionar Meta
                      </Button>
                    </form>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
