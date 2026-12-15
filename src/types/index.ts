export type StaffRole = 'owner' | 'admin' | 'manager' | 'kitchen' | 'waiter' | 'cashier';

export type FoodType = 'veg' | 'nonVeg';

export type OrderStatus =
  | 'new'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'completed'
  | 'cancelled';

export type PaymentStatus =
  | 'pending'
  | 'unverified'
  | 'paid'
  | 'partially_paid'
  | 'refunded';

export type PaymentMethod = 'upi' | 'cash' | 'card_offline' | 'other';

export type TableSessionStatus = 'open' | 'closed';

export type SessionBillingStatus = 'not_requested' | 'bill_requested' | 'paid';

export type ServiceRequestType =
  | 'call_waiter'
  | 'water'
  | 'bill'
  | 'cutlery'
  | 'cleaning'
  | 'other';

export type ServiceRequestStatus =
  | 'pending'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type TableStatus = 'available' | 'occupied' | 'reserved' | 'cleaning';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  restaurantIds: string[];
  defaultRestaurantId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Restaurant {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  logoUrl: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  cuisineType: string;
  openingHours: string;
  currency: string;
  timezone: string;
  gstEnabled: boolean;
  gstRate: number;
  serviceChargeEnabled: boolean;
  serviceChargeRate: number;
  upiId: string;
  upiPayeeName: string;
  upiInstructions: string;
  accentColor: string;
  themeMode: 'warm-ivory' | 'midnight-gold';
  isActive: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantMember {
  uid: string;
  email: string;
  name: string;
  role: StaffRole;
  isActive: boolean;
  inviteCode?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface StaffInvite {
  id: string;
  restaurantId: string;
  restaurantName: string;
  email: string;
  name: string;
  role: Exclude<StaffRole, 'owner'>;
  inviteCode: string;
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
  createdAt: string;
}

export interface MenuCategory {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface MenuVariant {
  id: string;
  name: string;
  priceDelta: number;
}

export interface MenuAddon {
  id: string;
  name: string;
  price: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  foodType?: FoodType;
  isVeg: boolean;
  isAvailable: boolean;
  isBestseller: boolean;
  isRecommended: boolean;
  prepTimeMins: number;
  variants: MenuVariant[];
  addons: MenuAddon[];
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantTable {
  id: string;
  restaurantId: string;
  tableCode: string;
  tableNumber: string;
  name: string;
  capacity: number;
  location: string;
  status: TableStatus;
  isActive: boolean;
  qrToken: string;
  currentOrderId?: string;
  activeSessionId?: string;
  activeSessionCode?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TableTokenLookup {
  restaurantId: string;
  tableId: string;
  tableCode: string;
  tableNumber: string;
  tableName: string;
  isActive: boolean;
  activeSessionId?: string;
  activeSessionCode?: string;
  tableStatus?: TableStatus;
}

export interface OrderLineItem {
  menuItemId: string;
  name: string;
  categoryId: string;
  unitPrice: number;
  quantity: number;
  foodType?: FoodType;
  isVeg: boolean;
  selectedVariant?: MenuVariant;
  selectedAddons: MenuAddon[];
  specialInstructions?: string;
  lineTotal: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  restaurantId: string;
  tableId: string;
  tableCode: string;
  tableNumber: string;
  tableToken: string;
  sessionId?: string;
  sessionCode?: string;
  customerUid: string;
  customerName?: string;
  customerPhone?: string;
  items: OrderLineItem[];
  subtotal: number;
  gstRateSnapshot: number;
  gstAmount: number;
  serviceChargeRateSnapshot: number;
  serviceChargeAmount: number;
  discountAmount: number;
  totalAmount: number;
  estimatedPrepMins: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TableSession {
  id: string;
  sessionCode: string;
  restaurantId: string;
  tableId: string;
  tableCode: string;
  tableNumber: string;
  tableName: string;
  tableToken: string;
  status: TableSessionStatus;
  billingStatus: SessionBillingStatus;
  billId?: string;
  billNumber?: string;
  orderIds: string[];
  orderCount: number;
  totalAmount: number;
  customerName?: string;
  customerPhone?: string;
  startedAt: string;
  billRequestedAt?: string;
  closedAt?: string;
  paidAt?: string;
  closedByUid?: string;
  closedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConsolidatedBillOrderSummary {
  orderId: string;
  orderNumber: string;
  itemSummary: string;
  itemCount: number;
  subtotal: number;
  gstAmount: number;
  serviceChargeAmount: number;
  discountAmount: number;
  totalAmount: number;
  status: OrderStatus;
  createdAt: string;
}

export interface ConsolidatedBill {
  id: string;
  billNumber: string;
  restaurantId: string;
  sessionId: string;
  sessionCode: string;
  tableId: string;
  tableNumber: string;
  tableToken: string;
  orderIds: string[];
  orderNumbers: string[];
  orderSummaries: ConsolidatedBillOrderSummary[];
  items: OrderLineItem[];
  subtotal: number;
  orderDiscountAmount: number;
  sessionDiscountAmount: number;
  discountAmount: number;
  gstRateSnapshot: number;
  gstAmount: number;
  serviceChargeRateSnapshot: number;
  serviceChargeAmount: number;
  totalAmount: number;
  status: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paymentId?: string;
  upiReferenceId?: string;
  paidAt?: string;
  paidByUid?: string;
  paidByName?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SequenceCounter {
  restaurantId: string;
  dateKey: string;
  orderSeq: number;
  sessionSeq: number;
  billSeq: number;
  lastTableId?: string;
  lastTableToken?: string;
  updatedAt: string;
}

export interface ServiceRequest {
  id: string;
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  tableToken: string;
  customerUid: string;
  type: ServiceRequestType;
  message?: string;
  status: ServiceRequestStatus;
  handledBy?: string;
  handledByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  restaurantId: string;
  orderId: string;
  orderNumber: string;
  sessionId?: string;
  sessionCode?: string;
  billId?: string;
  billNumber?: string;
  tableId: string;
  tableNumber: string;
  tableToken?: string;
  customerUid?: string;
  method: PaymentMethod;
  amount: number;
  tipAmount: number;
  discountAmount: number;
  taxAmount: number;
  serviceChargeAmount: number;
  splitCount?: number;
  upiReferenceId?: string;
  status: PaymentStatus;
  verifiedBy?: string;
  verifiedByName?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRecord {
  id: string;
  restaurantId: string;
  name: string;
  phone?: string;
  totalOrders: number;
  totalSpend: number;
  lastOrderAt: string;
}

export interface StaffActivity {
  id: string;
  restaurantId: string;
  actorUid: string;
  actorName: string;
  action: string;
  targetId?: string;
  details: string;
  createdAt: string;
}

export interface CartItem {
  cartKey: string;
  menuItem: MenuItem;
  foodType?: FoodType;
  quantity: number;
  selectedVariant?: MenuVariant;
  selectedAddons: MenuAddon[];
  specialInstructions: string;
  unitTotal: number;
}
