import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, FileText, Search } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DataTableWrapper, TableBody, TableCell, TableHead, TableHeaderCell } from '@/components/ui/table';
import { formatDate } from '@/lib/formatters';
import { useAuth } from '@/modules/auth/AuthContext';
import { isReassessmentOverdue } from '@/modules/clinical-records/clinicalDomain';
import { listAssessments, listClinicalRecords, listEvolutions } from '@/modules/clinical-records/clinicalService';
import { listPatients } from '@/modules/patients/patientService';

export function ProntuariosPage() {
  const { user } = useAuth();
  const profId = user?.id ?? '';
  const [search, setSearch] = useState('');

  const patientsQuery = useQuery({ queryKey: ['patients', profId], queryFn: () => listPatients(profId), enabled: Boolean(profId) });
  const recordsQuery = useQuery({ queryKey: ['clinical_records', profId], queryFn: () => listClinicalRecords(profId), enabled: Boolean(profId) });
  const assessmentsQuery = useQuery({ queryKey: ['assessments', profId], queryFn: () => listAssessments(profId), enabled: Boolean(profId) });
  const evolutionsQuery = useQuery({ queryKey: ['evolutions', profId], queryFn: () => listEvolutions(profId), enabled: Boolean(profId) });

  const patientMap = useMemo(() => new Map((patientsQuery.data ?? []).map((p) => [p.id, p])), [patientsQuery.data]);

  const rows = useMemo(() => {
    const records = recordsQuery.data ?? [];
    const assessments = assessmentsQuery.data ?? [];
    const evolutions = evolutionsQuery.data ?? [];

    return records
      .map((rec) => {
        const patient = patientMap.get(rec.patient_id);
        if (!patient) return null;
        return {
          record: rec,
          patient,
          assessmentsCount: assessments.filter((a) => a.patient_id === rec.patient_id).length,
          evolutionsCount: evolutions.filter((e) => e.patient_id === rec.patient_id).length,
          overdue: isReassessmentOverdue(rec),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .filter(
        (item) =>
          !search ||
          item.patient.full_name.toLowerCase().includes(search.toLowerCase()) ||
          item.record.record_number.toLowerCase().includes(search.toLowerCase())
      );
  }, [recordsQuery.data, assessmentsQuery.data, evolutionsQuery.data, patientMap, search]);

  if (patientsQuery.isLoading || recordsQuery.isLoading) return <LoadingState label="Carregando prontuarios..." />;
  if (patientsQuery.error || recordsQuery.error) return <ErrorState error={patientsQuery.error || recordsQuery.error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prontuarios Eletronicos"
        subtitle="Acesso centralizado aos prontuarios ativos, avaliacoes iniciais, evolucoes imutaveis e reavaliacoes."
      />

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
        <Input
          placeholder="Buscar por paciente ou numero do prontuario..."
          className="pl-9 bg-white"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Nenhum prontuario disponivel"
          description="Os prontuarios sao criados automaticamente ao cadastrar pacientes."
          action={
            <Button asChild>
              <Link to="/pacientes">Ir para Pacientes</Link>
            </Button>
          }
        />
      ) : (
        <DataTableWrapper>
          <TableHead>
            <tr>
              <TableHeaderCell>Numero</TableHeaderCell>
              <TableHeaderCell>Paciente</TableHeaderCell>
              <TableHeaderCell>Avaliacoes</TableHeaderCell>
              <TableHeaderCell>Evolucoes</TableHeaderCell>
              <TableHeaderCell>Proxima Reavaliacao</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell className="text-right">Acesso</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {rows.map(({ record, patient, assessmentsCount, evolutionsCount, overdue }) => (
              <tr key={record.id}>
                <TableCell className="font-mono text-xs">{record.record_number}</TableCell>
                <TableCell className="font-semibold text-slate-900">{patient.full_name}</TableCell>
                <TableCell>{assessmentsCount}</TableCell>
                <TableCell>{evolutionsCount}</TableCell>
                <TableCell>
                  {record.next_reassessment_date ? (
                    <Badge variant={overdue ? 'warning' : 'neutral'}>
                      {formatDate(record.next_reassessment_date)}
                    </Badge>
                  ) : (
                    '-'
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={record.status === 'active' ? 'success' : 'neutral'}>
                    {record.status === 'active' ? 'Ativo' : record.status === 'discharged' ? 'Alta' : 'Arquivado'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link to={`/pacientes/${patient.id}`}>
                      <FileText className="h-3.5 w-3.5" />
                      Abrir Prontuario
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </TableCell>
              </tr>
            ))}
          </TableBody>
        </DataTableWrapper>
      )}
    </div>
  );
}
