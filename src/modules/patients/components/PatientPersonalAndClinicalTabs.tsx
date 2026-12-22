import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { getErrorMessage } from '@/lib/errors';
import { CONTACT_TYPE_LABELS } from '@/lib/labels';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  archivePatient,
  createPatientContact,
  deletePatientContact,
  patientContactSchema,
  updatePatient,
  type PatientContactValues,
} from '@/modules/patients/patientService';
import type { Patient, PatientContact } from '@/types/database';

export function PatientPersonalTab({
  patient,
  contacts,
}: {
  patient: Patient;
  contacts: PatientContact[];
}) {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [confirmArchive, setConfirmArchive] = useState(false);
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<string | null>(null);

  const [fullName, setFullName] = useState(patient.full_name);
  const [phone, setPhone] = useState(patient.phone);
  const [email, setEmail] = useState(patient.email ?? '');
  const [cpf, setCpf] = useState(patient.cpf ?? '');
  const [birthDate, setBirthDate] = useState(patient.birth_date ?? '');
  const [status, setStatus] = useState(patient.status);
  const [modality, setModality] = useState(patient.modality);
  const [agreedValue, setAgreedValue] = useState(String(patient.agreed_value));
  const [frequency, setFrequency] = useState(patient.attendance_frequency ?? '');
  const [finResp, setFinResp] = useState(patient.financial_responsible_name ?? '');

  const contactForm = useForm<PatientContactValues>({
    resolver: zodResolver(patientContactSchema),
    defaultValues: {
      contact_type: 'emergency',
      full_name: '',
      relationship: '',
      phone: '',
      email: '',
      cpf: '',
      is_primary: false,
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      updatePatient(profId, patient.id, {
        full_name: fullName,
        phone,
        email: email || null,
        cpf: cpf || null,
        birth_date: birthDate || null,
        status,
        modality,
        agreed_value: Number(agreedValue || 0),
        attendance_frequency: frequency || null,
        financial_responsible_name: finResp || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patient', profId, patient.id] });
      void queryClient.invalidateQueries({ queryKey: ['patients', profId] });
      setFeedback('Dados cadastrais atualizados com sucesso.');
    },
    onError: (err) => setFeedback(getErrorMessage(err)),
  });

  const addContactMutation = useMutation({
    mutationFn: (vals: PatientContactValues) => createPatientContact(profId, patient.id, vals),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patient_contacts', profId, patient.id] });
      contactForm.reset();
    },
  });

  const removeContactMutation = useMutation({
    mutationFn: (id: string) => deletePatientContact(profId, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patient_contacts', profId, patient.id] });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => archivePatient(profId, patient.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patients', profId] });
      showToast('Paciente arquivado preservando o prontuario para retencao legal (LGPD).');
      navigate('/pacientes');
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Dados Cadastrais e Administrativos</CardTitle>
          <CardDescription>Atualize informacoes pessoais, modalidade e acordo de atendimento.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {feedback ? (
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-800">{feedback}</div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Nome Completo</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Telefone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>E-mail</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>CPF</Label>
              <Input value={cpf} onChange={(e) => setCpf(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Data de Nascimento</Label>
              <Input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as Patient['status'])}>
                <option value="active">Ativo</option>
                <option value="monitoring">Em Acompanhamento</option>
                <option value="inactive">Inativo</option>
                <option value="discharged">Alta Fisioterapeutica</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label>Modalidade</Label>
              <NativeSelect value={modality} onChange={(e) => setModality(e.target.value as Patient['modality'])}>
                <option value="home_care">Home Care (Domiciliar)</option>
                <option value="ilpi">ILPI / Casa de Repouso</option>
                <option value="private_office">Consultorio Particular</option>
                <option value="insurance">Convenio</option>
                <option value="partnership">Parceria</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label>Valor Acordado (R$)</Label>
              <Input type="number" step="0.01" value={agreedValue} onChange={(e) => setAgreedValue(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Frequencia</Label>
              <Input value={frequency} onChange={(e) => setFrequency(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <Label>Responsavel Financeiro</Label>
              <Input value={finResp} onChange={(e) => setFinResp(e.target.value)} />
            </div>
          </div>

          <Button onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending}>
            {updateMutation.isPending ? 'Salvando...' : 'Salvar Dados Cadastrais'}
          </Button>
        </CardContent>
      </Card>

      {/* Responsavel Legal & Contatos de Emergencia */}
      <Card>
        <CardHeader>
          <CardTitle>Responsavel Legal e Contatos de Emergencia</CardTitle>
          <CardDescription>Registre familiares, cuidadores, responsavel legal e contatos urgentes.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {contacts.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum contato cadastrado para este paciente.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {contacts.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-3 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{c.full_name}</span>
                      <Badge>{CONTACT_TYPE_LABELS[c.contact_type]}</Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      Tel: {c.phone} {c.relationship ? `| Parentesco: ${c.relationship}` : ''}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remover contato"
                    onClick={() => removeContactMutation.mutate(c.id)}
                  >
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={contactForm.handleSubmit((vals) => addContactMutation.mutate(vals))}
            className="grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-4"
          >
            <NativeSelect {...contactForm.register('contact_type')}>
              <option value="emergency">Contato de Emergencia</option>
              <option value="legal_guardian">Responsavel Legal</option>
              <option value="family">Familiar</option>
              <option value="caregiver">Cuidador</option>
            </NativeSelect>
            <Input placeholder="Nome completo *" {...contactForm.register('full_name')} />
            <Input placeholder="Telefone *" {...contactForm.register('phone')} />
            <div className="flex gap-2">
              <Input placeholder="Parentesco / Relacao" {...contactForm.register('relationship')} />
              <Button type="submit" size="sm" disabled={addContactMutation.isPending}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Arquivamento Controlado LGPD */}
      <Card className="border-amber-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-amber-900">
            <Archive className="h-4 w-4 text-amber-600" />
            Arquivamento e Retencao Legal (LGPD)
          </CardTitle>
          <CardDescription>
            O prontuario clinico nao e destruido fisicamente para cumprir o prazo legal de guarda (configurado:{' '}
            {Number(profile?.preferences?.retention_years ?? 20)} anos). O paciente e marcado como inativo e ocultado
            das listas ativas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!confirmArchive ? (
            <Button variant="outline" size="sm" onClick={() => setConfirmArchive(true)}>
              <Archive className="h-4 w-4 text-amber-700" />
              Arquivar Paciente
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
              <span className="text-amber-900">Confirmar arquivamento de {patient.full_name}?</span>
              <Button
                size="sm"
                variant="destructive"
                disabled={archiveMutation.isPending}
                onClick={() => archiveMutation.mutate()}
              >
                {archiveMutation.isPending ? 'Arquivando...' : 'Confirmar Arquivamento'}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setConfirmArchive(false)}>
                Cancelar
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function PatientClinicalHistoryTab({ patient }: { patient: Patient }) {
  const { user } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<string | null>(null);

  const [diagnosis, setDiagnosis] = useState(patient.medical_diagnosis ?? '');
  const [complaint, setComplaint] = useState(patient.chief_complaint ?? '');
  const [history, setHistory] = useState(patient.clinical_history ?? '');
  const [comorbidities, setComorbidities] = useState(patient.comorbidities ?? '');
  const [surgeries, setSurgeries] = useState(patient.previous_surgeries ?? '');
  const [medications, setMedications] = useState(patient.medications ?? '');
  const [allergies, setAllergies] = useState(patient.allergies ?? '');
  const [restrictions, setRestrictions] = useState(patient.medical_restrictions ?? '');
  const [physioHistory, setPhysioHistory] = useState(patient.physio_history ?? '');
  const [limitations, setLimitations] = useState(patient.functional_limitations ?? '');
  const [objectives, setObjectives] = useState(patient.therapeutic_objectives ?? '');

  const mutation = useMutation({
    mutationFn: () =>
      updatePatient(profId, patient.id, {
        medical_diagnosis: diagnosis || null,
        chief_complaint: complaint || null,
        clinical_history: history || null,
        comorbidities: comorbidities || null,
        previous_surgeries: surgeries || null,
        medications: medications || null,
        allergies: allergies || null,
        medical_restrictions: restrictions || null,
        physio_history: physioHistory || null,
        functional_limitations: limitations || null,
        therapeutic_objectives: objectives || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patient', profId, patient.id] });
      setFeedback('Historico clinico atualizado.');
    },
    onError: (err) => setFeedback(getErrorMessage(err)),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Historico Clinico Base</CardTitle>
        <CardDescription>Informacoes clinicas informadas e restricoes medicas relevantes ao atendimento.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {feedback ? (
          <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-800">{feedback}</div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Diagnostico Medico Informado</Label>
            <Input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Queixa Principal</Label>
            <Input value={complaint} onChange={(e) => setComplaint(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Historico Clinico</Label>
            <Textarea rows={3} value={history} onChange={(e) => setHistory(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Comorbidades</Label>
            <Textarea rows={3} value={comorbidities} onChange={(e) => setComorbidities(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Cirurgias Anteriores</Label>
            <Textarea rows={2} value={surgeries} onChange={(e) => setSurgeries(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Medicamentos Informados</Label>
            <Textarea rows={2} value={medications} onChange={(e) => setMedications(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Alergias Informadas</Label>
            <Input value={allergies} onChange={(e) => setAllergies(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Restricoes Medicas</Label>
            <Input value={restrictions} onChange={(e) => setRestrictions(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Historico Fisioterapeutico</Label>
            <Textarea rows={2} value={physioHistory} onChange={(e) => setPhysioHistory(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Limitacoes Funcionais</Label>
            <Textarea rows={2} value={limitations} onChange={(e) => setLimitations(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Objetivos Terapeuticos</Label>
            <Textarea rows={2} value={objectives} onChange={(e) => setObjectives(e.target.value)} />
          </div>
        </div>

        <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
          {mutation.isPending ? 'Salvando...' : 'Salvar Historico Clinico'}
        </Button>
      </CardContent>
    </Card>
  );
}
