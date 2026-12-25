import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(amount) + 'đ';
}

export function formatDate(dateStr: string | undefined): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

export function formatCompletionDateTime(isoStr?: string): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${hh}:${mm} ngày ${dd}/${mo}/${yyyy}`;
}

// Mock Data Models
export type RoomStatus = 'available' | 'occupied' | 'maintenance';
export type IssueStatus = 'open' | 'in-progress' | 'resolved';
export type InvoiceStatus = 'pending' | 'paid' | 'overdue';
export type UserRole = 'landlord' | 'tenant' | 'technician';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  avatar?: string;
  password?: string; // For mock login
}

export interface Attachment {
  id: string;
  name: string;
  url: string;
  type: 'contract' | 'identity' | 'payment' | 'other';
  uploadedAt: string;
}

export interface Contract {
  id: string;
  roomId: string;
  tenantId: string;
  startDate: string;
  endDate: string;
  deposit: number;
  monthlyRent: number;
  status: 'active' | 'expired' | 'terminated';
  attachments: Attachment[];
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  category: 'electricity' | 'water' | 'maintenance' | 'staff' | 'cleaning' | 'tools' | 'operation' | 'other' | 'interest' | 'meals';
  date: string;
  description?: string;
}

export interface Room {
  id: string;
  number: string;
  status: RoomStatus;
  cleanStatus?: 'clean' | 'dirty' | 'cleaning';
  isExtended?: boolean;
  price: number;
  features: string[];
  cleaningSchedule: { date: string; note?: string }[]; 
  attachments: Attachment[];
  leaseStart?: string;
  leaseEnd?: string;
  recurringCleaning?: { daysOfWeek: number[], time: string }; // 0 = Sunday, 1 = Monday...
  initialElectricityMeter?: number;
  note?: string;
}

export interface CleaningSchedule {
  id: string;
  roomId: string;
  scheduledDate: string;
  scheduledTime: string;
  assignedTo?: string;
  status: 'pending' | 'in-progress' | 'completed';
  createdAt: string;
}

export interface Tenant {
  id: string;
  name: string;
  phone: string;
  email: string;
  roomId: string;
  contractStart: string;
  contractEnd: string;
  visaExpiry?: string;
  passportNumber?: string;
  visaHandled?: boolean;
  secondaryName?: string;
  secondaryVisaExpiry?: string;
  secondaryPassportNumber?: string;
  secondaryVisaHandled?: boolean;
  avatar?: string;
  residenceRegistered?: boolean;
  secondaryResidenceRegistered?: boolean;
}

export interface RentCalculationResult {
  checkInDate: string;
  checkOutDate: string;
  billingEndDate: string;
  months: number;
  oddDays: number;
  monthlyRate: number;
  dailyRate: number;
  totalRent: number;
}

export function calculateRentDetails(
  pricePerMonth: number,
  checkIn: string,
  checkOut: string
): RentCalculationResult {
  const checkInDate = new Date(checkIn);
  let checkOutDate = new Date(checkOut);
  
  if (isNaN(checkInDate.getTime()) || isNaN(checkOutDate.getTime())) {
    return {
      checkInDate: checkIn,
      checkOutDate: checkOut,
      billingEndDate: '',
      months: 0,
      oddDays: 0,
      monthlyRate: pricePerMonth,
      dailyRate: 0,
      totalRent: 0
    };
  }

  checkInDate.setHours(0, 0, 0, 0);
  checkOutDate.setHours(0, 0, 0, 0);

  const billingEndDateObj = new Date(checkOutDate.getTime());
  const billingEndDate = billingEndDateObj.toISOString().split('T')[0];

  let months = 0;
  let currentCycleStart = new Date(checkInDate);
  while (true) {
    let nextStart = new Date(currentCycleStart);
    nextStart.setMonth(nextStart.getMonth() + 1);
    let cycleEnd = new Date(nextStart.getTime() - 24 * 60 * 60 * 1000);
    
    if (cycleEnd <= billingEndDateObj) {
      months++;
      currentCycleStart = nextStart;
    } else {
      break;
    }
  }

  let oddDays = 0;
  if (currentCycleStart <= billingEndDateObj) {
    const diffTime = billingEndDateObj.getTime() - currentCycleStart.getTime();
    oddDays = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
  }

  const dailyRate = Math.round(pricePerMonth / 30);
  const totalRent = (months * pricePerMonth) + (oddDays * dailyRate);

  return {
    checkInDate: checkIn,
    checkOutDate: checkOut,
    billingEndDate,
    months,
    oddDays,
    monthlyRate: pricePerMonth,
    dailyRate,
    totalRent
  };
}

export function calculateRentForMonth(price: number, leaseStart: string | undefined | null, leaseEnd: string | undefined | null, currentMonth: string): number {
  if (!leaseStart) return price;
  
  const getCycleDate = (year: number, month0: number, day: number) => {
    let d = new Date(year, month0, day);
    const expectedMonth = (month0 % 12 + 12) % 12;
    if (d.getMonth() !== expectedMonth) {
      d = new Date(year, month0 + 1, 0);
    }
    return d;
  };

  const lStart = new Date(leaseStart);
  if (isNaN(lStart.getTime())) return price;
  
  const cycleDay = lStart.getDate();
  const [curYear, curMonthNum] = currentMonth.split('-').map(Number);
  
  const cycleStart = getCycleDate(curYear, curMonthNum - 1, cycleDay);
  const nextCycleStart = getCycleDate(curYear, curMonthNum, cycleDay);
  
  cycleStart.setHours(0,0,0,0);
  nextCycleStart.setHours(0,0,0,0);
  
  const cycleEnd = new Date(nextCycleStart.getTime() - 24 * 60 * 60 * 1000);
  
  if (leaseEnd) {
    const lEnd = new Date(leaseEnd);
    lEnd.setHours(0,0,0,0);
    
    if (!isNaN(lEnd.getTime())) {
      const billingEndDateObj = new Date(lEnd.getTime());
      
      if (billingEndDateObj < cycleStart) return 0;
      
      if (billingEndDateObj <= cycleEnd) {
        if (billingEndDateObj.getTime() === cycleEnd.getTime()) {
          return price;
        }
        const diffTime = billingEndDateObj.getTime() - cycleStart.getTime();
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1;
        
        return Math.round((price / 30) * diffDays);
      }
    }
  }
  
  return price;
}

export interface Issue {
  id: string;
  roomId: string;
  title: string;
  description: string;
  status: IssueStatus;
  createdAt: string;
  dueDate?: string;
  type: 'repair' | 'cleaning' | 'other';
}

export interface TaskItem {
  id: string;
  title: string;
  isCompleted: boolean;
  completedAt?: string;
  completedBy?: string;
}

export interface Task {
  id: string;
  roomId?: string;
  title: string;
  type: 'daily' | 'ad_hoc';
  description?: string;
  assignedTo: string; // userId of technician
  deadline?: string;
  status: 'pending' | 'in-progress' | 'completed';
  items: TaskItem[];
  createdAt: string;
}

export type DailyChecklistGroupId =
  | 'cleaning_devices'
  | 'kitchen_check'
  | 'daily_evening'
  | 'periodic'
  | 'extra_today';

export type DailyChecklistRecurrence = 'daily' | 'weekly' | 'biweekly' | 'once';

export interface DailyChecklistItem {
  id: string;
  groupId: DailyChecklistGroupId;
  title: string;
  recurrence: DailyChecklistRecurrence;
  timeHint?: string;
  roomId?: string; // 'common' | undefined = Khu vực chung; room id = Phòng cụ thể
  roomOrArea?: string;
  appliedRooms?: string[];
  note?: string;
  hasIssue?: boolean;
  isCompleted: boolean;
  completedAt?: string;
  completedBy?: string;
  lastCompletedDate?: string;
  createdAt?: string;
}

export type RoomCleaningStepKey = string;

export interface RoomCleaningStepDef {
  key: string;
  category: 'cleaning' | 'kitchen';
  label: string;
  isDefault?: boolean;
}

export interface RoomCleaningTaskCheck {
  acFilter: boolean;
  bathroomDrain: boolean;
  ceilingFan: boolean;
  kitchenStove?: boolean;
  kitchenFridge?: boolean;
  kitchenMicrowave?: boolean;
  kitchenHood?: boolean;
  kitchenOther?: boolean;
  customSteps?: Record<string, boolean>;
  stepCompletedAt?: Record<string, string>;
  completedAt?: string;
  completedBy?: string;
  note?: string;
  hasIssue?: boolean;
  [key: string]: any;
}

export const ROOM_CLEANING_STEPS: RoomCleaningStepDef[] = [
  { key: 'acFilter', category: 'cleaning', label: 'Vệ sinh lưới lọc điều hòa (máy lạnh)', isDefault: true },
  { key: 'bathroomDrain', category: 'cleaning', label: 'Vệ sinh cống thoát nước nhà vệ sinh', isDefault: true },
  { key: 'ceilingFan', category: 'cleaning', label: 'Vệ sinh quạt trần', isDefault: true },
  { key: 'kitchenStove', category: 'kitchen', label: 'Kiểm tra tình trạng bếp từ', isDefault: true },
  { key: 'kitchenFridge', category: 'kitchen', label: 'Kiểm tra tình trạng tủ lạnh', isDefault: true },
  { key: 'kitchenMicrowave', category: 'kitchen', label: 'Kiểm tra tình trạng lò vi sóng', isDefault: true },
  { key: 'kitchenHood', category: 'kitchen', label: 'Kiểm tra tình trạng hút mùi', isDefault: true },
  { key: 'kitchenOther', category: 'kitchen', label: 'Kiểm tra thiết bị bếp khác (ấm siêu tốc, vòi rửa...)', isDefault: true },
];

export function isRoomCleaningStepDone(
  check: RoomCleaningTaskCheck | null | undefined,
  stepKey: string
): boolean {
  if (!check) return false;
  if (typeof check[stepKey] === 'boolean') return Boolean(check[stepKey]);
  return Boolean(check.customSteps?.[stepKey]);
}

export function countRoomCleaningStepsDone(
  check?: RoomCleaningTaskCheck | null,
  steps: RoomCleaningStepDef[] = ROOM_CLEANING_STEPS
): number {
  if (!check) return 0;
  return steps.reduce((sum, s) => sum + (isRoomCleaningStepDone(check, s.key) ? 1 : 0), 0);
}

export interface DailyChecklistGroupMeta {
  title: string;
  subtitle?: string;
}

export interface WeeklyChecklistSnapshot {
  weekStartDate: string; // Monday YYYY-MM-DD
  weekEndDate: string;   // Sunday YYYY-MM-DD
  createdAt: string;
  copiedFromWeek?: string;
  items: DailyChecklistItem[];
  roomCleaningChecks: Record<string, RoomCleaningTaskCheck>;
  extraCleaningRoomIds: string[];
}

export interface DailyChecklistState {
  activeDate: string;
  lastResetAt?: string;
  mainTitle?: string;
  mainSubtitle?: string;
  roomSectionTitle?: string;
  roomSectionSubtitle?: string;
  groupMeta?: Partial<Record<DailyChecklistGroupId, DailyChecklistGroupMeta>>;
  roomSteps?: RoomCleaningStepDef[];
  items: DailyChecklistItem[];
  roomCleaningChecks?: Record<string, RoomCleaningTaskCheck>;
  extraCleaningRoomIds?: string[];
  weeklyChecklists?: Record<string, WeeklyChecklistSnapshot>;
}

// ==========================================
// GREGORIAN WEEKLY CALENDAR HELPERS
// ==========================================
export function toLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalIsoDate(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((iso || '').trim());
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function getMondayOfWeek(dateOrIso?: Date | string): string {
  const base =
    typeof dateOrIso === 'string'
      ? parseLocalIsoDate(dateOrIso)
      : dateOrIso
        ? new Date(dateOrIso.getFullYear(), dateOrIso.getMonth(), dateOrIso.getDate())
        : new Date();
  const day = base.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMonday);
  return toLocalIsoDate(monday);
}

export function getSundayOfWeek(mondayIso: string): string {
  const monday = parseLocalIsoDate(mondayIso);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return toLocalIsoDate(sunday);
}

export function shiftWeek(mondayIso: string, deltaWeeks: number): string {
  const monday = parseLocalIsoDate(mondayIso);
  const shifted = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + deltaWeeks * 7);
  return toLocalIsoDate(shifted);
}

export function formatDateShortVi(iso: string): string {
  if (!iso) return '';
  const d = parseLocalIsoDate(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatDateFullVi(iso: string): string {
  if (!iso) return '';
  const d = parseLocalIsoDate(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function formatWeekRangeVi(mondayIso: string): string {
  const sundayIso = getSundayOfWeek(mondayIso);
  return `${formatDateFullVi(mondayIso)} - ${formatDateFullVi(sundayIso)}`;
}

export function getWeekDates(mondayIso: string): {
  dayIndex: number;
  dayCode: string;
  label: string;
  shortDate: string;
  isoDate: string;
}[] {
  const dayCodes = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const dayLabels = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
  const monday = parseLocalIsoDate(mondayIso);
  return dayCodes.map((dayCode, idx) => {
    const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
    const isoDate = toLocalIsoDate(dt);
    return {
      dayIndex: idx,
      dayCode,
      label: dayLabels[idx],
      shortDate: formatDateShortVi(isoDate),
      isoDate,
    };
  });
}

export const DAILY_CHECKLIST_GROUPS: {
  id: DailyChecklistGroupId;
  title: string;
  subtitle: string;
}[] = [
  {
    id: 'cleaning_devices',
    title: 'Dọn phòng & Thiết bị',
    subtitle: 'Chọn phòng đang dọn để gắn vào đầu việc tương ứng',
  },
  {
    id: 'kitchen_check',
    title: 'Kiểm tra khu vực bếp',
    subtitle: 'Ghi chú nhanh ngay tại dòng nếu phát hiện lỗi hoặc hư hỏng',
  },
  {
    id: 'daily_evening',
    title: 'Thường ngày & Ca tối',
    subtitle: 'Kiểm tra vệ sinh chung, đèn chiếu sáng và chốt an ninh mốc 23:00',
  },
  {
    id: 'periodic',
    title: 'Định kỳ (Hàng tuần / 2 tuần)',
    subtitle: 'Tự động lưu mốc hoàn thành gần nhất khi reset sang ngày mới',
  },
  {
    id: 'extra_today',
    title: 'Giao thêm trong ngày',
    subtitle: 'Tác vụ phát sinh do quản lý / chủ nhà giao riêng hôm nay',
  },
];

export type PaymentMethod = 'cash' | 'transfer' | 'ewallet';

export function getPaymentMethodLabel(method?: string | null): string {
  if (method === 'cash') return 'Tiền mặt';
  if (method === 'transfer') return 'Chuyển khoản';
  if (method === 'ewallet') return 'Ví điện tử / QR';
  return '-';
}

export interface Invoice {
  id: string;
  roomId: string;
  tenantId: string;
  month: string; // YYYY-MM
  rent: number;
  water: number;
  other: number;
  total: number;
  status: InvoiceStatus;
  paymentMethod?: PaymentMethod;
  paymentDate?: string;
  dueDate: string;
  issueDate?: string; // Add issueDate to determine exact time
  otherDesc?: string;
  customTenantName?: string;
}

export interface ElectricityRecord {
  id: string;
  roomId: string;
  month: string; // YYYY-MM
  initialMeter: number;
  finalMeter?: number;
  usage: number;
  cost: number;
  status: 'pending' | 'paid';
  paymentDate?: string;
  paymentMethod?: 'cash' | 'transfer';
}

export type DefaultMaintenanceDeviceCategory =
  | 'air_conditioner'
  | 'washing_machine'
  | 'tv'
  | 'refrigerator'
  | 'range_hood'
  | 'electric_stove'
  | 'microwave'
  | 'other';

export type MaintenanceDeviceCategory = string;

export interface MaintenanceDeviceBranch {
  id: string;
  label: string;
  aliases?: string[];
  iconKey?: string;
  isDefault?: boolean;
}

export type MaintenanceTaskType =
  | 'periodic'
  | 'incident_repair'
  | 'parts_replacement'
  | 'cleaning';

export type MaintenanceStatus =
  | 'completed'
  | 'monitoring'
  | 'recheck_needed';

export interface MaintenanceLog {
  id: string;
  roomId: string;
  roomNumber: string;
  deviceCategory: MaintenanceDeviceCategory;
  performedDate: string; // YYYY-MM-DD
  taskType: MaintenanceTaskType;
  description: string;
  technician?: string;
  cost?: number;
  status: MaintenanceStatus;
  createdAt: string;
  updatedAt?: string;
}

export const MAINTENANCE_DEVICES: MaintenanceDeviceBranch[] = [
  { id: 'air_conditioner', label: 'Máy lạnh', aliases: ['máy lạnh', 'điều hòa', 'dieu hoa', 'may lanh', 'ac'], iconKey: 'air_conditioner', isDefault: true },
  { id: 'washing_machine', label: 'Máy giặt', aliases: ['máy giặt', 'may giat', 'lồng giặt'], iconKey: 'washing_machine', isDefault: true },
  { id: 'tv', label: 'Tivi', aliases: ['tivi', 'tv', 'ti vi', 'màn hình'], iconKey: 'tv', isDefault: true },
  { id: 'refrigerator', label: 'Tủ lạnh', aliases: ['tủ lạnh', 'tu lanh', 'ngăn đá'], iconKey: 'refrigerator', isDefault: true },
  { id: 'range_hood', label: 'Hút mùi', aliases: ['hút mùi', 'hut mui', 'máy hút mùi'], iconKey: 'range_hood', isDefault: true },
  { id: 'electric_stove', label: 'Bếp điện', aliases: ['bếp điện', 'bep dien', 'bếp từ', 'bếp hồng ngoại'], iconKey: 'electric_stove', isDefault: true },
  { id: 'microwave', label: 'Lò vi sóng', aliases: ['lò vi sóng', 'lo vi song', 'microwave'], iconKey: 'microwave', isDefault: true },
  { id: 'other', label: 'Khác', aliases: ['khác', 'khac', 'khóa', 'đèn', 'nước', 'ống', 'vòi'], iconKey: 'other', isDefault: true },
];

export const MAINTENANCE_TASK_TYPES: {
  id: MaintenanceTaskType;
  label: string;
}[] = [
  { id: 'periodic', label: 'Bảo trì định kỳ' },
  { id: 'incident_repair', label: 'Sửa chữa sự cố' },
  { id: 'parts_replacement', label: 'Thay thế linh kiện' },
  { id: 'cleaning', label: 'Vệ sinh' },
];

export const MAINTENANCE_STATUSES: {
  id: MaintenanceStatus;
  label: string;
}[] = [
  { id: 'completed', label: 'Đã hoàn tất' },
  { id: 'monitoring', label: 'Đang theo dõi' },
  { id: 'recheck_needed', label: 'Cần kiểm tra lại' },
];

export function getDeviceLabel(
  category: MaintenanceDeviceCategory,
  branches: MaintenanceDeviceBranch[] = MAINTENANCE_DEVICES
): string {
  return (
    branches.find(d => d.id === category)?.label ||
    MAINTENANCE_DEVICES.find(d => d.id === category)?.label ||
    category ||
    'Khác'
  );
}

export function getTaskTypeLabel(taskType: MaintenanceTaskType): string {
  return MAINTENANCE_TASK_TYPES.find(t => t.id === taskType)?.label || 'Bảo trì';
}

export function getMaintenanceStatusLabel(status: MaintenanceStatus): string {
  return MAINTENANCE_STATUSES.find(s => s.id === status)?.label || 'Đã hoàn tất';
}

export const INITIAL_ROOMS: Room[] = [
  { id: 'r1', number: '101', status: 'available', cleanStatus: 'clean', price: 5000000, features: [], cleaningSchedule: [], attachments: [], recurringCleaning: { daysOfWeek: [1, 4], time: '09:00' } },
  { id: 'r2', number: '201', status: 'available', cleanStatus: 'clean', price: 5500000, features: [], cleaningSchedule: [], attachments: [], recurringCleaning: { daysOfWeek: [2, 5], time: '09:30' } },
  { id: 'r3', number: '202', status: 'available', cleanStatus: 'clean', price: 5500000, features: [], cleaningSchedule: [], attachments: [], recurringCleaning: { daysOfWeek: [2, 5], time: '10:00' } },
  { id: 'r4', number: '301', status: 'available', cleanStatus: 'clean', price: 6000000, features: [], cleaningSchedule: [], attachments: [], recurringCleaning: { daysOfWeek: [3, 6], time: '09:00' } },
  { id: 'r5', number: '302', status: 'available', cleanStatus: 'clean', price: 6000000, features: [], cleaningSchedule: [], attachments: [], recurringCleaning: { daysOfWeek: [3, 6], time: '09:30' } },
  { id: 'r6', number: '401', status: 'available', cleanStatus: 'clean', price: 6500000, features: [], cleaningSchedule: [], attachments: [], recurringCleaning: { daysOfWeek: [0, 4], time: '10:00' } },
  { id: 'r7', number: '402', status: 'available', cleanStatus: 'clean', price: 6500000, features: [], cleaningSchedule: [], attachments: [], recurringCleaning: { daysOfWeek: [0, 4], time: '10:30' } },
  { id: 'r8', number: '501', status: 'available', cleanStatus: 'clean', price: 7000000, features: [], cleaningSchedule: [], attachments: [], recurringCleaning: { daysOfWeek: [1, 5], time: '11:00' } },
  { id: 'r9', number: '502', status: 'available', cleanStatus: 'clean', price: 7000000, features: [], cleaningSchedule: [], attachments: [], recurringCleaning: { daysOfWeek: [2, 6], time: '11:30' } },
];

import { calculateNextCleaningDate } from './scheduleHelper';

export const INITIAL_CLEANING_SCHEDULES: CleaningSchedule[] = INITIAL_ROOMS.map(room => {
  if (room.recurringCleaning) {
    const nextDate = calculateNextCleaningDate(room.recurringCleaning.daysOfWeek, room.recurringCleaning.time);
    if (nextDate) {
      return {
        id: `cs-init-${room.id}`,
        roomId: room.id,
        scheduledDate: nextDate.date,
        scheduledTime: nextDate.time,
        status: 'pending',
        createdAt: new Date().toISOString()
      };
    }
  }
  return null;
}).filter(Boolean) as CleaningSchedule[];

export const INITIAL_USERS: User[] = [
  { id: 'u1', name: 'Quản lý', email: 'admin1@lumea.vn', role: 'landlord', phone: '0911001100', password: '123456' },
  { id: 'u2', name: 'Quản lý 2', email: 'admin2@lumea.vn', role: 'landlord', phone: '0911001122', password: '123456' },
  { id: 'u3', name: 'Kỹ thuật', email: 'tech@lumea.vn', role: 'technician', phone: '0922002200', password: 'password123' },
  { id: 'u4', name: 'Người thuê', email: 'tenant1@example.com', role: 'tenant', phone: '0933003300', password: '123456' },
];

export const INITIAL_UTILITIES: any[] = [];
export const INITIAL_TENANTS: Tenant[] = [
  { id: 't1', name: 'Nguyễn Văn An', phone: '0901112233', email: 'an.nguyen@example.com', roomId: 'r1', contractStart: '2026-01-01', contractEnd: '2026-12-31' },
  { id: 't2', name: 'Trần Thị Bích', phone: '0902223344', email: 'bich.tran@example.com', roomId: 'r2', contractStart: '2026-02-01', contractEnd: '2027-01-31' },
  { id: 't3', name: 'Lê Minh Khôi', phone: '0903334455', email: 'khoi.le@example.com', roomId: 'r3', contractStart: '2026-03-01', contractEnd: '2027-02-28' },
  { id: 't4', name: 'Phạm Hoàng Nam', phone: '0904445566', email: 'nam.pham@example.com', roomId: 'r4', contractStart: '2026-01-15', contractEnd: '2027-01-14' },
  { id: 't5', name: 'Đặng Thu Hà', phone: '0905556677', email: 'ha.dang@example.com', roomId: 'r5', contractStart: '2026-04-01', contractEnd: '2027-03-31' },
  { id: 't6', name: 'Lípták Martin', phone: '0906667788', email: 'martin@example.com', roomId: 'r6', contractStart: '2026-05-01', contractEnd: '2027-04-30' },
  { id: 't7', name: 'Kim Suhyeon', phone: '0907778899', email: 'suhyeon@example.com', roomId: 'r7', contractStart: '2026-05-15', contractEnd: '2027-05-14' },
  { id: 't8', name: 'Võ Quốc Bảo', phone: '0908889900', email: 'bao.vo@example.com', roomId: 'r8', contractStart: '2026-06-01', contractEnd: '2027-05-31' },
];
export const INITIAL_CONTRACTS: Contract[] = [];
export const INITIAL_EXPENSES: Expense[] = [];
export const INITIAL_ISSUES: Issue[] = [];
export const INITIAL_TASKS: Task[] = [];
export const INITIAL_INVOICES: Invoice[] = [
  {
    id: 'inv-q1-2026-01',
    roomId: 'q1-transfer',
    tenantId: 't-q1-transfer',
    month: '2026-01',
    rent: 91089222,
    water: 0,
    other: 0,
    total: 91089222,
    status: 'paid',
    paymentMethod: 'transfer',
    paymentDate: '2026-01-31',
    dueDate: '2026-01-31',
    issueDate: '2026-01-01',
  },
  {
    id: 'inv-q1-2026-02',
    roomId: 'q1-transfer',
    tenantId: 't-q1-transfer',
    month: '2026-02',
    rent: 91089222,
    water: 0,
    other: 0,
    total: 91089222,
    status: 'paid',
    paymentMethod: 'transfer',
    paymentDate: '2026-02-28',
    dueDate: '2026-02-28',
    issueDate: '2026-02-01',
  },
  {
    id: 'inv-q1-2026-03',
    roomId: 'q1-transfer',
    tenantId: 't-q1-transfer',
    month: '2026-03',
    rent: 91089223,
    water: 0,
    other: 0,
    total: 91089223,
    status: 'paid',
    paymentMethod: 'transfer',
    paymentDate: '2026-03-31',
    dueDate: '2026-03-31',
    issueDate: '2026-03-01',
  },
  // Sample monthly invoices across 8 rooms for 2026-10 and 2026-11
  { id: 'inv-init-202610-r1', roomId: 'r1', tenantId: 't1', month: '2026-10', rent: 5000000, water: 100000, other: 100000, total: 5200000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-10-05', dueDate: '2026-10-08', issueDate: '2026-10-01' },
  { id: 'inv-init-202610-r2', roomId: 'r2', tenantId: 't2', month: '2026-10', rent: 5500000, water: 100000, other: 0, total: 5600000, status: 'paid', paymentMethod: 'cash', paymentDate: '2026-10-06', dueDate: '2026-10-08', issueDate: '2026-10-01' },
  { id: 'inv-init-202610-r3', roomId: 'r3', tenantId: 't3', month: '2026-10', rent: 5500000, water: 150000, other: 150000, total: 5800000, status: 'paid', paymentMethod: 'ewallet', paymentDate: '2026-10-04', dueDate: '2026-10-08', issueDate: '2026-10-01' },
  { id: 'inv-init-202610-r4', roomId: 'r4', tenantId: 't4', month: '2026-10', rent: 6000000, water: 100000, other: 0, total: 6100000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-10-05', dueDate: '2026-10-08', issueDate: '2026-10-01' },
  { id: 'inv-init-202610-r5', roomId: 'r5', tenantId: 't5', month: '2026-10', rent: 6000000, water: 120000, other: 0, total: 6120000, status: 'paid', paymentMethod: 'cash', paymentDate: '2026-10-07', dueDate: '2026-10-08', issueDate: '2026-10-01' },
  { id: 'inv-init-202610-r6', roomId: 'r6', tenantId: 't6', month: '2026-10', rent: 6500000, water: 150000, other: 200000, total: 6850000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-10-03', dueDate: '2026-10-08', issueDate: '2026-10-01' },
  { id: 'inv-init-202611-r1', roomId: 'r1', tenantId: 't1', month: '2026-11', rent: 5000000, water: 100000, other: 100000, total: 5200000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-11-05', dueDate: '2026-11-08', issueDate: '2026-11-01' },
  { id: 'inv-init-202611-r2', roomId: 'r2', tenantId: 't2', month: '2026-11', rent: 5500000, water: 100000, other: 0, total: 5600000, status: 'paid', paymentMethod: 'cash', paymentDate: '2026-11-06', dueDate: '2026-11-08', issueDate: '2026-11-01' },
  { id: 'inv-init-202611-r3', roomId: 'r3', tenantId: 't3', month: '2026-11', rent: 5500000, water: 150000, other: 0, total: 5650000, status: 'paid', paymentMethod: 'ewallet', paymentDate: '2026-11-05', dueDate: '2026-11-08', issueDate: '2026-11-01' },
  { id: 'inv-init-202611-r4', roomId: 'r4', tenantId: 't4', month: '2026-11', rent: 6000000, water: 100000, other: 0, total: 6100000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-11-07', dueDate: '2026-11-08', issueDate: '2026-11-01' },
  { id: 'inv-init-202611-r6', roomId: 'r6', tenantId: 't6', month: '2026-11', rent: 6500000, water: 150000, other: 200000, total: 6850000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-11-05', dueDate: '2026-11-08', issueDate: '2026-11-01' },
  { id: 'inv-init-202611-r7', roomId: 'r7', tenantId: 't7', month: '2026-11', rent: 6500000, water: 100000, other: 0, total: 6600000, status: 'pending', dueDate: '2026-11-10', issueDate: '2026-11-01' },
  { id: 'inv-init-202611-r8', roomId: 'r8', tenantId: 't8', month: '2026-11', rent: 7000000, water: 150000, other: 0, total: 7150000, status: 'overdue', dueDate: '2026-11-05', issueDate: '2026-11-01' },
];
export const INITIAL_ELECTRICITY: ElectricityRecord[] = [
  // Tháng 2026-10 (kỳ trước để so sánh tăng/giảm)
  { id: 'elec-init-202610-r1', roomId: 'r1', month: '2026-10', initialMeter: 1200, finalMeter: 1265, usage: 65, cost: 260000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-10-28' },
  { id: 'elec-init-202610-r2', roomId: 'r2', month: '2026-10', initialMeter: 2100, finalMeter: 2225, usage: 125, cost: 500000, status: 'paid', paymentMethod: 'cash', paymentDate: '2026-10-29' },
  { id: 'elec-init-202610-r3', roomId: 'r3', month: '2026-10', initialMeter: 1850, finalMeter: 1988, usage: 138, cost: 552000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-10-27' },
  { id: 'elec-init-202610-r4', roomId: 'r4', month: '2026-10', initialMeter: 3100, finalMeter: 3295, usage: 195, cost: 780000, status: 'paid', paymentMethod: 'cash', paymentDate: '2026-10-30' },
  { id: 'elec-init-202610-r5', roomId: 'r5', month: '2026-10', initialMeter: 2450, finalMeter: 2562, usage: 112, cost: 448000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-10-28' },
  { id: 'elec-init-202610-r6', roomId: 'r6', month: '2026-10', initialMeter: 4120, finalMeter: 4305, usage: 185, cost: 740000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-10-29' },
  { id: 'elec-init-202610-r7', roomId: 'r7', month: '2026-10', initialMeter: 1520, finalMeter: 1578, usage: 58, cost: 232000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-10-30' },
  { id: 'elec-init-202610-r8', roomId: 'r8', month: '2026-10', initialMeter: 2910, finalMeter: 3128, usage: 218, cost: 872000, status: 'paid', paymentMethod: 'cash', paymentDate: '2026-10-31' },
  // Tháng 2026-11 (kỳ hiện tại có sự chênh lệch rõ rệt: rất cao ~255 kWh, trung bình ~120-135 kWh, thấp ~55-68 kWh)
  { id: 'elec-init-202611-r1', roomId: 'r1', month: '2026-11', initialMeter: 1265, finalMeter: 1323, usage: 58, cost: 232000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-11-26' },
  { id: 'elec-init-202611-r2', roomId: 'r2', month: '2026-11', initialMeter: 2225, finalMeter: 2357, usage: 132, cost: 528000, status: 'paid', paymentMethod: 'cash', paymentDate: '2026-11-27' },
  { id: 'elec-init-202611-r3', roomId: 'r3', month: '2026-11', initialMeter: 1988, finalMeter: 2116, usage: 128, cost: 512000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-11-25' },
  { id: 'elec-init-202611-r4', roomId: 'r4', month: '2026-11', initialMeter: 3295, finalMeter: 3530, usage: 235, cost: 940000, status: 'paid', paymentMethod: 'cash', paymentDate: '2026-11-28' },
  { id: 'elec-init-202611-r5', roomId: 'r5', month: '2026-11', initialMeter: 2562, finalMeter: 2678, usage: 116, cost: 464000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-11-26' },
  { id: 'elec-init-202611-r6', roomId: 'r6', month: '2026-11', initialMeter: 4305, finalMeter: 4563, usage: 258, cost: 1032000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-11-25' },
  { id: 'elec-init-202611-r7', roomId: 'r7', month: '2026-11', initialMeter: 1578, finalMeter: 1644, usage: 66, cost: 264000, status: 'paid', paymentMethod: 'transfer', paymentDate: '2026-11-28' },
  { id: 'elec-init-202611-r8', roomId: 'r8', month: '2026-11', initialMeter: 3128, finalMeter: 3352, usage: 224, cost: 896000, status: 'pending' },
];

export const INITIAL_MAINTENANCE_LOGS: MaintenanceLog[] = [
  {
    id: 'ml-401-wm-20261101',
    roomId: 'r6',
    roomNumber: '401',
    deviceCategory: 'washing_machine',
    performedDate: '2026-11-01',
    taskType: 'incident_repair',
    description: 'Sửa chữa lỗi chạm điện ra vỏ máy giặt. Đã kiểm tra lại dây nối đất, xử lý chống ẩm bo mạch điều khiển và thay tụ lọc nhiễu nguồn mới.',
    technician: 'Anh Tuấn - Điện lạnh Đà Nẵng',
    cost: 450000,
    status: 'completed',
    createdAt: '2026-11-01T10:30:00.000Z',
  },
  {
    id: 'ml-401-ac-20261015',
    roomId: 'r6',
    roomNumber: '401',
    deviceCategory: 'air_conditioner',
    performedDate: '2026-10-15',
    taskType: 'cleaning',
    description: 'Vệ sinh dàn lạnh, thông ống thoát nước ngưng và kiểm tra áp suất gas máy lạnh định kỳ 6 tháng.',
    technician: 'Kỹ thuật nội bộ',
    cost: 200000,
    status: 'completed',
    createdAt: '2026-10-15T14:00:00.000Z',
  },
  {
    id: 'ml-401-fridge-20261110',
    roomId: 'r6',
    roomNumber: '401',
    deviceCategory: 'refrigerator',
    performedDate: '2026-11-10',
    taskType: 'periodic',
    description: 'Khách báo ngăn mát làm lạnh hơi yếu vào buổi trưa. Đã vệ sinh dàn nóng phía sau và chỉnh lại cảm biến nhiệt độ, theo dõi thêm 7 ngày.',
    technician: 'Kỹ thuật nội bộ',
    cost: 0,
    status: 'monitoring',
    createdAt: '2026-11-10T09:15:00.000Z',
  },
  {
    id: 'ml-401-wm-20260512',
    roomId: 'r6',
    roomNumber: '401',
    deviceCategory: 'washing_machine',
    performedDate: '2026-05-12',
    taskType: 'cleaning',
    description: 'Vệ sinh lồng giặt chuyên sâu, làm sạch lưới lọc cặn xà phòng và kiểm tra dây cấp nước đầu vào.',
    technician: 'Anh Tuấn - Điện lạnh Đà Nẵng',
    cost: 250000,
    status: 'completed',
    createdAt: '2026-05-12T15:20:00.000Z',
  },
  {
    id: 'ml-402-ac-20261112',
    roomId: 'r7',
    roomNumber: '402',
    deviceCategory: 'air_conditioner',
    performedDate: '2026-11-12',
    taskType: 'incident_repair',
    description: 'Xử lý mùi hôi từ máy lạnh và chảy nước nhẹ ở máng sau. Đã tẩy rửa nấm mốc dàn lạnh bằng dung dịch chuyên dụng, cần kiểm tra lại sau 1 tuần.',
    technician: 'Anh Minh - Điện lạnh',
    cost: 300000,
    status: 'recheck_needed',
    createdAt: '2026-11-12T11:00:00.000Z',
  },
  {
    id: 'ml-301-stove-20261028',
    roomId: 'r4',
    roomNumber: '301',
    deviceCategory: 'electric_stove',
    performedDate: '2026-10-28',
    taskType: 'parts_replacement',
    description: 'Bếp điện bên trái báo lỗi E2 không nhận nồi. Đã thay cảm biến nhiệt IGBT và vệ sinh quạt tản nhiệt đáy bếp.',
    technician: 'Trung tâm sửa bếp Hoàng Gia',
    cost: 520000,
    status: 'completed',
    createdAt: '2026-10-28T16:10:00.000Z',
  },
  {
    id: 'ml-201-hood-20261020',
    roomId: 'r10',
    roomNumber: '201',
    deviceCategory: 'range_hood',
    performedDate: '2026-10-20',
    taskType: 'cleaning',
    description: 'Tháo rửa lưới lọc dầu mỡ máy hút mùi, thay miếng than hoạt tính khử mùi mới.',
    technician: 'Kỹ thuật nội bộ',
    cost: 150000,
    status: 'completed',
    createdAt: '2026-10-20T10:00:00.000Z',
  },
  {
    id: 'ml-202-tv-20261005',
    roomId: 'r3',
    roomNumber: '202',
    deviceCategory: 'tv',
    performedDate: '2026-10-05',
    taskType: 'parts_replacement',
    description: 'Tivi mất kết nối Wi-Fi chập chờn và điều khiển liệt phím nguồn. Đã cập nhật firmware Tivi và cấp điều khiển giọng nói mới.',
    technician: 'Kỹ thuật nội bộ',
    cost: 180000,
    status: 'completed',
    createdAt: '2026-10-05T13:45:00.000Z',
  },
  {
    id: 'ml-501-mw-20261104',
    roomId: 'r8',
    roomNumber: '501',
    deviceCategory: 'microwave',
    performedDate: '2026-11-04',
    taskType: 'parts_replacement',
    description: 'Lò vi sóng vào điện nhưng không nóng. Đã kiểm tra và thay cầu chì cao áp 5kV 0.75A cùng tấm chắn sóng mica.',
    technician: 'Anh Tuấn - Điện lạnh Đà Nẵng',
    cost: 320000,
    status: 'completed',
    createdAt: '2026-11-04T15:30:00.000Z',
  },
  {
    id: 'ml-101-other-20261114',
    roomId: 'r12',
    roomNumber: '101',
    deviceCategory: 'other',
    performedDate: '2026-11-14',
    taskType: 'periodic',
    description: 'Bảo dưỡng khóa cửa vân tay thông minh, thay mới 4 viên pin Alkaline và siết lại bản lề cửa chính.',
    technician: 'Kỹ thuật nội bộ',
    cost: 80000,
    status: 'completed',
    createdAt: '2026-11-14T08:40:00.000Z',
  },
];

export const INITIAL_DAILY_CHECKLIST: DailyChecklistState = {
  activeDate: new Date().toISOString().split('T')[0],
  items: [
    // 1. Dọn phòng & Thiết bị
    {
      id: 'dc-ac-filter',
      groupId: 'cleaning_devices',
      title: 'Vệ sinh lưới lọc điều hòa (máy lạnh)',
      recurrence: 'daily',
      appliedRooms: [],
      isCompleted: false,
    },
    {
      id: 'dc-drain',
      groupId: 'cleaning_devices',
      title: 'Vệ sinh cống thoát nước nhà vệ sinh',
      recurrence: 'daily',
      appliedRooms: [],
      isCompleted: false,
    },
    {
      id: 'dc-ceiling-fan',
      groupId: 'cleaning_devices',
      title: 'Vệ sinh quạt trần',
      recurrence: 'daily',
      appliedRooms: [],
      isCompleted: false,
    },
    // 2. Kiểm tra khu vực bếp
    {
      id: 'dc-kitchen-stove',
      groupId: 'kitchen_check',
      title: 'Kiểm tra tình trạng bếp từ',
      recurrence: 'daily',
      isCompleted: false,
    },
    {
      id: 'dc-kitchen-fridge',
      groupId: 'kitchen_check',
      title: 'Kiểm tra tình trạng tủ lạnh',
      recurrence: 'daily',
      isCompleted: false,
    },
    {
      id: 'dc-kitchen-microwave',
      groupId: 'kitchen_check',
      title: 'Kiểm tra tình trạng lò vi sóng',
      recurrence: 'daily',
      isCompleted: false,
    },
    {
      id: 'dc-kitchen-hood',
      groupId: 'kitchen_check',
      title: 'Kiểm tra tình trạng hút mùi',
      recurrence: 'daily',
      isCompleted: false,
    },
    {
      id: 'dc-kitchen-other',
      groupId: 'kitchen_check',
      title: 'Kiểm tra thiết bị bếp khác (ấm siêu tốc, nồi cơm, vòi rửa...)',
      recurrence: 'daily',
      isCompleted: false,
    },
    // 3. Thường ngày & Ca tối
    {
      id: 'dc-yard-check',
      groupId: 'daily_evening',
      title: 'Kiểm tra sân nhà',
      recurrence: 'daily',
      isCompleted: false,
    },
    {
      id: 'dc-sweep-hallway',
      groupId: 'daily_evening',
      title: 'Quét sân, lau nhà đảm bảo hành lang sạch sẽ đón khách',
      recurrence: 'daily',
      isCompleted: false,
    },
    {
      id: 'dc-lights-schedule',
      groupId: 'daily_evening',
      title: 'Tắt / bật đèn đúng giờ',
      recurrence: 'daily',
      isCompleted: false,
    },
    {
      id: 'dc-night-patrol',
      groupId: 'daily_evening',
      title: 'Kiểm tra khu vực nhà và hành lang trước 11h tối',
      recurrence: 'daily',
      timeHint: '23:00',
      isCompleted: false,
    },
    // 4. Định kỳ (Hàng tuần / 2 tuần)
    {
      id: 'dc-elevator',
      groupId: 'periodic',
      title: 'Lau chùi thang máy',
      recurrence: 'weekly',
      timeHint: 'Hằng tuần',
      isCompleted: false,
    },
    {
      id: 'dc-rooftop',
      groupId: 'periodic',
      title: 'Vệ sinh sân thượng',
      recurrence: 'biweekly',
      timeHint: '2 tuần/lần',
      isCompleted: false,
    },
    // 5. Giao thêm trong ngày (mẫu ban đầu)
    {
      id: 'dc-extra-sample-1',
      groupId: 'extra_today',
      title: 'Kiểm tra khóa vân tay và tay nắm cửa chính sảnh tầng 1',
      recurrence: 'once',
      roomOrArea: 'Sảnh tầng 1',
      timeHint: '14:00',
      note: 'Kiểm tra pin khóa và siết lại vít nếu bị rơ',
      isCompleted: false,
      createdAt: new Date().toISOString(),
    },
  ],
};

