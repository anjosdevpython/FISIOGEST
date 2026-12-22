import { useMemo, useState } from 'react';
import { ArrowRight, GitCompare } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label, NativeSelect } from '@/components/ui/input';
import { DataTableWrapper, TableBody, TableCell, TableHead, TableHeaderCell } from '@/components/ui/table';
import { formatDateTime } from '@/lib/formatters';
import { ASSESSMENT_TYPE_LABELS } from '@/lib/labels';
import { compareAssessments } from '@/modules/clinical-records/clinicalProtocols';
import type { Assessment } from '@/types/database';

export function AssessmentComparator({ assessments }: { assessments: Assessment[] }) {
  // assessments vem ordenado DESC (mais recente primeiro)
  const [baseId, setBaseId] = useState<string>(() => assessments[assessments.length - 1]?.id ?? '');
  const [targetId, setTargetId] = useState<string>(() => assessments[0]?.id ?? '');

  const effectiveBaseId = assessments.some((a) => a.id === baseId)
    ? baseId
    : assessments[assessments.length - 1]?.id ?? '';
  const effectiveTargetId = assessments.some((a) => a.id === targetId) ? targetId : assessments[0]?.id ?? '';

  const baseAssessment = assessments.find((a) => a.id === effectiveBaseId) ?? null;
  const targetAssessment = assessments.find((a) => a.id === effectiveTargetId) ?? null;

  const comparison = useMemo(() => {
    if (!baseAssessment || !targetAssessment) return null;
    return compareAssessments(baseAssessment, targetAssessment);
  }, [baseAssessment, targetAssessment]);

  if (assessments.length < 2) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-sky-600" />
            Comparador Lado a Lado de Avaliacoes
          </CardTitle>
          <CardDescription>
            Registre ao menos 2 avaliacoes (ex.: Inicial e Reavaliacao) para comparar a evolucao lado a lado.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-sky-600" />
              Comparador Lado a Lado de Avaliacoes
            </CardTitle>
            <CardDescription>Compare diretamente qualquer par de avaliacoes do paciente.</CardDescription>
          </div>
          {comparison?.painDelta !== null && comparison?.painDelta !== undefined ? (
            <Badge variant={comparison.painDelta <= 0 ? 'success' : 'warning'}>
              Variacao EVA Dor: {comparison.painDelta > 0 ? `+${comparison.painDelta}` : comparison.painDelta} pts
            </Badge>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-11 items-end">
          <div className="space-y-1 sm:col-span-5">
            <Label>Avaliacao Base (Anterior)</Label>
            <NativeSelect value={effectiveBaseId} onChange={(e) => setBaseId(e.target.value)}>
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {ASSESSMENT_TYPE_LABELS[a.assessment_type]} — {formatDateTime(a.assessment_date)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="hidden sm:flex sm:col-span-1 justify-center pb-2 text-slate-400">
            <ArrowRight className="h-4 w-4" />
          </div>
          <div className="space-y-1 sm:col-span-5">
            <Label>Avaliacao Comparativa (Recente)</Label>
            <NativeSelect value={effectiveTargetId} onChange={(e) => setTargetId(e.target.value)}>
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {ASSESSMENT_TYPE_LABELS[a.assessment_type]} — {formatDateTime(a.assessment_date)}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        {comparison ? (
          <DataTableWrapper>
            <TableHead>
              <tr>
                <TableHeaderCell>Dominio Clinico</TableHeaderCell>
                <TableHeaderCell>Avaliacao Base</TableHeaderCell>
                <TableHeaderCell>Avaliacao Comparativa</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {comparison.rows.map((row) => (
                <tr key={row.domain} className={row.changed ? 'bg-sky-50/40' : undefined}>
                  <TableCell className="font-medium text-slate-900">{row.domain}</TableCell>
                  <TableCell className="text-slate-600">{row.valueA}</TableCell>
                  <TableCell className={row.changed ? 'font-medium text-sky-800' : 'text-slate-600'}>
                    {row.valueB}
                  </TableCell>
                </tr>
              ))}
            </TableBody>
          </DataTableWrapper>
        ) : null}
      </CardContent>
    </Card>
  );
}
