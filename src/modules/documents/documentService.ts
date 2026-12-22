import { AppError, normalizeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { ClinicalDocument, DocumentType } from '@/types/database';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (respeita limites gratuitos do Supabase Storage)
const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);

export async function listDocuments(professionalId: string, patientId?: string): Promise<ClinicalDocument[]> {
  let query = supabase
    .from('documents')
    .select('*')
    .eq('professional_id', professionalId)
    .order('created_at', { ascending: false });

  if (patientId) {
    query = query.eq('patient_id', patientId);
  }

  const { data, error } = await query;
  if (error) throw normalizeError(error);
  return (data ?? []) as ClinicalDocument[];
}

export async function uploadPrivateDocument(params: {
  professionalId: string;
  patientId?: string;
  institutionId?: string;
  documentType: DocumentType;
  title: string;
  file: File;
}): Promise<ClinicalDocument> {
  if (params.file.size > MAX_FILE_SIZE_BYTES) {
    throw new AppError('Arquivo excede o limite de 5 MB.', 'FILE_TOO_LARGE', 400);
  }
  if (!ALLOWED_MIME_TYPES.has(params.file.type)) {
    throw new AppError('Tipo de arquivo nao permitido. Envie PDF, PNG, JPG ou WEBP.', 'INVALID_MIME_TYPE', 400);
  }

  const safeFileName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const folder = params.patientId ? `patients/${params.patientId}` : 'general';
  // Primeiro segmento do path deve ser professionalId para passar na RLS do Storage
  const storagePath = `${params.professionalId}/${folder}/${Date.now()}-${safeFileName}`;

  const { error: uploadError } = await supabase.storage
    .from('clinical-documents')
    .upload(storagePath, params.file, {
      contentType: params.file.type,
      upsert: false,
    });

  if (uploadError) throw normalizeError(uploadError);

  const { data, error } = await supabase
    .from('documents')
    .insert({
      professional_id: params.professionalId,
      patient_id: params.patientId || null,
      institution_id: params.institutionId || null,
      document_type: params.documentType,
      title: params.title,
      storage_bucket: 'clinical-documents',
      storage_path: storagePath,
      mime_type: params.file.type,
      file_size_bytes: params.file.size,
      is_generated_pdf: false,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as ClinicalDocument;
}

export async function getTemporarySignedDocumentUrl(params: {
  professionalId: string;
  document: ClinicalDocument;
  expiresInSeconds?: number;
}): Promise<string> {
  const { data, error } = await supabase.storage
    .from(params.document.storage_bucket)
    .createSignedUrl(params.document.storage_path, params.expiresInSeconds ?? 60);

  if (error) throw normalizeError(error);

  await supabase.from('audit_logs').insert({
    professional_id: params.professionalId,
    actor_id: params.professionalId,
    table_name: 'documents',
    record_id: params.document.id,
    action: 'VIEW_DOCUMENT',
    metadata: { title: params.document.title, storage_path: params.document.storage_path },
  });

  return data.signedUrl;
}

export async function deletePrivateDocument(professionalId: string, doc: ClinicalDocument): Promise<void> {
  await supabase.storage.from(doc.storage_bucket).remove([doc.storage_path]);
  const { error } = await supabase
    .from('documents')
    .delete()
    .eq('id', doc.id)
    .eq('professional_id', professionalId);

  if (error) throw normalizeError(error);
}
