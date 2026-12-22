import { z } from 'zod';
import { AppError, normalizeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types/database';

export const profileSettingsSchema = z.object({
  full_name: z.string().min(3, 'Nome completo e obrigatorio.'),
  cpf_cnpj: z.string().optional().nullable(),
  crefito: z.string().min(4, 'CREFITO e obrigatorio.'),
  phone: z.string().optional().nullable(),
  email: z.string().email('E-mail invalido.').optional().or(z.literal('')).nullable(),
  address: z.object({
    street: z.string().optional(),
    number: z.string().optional(),
    neighborhood: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    zip_code: z.string().optional(),
  }),
  bank_details: z.object({
    bank_name: z.string().optional(),
    agency: z.string().optional(),
    account: z.string().optional(),
    account_type: z.string().optional(),
    pix_key: z.string().optional(),
  }),
  preferences: z.object({
    default_duration_minutes: z.number().int().min(15).max(240),
    default_session_value: z.number().min(0),
    reassessment_interval_days: z.number().int().min(7).max(365),
    report_primary_color: z.string(),
    report_secondary_color: z.string(),
    report_footer_text: z.string(),
    retention_years: z.number().int().min(5).max(30),
  }),
});

export type ProfileSettingsValues = z.infer<typeof profileSettingsSchema>;

export async function updateProfessionalProfile(
  professionalId: string,
  values: ProfileSettingsValues
): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: values.full_name,
      cpf_cnpj: values.cpf_cnpj || null,
      crefito: values.crefito,
      phone: values.phone || null,
      email: values.email || null,
      address: values.address,
      bank_details: values.bank_details,
      preferences: values.preferences,
    })
    .eq('id', professionalId)
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as Profile;
}

export async function uploadProfessionalAsset(params: {
  professionalId: string;
  assetKind: 'logo' | 'signature';
  file: File;
}): Promise<string> {
  if (params.file.size > 2 * 1024 * 1024) {
    throw new AppError('Imagem deve ter no maximo 2 MB.', 'ASSET_TOO_LARGE', 400);
  }

  const ext = params.file.name.split('.').pop() || 'png';
  const storagePath = `${params.professionalId}/${params.assetKind}-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('professional-assets')
    .upload(storagePath, params.file, {
      contentType: params.file.type,
      upsert: true,
    });

  if (uploadError) throw normalizeError(uploadError);

  const updateCol = params.assetKind === 'logo' ? { logo_path: storagePath } : { signature_path: storagePath };
  const { error: dbError } = await supabase.from('profiles').update(updateCol).eq('id', params.professionalId);
  if (dbError) throw normalizeError(dbError);

  return storagePath;
}

export async function getAssetDataUrl(bucket: string, path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60);
  if (error || !data?.signedUrl) return null;

  try {
    const response = await fetch(data.signedUrl);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
