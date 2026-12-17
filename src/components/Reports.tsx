import React, { useMemo, useState } from 'react';
import ExcelJS from 'exceljs';
import { useAppContext } from '../lib/context';
import { Card, CardContent, Button, EditableText, InlineDeleteControl, BatchActionBar, ResponsiveTableContainer } from './ui';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  FileBarChart,
  Search,
  Download,
  FileSpreadsheet,
  Printer,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Wallet,
  Building2,
  Wrench,
  Sparkles,
  X,
  Check,
  Edit2,
  ArrowUpDown,
  Plus,
} from 'lucide-react';
import {
  cn,
  formatDate,
  formatVND,
  getDeviceLabel,
  getMaintenanceStatusLabel,
  getPaymentMethodLabel,
  Invoice,
  PaymentMethod,
} from '../lib/utils';

type PeriodMode = 'month' | 'quarter' | 'range' | 'all';
type StatusFilter = 'all' | 'paid' | 'unpaid';
type MethodFilter = 'all' | PaymentMethod;
type SortField = 'room' | 'date' | 'amount';

function normalizeVi(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function formatMonthLabel(ym: string): string {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-');
  return `Tháng ${parseInt(m, 10)}/${y}`;
}

interface InvoiceModalFormState {
  month: string;
  roomSourceMode: 'room' | 'custom';
  roomId: string;
  customRoomLabel: string;
  customTenantName: string;
  rent: string;
  water: string;
  other: string;
  otherDesc: string;
  status: Invoice['status'];
  paymentMethod: PaymentMethod;
  paymentDate: string;
  dueDate: string;
}

export function Reports() {
  const {
    role,
    invoices,
    expenses,
    issues,
    maintenanceLogs,
    maintenanceDevices,
    rooms,
    tenants,
    payInvoice,
    addInvoice,
    updateInvoice,
    deleteInvoice,
    deleteInvoicesBatch,
    getUiTitle,
    updateUiTitle,
  } = useAppContext();

  const isLandlord = role === 'landlord';
  const [activeTab, setActiveTab] = useState<'revenue' | 'operations'>('revenue');

  // Determine available months & smart default month (latest month with invoices)
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    invoices.forEach(inv => {
      if (inv.month && /^\d{4}-\d{2}$/.test(inv.month)) set.add(inv.month);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [invoices]);

  const availableYears = useMemo(() => {
    const set = new Set<string>(['2025', '2026', '2027']);
    availableMonths.forEach(m => set.add(m.slice(0, 4)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availableMonths]);

  const latestInvoiceMonth = availableMonths[0] || new Date().toISOString().slice(0, 7);

  // Filter state
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [selectedYear, setSelectedYear] = useState<string>(latestInvoiceMonth.slice(0, 4));
  const [selectedMonthNum, setSelectedMonthNum] = useState<string>(latestInvoiceMonth.slice(5, 7)); // '01'..'12' or 'all'
  const [selectedQuarter, setSelectedQuarter] = useState<string>(`${latestInvoiceMonth.slice(0, 4)}-Q4`);
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>({ start: '', end: '' });

  const [methodFilter, setMethodFilter] = useState<MethodFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('room');
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  // Quick inline payment/edit state
  const [quickPayId, setQuickPayId] = useState<string | null>(null);
  const [quickPayMethod, setQuickPayMethod] = useState<PaymentMethod>('transfer');
  const [quickPayDate, setQuickPayDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isUpdatingInv, setIsUpdatingInv] = useState<boolean>(false);

  // Full Create/Edit Revenue Record Modal state
  const [isInvModalOpen, setIsInvModalOpen] = useState(false);
  const [editingInvId, setEditingInvId] = useState<string | null>(null);
  const [invModalError, setInvModalError] = useState('');
  const [isSavingModal, setIsSavingModal] = useState(false);
  const [invForm, setInvForm] = useState<InvoiceModalFormState>({
    month: latestInvoiceMonth,
    roomSourceMode: 'room',
    roomId: rooms[0]?.id || '',
    customRoomLabel: '',
    customTenantName: '',
    rent: '0',
    water: '0',
    other: '0',
    otherDesc: '',
    status: 'paid',
    paymentMethod: 'transfer',
    paymentDate: new Date().toISOString().split('T')[0],
    dueDate: '',
  });

  // Multi-select batch delete
  const [selectedInvIds, setSelectedInvIds] = useState<string[]>([]);

  // Export status feedback
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  // Enrich each invoice with resolved Room & Tenant details
  const enrichedInvoices = useMemo(() => {
    return invoices.map(inv => {
      const room = rooms.find(r => r.id === inv.roomId);
      const tenant =
        tenants.find(t => t.id === inv.tenantId) ||
        (inv.tenantId === 'unknown' || !inv.tenantId ? tenants.find(t => t.roomId === inv.roomId) : undefined) ||
        tenants.find(t => t.roomId === inv.roomId);

      const roomNumber = room?.number || '';
      const roomLabel = room
        ? `Phòng ${room.number}`
        : inv.roomId === 'q1-transfer'
          ? 'Doanh thu chuyển tiếp Q1'
          : inv.roomId || inv.otherDesc || 'Nguồn khác';

      const tenantName =
        inv.customTenantName?.trim() ||
        tenant?.name ||
        (inv.roomId === 'q1-transfer' ? 'Doanh thu chuyển giao Q1' : room ? 'Chưa gán khách' : 'Khách vãng lai');

      const rent = Number(inv.rent) || 0;
      const water = Number(inv.water) || 0;
      const other = Number(inv.other) || 0;
      const extras = water + other;
      const total =
        inv.total !== undefined && inv.total !== null && Number.isFinite(Number(inv.total))
          ? Number(inv.total)
          : rent + extras;

      return {
        raw: inv,
        id: inv.id,
        month: inv.month || '',
        roomId: inv.roomId,
        roomNumber,
        roomLabel,
        tenantName: tenantName.trim(),
        note: inv.otherDesc || '',
        rent,
        water,
        other,
        extras,
        total,
        status: inv.status,
        paymentMethod: inv.paymentMethod,
        paymentDate: inv.paymentDate || '',
        dueDate: inv.dueDate || '',
        issueDate: inv.issueDate || '',
      };
    });
  }, [invoices, rooms, tenants]);

  // Step 1: Filter by Period (used for period-wide KPI cards & payment breakdown)
  const periodInvoices = useMemo(() => {
    return enrichedInvoices.filter(item => {
      if (periodMode === 'all') return true;
      if (periodMode === 'month') {
        if (!item.month) return false;
        if (selectedMonthNum === 'all') {
          return item.month.startsWith(`${selectedYear}-`);
        }
        return item.month === `${selectedYear}-${selectedMonthNum}`;
      }
      if (periodMode === 'quarter') {
        const [qYear, qPart] = selectedQuarter.split('-');
        if (!item.month.startsWith(`${qYear}-`)) return false;
        const mNum = parseInt(item.month.split('-')[1], 10);
        if (qPart === 'Q1') return mNum >= 1 && mNum <= 3;
        if (qPart === 'Q2') return mNum >= 4 && mNum <= 6;
        if (qPart === 'Q3') return mNum >= 7 && mNum <= 9;
        if (qPart === 'Q4') return mNum >= 10 && mNum <= 12;
        return true;
      }
      if (periodMode === 'range') {
        const targetDate = item.paymentDate || item.issueDate || (item.month ? `${item.month}-01` : '');
        if (!targetDate) return false;
        if (dateRange.start && targetDate < dateRange.start) return false;
        if (dateRange.end && targetDate > dateRange.end) return false;
        return true;
      }
      return true;
    });
  }, [enrichedInvoices, periodMode, selectedYear, selectedMonthNum, selectedQuarter, dateRange]);

  // Step 2: Apply Search, Payment Method, and Status filters for Table
  const filteredRows = useMemo(() => {
    const q = normalizeVi(searchQuery);
    const list = periodInvoices.filter(item => {
      if (statusFilter === 'paid' && item.status !== 'paid') return false;
      if (statusFilter === 'unpaid' && item.status === 'paid') return false;

      if (methodFilter !== 'all') {
        if (item.status !== 'paid') return false;
        if (item.paymentMethod !== methodFilter) return false;
      }

      if (q) {
        const haystack = normalizeVi(
          `${item.roomNumber} ${item.roomLabel} ${item.tenantName} ${item.note} ${getPaymentMethodLabel(item.paymentMethod)} ${formatDate(item.paymentDate)}`
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    // Sort
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'room') {
        const numA = a.roomNumber || 'zzz';
        const numB = b.roomNumber || 'zzz';
        cmp = numA.localeCompare(numB, 'vi', { numeric: true });
        if (cmp === 0) cmp = b.month.localeCompare(a.month);
      } else if (sortField === 'date') {
        const dateA = a.paymentDate || a.dueDate || a.month || '';
        const dateB = b.paymentDate || b.dueDate || b.month || '';
        cmp = dateA.localeCompare(dateB);
      } else if (sortField === 'amount') {
        cmp = a.total - b.total;
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [periodInvoices, statusFilter, methodFilter, searchQuery, sortField, sortAsc]);

  // KPI Metrics (from periodInvoices filtered by searchQuery so period totals are accurate and clear)
  const kpiMetrics = useMemo(() => {
    const q = normalizeVi(searchQuery);
    const base = q
      ? periodInvoices.filter(item =>
          normalizeVi(`${item.roomNumber} ${item.roomLabel} ${item.tenantName}`).includes(q)
        )
      : periodInvoices;

    const paidItems = base.filter(i => i.status === 'paid');
    const unpaidItems = base.filter(i => i.status !== 'paid');

    const totalRevenue = paidItems.reduce((s, i) => s + i.total, 0);
    const totalPaidRent = paidItems.reduce((s, i) => s + i.rent, 0);
    const totalPaidExtras = paidItems.reduce((s, i) => s + i.extras, 0);

    const transferItems = paidItems.filter(i => i.paymentMethod === 'transfer');
    const cashItems = paidItems.filter(i => i.paymentMethod === 'cash');
    const ewalletItems = paidItems.filter(i => i.paymentMethod === 'ewallet');

    const transferTotal = transferItems.reduce((s, i) => s + i.total, 0);
    const cashTotal = cashItems.reduce((s, i) => s + i.total, 0);
    const ewalletTotal = ewalletItems.reduce((s, i) => s + i.total, 0);

    const pendingTotal = unpaidItems.reduce((s, i) => s + i.total, 0);

    const paidRoomsCount = new Set(paidItems.map(i => i.roomId)).size;
    const unpaidRoomsCount = new Set(unpaidItems.map(i => i.roomId)).size;
    const totalCount = base.length;
    const collectionRate = totalCount > 0 ? Math.round((paidItems.length / totalCount) * 100) : 0;

    return {
      totalRevenue,
      totalPaidRent,
      totalPaidExtras,
      transferTotal,
      transferCount: transferItems.length,
      cashTotal,
      cashCount: cashItems.length,
      ewalletTotal,
      ewalletCount: ewalletItems.length,
      paidCount: paidItems.length,
      paidRoomsCount,
      unpaidCount: unpaidItems.length,
      unpaidRoomsCount,
      pendingTotal,
      totalCount,
      collectionRate,
    };
  }, [periodInvoices, searchQuery]);

  // Table Footer Sums (exact sum of visible filteredRows)
  const tableTotals = useMemo(() => {
    const sumRent = filteredRows.reduce((s, r) => s + r.rent, 0);
    const sumExtras = filteredRows.reduce((s, r) => s + r.extras, 0);
    const sumTotal = filteredRows.reduce((s, r) => s + r.total, 0);
    const sumPaid = filteredRows.filter(r => r.status === 'paid').reduce((s, r) => s + r.total, 0);
    const sumUnpaid = filteredRows.filter(r => r.status !== 'paid').reduce((s, r) => s + r.total, 0);
    return { sumRent, sumExtras, sumTotal, sumPaid, sumUnpaid };
  }, [filteredRows]);

  // Period Display Label
  const periodLabel = useMemo(() => {
    if (periodMode === 'all') return 'Tất cả các kỳ';
    if (periodMode === 'month') {
      return selectedMonthNum === 'all'
        ? `Cả năm ${selectedYear}`
        : `Tháng ${parseInt(selectedMonthNum, 10)}/${selectedYear}`;
    }
    if (periodMode === 'quarter') {
      const [y, q] = selectedQuarter.split('-');
      return `${q} / ${y}`;
    }
    if (periodMode === 'range') {
      return `Từ ${dateRange.start ? formatDate(dateRange.start) : '...'} đến ${dateRange.end ? formatDate(dateRange.end) : '...'}`;
    }
    return '';
  }, [periodMode, selectedYear, selectedMonthNum, selectedQuarter, dateRange]);

  // Chart 1: Monthly Revenue across selectedYear (100% real data)
  const monthlyChartData = useMemo(() => {
    const targetYear = periodMode === 'quarter' ? selectedQuarter.split('-')[0] : selectedYear;
    return Array.from({ length: 12 }, (_, idx) => {
      const mStr = String(idx + 1).padStart(2, '0');
      const ym = `${targetYear}-${mStr}`;
      const monthInvoices = enrichedInvoices.filter(i => i.month === ym);
      const paidRev = monthInvoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0);
      const pendingRev = monthInvoices.filter(i => i.status !== 'paid').reduce((s, i) => s + i.total, 0);
      const exp = expenses
        .filter(e => e.date && e.date.startsWith(ym))
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);

      return {
        name: `T${idx + 1}`,
        monthKey: ym,
        daThu: paidRev,
        chuaThu: pendingRev,
        chiPhi: exp,
      };
    });
  }, [enrichedInvoices, expenses, periodMode, selectedQuarter, selectedYear]);

  // Chart 2: Payment Method Breakdown for selected period
  const methodChartData = useMemo(() => {
    return [
      { name: 'Chuyển khoản', value: kpiMetrics.transferTotal, color: '#38bdf8' },
      { name: 'Tiền mặt', value: kpiMetrics.cashTotal, color: '#f59e0b' },
      { name: 'Ví điện tử / QR', value: kpiMetrics.ewalletTotal, color: '#10b981' },
    ].filter(d => d.value > 0);
  }, [kpiMetrics]);

  // Toggle sort handler
  const handleToggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'room');
    }
  };

  // Quick Mark Paid / Update Payment
  const handleOpenQuickPay = (row: (typeof enrichedInvoices)[number]) => {
    setQuickPayId(row.id);
    setQuickPayMethod(row.paymentMethod || 'transfer');
    setQuickPayDate(row.paymentDate || new Date().toISOString().split('T')[0]);
  };

  const handleConfirmQuickPay = async (row: (typeof enrichedInvoices)[number]) => {
    setIsUpdatingInv(true);
    try {
      if (row.status === 'paid') {
        await updateInvoice(row.id, {
          paymentMethod: quickPayMethod,
          paymentDate: quickPayDate,
        });
        showFeedback(`Đã cập nhật thông tin thu tiền cho ${row.roomLabel}.`);
      } else {
        await payInvoice(row.id, quickPayMethod, quickPayDate);
        showFeedback(`Đã xác nhận thu tiền ${row.roomLabel} (${getPaymentMethodLabel(quickPayMethod)}).`);
      }
      setQuickPayId(null);
    } finally {
      setIsUpdatingInv(false);
    }
  };

  // Full Create / Edit Invoice Modal Handlers
  const openAddInvoiceModal = () => {
    const defaultMonth =
      periodMode === 'month' && selectedMonthNum !== 'all'
        ? `${selectedYear}-${selectedMonthNum}`
        : latestInvoiceMonth;
    const defaultRoom = rooms[0];
    const defaultTenant = defaultRoom ? tenants.find(t => t.roomId === defaultRoom.id) : undefined;
    setEditingInvId(null);
    setInvModalError('');
    setInvForm({
      month: defaultMonth,
      roomSourceMode: defaultRoom ? 'room' : 'custom',
      roomId: defaultRoom?.id || '',
      customRoomLabel: '',
      customTenantName: defaultTenant?.name || '',
      rent: defaultRoom ? String(defaultRoom.price) : '0',
      water: '0',
      other: '0',
      otherDesc: '',
      status: 'paid',
      paymentMethod: 'transfer',
      paymentDate: new Date().toISOString().split('T')[0],
      dueDate: '',
    });
    setIsInvModalOpen(true);
  };

  const openEditInvoiceModal = (row: (typeof enrichedInvoices)[number]) => {
    const matchedRoom = rooms.find(r => r.id === row.roomId);
    setEditingInvId(row.id);
    setInvModalError('');
    setInvForm({
      month: row.month || latestInvoiceMonth,
      roomSourceMode: matchedRoom ? 'room' : 'custom',
      roomId: matchedRoom ? matchedRoom.id : '',
      customRoomLabel: matchedRoom ? '' : row.roomLabel,
      customTenantName: row.tenantName,
      rent: String(row.rent),
      water: String(row.water),
      other: String(row.other),
      otherDesc: row.note,
      status: row.status,
      paymentMethod: row.paymentMethod || 'transfer',
      paymentDate: row.paymentDate || new Date().toISOString().split('T')[0],
      dueDate: row.dueDate || '',
    });
    setIsInvModalOpen(true);
  };

  const handleSaveInvoiceModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invForm.month) {
      setInvModalError('Vui lòng chọn kỳ hóa đơn.');
      return;
    }
    if (invForm.roomSourceMode === 'room' && !invForm.roomId) {
      setInvModalError('Vui lòng chọn phòng.');
      return;
    }
    if (invForm.roomSourceMode === 'custom' && !invForm.customRoomLabel.trim()) {
      setInvModalError('Vui lòng nhập tên phòng hoặc nguồn thu.');
      return;
    }

    const rentNum = Math.max(0, Number(invForm.rent) || 0);
    const waterNum = Math.max(0, Number(invForm.water) || 0);
    const otherNum = Math.max(0, Number(invForm.other) || 0);
    const totalNum = rentNum + waterNum + otherNum;

    const finalRoomId =
      invForm.roomSourceMode === 'room' ? invForm.roomId : invForm.customRoomLabel.trim();
    const matchedTenant =
      invForm.roomSourceMode === 'room'
        ? tenants.find(t => t.roomId === finalRoomId)
        : undefined;

    setIsSavingModal(true);
    setInvModalError('');
    try {
      const payload: Partial<Invoice> = {
        month: invForm.month,
        roomId: finalRoomId,
        tenantId: matchedTenant?.id || 'unknown',
        customTenantName: invForm.customTenantName.trim() || undefined,
        rent: rentNum,
        water: waterNum,
        other: otherNum,
        otherDesc: invForm.otherDesc.trim() || undefined,
        total: totalNum,
        status: invForm.status,
        paymentMethod: invForm.status === 'paid' ? invForm.paymentMethod : undefined,
        paymentDate: invForm.status === 'paid' ? invForm.paymentDate || new Date().toISOString().split('T')[0] : undefined,
        dueDate: invForm.dueDate || `${invForm.month}-05`,
      };

      if (editingInvId) {
        await updateInvoice(editingInvId, payload);
        showFeedback('Đã cập nhật bản ghi doanh thu.');
      } else {
        const newInv: Invoice = {
          id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          roomId: finalRoomId,
          tenantId: matchedTenant?.id || 'unknown',
          customTenantName: invForm.customTenantName.trim() || undefined,
          month: invForm.month,
          rent: rentNum,
          water: waterNum,
          other: otherNum,
          otherDesc: invForm.otherDesc.trim() || undefined,
          total: totalNum,
          status: invForm.status,
          dueDate: invForm.dueDate || `${invForm.month}-05`,
          issueDate: new Date().toISOString().split('T')[0],
          paymentMethod: invForm.status === 'paid' ? invForm.paymentMethod : undefined,
          paymentDate: invForm.status === 'paid' ? invForm.paymentDate || new Date().toISOString().split('T')[0] : undefined,
        };
        await addInvoice(newInv);
        showFeedback('Đã thêm bản ghi hóa đơn doanh thu mới.');
      }
      setIsInvModalOpen(false);
    } catch (err: any) {
      setInvModalError(err?.message || 'Không thể lưu bản ghi. Vui lòng thử lại.');
    } finally {
      setIsSavingModal(false);
    }
  };

  // Export CSV (UTF-8 BOM so Vietnamese opens cleanly in Excel)
  const handleExportCSV = () => {
    const headers = [
      'STT',
      'Kỳ hóa đơn',
      'Số phòng',
      'Tên người thuê',
      'Tiền thuê phòng (VNĐ)',
      'Phụ thu / DV (VNĐ)',
      'Tổng hóa đơn (VNĐ)',
      'Hình thức thu',
      'Ngày thu tiền',
      'Trạng thái',
    ];

    const escapeCsv = (val: string | number) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filteredRows.map((r, idx) => [
      idx + 1,
      r.month,
      r.roomLabel,
      r.tenantName,
      r.rent,
      r.extras,
      r.total,
      r.status === 'paid' ? getPaymentMethodLabel(r.paymentMethod) : '-',
      r.status === 'paid' && r.paymentDate ? formatDate(r.paymentDate) : 'Chưa thu',
      r.status === 'paid' ? 'Đã thu' : r.status === 'overdue' ? 'Quá hạn' : 'Chờ thu',
    ]);

    rows.push([
      '',
      'TỔNG CỘNG',
      `${filteredRows.length} hóa đơn`,
      '',
      tableTotals.sumRent,
      tableTotals.sumExtras,
      tableTotals.sumTotal,
      `Đã thu: ${formatVND(tableTotals.sumPaid)}`,
      `Còn nợ: ${formatVND(tableTotals.sumUnpaid)}`,
      '',
    ]);

    const csvContent =
      '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows.map(row => row.map(escapeCsv).join(','))].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Bao_Cao_Doanh_Thu_${periodLabel.replace(/[^\w\d]+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showFeedback('Đã tải xuống báo cáo CSV.');
  };

  // Export Excel (.xlsx) directly via ExcelJS
  const handleExportExcel = async () => {
    try {
      setIsExportingExcel(true);
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Báo Cáo Doanh Thu');

      const titleRow = ws.addRow([`BÁO CÁO DOANH THU HÓA ĐƠN HÀNG THÁNG — ${periodLabel.toUpperCase()}`]);
      ws.mergeCells('A1:J1');
      titleRow.getCell(1).font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF0F172A' } };
      titleRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(1).height = 32;

      ws.addRow([
        `Tổng đã thu: ${formatVND(kpiMetrics.totalRevenue)}`,
        '',
        `Chuyển khoản: ${formatVND(kpiMetrics.transferTotal)}`,
        '',
        `Tiền mặt: ${formatVND(kpiMetrics.cashTotal)}`,
        '',
        `Ví điện tử/QR: ${formatVND(kpiMetrics.ewalletTotal)}`,
        '',
        `Còn công nợ: ${formatVND(kpiMetrics.pendingTotal)}`,
        '',
      ]);

      const headers = [
        'STT',
        'Kỳ HĐ',
        'Số phòng',
        'Tên người thuê',
        'Tiền thuê phòng (đ)',
        'Phụ thu / DV (đ)',
        'Tổng hóa đơn (đ)',
        'Hình thức thu',
        'Ngày thu tiền',
        'Trạng thái',
      ];
      const headerRow = ws.addRow(headers);
      headerRow.height = 26;
      headerRow.eachCell(cell => {
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });

      filteredRows.forEach((r, idx) => {
        const row = ws.addRow([
          idx + 1,
          r.month,
          r.roomLabel,
          r.tenantName,
          r.rent,
          r.extras,
          r.total,
          r.status === 'paid' ? getPaymentMethodLabel(r.paymentMethod) : '-',
          r.status === 'paid' && r.paymentDate ? formatDate(r.paymentDate) : 'Chưa thu',
          r.status === 'paid' ? 'Đã thu' : r.status === 'overdue' ? 'Quá hạn' : 'Chờ thu',
        ]);
        row.getCell(5).numFmt = '#,##0';
        row.getCell(6).numFmt = '#,##0';
        row.getCell(7).numFmt = '#,##0';
      });

      const totalRow = ws.addRow([
        '',
        'TỔNG CỘNG',
        `${filteredRows.length} hóa đơn`,
        '',
        tableTotals.sumRent,
        tableTotals.sumExtras,
        tableTotals.sumTotal,
        `Đã thu: ${formatVND(tableTotals.sumPaid)}`,
        `Còn nợ: ${formatVND(tableTotals.sumUnpaid)}`,
        '',
      ]);
      totalRow.eachCell((cell, colNum) => {
        cell.font = { name: 'Arial', size: 10, bold: true };
        cell.border = { top: { style: 'double' }, bottom: { style: 'thin' } };
        if (colNum >= 5 && colNum <= 7) {
          cell.numFmt = '#,##0';
        }
      });

      const widths = [6, 12, 16, 24, 20, 18, 20, 18, 16, 14];
      widths.forEach((w, idx) => {
        ws.getColumn(idx + 1).width = w;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Bao_Cao_Doanh_Thu_${periodLabel.replace(/[^\w\d]+/g, '_')}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showFeedback('Đã xuất file Excel (.xlsx) thành công.');
    } catch (err) {
      console.error('Export Excel error:', err);
      showFeedback('Không thể xuất file Excel. Vui lòng thử lại.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Print / Save PDF via hidden iframe (avoids window.open)
  const handlePrintReport = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const rowsHtml = filteredRows
      .map(
        (r, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${r.month}</td>
        <td><strong>${r.roomLabel}</strong></td>
        <td>${r.tenantName}</td>
        <td style="text-align:right;">${r.rent.toLocaleString('vi-VN')} đ</td>
        <td style="text-align:right;">${r.extras.toLocaleString('vi-VN')} đ</td>
        <td style="text-align:right;"><strong>${r.total.toLocaleString('vi-VN')} đ</strong></td>
        <td>${r.status === 'paid' ? getPaymentMethodLabel(r.paymentMethod) : '-'}</td>
        <td>${r.status === 'paid' && r.paymentDate ? formatDate(r.paymentDate) : 'Chưa thu'}</td>
        <td>${r.status === 'paid' ? 'Đã thu' : r.status === 'overdue' ? 'Quá hạn' : 'Chờ thu'}</td>
      </tr>`
      )
      .join('');

    const html = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Báo Cáo Doanh Thu - ${periodLabel}</title>
          <style>
            body { font-family: Arial, sans-serif; color: #0f172a; padding: 24px; font-size: 12px; }
            h1 { margin: 0 0 4px 0; font-size: 20px; }
            .sub { color: #475569; margin-bottom: 16px; font-size: 13px; }
            .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }
            .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; background: #f8fafc; }
            .kpi-lbl { font-size: 11px; color: #64748b; margin-bottom: 4px; }
            .kpi-val { font-size: 15px; font-weight: bold; color: #0f172a; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; }
            th, td { border: 1px solid #cbd5e1; padding: 7px 8px; font-size: 11px; }
            th { background: #f1f5f9; text-align: left; font-weight: bold; }
            tfoot td { background: #f8fafc; font-weight: bold; border-top: 2px solid #334155; }
            .footer { margin-top: 24px; display: flex; justify-content: space-between; color: #64748b; font-size: 11px; }
          </style>
        </head>
        <body>
          <h1>BÁO CÁO DOANH THU HÓA ĐƠN HÀNG THÁNG</h1>
          <div class="sub">Kỳ báo cáo: <strong>${periodLabel}</strong> · Ngày in: ${new Date().toLocaleDateString('vi-VN')}</div>
          <div class="kpis">
            <div class="kpi"><div class="kpi-lbl">Tổng doanh thu đã thu</div><div class="kpi-val">${formatVND(kpiMetrics.totalRevenue)}</div></div>
            <div class="kpi"><div class="kpi-lbl">Chuyển khoản / Tiền mặt</div><div class="kpi-val">${formatVND(kpiMetrics.transferTotal)} / ${formatVND(kpiMetrics.cashTotal)}</div></div>
            <div class="kpi"><div class="kpi-lbl">Đã thu</div><div class="kpi-val">${kpiMetrics.paidCount} HĐ (${kpiMetrics.paidRoomsCount} phòng)</div></div>
            <div class="kpi"><div class="kpi-lbl">Chưa thu / Công nợ</div><div class="kpi-val">${kpiMetrics.unpaidCount} HĐ (${formatVND(kpiMetrics.pendingTotal)})</div></div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="text-align:center;">STT</th>
                <th>Kỳ HĐ</th>
                <th>Số phòng</th>
                <th>Tên người thuê</th>
                <th style="text-align:right;">Tiền thuê</th>
                <th style="text-align:right;">Phụ thu / DV</th>
                <th style="text-align:right;">Tổng hóa đơn</th>
                <th>Hình thức thu</th>
                <th>Ngày thu tiền</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr>
                <td colspan="4">TỔNG CỘNG (${filteredRows.length} hóa đơn)</td>
                <td style="text-align:right;">${tableTotals.sumRent.toLocaleString('vi-VN')} đ</td>
                <td style="text-align:right;">${tableTotals.sumExtras.toLocaleString('vi-VN')} đ</td>
                <td style="text-align:right;">${tableTotals.sumTotal.toLocaleString('vi-VN')} đ</td>
                <td colspan="3">Đã thu: ${formatVND(tableTotals.sumPaid)} · Còn nợ: ${formatVND(tableTotals.sumUnpaid)}</td>
              </tr>
            </tfoot>
          </table>
          <div class="footer">
            <div>Nguồn dữ liệu: Hóa đơn hàng tháng</div>
            <div>Người lập báo cáo: Ban Quản Trị</div>
          </div>
        </body>
      </html>
    `;

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          if (iframe.parentNode) document.body.removeChild(iframe);
        }, 1000);
      }, 250);
    }
  };

  const formatShortAxis = (num: number) => {
    if (num >= 1_000_000) return `${parseFloat((num / 1_000_000).toFixed(1))}M`;
    if (num >= 1_000) return `${parseFloat((num / 1_000).toFixed(0))}K`;
    return String(num);
  };

  // Secondary operations tab data
  const repairIssues = useMemo(() => issues.filter(i => i.type === 'repair'), [issues]);
  const cleaningHistory = useMemo(
    () => issues.filter(i => i.status === 'resolved' && i.type === 'cleaning'),
    [issues]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#f8fafc] flex items-center gap-2.5 tracking-tight">
            <FileBarChart className="text-[#38bdf8] shrink-0" size={24} />
            <EditableText
              value={getUiTitle('reports.title', 'Báo cáo Doanh thu')}
              onSave={val => updateUiTitle('reports.title', val)}
              canEdit={isLandlord}
              editTooltip="Đổi tiêu đề Báo cáo Doanh thu"
            />
          </h1>
          <div className="text-sm text-[#94a3b8] mt-1">
            <EditableText
              value={getUiTitle(
                'reports.subtitle',
                'Tổng hợp trực tiếp từ danh sách hóa đơn hàng tháng · Tự động đồng bộ theo thời gian thực'
              )}
              onSave={val => updateUiTitle('reports.subtitle', val)}
              canEdit={isLandlord}
              editTooltip="Chỉnh sửa mô tả"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Sub-tabs */}
          <div className="flex items-center gap-1 p-1 bg-[#0f172a]/80 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('revenue')}
              className={cn(
                'px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                activeTab === 'revenue'
                  ? 'bg-[#38bdf8] text-[#0f172a]'
                  : 'text-[#94a3b8] hover:text-[#f8fafc]'
              )}
            >
              Doanh thu Hóa đơn
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('operations')}
              className={cn(
                'px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                activeTab === 'operations'
                  ? 'bg-[#38bdf8] text-[#0f172a]'
                  : 'text-[#94a3b8] hover:text-[#f8fafc]'
              )}
            >
              Tổng hợp Vận hành
            </button>
          </div>

          {activeTab === 'revenue' && (
            <div className="flex flex-wrap items-center gap-2">
              {isLandlord && (
                <Button
                  type="button"
                  size="sm"
                  onClick={openAddInvoiceModal}
                  className="gap-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Plus size={14} />
                  Thêm hóa đơn
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                className="gap-1.5 text-xs text-[#cbd5e1] border-white/15 hover:bg-white/5 whitespace-nowrap cursor-pointer"
              >
                <Download size={14} />
                Xuất CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                disabled={isExportingExcel}
                className="gap-1.5 text-xs text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/10 whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet size={14} />
                {isExportingExcel ? 'Đang xuất...' : 'Xuất Excel'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handlePrintReport}
                className="gap-1.5 text-xs text-[#38bdf8] border-[#38bdf8]/40 hover:bg-[#38bdf8]/10 whitespace-nowrap cursor-pointer"
              >
                <Printer size={14} />
                In / PDF
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedbackMsg && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 size={15} />
            {feedbackMsg}
          </span>
          <button type="button" onClick={() => setFeedbackMsg(null)} className="hover:text-white cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {activeTab === 'revenue' && (
        <div className="space-y-6">
          {/* FILTER TOOLBAR */}
          <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-4 space-y-3.5">
            <div className="flex flex-col xl:flex-row gap-3 justify-between">
              {/* Period Mode & Selectors */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1 p-1 bg-[#0f172a] rounded-lg border border-white/10">
                  {(
                    [
                      { id: 'month', label: 'Tháng / Năm' },
                      { id: 'quarter', label: 'Theo Quý' },
                      { id: 'range', label: 'Khoảng ngày' },
                      { id: 'all', label: 'Tất cả' },
                    ] as const
                  ).map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPeriodMode(m.id)}
                      className={cn(
                        'px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                        periodMode === m.id
                          ? 'bg-[#38bdf8]/20 text-[#38bdf8]'
                          : 'text-[#94a3b8] hover:text-[#f8fafc]'
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {periodMode === 'month' && (
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedMonthNum}
                      onChange={e => setSelectedMonthNum(e.target.value)}
                      className="px-3 py-2 rounded-lg bg-[#0f172a] border border-white/10 text-xs font-medium text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                    >
                      <option value="all">Cả năm {selectedYear}</option>
                      {Array.from({ length: 12 }, (_, idx) => {
                        const m = String(idx + 1).padStart(2, '0');
                        return (
                          <option key={m} value={m}>
                            Tháng {idx + 1}
                          </option>
                        );
                      })}
                    </select>
                    <select
                      value={selectedYear}
                      onChange={e => setSelectedYear(e.target.value)}
                      className="px-3 py-2 rounded-lg bg-[#0f172a] border border-white/10 text-xs font-medium text-[#f8fafc] focus:outline-none focus:border-[#38bdf8] tabular-nums"
                    >
                      {availableYears.map(y => (
                        <option key={y} value={y}>
                          Năm {y}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {periodMode === 'quarter' && (
                  <select
                    value={selectedQuarter}
                    onChange={e => setSelectedQuarter(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-[#0f172a] border border-white/10 text-xs font-medium text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                  >
                    {availableYears.map(y => (
                      <React.Fragment key={y}>
                        <option value={`${y}-Q1`}>Quý I / {y}</option>
                        <option value={`${y}-Q2`}>Quý II / {y}</option>
                        <option value={`${y}-Q3`}>Quý III / {y}</option>
                        <option value={`${y}-Q4`}>Quý IV / {y}</option>
                      </React.Fragment>
                    ))}
                  </select>
                )}

                {periodMode === 'range' && (
                  <div className="flex items-center gap-2 bg-[#0f172a] border border-white/10 rounded-lg px-3 py-1.5">
                    <input
                      type="date"
                      value={dateRange.start}
                      onChange={e => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                      className="bg-transparent text-xs text-[#f8fafc] focus:outline-none"
                    />
                    <span className="text-[#64748b]">–</span>
                    <input
                      type="date"
                      value={dateRange.end}
                      onChange={e => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                      className="bg-transparent text-xs text-[#f8fafc] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Search, Payment Method, Status */}
              <div className="flex flex-wrap items-center gap-2.5 flex-1 xl:justify-end">
                <div className="relative min-w-[220px] flex-1 xl:max-w-xs">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94a3b8] pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Tìm số phòng (401) hoặc tên người thuê..."
                    className="w-full pl-9 pr-8 py-2 rounded-lg bg-[#0f172a] border border-white/10 text-xs text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94a3b8] hover:text-[#f8fafc] cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <select
                  value={methodFilter}
                  onChange={e => setMethodFilter(e.target.value as MethodFilter)}
                  className="px-3 py-2 rounded-lg bg-[#0f172a] border border-white/10 text-xs font-medium text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                >
                  <option value="all">Tất cả hình thức thu</option>
                  <option value="transfer">Chuyển khoản</option>
                  <option value="cash">Tiền mặt</option>
                  <option value="ewallet">Ví điện tử / QR</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value as StatusFilter)}
                  className="px-3 py-2 rounded-lg bg-[#0f172a] border border-white/10 text-xs font-medium text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="paid">Đã thu</option>
                  <option value="unpaid">Chưa thu / Công nợ</option>
                </select>
              </div>
            </div>

            {/* Quick Month Shortcuts */}
            {availableMonths.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/5 text-xs">
                <span className="text-[#64748b] mr-1">Kỳ gần đây:</span>
                {availableMonths.slice(0, 6).map(ym => {
                  const isActive = periodMode === 'month' && `${selectedYear}-${selectedMonthNum}` === ym;
                  return (
                    <button
                      key={ym}
                      type="button"
                      onClick={() => {
                        setPeriodMode('month');
                        setSelectedYear(ym.slice(0, 4));
                        setSelectedMonthNum(ym.slice(5, 7));
                      }}
                      className={cn(
                        'px-2.5 py-1 rounded-md font-mono tabular-nums text-[11px] transition-colors cursor-pointer',
                        isActive
                          ? 'bg-[#38bdf8]/20 text-[#38bdf8] border border-[#38bdf8]/40 font-semibold'
                          : 'bg-[#0f172a]/70 text-[#94a3b8] border border-white/5 hover:text-[#f8fafc]'
                      )}
                    >
                      {ym.slice(5, 7)}/{ym.slice(0, 4)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4 KPI SUMMARY CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Card 1: Total Revenue */}
            <Card className="border-white/10">
              <CardContent className="p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#94a3b8]">Tổng doanh thu ({periodLabel})</span>
                  <Wallet size={16} className="text-emerald-400" />
                </div>
                <p className="text-2xl font-bold text-emerald-400 tabular-nums">
                  {formatVND(kpiMetrics.totalRevenue)}
                </p>
                <div className="text-xs text-[#94a3b8] flex flex-wrap items-center gap-2 tabular-nums">
                  <span>Tiền thuê: {formatVND(kpiMetrics.totalPaidRent)}</span>
                  {kpiMetrics.totalPaidExtras > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Phụ thu: {formatVND(kpiMetrics.totalPaidExtras)}</span>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Card 2: By Payment Method */}
            <Card className="border-white/10">
              <CardContent className="p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#94a3b8]">Doanh thu theo hình thức thu</span>
                  <Building2 size={16} className="text-[#38bdf8]" />
                </div>
                <div className="space-y-1.5 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-[#cbd5e1]">Chuyển khoản ({kpiMetrics.transferCount} HĐ)</span>
                    <span className="font-semibold text-[#38bdf8]">{formatVND(kpiMetrics.transferTotal)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#cbd5e1]">Tiền mặt ({kpiMetrics.cashCount} HĐ)</span>
                    <span className="font-semibold text-amber-400">{formatVND(kpiMetrics.cashTotal)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#cbd5e1]">Ví điện tử / QR ({kpiMetrics.ewalletCount} HĐ)</span>
                    <span className="font-semibold text-emerald-400">{formatVND(kpiMetrics.ewalletTotal)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Card 3: Collected Count */}
            <Card className="border-white/10">
              <CardContent className="p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#94a3b8]">Hóa đơn / Phòng đã thu</span>
                  <CheckCircle2 size={16} className="text-emerald-400" />
                </div>
                <p className="text-2xl font-bold text-[#f8fafc] tabular-nums">
                  {kpiMetrics.paidCount}{' '}
                  <span className="text-sm font-normal text-[#94a3b8]">hóa đơn</span>
                </p>
                <div className="text-xs text-[#94a3b8] tabular-nums flex items-center gap-2">
                  <span>{kpiMetrics.paidRoomsCount} phòng đã thanh toán</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-400 font-medium">{kpiMetrics.collectionRate}% hoàn thành</span>
                </div>
              </CardContent>
            </Card>

            {/* Card 4: Pending / Debt */}
            <Card className="border-white/10">
              <CardContent className="p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#94a3b8]">Chưa thu / Công nợ</span>
                  <Clock
                    size={16}
                    className={kpiMetrics.unpaidCount > 0 ? 'text-amber-400' : 'text-emerald-400'}
                  />
                </div>
                <p
                  className={cn(
                    'text-2xl font-bold tabular-nums',
                    kpiMetrics.unpaidCount > 0 ? 'text-amber-400' : 'text-emerald-400'
                  )}
                >
                  {formatVND(kpiMetrics.pendingTotal)}
                </p>
                <p className="text-xs text-[#94a3b8] tabular-nums">
                  {kpiMetrics.unpaidCount > 0
                    ? `${kpiMetrics.unpaidCount} hóa đơn (${kpiMetrics.unpaidRoomsCount} phòng) chưa thu`
                    : 'Không có công nợ tồn đọng trong kỳ'}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* MAIN REVENUE TABLE */}
          <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/10 bg-[#0f172a]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#f8fafc] flex items-center gap-2 flex-wrap">
                  <EditableText
                    value={getUiTitle('reports.tableTitle', 'Bảng kê Doanh thu Chi tiết')}
                    onSave={val => updateUiTitle('reports.tableTitle', val)}
                    canEdit={isLandlord}
                    editTooltip="Đổi tiêu đề bảng kê"
                  />
                  <span className="text-[#94a3b8] font-normal">— {periodLabel}</span>
                </h2>
                <p className="text-xs text-[#94a3b8] mt-0.5">
                  Hiển thị {filteredRows.length} hóa đơn khớp điều kiện lọc · Số liệu đồng bộ từ Hóa đơn hàng tháng
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#94a3b8]">Sắp xếp:</span>
                {(
                  [
                    { id: 'room', label: 'Số phòng' },
                    { id: 'date', label: 'Ngày thu' },
                    { id: 'amount', label: 'Số tiền' },
                  ] as const
                ).map(s => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleToggleSort(s.id)}
                    className={cn(
                      'px-2.5 py-1 rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer',
                      sortField === s.id
                        ? 'bg-[#38bdf8]/20 text-[#38bdf8] font-medium'
                        : 'bg-[#0f172a] text-[#94a3b8] hover:text-[#f8fafc]'
                    )}
                  >
                    {s.label}
                    {sortField === s.id && <ArrowUpDown size={11} />}
                  </button>
                ))}
              </div>
            </div>

            {isLandlord && selectedInvIds.length > 0 && (
              <div className="px-4 pt-3">
                <BatchActionBar
                  selectedCount={selectedInvIds.length}
                  totalCount={filteredRows.length}
                  onSelectAll={() => setSelectedInvIds(filteredRows.map(r => r.id))}
                  onClearSelection={() => setSelectedInvIds([])}
                  onDeleteSelected={async () => {
                    const count = selectedInvIds.length;
                    await deleteInvoicesBatch(selectedInvIds);
                    setSelectedInvIds([]);
                    showFeedback(`Đã xóa ${count} hóa đơn đã chọn.`);
                  }}
                  itemLabel="hóa đơn"
                />
              </div>
            )}

            <ResponsiveTableContainer>
              <table className="w-full min-w-[920px] text-left border-collapse">
                <thead className="bg-[#0f172a] text-[#94a3b8] text-xs border-b border-white/10">
                  <tr>
                    <th className="sticky left-0 z-20 bg-[#0f172a] px-3 py-3 sm:px-4 font-semibold whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">
                      <div className="flex items-center gap-2">
                        {isLandlord && (
                          <input
                            type="checkbox"
                            checked={
                              filteredRows.length > 0 &&
                              filteredRows.every(r => selectedInvIds.includes(r.id))
                            }
                            onChange={e =>
                              setSelectedInvIds(e.target.checked ? filteredRows.map(r => r.id) : [])
                            }
                            aria-label="Chọn tất cả hóa đơn"
                            className="w-4 h-4 rounded border-white/20 bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                          />
                        )}
                        <span>Số phòng</span>
                      </div>
                    </th>
                    <th className="px-3 py-3 sm:px-4 font-semibold text-center w-12">STT</th>
                    <th className="px-3 py-3 sm:px-4 font-semibold whitespace-nowrap">Kỳ HĐ</th>
                    <th className="px-3 py-3 sm:px-4 font-semibold whitespace-nowrap">Tên người thuê</th>
                    <th className="px-3 py-3 sm:px-4 font-semibold text-right whitespace-nowrap">Số tiền thuê</th>
                    <th className="px-3 py-3 sm:px-4 font-semibold text-right whitespace-nowrap">Phụ thu / DV</th>
                    <th className="px-3 py-3 sm:px-4 font-semibold text-right whitespace-nowrap">Tổng hóa đơn</th>
                    <th className="px-3 py-3 sm:px-4 font-semibold whitespace-nowrap">Hình thức thu</th>
                    <th className="px-3 py-3 sm:px-4 font-semibold whitespace-nowrap">Ngày thu tiền</th>
                    <th className="px-3 py-3 sm:px-4 font-semibold whitespace-nowrap">
                      <EditableText
                        value={getUiTitle('reports.noteColumn', 'Ghi chú')}
                        onSave={val => updateUiTitle('reports.noteColumn', val)}
                        canEdit={isLandlord}
                        editTooltip="Đổi tên cột ghi chú"
                      />
                    </th>
                    <th className="px-3 py-3 sm:px-4 font-semibold whitespace-nowrap">Trạng thái</th>
                    {isLandlord && (
                      <th className="px-3 py-3 sm:px-4 font-semibold text-right whitespace-nowrap">Thao tác</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs sm:text-sm">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isLandlord ? 12 : 11}
                        className="px-6 py-12 text-center text-[#94a3b8]"
                      >
                        Không tìm thấy hóa đơn nào phù hợp với bộ lọc trong {periodLabel}.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row, index) => {
                      const isEditingThis = quickPayId === row.id;
                      const isPaid = row.status === 'paid';
                      const isOverdue = row.status === 'overdue';
                      const isChecked = selectedInvIds.includes(row.id);

                      return (
                        <tr
                          key={row.id}
                          className={cn(
                            'transition-colors',
                            isChecked ? 'bg-[#38bdf8]/5' : 'hover:bg-white/[0.03]'
                          )}
                        >
                          <td
                            className={cn(
                              'sticky left-0 z-10 px-3 py-2.5 sm:px-4 sm:py-3 font-semibold text-[#f8fafc] whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]',
                              isChecked ? 'bg-[#172b3d]' : 'bg-[#1e293b]'
                            )}
                          >
                            <div className="flex items-center gap-2">
                              {isLandlord && (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() =>
                                    setSelectedInvIds(prev =>
                                      prev.includes(row.id)
                                        ? prev.filter(id => id !== row.id)
                                        : [...prev, row.id]
                                    )
                                  }
                                  aria-label={`Chọn ${row.roomLabel}`}
                                  className="w-4 h-4 rounded border-white/20 bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                                />
                              )}
                              <span>{row.roomLabel}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 sm:px-4 sm:py-3 text-center text-xs text-[#64748b] tabular-nums">
                            {index + 1}
                          </td>
                          <td className="px-3 py-2.5 sm:px-4 sm:py-3 font-mono text-xs text-[#94a3b8] tabular-nums whitespace-nowrap">
                            {row.month ? `${row.month.slice(5, 7)}/${row.month.slice(0, 4)}` : '-'}
                          </td>
                          <td className="px-3 py-2.5 sm:px-4 sm:py-3 text-[#cbd5e1] whitespace-nowrap">
                            {row.tenantName}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-[#f8fafc] tabular-nums whitespace-nowrap">
                            {formatVND(row.rent)}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-[#94a3b8] tabular-nums whitespace-nowrap">
                            {row.extras > 0 ? formatVND(row.extras) : '0đ'}
                          </td>
                          <td
                            className={cn(
                              'px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap',
                              isPaid ? 'text-emerald-400' : 'text-amber-400'
                            )}
                          >
                            {formatVND(row.total)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {isEditingThis ? (
                              <select
                                value={quickPayMethod}
                                onChange={e => setQuickPayMethod(e.target.value as PaymentMethod)}
                                className="px-2 py-1 rounded bg-[#0f172a] border border-[#38bdf8] text-xs text-[#f8fafc] focus:outline-none"
                              >
                                <option value="transfer">Chuyển khoản</option>
                                <option value="cash">Tiền mặt</option>
                                <option value="ewallet">Ví điện tử / QR</option>
                              </select>
                            ) : isPaid ? (
                              <span
                                className={cn(
                                  'text-xs font-medium',
                                  row.paymentMethod === 'cash'
                                    ? 'text-amber-300'
                                    : row.paymentMethod === 'ewallet'
                                      ? 'text-emerald-300'
                                      : 'text-[#38bdf8]'
                                )}
                              >
                                {getPaymentMethodLabel(row.paymentMethod)}
                              </span>
                            ) : (
                              <span className="text-xs text-[#64748b]">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap">
                            {isEditingThis ? (
                              <input
                                type="date"
                                value={quickPayDate}
                                onChange={e => setQuickPayDate(e.target.value)}
                                className="px-2 py-1 rounded bg-[#0f172a] border border-[#38bdf8] text-xs text-[#f8fafc] focus:outline-none"
                              />
                            ) : isPaid && row.paymentDate ? (
                              <span className="text-[#f8fafc]">{formatDate(row.paymentDate)}</span>
                            ) : (
                              <span className="text-[#64748b]">
                                Chưa thu{row.dueDate ? ` · Hạn ${formatDate(row.dueDate)}` : ''}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#94a3b8] max-w-[180px] truncate" title={row.note}>
                            {row.note || '-'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {isPaid ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                                <CheckCircle2 size={13} />
                                Đã thu
                              </span>
                            ) : isOverdue ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400">
                                <AlertTriangle size={13} />
                                Quá hạn
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400">
                                <Clock size={13} />
                                Chờ thu
                              </span>
                            )}
                          </td>
                          {isLandlord && (
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              {isEditingThis ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isUpdatingInv}
                                    onClick={() => handleConfirmQuickPay(row)}
                                    className="p-1.5 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                                    title="Lưu"
                                  >
                                    <Check size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setQuickPayId(null)}
                                    className="p-1.5 rounded bg-white/10 text-[#94a3b8] hover:text-white cursor-pointer"
                                    title="Hủy"
                                  >
                                    <X size={14} />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  {!isPaid && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenQuickPay(row)}
                                      className="px-2 py-1 rounded-md bg-[#38bdf8]/15 border border-[#38bdf8]/30 text-xs font-medium text-[#38bdf8] hover:bg-[#38bdf8]/25 cursor-pointer"
                                    >
                                      Thu tiền
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openEditInvoiceModal(row)}
                                    className="p-1.5 rounded-lg text-[#94a3b8] hover:text-[#38bdf8] hover:bg-[#38bdf8]/10 transition-colors cursor-pointer"
                                    title="Chỉnh sửa hóa đơn"
                                  >
                                    <Edit2 size={14} />
                                  </button>
                                  <InlineDeleteControl
                                    onConfirm={async () => {
                                      await deleteInvoice(row.id);
                                      setSelectedInvIds(prev => prev.filter(id => id !== row.id));
                                      showFeedback(`Đã xóa hóa đơn ${row.roomLabel}.`);
                                    }}
                                    title={`Xóa hóa đơn ${row.roomLabel}`}
                                    size="xs"
                                  />
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredRows.length > 0 && (
                  <tfoot className="bg-[#0f172a] border-t-2 border-white/15 text-xs sm:text-sm font-bold">
                    <tr>
                      <td className="sticky left-0 z-20 bg-[#0f172a] px-3 py-3 sm:px-4 sm:py-3.5 text-[#f8fafc] whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">
                        TỔNG CỘNG
                      </td>
                      <td colSpan={3} className="px-3 py-3 sm:px-4 sm:py-3.5 text-[#94a3b8] font-medium whitespace-nowrap">
                        {filteredRows.length} hóa đơn
                      </td>
                      <td className="px-3 py-3 sm:px-4 sm:py-3.5 text-right text-[#f8fafc] tabular-nums whitespace-nowrap">
                        {formatVND(tableTotals.sumRent)}
                      </td>
                      <td className="px-3 py-3 sm:px-4 sm:py-3.5 text-right text-[#cbd5e1] tabular-nums whitespace-nowrap">
                        {formatVND(tableTotals.sumExtras)}
                      </td>
                      <td className="px-3 py-3 sm:px-4 sm:py-3.5 text-right text-emerald-400 tabular-nums whitespace-nowrap">
                        {formatVND(tableTotals.sumTotal)}
                      </td>
                      <td
                        colSpan={isLandlord ? 5 : 4}
                        className="px-3 py-3 sm:px-4 sm:py-3.5 text-xs font-medium text-[#94a3b8] tabular-nums whitespace-nowrap"
                      >
                        Đã thu:{' '}
                        <strong className="text-emerald-400">{formatVND(tableTotals.sumPaid)}</strong>
                        {tableTotals.sumUnpaid > 0 && (
                          <>
                            {' '}
                            · Còn công nợ:{' '}
                            <strong className="text-amber-400">{formatVND(tableTotals.sumUnpaid)}</strong>
                          </>
                        )}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </ResponsiveTableContainer>
          </div>

          {/* ANALYTICS CHARTS (100% Real Data) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-8 border-white/10">
              <div className="px-6 py-4 border-b border-white/10 bg-[#0f172a]/50 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#f8fafc]">
                    Biểu đồ Doanh thu Hóa đơn Năm {periodMode === 'quarter' ? selectedQuarter.split('-')[0] : selectedYear}
                  </h3>
                  <p className="text-xs text-[#94a3b8] mt-0.5">
                    Tổng hợp số liệu thực tế từ hóa đơn đã thu, công nợ chờ thu và chi phí vận hành
                  </p>
                </div>
              </div>
              <CardContent className="p-5 h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyChartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} opacity={0.35} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickFormatter={formatShortAxis}
                    />
                    <Tooltip
                      formatter={(val: number) => formatVND(val)}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', color: '#94a3b8' }} />
                    <Bar dataKey="daThu" name="Đã thu" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="chuaThu" name="Chưa thu / Công nợ" fill="#f59e0b" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="chiPhi" name="Chi phí" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-4 border-white/10">
              <div className="px-6 py-4 border-b border-white/10 bg-[#0f172a]/50">
                <h3 className="text-sm font-bold text-[#f8fafc]">Tỷ trọng theo Hình thức thu</h3>
                <p className="text-xs text-[#94a3b8] mt-0.5">Kỳ đang chọn: {periodLabel}</p>
              </div>
              <CardContent className="p-5 h-[290px] flex flex-col justify-center">
                {methodChartData.length === 0 ? (
                  <p className="text-center text-xs text-[#94a3b8]">
                    Chưa có khoản thu nào được ghi nhận trong {periodLabel}.
                  </p>
                ) : (
                  <>
                    <div className="h-[180px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={methodChartData}
                            cx="50%"
                            cy="50%"
                            innerRadius={48}
                            outerRadius={76}
                            paddingAngle={3}
                            dataKey="value"
                          >
                            {methodChartData.map((entry, idx) => (
                              <Cell key={idx} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(val: number) => formatVND(val)}
                            contentStyle={{
                              backgroundColor: '#0f172a',
                              border: '1px solid rgba(255,255,255,0.12)',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-1.5 pt-2 border-t border-white/5 text-xs tabular-nums">
                      {methodChartData.map(m => {
                        const pct =
                          kpiMetrics.totalRevenue > 0
                            ? Math.round((m.value / kpiMetrics.totalRevenue) * 100)
                            : 0;
                        return (
                          <div key={m.name} className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-2 text-[#cbd5e1]">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: m.color }}
                              />
                              {m.name}
                            </span>
                            <span className="font-semibold text-[#f8fafc]">
                              {formatVND(m.value)} ({pct}%)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: OPERATIONS SUMMARY (Maintenance Logs, Issues, Cleaning) */}
      {activeTab === 'operations' && (
        <div className="space-y-6">
          {/* Device Maintenance History Table */}
          <Card className="border-white/10">
            <div className="px-6 py-4 border-b border-white/10 bg-[#0f172a]/50 flex justify-between items-center">
              <h3 className="font-bold text-[#f8fafc] flex items-center gap-2 text-sm">
                <Wrench size={16} className="text-[#38bdf8]" />
                <EditableText
                  value={getUiTitle('reports.opsTitle', 'Nhật ký Bảo trì Thiết bị theo Phòng')}
                  onSave={val => updateUiTitle('reports.opsTitle', val)}
                  canEdit={isLandlord}
                  editTooltip="Đổi tiêu đề nhật ký bảo trì"
                />
              </h3>
              <span className="text-xs text-[#94a3b8] tabular-nums">{maintenanceLogs.length} bản ghi</span>
            </div>
            <CardContent className="p-0">
              <ResponsiveTableContainer>
                <div className="max-h-[320px] overflow-y-auto">
                  <table className="w-full min-w-[640px] text-left text-xs sm:text-sm">
                    <thead className="bg-[#0f172a] text-[#94a3b8] text-xs sticky top-0 z-20">
                      <tr>
                        <th className="sticky left-0 z-30 bg-[#0f172a] px-3 py-2.5 sm:px-5 sm:py-3 font-medium whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">Phòng</th>
                        <th className="px-3 py-2.5 sm:px-5 sm:py-3 font-medium whitespace-nowrap">Ngày</th>
                        <th className="px-3 py-2.5 sm:px-5 sm:py-3 font-medium whitespace-nowrap">Thiết bị</th>
                        <th className="px-3 py-2.5 sm:px-5 sm:py-3 font-medium">Nội dung xử lý</th>
                        <th className="px-3 py-2.5 sm:px-5 sm:py-3 font-medium text-right whitespace-nowrap">Chi phí</th>
                        <th className="px-3 py-2.5 sm:px-5 sm:py-3 font-medium whitespace-nowrap">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {maintenanceLogs.map(m => (
                        <tr key={m.id} className="hover:bg-white/[0.03]">
                          <td className="sticky left-0 z-10 bg-[#1e293b] px-3 py-2.5 sm:px-5 sm:py-3 font-medium text-[#f8fafc] whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">
                            Phòng {m.roomNumber}
                          </td>
                          <td className="px-3 py-2.5 sm:px-5 sm:py-3 font-mono text-xs text-[#94a3b8] tabular-nums whitespace-nowrap">
                            {formatDate(m.performedDate)}
                          </td>
                          <td className="px-3 py-2.5 sm:px-5 sm:py-3 text-[#38bdf8] whitespace-nowrap">{getDeviceLabel(m.deviceCategory, maintenanceDevices)}</td>
                          <td className="px-3 py-2.5 sm:px-5 sm:py-3 text-[#cbd5e1] max-w-md truncate" title={m.description}>
                            {m.description}
                          </td>
                          <td className="px-3 py-2.5 sm:px-5 sm:py-3 text-right font-medium text-[#f8fafc] tabular-nums whitespace-nowrap">
                            {m.cost ? formatVND(m.cost) : '0đ'}
                          </td>
                          <td className="px-3 py-2.5 sm:px-5 sm:py-3 text-xs whitespace-nowrap">
                            <span
                              className={cn(
                                'font-medium',
                                m.status === 'completed'
                                  ? 'text-emerald-400'
                                  : m.status === 'monitoring'
                                    ? 'text-amber-400'
                                    : 'text-rose-400'
                              )}
                            >
                              {getMaintenanceStatusLabel(m.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ResponsiveTableContainer>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="border-white/10">
              <div className="px-6 py-4 border-b border-white/10 bg-[#0f172a]/50 flex justify-between items-center">
                <h3 className="font-bold text-[#f8fafc] flex items-center gap-2 text-sm">
                  <Wrench size={16} /> Yêu cầu Sự cố ({repairIssues.length})
                </h3>
              </div>
              <CardContent className="p-0">
                <ResponsiveTableContainer>
                  <div className="max-h-[280px] overflow-y-auto">
                    <table className="w-full min-w-[460px] text-left text-xs sm:text-sm">
                      <thead className="bg-[#0f172a] text-[#94a3b8] text-xs sticky top-0 z-20">
                        <tr>
                          <th className="sticky left-0 z-30 bg-[#0f172a] px-3 py-2.5 sm:px-5 sm:py-3 font-medium whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">Phòng</th>
                          <th className="px-3 py-2.5 sm:px-5 sm:py-3 font-medium whitespace-nowrap">Ngày</th>
                          <th className="px-3 py-2.5 sm:px-5 sm:py-3 font-medium">Sự cố</th>
                          <th className="px-3 py-2.5 sm:px-5 sm:py-3 font-medium whitespace-nowrap">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {repairIssues.map(h => (
                          <tr key={h.id} className="hover:bg-white/[0.03]">
                            <td className="sticky left-0 z-10 bg-[#1e293b] px-3 py-2.5 sm:px-5 sm:py-3 text-[#f8fafc] font-medium whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">
                              {h.roomId === 'other'
                                ? 'Khác'
                                : `Phòng ${rooms.find(r => r.id === h.roomId)?.number || h.roomId}`}
                            </td>
                            <td className="px-3 py-2.5 sm:px-5 sm:py-3 text-xs text-[#94a3b8] tabular-nums whitespace-nowrap">{formatDate(h.createdAt)}</td>
                            <td className="px-3 py-2.5 sm:px-5 sm:py-3 text-[#cbd5e1]">{h.title}</td>
                            <td className="px-3 py-2.5 sm:px-5 sm:py-3 text-xs whitespace-nowrap">
                              <span
                                className={
                                  h.status === 'resolved'
                                    ? 'text-emerald-400'
                                    : h.status === 'in-progress'
                                      ? 'text-[#38bdf8]'
                                      : 'text-amber-400'
                                }
                              >
                                {h.status === 'resolved' ? 'Đã xong' : h.status === 'in-progress' ? 'Đang sửa' : 'Mới'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </ResponsiveTableContainer>
              </CardContent>
            </Card>

            <Card className="border-white/10">
              <div className="px-6 py-4 border-b border-white/10 bg-[#0f172a]/50 flex justify-between items-center">
                <h3 className="font-bold text-[#f8fafc] flex items-center gap-2 text-sm">
                  <Sparkles size={16} /> Lịch sử Dọn dẹp ({cleaningHistory.length})
                </h3>
              </div>
              <CardContent className="p-0">
                <ResponsiveTableContainer>
                  <div className="max-h-[280px] overflow-y-auto">
                    <table className="w-full min-w-[360px] text-left text-xs sm:text-sm">
                      <thead className="bg-[#0f172a] text-[#94a3b8] text-xs sticky top-0 z-20">
                        <tr>
                          <th className="sticky left-0 z-30 bg-[#0f172a] px-3 py-2.5 sm:px-5 sm:py-3 font-medium whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">Phòng</th>
                          <th className="px-3 py-2.5 sm:px-5 sm:py-3 font-medium whitespace-nowrap">Ngày</th>
                          <th className="px-3 py-2.5 sm:px-5 sm:py-3 font-medium whitespace-nowrap">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {cleaningHistory.map(h => (
                          <tr key={h.id} className="hover:bg-white/[0.03]">
                            <td className="sticky left-0 z-10 bg-[#1e293b] px-3 py-2.5 sm:px-5 sm:py-3 text-[#f8fafc] font-medium whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">
                              Phòng {rooms.find(r => r.id === h.roomId)?.number || h.roomId}
                            </td>
                            <td className="px-3 py-2.5 sm:px-5 sm:py-3 text-xs text-[#94a3b8] tabular-nums whitespace-nowrap">{formatDate(h.createdAt)}</td>
                            <td className="px-3 py-2.5 sm:px-5 sm:py-3 text-xs text-emerald-400 whitespace-nowrap">Hoàn tất</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </ResponsiveTableContainer>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT REVENUE INVOICE RECORD */}
      {isInvModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#0f172a] border border-white/15 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#1e293b]/70">
              <div>
                <h2 className="text-lg font-bold text-[#f8fafc]">
                  {editingInvId ? 'Chỉnh sửa hóa đơn / doanh thu' : 'Thêm hóa đơn / doanh thu mới'}
                </h2>
                <p className="text-xs text-[#94a3b8] mt-0.5">
                  Số liệu sẽ tự động cập nhật bảng kê, KPI tổng hợp và biểu đồ doanh thu
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsInvModalOpen(false)}
                className="p-1.5 rounded-lg text-[#94a3b8] hover:text-[#f8fafc] hover:bg-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveInvoiceModal} className="p-6 space-y-4 overflow-y-auto">
              {invModalError && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {invModalError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Kỳ hóa đơn *</label>
                  <input
                    type="month"
                    required
                    value={invForm.month}
                    onChange={e => setInvForm(prev => ({ ...prev, month: e.target.value }))}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Nguồn phòng / Khoản thu *</label>
                  <select
                    value={invForm.roomSourceMode === 'custom' ? '__custom__' : invForm.roomId}
                    onChange={e => {
                      const val = e.target.value;
                      if (val === '__custom__') {
                        setInvForm(prev => ({ ...prev, roomSourceMode: 'custom' }));
                      } else {
                        const r = rooms.find(rm => rm.id === val);
                        const t = tenants.find(tn => tn.roomId === val);
                        setInvForm(prev => ({
                          ...prev,
                          roomSourceMode: 'room',
                          roomId: val,
                          customTenantName: prev.customTenantName || t?.name || '',
                          rent: !editingInvId && r ? String(r.price) : prev.rent,
                        }));
                      }
                    }}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                  >
                    {rooms.map(r => (
                      <option key={r.id} value={r.id}>
                        Phòng {r.number}
                      </option>
                    ))}
                    <option value="__custom__">Nguồn khác / Nhập tự do</option>
                  </select>
                </div>
              </div>

              {invForm.roomSourceMode === 'custom' && (
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">
                    Tên phòng / Nguồn doanh thu *
                  </label>
                  <input
                    type="text"
                    required
                    value={invForm.customRoomLabel}
                    onChange={e => setInvForm(prev => ({ ...prev, customRoomLabel: e.target.value }))}
                    placeholder="VD: Phòng 501 hoặc Thu dịch vụ giữ xe..."
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Tên người thuê / Khách hàng</label>
                <input
                  type="text"
                  value={invForm.customTenantName}
                  onChange={e => setInvForm(prev => ({ ...prev, customTenantName: e.target.value }))}
                  placeholder="VD: Nguyễn Văn A"
                  className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Số tiền thuê (đ)</label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={invForm.rent}
                    onChange={e => setInvForm(prev => ({ ...prev, rent: e.target.value }))}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Tiền nước / DV (đ)</label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={invForm.water}
                    onChange={e => setInvForm(prev => ({ ...prev, water: e.target.value }))}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Phụ thu khác (đ)</label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={invForm.other}
                    onChange={e => setInvForm(prev => ({ ...prev, other: e.target.value }))}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-[#1e293b]/80 border border-white/10 px-4 py-2.5 flex items-center justify-between text-sm">
                <span className="text-[#94a3b8]">Tổng hóa đơn tự tính:</span>
                <strong className="text-emerald-400 text-base tabular-nums">
                  {formatVND(
                    (Number(invForm.rent) || 0) +
                      (Number(invForm.water) || 0) +
                      (Number(invForm.other) || 0)
                  )}
                </strong>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Trạng thái</label>
                  <select
                    value={invForm.status}
                    onChange={e =>
                      setInvForm(prev => ({ ...prev, status: e.target.value as Invoice['status'] }))
                    }
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                  >
                    <option value="paid">Đã thu</option>
                    <option value="pending">Chờ thu</option>
                    <option value="overdue">Quá hạn</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Hình thức thu</label>
                  <select
                    value={invForm.paymentMethod}
                    disabled={invForm.status !== 'paid'}
                    onChange={e =>
                      setInvForm(prev => ({ ...prev, paymentMethod: e.target.value as PaymentMethod }))
                    }
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] disabled:opacity-50"
                  >
                    <option value="transfer">Chuyển khoản</option>
                    <option value="cash">Tiền mặt</option>
                    <option value="ewallet">Ví điện tử / QR</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">
                    {invForm.status === 'paid' ? 'Ngày thu tiền' : 'Hạn thanh toán'}
                  </label>
                  {invForm.status === 'paid' ? (
                    <input
                      type="date"
                      value={invForm.paymentDate}
                      onChange={e => setInvForm(prev => ({ ...prev, paymentDate: e.target.value }))}
                      className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                    />
                  ) : (
                    <input
                      type="date"
                      value={invForm.dueDate}
                      onChange={e => setInvForm(prev => ({ ...prev, dueDate: e.target.value }))}
                      className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Ghi chú</label>
                <input
                  type="text"
                  value={invForm.otherDesc}
                  onChange={e => setInvForm(prev => ({ ...prev, otherDesc: e.target.value }))}
                  placeholder="Ví dụ: Đã bao gồm phí dọn phòng, thu đợt 1..."
                  className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsInvModalOpen(false)}
                  className="cursor-pointer"
                >
                  Hủy
                </Button>
                <Button type="submit" disabled={isSavingModal} className="cursor-pointer">
                  {isSavingModal
                    ? 'Đang lưu...'
                    : editingInvId
                      ? 'Cập nhật hóa đơn'
                      : 'Lưu hóa đơn'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
