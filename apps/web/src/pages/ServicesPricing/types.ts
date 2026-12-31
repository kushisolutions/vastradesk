import {
  Droplets,
  Flame,
  Footprints,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Wind,
  Zap,
} from 'lucide-react';
import { compressImageToDataUrl as compressImageShared } from '../../lib/imageCompression';

export interface ServicesPricingPageProps {
  tenant?: any;
  onTenantUpdated?: (updated: any) => void;
}

export interface PriceMappingRow {
  id: string;
  isDraftNew?: boolean;
  categoryId?: string;
  categoryName: string;
  categoryNameTe?: string | null;
  garmentTypeId?: string;
  garmentName: string;
  garmentNameTe?: string | null;
  garmentSlug?: string | null;
  imageUrl?: string | null;
  isPopular?: boolean;
  isGarmentEnabled?: boolean;
  serviceName: string;
  serviceNameTe?: string | null;
  basePrice: number;
  isActive: boolean;
}

export interface StoreServiceItem {
  id: string;
  name: string;
  nameTe?: string | null;
  isCore?: boolean;
  isActive: boolean;
}

export interface CatalogCategoryItem {
  id: string;
  name: string;
  nameTe?: string | null;
}

export interface CatalogGarmentTypeItem {
  id: string;
  name: string;
  nameTe?: string | null;
  slug?: string | null;
  imageUrl?: string | null;
  isPopular?: boolean;
  isEnabled?: boolean;
  categoryName: string;
}

export interface ModalServiceRow {
  serviceName: string;
  serviceNameTe?: string | null;
  serviceActive: boolean;
  checked: boolean;
  price: string;
}

export interface BillingRulesSnapshot {
  expressFee: number;
  gstEnabled: boolean;
  gstRate: number;
  gstInclusive: boolean;
  dailyExpressSlotLimit: number;
}

export interface GarmentGroup {
  key: string;
  garmentTypeId?: string;
  garmentName: string;
  garmentNameTe?: string | null;
  garmentSlug?: string | null;
  imageUrl?: string | null;
  categoryId?: string;
  categoryName: string;
  categoryNameTe?: string | null;
  isPopular: boolean;
  isGarmentEnabled: boolean;
  rates: PriceMappingRow[];
  pricedCount: number;
}

export type PageTab = 'PRICING' | 'SERVICES' | 'RULES';
export type CategorySelection = 'POPULAR' | 'ALL' | string;
export type ServiceFilterTab = 'ALL' | 'ON' | 'OFF';

export type PendingConfirmTarget =
  | { kind: 'service'; service: StoreServiceItem }
  | { kind: 'rate'; row: PriceMappingRow }
  | null;

export function makeRateKey(
  categoryName: string,
  garmentName: string,
  serviceName: string,
): string {
  return `${categoryName.trim().toLowerCase()}::${garmentName.trim().toLowerCase()}::${serviceName.trim().toLowerCase()}`;
}

export function makeGarmentGroupKey(categoryName: string, garmentName: string): string {
  return `${categoryName.trim().toLowerCase()}::${garmentName.trim().toLowerCase()}`;
}

function parseExplicitBoolean(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return undefined;
}

export function normalizeServiceActive(raw: any, defaultEnabled = false): boolean {
  const explicit =
    parseExplicitBoolean(raw?.isActive) ??
    parseExplicitBoolean(raw?.active) ??
    parseExplicitBoolean(raw?.enabled);
  return explicit !== undefined ? explicit : defaultEnabled;
}

export function getServiceIcon(serviceName: string) {
  const s = (serviceName || '').toLowerCase();
  if (s.includes('press') || s.includes('iron') || s.includes('steam')) return Flame;
  if (s.includes('wash') || s.includes('fold') || s.includes('starch') || s.includes('softener')) {
    return Droplets;
  }
  if (s.includes('roll') || s.includes('polish') || s.includes('bridal') || s.includes('care')) {
    return Sparkles;
  }
  if (s.includes('shoe')) return Footprints;
  if (s.includes('bag') || s.includes('curtain') || s.includes('carpet') || s.includes('toy')) {
    return ShoppingBag;
  }
  if (s.includes('stitch') || s.includes('alter')) return Scissors;
  if (s.includes('express')) return Zap;
  if (
    s.includes('sanitiz') ||
    s.includes('odor') ||
    s.includes('antiseptic') ||
    s.includes('stain')
  ) {
    return ShieldCheck;
  }
  if (s.includes('dry clean')) return Wind;
  return Tag;
}

export function compressImageToDataUrl(file: File): Promise<string> {
  return compressImageShared(file, {
    maxDim: 640,
    mimeType: 'image/webp',
    quality: 0.85,
    skipIfUnderBytes: 350 * 1024,
    fillBackground: '#FFFFFF',
    fallbackToRawOnError: true,
    readErrorMessage: 'Failed to read image file.',
  });
}
