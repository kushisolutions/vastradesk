import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { R2StorageService } from '../../common/storage/r2.service';

export function sanitizeProofPhotoUrl(raw?: string | null): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;
  if (
    val.startsWith('https://') ||
    val.startsWith('http://') ||
    val.startsWith('/api/v1/public/media/')
  ) {
    return val.slice(0, 1000);
  }
  return null;
}

export function mergeTaskNotes(existing: string | null | undefined, riderNote: string): string {
  const clean = riderNote.trim().slice(0, 500);
  if (!clean) return existing || '';
  const prev = String(existing || '').trim();
  const tagged = `Pickup note: ${clean}`;
  if (!prev) return tagged;
  if (prev.includes(clean)) return prev;
  return `${prev} · ${tagged}`.slice(0, 800);
}

export function mergeOrderNotes(existing: string | null | undefined, riderNote: string): string {
  const clean = riderNote.trim().slice(0, 500);
  if (!clean) return existing || '';
  const prev = String(existing || '').trim();
  const tagged = `Collection note: ${clean}`;
  if (!prev || /^Doorstep pickup\s*\(/i.test(prev)) {
    return tagged;
  }
  if (prev.includes(clean)) return prev;
  return `${prev} · ${tagged}`.slice(0, 1000);
}

export function appendOrderProofPhoto(
  existingPhotos: unknown,
  photoUrl: string | null,
  note?: string,
): Array<{ url: string; note?: string; uploadedAt?: string }> | undefined {
  if (!photoUrl) return undefined;
  const list = Array.isArray(existingPhotos)
    ? existingPhotos
        .filter((p: any) => p && typeof p.url === 'string' && p.url.trim().length > 0)
        .map((p: any) => ({
          url: String(p.url).trim(),
          ...(p.note ? { note: String(p.note) } : {}),
          ...(p.uploadedAt ? { uploadedAt: String(p.uploadedAt) } : {}),
        }))
    : [];

  if (list.some((p) => p.url === photoUrl)) {
    return list;
  }

  const cleanNote = String(note || '').trim();
  return [
    ...list,
    {
      url: photoUrl,
      note: cleanNote ? `Pickup proof: ${cleanNote.slice(0, 180)}` : 'Doorstep pickup proof',
      uploadedAt: new Date().toISOString(),
    },
  ].slice(0, 8);
}

export async function savePickupProofPhoto(params: {
  prisma: PrismaService;
  r2Storage?: R2StorageService;
  req: any;
  tenantId: string;
  dataUrl?: string;
  fileName?: string;
}): Promise<{ url: string; storage: 'r2' | 'db' }> {
  const raw = String(params.dataUrl || '').trim();
  const match = raw.match(
    /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i,
  );
  if (!match) {
    throw new BadRequestException('Please upload a valid JPEG, PNG, or WebP image.');
  }

  const mimeType =
    match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    throw new BadRequestException('Image must be smaller than 2 MB.');
  }

  if (params.r2Storage) {
    const presign = await params.r2Storage
      .createPresignedUpload(params.tenantId, mimeType)
      .catch(() => null);
    if (presign?.configured && presign.uploadUrl && presign.publicUrl) {
      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: buffer,
      });
      if (putRes.ok) {
        return { url: presign.publicUrl, storage: 'r2' };
      }
    }
  }

  const asset = await (params.prisma as any).mediaAsset.create({
    data: {
      tenantId: params.tenantId,
      mimeType,
      fileName: (params.fileName || 'pickup-proof.jpg').slice(0, 120),
      data: buffer,
    },
    select: { id: true },
  });

  const configuredApiBase = (process.env.API_PUBLIC_URL || '').trim().replace(/\/$/, '');
  const hostHeader =
    params.req?.headers?.['x-forwarded-host'] ||
    params.req?.headers?.host ||
    `localhost:${process.env.PORT || 4000}`;
  const protoHeader =
    params.req?.headers?.['x-forwarded-proto'] || params.req?.protocol || 'http';
  const baseUrl = configuredApiBase || `${protoHeader}://${hostHeader}`;

  return {
    url: `${baseUrl}/api/v1/public/media/${asset.id}`,
    storage: 'db',
  };
}
