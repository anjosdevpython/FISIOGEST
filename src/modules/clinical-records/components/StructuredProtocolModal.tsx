import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Calculator } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal, ModalContent } from '@/components/ui/dialog';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/errors';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  STRUCTURED_PROTOCOLS,
  sumProtocolScores,
  type StructuredProtocolDefinition,
} from '@/modules/clinical-records/clinicalProtocols';
import { createMeasurement } from '@/modules/clinical-records/clinicalService';

export function StructuredProtocolModal({
  open,
  onOpenChange,
  patientId,
  clinicalRecordId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientId: string;
  clinicalRecordId: string;
  onSaved?: (msg: string) => void;
}) {
  const { user } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();

  const [protocolId, setProtocolId] = useState<StructuredProtocolDefinition['id']>('berg');
  const [itemScores, setItemScores] = useState<Record<string, number>>({});
  const [tugSeconds, setTugSeconds] = useState('12.5');
  const [bodyRegion, setBodyRegion] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const protocol = STRUCTURED_PROTOCOLS.find((p) => p.id === protocolId) ?? STRUCTURED_PROTOCOLS[0];
  const computedTotal = protocol.items ? sumProtocolScores(itemScores) : Number(tugSeconds || 0);

  const saveMutation = useMutation({
    mutationFn: () => {
      const summaryDetails = protocol.items
        ? protocol.items
            .map((item) => `${item.title}: ${itemScores[item.id] ?? 0}`)
            .join(' | ')
        : `Tempo medido: ${computedTotal} s`;

      return createMeasurement({
        professionalId: profId,
        clinicalRecordId,
        patientId,
        values: {
          measured_at: new Date().toISOString().slice(0, 16),
          category: protocol.category,
          scale_name: protocol.scaleName,
          numeric_value: computedTotal,
          max_scale_value: protocol.maxScore,
          unit: protocol.unit,
          body_region: bodyRegion || undefined,
          category_note_type: 'observed_result',
          notes: notes ? `${notes} (${summaryDetails})` : summaryDetails,
        },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['measurements', profId, patientId] });
      void queryClient.invalidateQueries({ queryKey: ['measurements', profId] });
      setItemScores({});
      setNotes('');
      setErrorMsg(null);
      onOpenChange(false);
      onSaved?.(`Protocolo ${protocol.name} (${computedTotal} ${protocol.unit}) registrado.`);
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const handleSelectProtocol = (nextId: StructuredProtocolDefinition['id']) => {
    setProtocolId(nextId);
    setItemScores({});
    setErrorMsg(null);
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent
        title="Aplicar Protocolo Clinico Estruturado"
        description="Calcula o escore total automaticamente e salva como resultado observado na serie historica."
        maxWidthClass="max-w-3xl"
      >
        {errorMsg ? (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorMsg}</div>
        ) : null}

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Protocolo / Escala Padronizada</Label>
              <NativeSelect
                value={protocolId}
                onChange={(e) => handleSelectProtocol(e.target.value as StructuredProtocolDefinition['id'])}
              >
                {STRUCTURED_PROTOCOLS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex items-end justify-between rounded-lg border border-sky-200 bg-sky-50 px-4 py-2">
              <div className="flex items-center gap-2 text-sm text-sky-900">
                <Calculator className="h-4 w-4 text-sky-600" />
                <span>Resultado Total:</span>
              </div>
              <Badge variant="default" className="text-sm">
                {computedTotal}
                {protocol.maxScore ? ` / ${protocol.maxScore}` : ''} {protocol.unit}
              </Badge>
            </div>
          </div>

          <p className="text-xs text-slate-500">{protocol.description}</p>

          {protocol.items ? (
            <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3">
              {protocol.items.map((item) => (
                <div key={item.id} className="grid gap-2 border-b border-slate-100 pb-2 last:border-0 sm:grid-cols-3 sm:items-center">
                  <span className="text-xs font-medium text-slate-800 sm:col-span-2">{item.title}</span>
                  <NativeSelect
                    className="h-8 text-xs"
                    value={String(itemScores[item.id] ?? 0)}
                    onChange={(e) =>
                      setItemScores((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))
                    }
                  >
                    {item.options.map((opt) => (
                      <option key={opt.score} value={opt.score}>
                        {opt.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Tempo cronometrado (segundos)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={tugSeconds}
                  onChange={(e) => setTugSeconds(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Dispositivo auxiliar / Dimidio</Label>
                <Input
                  placeholder="Ex: Sem dispositivo, bengala..."
                  value={bodyRegion}
                  onChange={(e) => setBodyRegion(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <Label>Observacoes da aplicacao</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="secondary" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending ? 'Salvando...' : 'Salvar Resultado do Protocolo'}
            </Button>
          </div>
        </div>
      </ModalContent>
    </Modal>
  );
}
