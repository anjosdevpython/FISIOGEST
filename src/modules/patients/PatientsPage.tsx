import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronRight, Plus, Search, UserPlus } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal, ModalContent } from '@/components/ui/dialog';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { DataTableWrapper, TableBody, TableCell, TableHead, TableHeaderCell } from '@/components/ui/table';
import { getErrorMessage } from '@/lib/errors';
import { calculateAge, formatCurrency } from '@/lib/formatters';
import { MODALITY_LABELS, PATIENT_STATUS_LABELS } from '@/lib/labels';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  createPatient,
  listPatients,
  patientFormSchema,
  type PatientFormValues,
} from '@/modules/patients/patientService';
import type { PatientStatus } from '@/types/database';

const STATUS_BADGE_VARIANT: Record<PatientStatus, 'success' | 'neutral' | 'default' | 'warning'> = {
  active: 'success',
  monitoring: 'default',
  inactive: 'neutral',
  discharged: 'warning',
};

export function PatientsPage() {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [modalityFilter, setModalityFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [formError, setFormError] = useState<string | null>(null);

  const patientsQuery = useQuery({
    queryKey: ['patients', profId],
    queryFn: () => listPatients(profId),
    enabled: Boolean(profId),
  });

  const form = useForm<PatientFormValues>({
    resolver: zodResolver(patientFormSchema),
    defaultValues: {
      full_name: '',
      birth_date: '',
      cpf: '',
      phone: '',
      email: '',
      address: { street: '', number: '', neighborhood: '', city: '', state: '', zip_code: '' },
      medical_diagnosis: '',
      chief_complaint: '',
      clinical_history: '',
      comorbidities: '',
      previous_surgeries: '',
      medications: '',
      allergies: '',
      medical_restrictions: '',
      physio_history: '',
      functional_limitations: '',
      therapeutic_objectives: '',
      modality: 'home_care',
      financial_responsible_name: '',
      financial_responsible_contact: '',
      start_date: new Date().toISOString().slice(0, 10),
      attendance_frequency: '2x por semana',
      agreed_value: Number(profile?.preferences?.default_session_value ?? 150),
      status: 'active',
      notes: '',
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: PatientFormValues) => createPatient(profId, values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patients', profId] });
      void queryClient.invalidateQueries({ queryKey: ['clinical_records', profId] });
      form.reset();
      setStep(1);
      setModalOpen(false);
      setFormError(null);
    },
    onError: (err) => {
      setFormError(getErrorMessage(err));
    },
  });

  const filteredPatients = useMemo(() => {
    const list = patientsQuery.data ?? [];
    return list.filter((p) => {
      const matchesSearch =
        !searchTerm ||
        p.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.medical_diagnosis ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.phone.includes(searchTerm);
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
      const matchesModality = modalityFilter === 'all' || p.modality === modalityFilter;
      return matchesSearch && matchesStatus && matchesModality;
    });
  }, [patientsQuery.data, searchTerm, statusFilter, modalityFilter]);

  const handleNextStep = async () => {
    if (step === 1) {
      const valid = await form.trigger(['full_name', 'phone', 'email']);
      if (valid) setStep(2);
    } else if (step === 2) {
      setStep(3);
    }
  };

  if (patientsQuery.isLoading) return <LoadingState label="Carregando pacientes..." />;
  if (patientsQuery.error) return <ErrorState error={patientsQuery.error} onRetry={() => patientsQuery.refetch()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gestao de Pacientes"
        subtitle="Cadastro completo com dados pessoais, clinicos, administrativos e prontuario individual."
        actions={
          <Button
            onClick={() => {
              setStep(1);
              setFormError(null);
              setModalOpen(true);
            }}
          >
            <UserPlus className="h-4 w-4" />
            Novo Paciente
          </Button>
        }
      />

      {/* Filtros */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Buscar por nome, telefone ou diagnostico..."
            className="pl-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <NativeSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">Todos os status</option>
          <option value="active">Ativo</option>
          <option value="monitoring">Em Acompanhamento</option>
          <option value="inactive">Inativo</option>
          <option value="discharged">Alta Fisioterapeutica</option>
        </NativeSelect>
        <NativeSelect value={modalityFilter} onChange={(e) => setModalityFilter(e.target.value)}>
          <option value="all">Todas as modalidades</option>
          <option value="home_care">Home Care (Domiciliar)</option>
          <option value="ilpi">ILPI / Casa de Repouso</option>
          <option value="private_office">Consultorio Particular</option>
          <option value="insurance">Convenio</option>
          <option value="partnership">Parceria</option>
        </NativeSelect>
      </div>

      {filteredPatients.length === 0 ? (
        <EmptyState
          title="Nenhum paciente encontrado"
          description="Cadastre seu primeiro paciente ou ajuste os filtros de busca."
          action={
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Cadastrar Paciente
            </Button>
          }
        />
      ) : (
        <DataTableWrapper>
          <TableHead>
            <tr>
              <TableHeaderCell>Paciente</TableHeaderCell>
              <TableHeaderCell>Modalidade</TableHeaderCell>
              <TableHeaderCell>Diagnostico / Queixa</TableHeaderCell>
              <TableHeaderCell>Valor Acordado</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell className="text-right">Perfil</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {filteredPatients.map((patient) => {
              const age = calculateAge(patient.birth_date);
              return (
                <tr key={patient.id} className="hover:bg-slate-50/70">
                  <TableCell>
                    <Link to={`/pacientes/${patient.id}`} className="font-semibold text-sky-700 hover:underline">
                      {patient.full_name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {patient.phone}
                      {age !== null ? ` | ${age} anos` : ''}
                    </p>
                  </TableCell>
                  <TableCell>{MODALITY_LABELS[patient.modality]}</TableCell>
                  <TableCell className="max-w-xs truncate">
                    {patient.medical_diagnosis || patient.chief_complaint || '-'}
                  </TableCell>
                  <TableCell>{formatCurrency(patient.agreed_value)}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE_VARIANT[patient.status]}>
                      {PATIENT_STATUS_LABELS[patient.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link to={`/pacientes/${patient.id}`}>
                        Abrir Prontuario
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </TableCell>
                </tr>
              );
            })}
          </TableBody>
        </DataTableWrapper>
      )}

      {/* Modal Formulario por Etapas */}
      <Modal open={modalOpen} onOpenChange={setModalOpen}>
        <ModalContent
          title="Cadastrar Novo Paciente"
          description={`Etapa ${step} de 3 — ${
            step === 1 ? 'Dados Pessoais e Endereco' : step === 2 ? 'Dados Clinicos' : 'Dados Administrativos'
          }`}
          maxWidthClass="max-w-3xl"
        >
          <div className="mb-4 flex gap-2">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 flex-1 rounded-full ${idx <= step ? 'bg-sky-600' : 'bg-slate-200'}`}
              />
            ))}
          </div>

          {formError ? (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          ) : null}

          <form onSubmit={form.handleSubmit((vals) => createMutation.mutate(vals))} className="space-y-4">
            {step === 1 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="p-name">Nome Completo *</Label>
                  <Input id="p-name" {...form.register('full_name')} />
                  {form.formState.errors.full_name ? (
                    <p className="text-xs text-red-600">{form.formState.errors.full_name.message}</p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-birth">Data de Nascimento</Label>
                  <Input id="p-birth" type="date" {...form.register('birth_date')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-cpf">CPF (opcional)</Label>
                  <Input id="p-cpf" placeholder="000.000.000-00" {...form.register('cpf')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-phone">Telefone / WhatsApp *</Label>
                  <Input id="p-phone" placeholder="(11) 99999-9999" {...form.register('phone')} />
                  {form.formState.errors.phone ? (
                    <p className="text-xs text-red-600">{form.formState.errors.phone.message}</p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-email">E-mail</Label>
                  <Input id="p-email" type="email" {...form.register('email')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-street">Logradouro</Label>
                  <Input id="p-street" {...form.register('address.street')} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="p-num">Numero</Label>
                    <Input id="p-num" {...form.register('address.number')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-city">Cidade</Label>
                    <Input id="p-city" {...form.register('address.city')} />
                  </div>
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="p-diag">Diagnostico Medico Informado</Label>
                  <Input id="p-diag" {...form.register('medical_diagnosis')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-complaint">Queixa Principal</Label>
                  <Input id="p-complaint" {...form.register('chief_complaint')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-comorb">Comorbidades</Label>
                  <Textarea id="p-comorb" rows={2} {...form.register('comorbidities')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-meds">Medicamentos Informados</Label>
                  <Textarea id="p-meds" rows={2} {...form.register('medications')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-allergies">Alergias Informadas</Label>
                  <Input id="p-allergies" {...form.register('allergies')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-restr">Restricoes Medicas</Label>
                  <Input id="p-restr" {...form.register('medical_restrictions')} />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="p-obj">Objetivos Terapeuticos</Label>
                  <Textarea id="p-obj" rows={2} {...form.register('therapeutic_objectives')} />
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="p-mod">Modalidade de Atendimento</Label>
                  <NativeSelect id="p-mod" {...form.register('modality')}>
                    <option value="home_care">Home Care (Domiciliar)</option>
                    <option value="ilpi">ILPI / Casa de Repouso</option>
                    <option value="private_office">Consultorio Particular</option>
                    <option value="insurance">Convenio</option>
                    <option value="partnership">Parceria</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-status">Status do Acompanhamento</Label>
                  <NativeSelect id="p-status" {...form.register('status')}>
                    <option value="active">Ativo</option>
                    <option value="monitoring">Em Acompanhamento</option>
                    <option value="inactive">Inativo</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-start">Data de Inicio</Label>
                  <Input id="p-start" type="date" {...form.register('start_date')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-freq">Frequencia de Atendimento</Label>
                  <Input id="p-freq" placeholder="Ex: 2x por semana" {...form.register('attendance_frequency')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-val">Valor Acordado (R$)</Label>
                  <Input id="p-val" type="number" step="0.01" {...form.register('agreed_value', { valueAsNumber: true })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-fin-resp">Responsavel Financeiro</Label>
                  <Input id="p-fin-resp" {...form.register('financial_responsible_name')} />
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <div>
                {step > 1 ? (
                  <Button type="button" variant="outline" onClick={() => setStep((s) => (s === 3 ? 2 : 1))}>
                    Voltar
                  </Button>
                ) : null}
              </div>
              <div className="flex gap-2">
                {step < 3 ? (
                  <Button type="button" onClick={handleNextStep}>
                    Proxima Etapa
                  </Button>
                ) : (
                  <Button type="submit" variant="secondary" disabled={createMutation.isPending}>
                    {createMutation.isPending ? 'Salvando...' : 'Salvar Paciente'}
                  </Button>
                )}
              </div>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
