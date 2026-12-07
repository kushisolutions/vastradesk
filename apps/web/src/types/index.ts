export type UserRole = 'SUPER_ADMIN' | 'OWNER' | 'STAFF';
export type OrderStatus = 'RECEIVED' | 'IN_PROCESS' | 'READY' | 'DELIVERED' | 'CANCELLED';
export type ReportRange = 'today' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

export interface AuthUser {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  tenantId: string | null;
  storeName: string;
  storeCode: string;
  upiVpa: string;
}

export interface ServiceItem {
  id: string;
  category: string;
  itemName: string;
  serviceType: string;
  basePrice: number;
  isActive: boolean;
}

export interface OrderItem {
  id: string;
  serviceId: string;
  itemName: string;
  serviceType: string;
  quantity: number;
  unitPrice: number;
  tagCode: string;
  damagePhotoUrl?: string;
  itemNotes?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  publicToken: string;
  customerName: string;
  customerPhone: string;
  status: OrderStatus;
  rackLocation?: string;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  paymentMode?: 'CASH' | 'UPI';
  expectedDeliveryAt: string;
  createdAt: string;
  items: OrderItem[];
}

export interface StaffMember {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface StoreReport {
  range: ReportRange;
  from: string;
  to: string;
  ordersCount: number;
  deliveredCount: number;
  totalSalesBilled: number;
  cashCollected: number;
  upiCollected: number;
  totalCollected: number;
  activeOrdersCount: number;
  pendingDuesTotal: number;
  statusBreakdown: Record<OrderStatus, number>;
  unclaimedOver30Days: {
    id: string;
    orderNumber: string;
    rackLocation?: string;
    customerName: string;
    customerPhone: string;
    totalAmount: number;
    readySince: string;
  }[];
}

export interface TenantSummary {
  id: string;
  storeCode: string;
  name: string;
  phone: string;
  upiVpa: string;
  planTier: 'STARTER' | 'PRO';
  waUsedCurrent: number;
  waQuotaMonthly: number;
  status: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
  ordersCount: number;
  isChurnRisk?: boolean;
}

export interface CreatedStoreCredentials {
  storeCode: string;
  storeName: string;
  ownerName: string;
  loginPhone: string;
  defaultPassword: string;
}
