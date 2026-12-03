/** Shapes returned by the JSON API (dates arrive as ISO strings). */

export interface UserMini {
  id: string;
  name: string;
}

export interface CustomerDTO {
  id: string;
  code: string;
  name: string;
  company: string;
  contactName: string;
  phone: string;
  email: string;
  wechat: string;
  country: string;
  address: string;
  source: string;
  tags: string;
  level: string;
  status: string;
  remark: string;
  ownerId: string | null;
  owner?: UserMini | null;
  createdBy?: UserMini | null;
  lastFollowUpAt: string | null;
  nextFollowUpAt: string | null;
  lastContactAt: string | null;
  overdueDays: number;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InquiryDTO {
  id: string;
  inquiryNo: string;
  customerId: string;
  inquiryAt: string;
  source: string;
  productRequirement: string;
  quantity: string;
  targetPrice: number | null;
  quotedAmount: number | null;
  quotedCurrency: string;
  quoteStatus: string;
  followUpStatus: string;
  priority: string;
  ownerId: string | null;
  owner?: UserMini | null;
  remark: string;
  nextFollowUpAt: string | null;
  orderId: string | null;
  order?: { id: string; orderNo: string; status: string } | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface TrackingEventDTO {
  id: string;
  logisticsOrderId: string;
  shipmentId: string | null;
  eventAt: string;
  status: string;
  location: string;
  description: string;
  source: string;
  isMilestone: boolean;
  createdAt: string;
}

export interface AttachmentDTO {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  size: number;
  kind: string;
}

export interface OrderItemDTO {
  id: string;
  name: string;
  description: string;
  sku: string;
  quantity: number;
  unit: string;
  unitWeightKg: number | null;
  totalWeightKg: number | null;
  volumeCbm: number | null;
  packageCount: number | null;
  declaredValue: number | null;
  currency: string;
  hsCode: string;
  imageUrl: string;
  imageAttachmentId: string | null;
  imageAttachment?: AttachmentDTO | null;
  remark: string;
  updatedAt: string;
}

export interface LogisticsOrderDTO {
  id: string;
  loNo: string;
  customerId: string;
  orderMasterId: string | null;
  mode: string;
  origin: string;
  destination: string;
  forwarder: string;
  freightCost: number | null;
  currency: string;
  status: string;
  quoteNo: string;
  etd: string | null;
  eta: string | null;
  actualArrival: string | null;
  containerNo: string;
  blNo: string;
  trackingNo: string;
  trackingUrl: string;
  remark: string;
  ownerId: string | null;
  owner?: UserMini | null;
  lastTrackingAt: string | null;
  createdAt: string;
  updatedAt: string;
  order?: {
    id: string;
    orderNo: string;
    status: string;
    purchaseOrder?: { id: string; poNo: string; status: string; amount: number | null; currency: string; supplier: string } | null;
  } | null;
  shipments?: ShipmentDTO[];
  trackingEvents?: TrackingEventDTO[];
  items?: OrderItemDTO[];
}

export interface ShipmentDTO {
  id: string;
  shipmentNo: string;
  mode: string;
  carrier: string;
  containerNo: string;
  blNo: string;
  vessel: string;
  voyage: string;
  portOfLoading: string;
  portOfDischarge: string;
  etd: string | null;
  eta: string | null;
  status: string;
  grossWeightKg: number | null;
  volumeCbm: number | null;
}

export interface PurchaseOrderDTO {
  id: string;
  poNo: string;
  customerId: string;
  orderMasterId: string | null;
  supplier: string;
  productSummary: string;
  quantity: string;
  amount: number | null;
  currency: string;
  status: string;
  orderedAt: string;
  expectedAt: string | null;
  ownerId: string | null;
  owner?: UserMini | null;
  remark: string;
  createdAt: string;
  updatedAt: string;
  order?: {
    id: string;
    orderNo: string;
    status: string;
    logisticsOrders?: LogisticsOrderDTO[];
  } | null;
  items?: OrderItemDTO[];
}

export interface OrderMasterDTO {
  id: string;
  orderNo: string;
  customerId: string;
  title: string;
  status: string;
  totalAmount: number | null;
  currency: string;
  orderDate: string;
  promisedDate: string | null;
  remark: string;
  createdAt: string;
  updatedAt: string;
  customer?: { id: string; name: string; code: string };
  purchaseOrder?: { id: string; poNo: string; status: string; amount: number | null; currency: string; supplier?: string; owner?: UserMini | null } | null;
  logisticsOrders?: LogisticsOrderDTO[];
  items?: OrderItemDTO[];
  links?: OrderLinkDTO[];
  notes?: NoteDTO[];
  versions?: VersionDTO[];
  _count?: { items: number };
}

export interface OrderLinkDTO {
  id: string;
  orderMasterId: string | null;
  customerId: string;
  fromType: string;
  fromId: string;
  toType: string;
  toId: string;
  relationType: string;
  note: string;
  createdAt: string;
}

export interface NoteDTO {
  id: string;
  customerId: string;
  orderMasterId: string | null;
  scope: string;
  content: string;
  isDraft: boolean;
  authorId: string | null;
  author?: UserMini | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  attachments?: AttachmentDTO[];
}

export interface VersionDTO {
  id: string;
  entityType: string;
  entityId: string;
  customerId: string | null;
  orderMasterId: string | null;
  version: number;
  action: string;
  label: string;
  snapshotJson: string;
  diffJson: string | null;
  createdById: string | null;
  createdBy?: { name: string } | null;
  createdAt: string;
}

export interface FollowUpTaskDTO {
  id: string;
  customerId: string;
  ruleDay: number;
  dueAt: string;
  status: string;
  title: string;
  note: string;
  channel: string;
  completedAt: string | null;
  customer?: {
    id: string;
    name: string;
    code: string;
    phone: string;
    isOverdue: boolean;
    overdueDays: number;
    owner?: UserMini | null;
  };
  completedBy?: UserMini | null;
}

export interface CustomerDetailDTO {
  customer: CustomerDTO;
  inquiries: InquiryDTO[];
  purchaseOrders: PurchaseOrderDTO[];
  logisticsOrders: LogisticsOrderDTO[];
  orders: OrderMasterDTO[];
  notes: NoteDTO[];
  draftNote: NoteDTO | null;
  pendingTasks: FollowUpTaskDTO[];
  versions: VersionDTO[];
  exportLogs: Array<{ id: string; format: string; fileName: string; status: string; createdAt: string }>;
  stats: {
    inquiries: number;
    purchaseOrders: number;
    logisticsOrders: number;
    orders: number;
    items: number;
    trackingEvents: number;
    totalPurchaseAmount: number;
    purchaseCurrency: string;
    totalFreight: number;
    freightCurrency: string;
  };
}

export interface RealtimeEventDTO {
  id: number;
  type: string;
  at: string;
  actor: string;
  customerId?: string | null;
  entityType: string;
  entityId: string;
  payload?: Record<string, unknown>;
}
