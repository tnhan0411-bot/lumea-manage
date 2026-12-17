import React, { useEffect, useMemo, useState } from 'react';
import ExcelJS from 'exceljs';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
} from 'recharts';
import {
  Zap,
  TrendingUp,
  AlertTriangle,
  Search,
  ArrowUpDown,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  Flame,
  Wrench,
  Check,
  X,
  Edit2,
  Plus,
} from 'lucide-react';
import { useAppContext } from '../lib/context';
import { Button, EditableText, InlineDeleteControl, BatchActionBar, ResponsiveTableContainer } from './ui';
import {
  cn,
  ElectricityRecord,
  formatDate,
  formatVND,
  getPaymentMethodLabel,
} from '../lib/utils';

type SortField = 'room' | 'usage' | 'collected' | 'month';
type FilterMode = 'all' | 'high' | 'paid' | 'pending' | 'anomaly';

const DEFAULT_UNIT_PRICE = 4000;

function roundKwh(val: number): number {
  return Math.round(val * 100) / 100;
}

function formatKwh(val: number): string {
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(roundKwh(val));
}

function formatMonthVi(ym: string): string {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-');
  return `Tháng ${parseInt(m, 10)}/${y}`;
}

function getPreviousMonth(ym: string): string | null {
  if (!/^\d{4}-\d{2}$/.test(ym)) return null;
  const [yStr, mStr] = ym.split('-');
  let y = parseInt(yStr, 10);
  let m = parseInt(mStr, 10) - 1;
  if (m === 0) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function normalizeVi(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export interface EnrichedElectricityRow {
  raw: ElectricityRecord;
  id: string;
  month: string;
  roomId: string;
  roomNumber: string;
  roomLabel: string;
  tenantName: string;
  initialMeter: number;
  finalMeter: number | null;
  hasFinalMeter: boolean;
  rawDiff: number | null;
  isMeterAnomaly: boolean;
  usage: number;
  unitPrice: number;
  billedAmount: number;
  collectedAmount: number;
  status: 'pending' | 'paid';
  paymentMethod?: 'cash' | 'transfer';
  paymentDate?: string;
  maintenanceCount: number;
}

interface ElectricityReportProps {
  onJumpToEdit?: (record: ElectricityRecord) => void;
}

export function ElectricityReport({ onJumpToEdit }: ElectricityReportProps) {
  const {
    role,
    rooms,
    tenants,
    electricityRecords,
    maintenanceLogs,
    payElectricity,
    addElectricityRecord,
    updateElectricityRecord,
    deleteElectricityRecord,
    deleteElectricityRecordsBatch,
    getUiTitle,
    updateUiTitle,
  } = useAppContext();

  const isLandlord = role === 'landlord';

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    electricityRecords.forEach(rec => {
      if (rec.month && /^\d{4}-\d{2}$/.test(rec.month)) {
        set.add(rec.month);
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [electricityRecords]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => availableMonths[0] || 'all');
  const [hasUserPickedMonth, setHasUserPickedMonth] = useState(false);

  useEffect(() => {
    if (!hasUserPickedMonth && availableMonths.length > 0) {
      if (selectedMonth === 'all' || !availableMonths.includes(selectedMonth)) {
        setSelectedMonth(availableMonths[0]);
      }
    }
  }, [availableMonths, hasUserPickedMonth, selectedMonth]);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortField, setSortField] = useState<SortField>('usage');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  // Quick pay inline state
  const [quickPayId, setQuickPayId] = useState<string | null>(null);
  const [quickPayMethod, setQuickPayMethod] = useState<'cash' | 'transfer'>('transfer');
  const [quickPayDate, setQuickPayDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isPaying, setIsPaying] = useState(false);

  // Full Create/Edit Modal & Multi-select batch delete
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [formRoomId, setFormRoomId] = useState(rooms[0]?.id || '');
  const [formMonth, setFormMonth] = useState(new Date().toISOString().slice(0, 7));
  const [formInitMeter, setFormInitMeter] = useState('0');
  const [formFinalMeter, setFormFinalMeter] = useState('');
  const [formUnitPrice, setFormUnitPrice] = useState(String(DEFAULT_UNIT_PRICE));
  const [formStatus, setFormStatus] = useState<'pending' | 'paid'>('pending');
  const [formPayMethod, setFormPayMethod] = useState<'cash' | 'transfer'>('transfer');
  const [formPayDate, setFormPayDate] = useState(new Date().toISOString().split('T')[0]);
  const [formError, setFormError] = useState<string | null>(null);

  // Export & feedback
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const openCreateModal = () => {
    const defaultRoomId = rooms[0]?.id || '';
    const last = electricityRecords
      .filter(e => e.roomId === defaultRoomId)
      .sort((a, b) => b.month.localeCompare(a.month))[0];
    setEditingRecordId(null);
    setFormRoomId(defaultRoomId);
    setFormMonth(
      selectedMonth !== 'all' ? selectedMonth : availableMonths[0] || new Date().toISOString().slice(0, 7)
    );
    setFormInitMeter(
      String(last?.finalMeter ?? rooms.find(r => r.id === defaultRoomId)?.initialElectricityMeter ?? 0)
    );
    setFormFinalMeter('');
    setFormUnitPrice(String(DEFAULT_UNIT_PRICE));
    setFormStatus('pending');
    setFormPayMethod('transfer');
    setFormPayDate(new Date().toISOString().split('T')[0]);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (row: EnrichedElectricityRow) => {
    setEditingRecordId(row.id);
    setFormRoomId(row.roomId);
    setFormMonth(row.month);
    setFormInitMeter(String(row.initialMeter));
    setFormFinalMeter(row.finalMeter !== null ? String(row.finalMeter) : '');
    setFormUnitPrice(String(row.unitPrice || DEFAULT_UNIT_PRICE));
    setFormStatus(row.status);
    setFormPayMethod(row.paymentMethod || 'transfer');
    setFormPayDate(row.paymentDate || new Date().toISOString().split('T')[0]);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formRoomId || !formMonth) {
      setFormError('Vui lòng chọn phòng và kỳ ghi điện.');
      return;
    }
    const init = Number(formInitMeter);
    const hasFinal = formFinalMeter.trim() !== '';
    const final = hasFinal ? Number(formFinalMeter) : undefined;
    const unitPrice = Math.max(0, Number(formUnitPrice) || DEFAULT_UNIT_PRICE);

    if (Number.isNaN(init) || (final !== undefined && Number.isNaN(final))) {
      setFormError('Chỉ số điện phải là số hợp lệ.');
      return;
    }
    if (final !== undefined && final < init) {
      setFormError('Cảnh báo: Chỉ số điện cuối nhỏ hơn chỉ số điện đầu.');
      return;
    }

    const usage = final !== undefined ? roundKwh(final - init) : 0;
    const cost = Math.round(usage * unitPrice);

    if (editingRecordId) {
      await updateElectricityRecord(editingRecordId, {
        roomId: formRoomId,
        month: formMonth,
        initialMeter: init,
        finalMeter: final,
        usage,
        cost,
        status: formStatus,
        paymentMethod: formStatus === 'paid' ? formPayMethod : undefined,
        paymentDate: formStatus === 'paid' ? formPayDate : undefined,
      });
      showFeedback('Đã cập nhật bản ghi chỉ số điện.');
    } else {
      await addElectricityRecord({
        id: `elec-${formRoomId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId: formRoomId,
        month: formMonth,
        initialMeter: init,
        finalMeter: final,
        usage,
        cost,
        status: formStatus,
        ...(formStatus === 'paid'
          ? { paymentMethod: formPayMethod, paymentDate: formPayDate }
          : {}),
      });
      showFeedback('Đã thêm bản ghi chỉ số điện mới.');
    }
    setIsModalOpen(false);
  };

  // Enrich all electricity records with room, tenant, formula-based kWh, anomaly flags & collected money
  const enrichedAll = useMemo<EnrichedElectricityRow[]>(() => {
    return electricityRecords.map(rec => {
      const room = rooms.find(r => r.id === rec.roomId);
      const tenant = tenants.find(t => t.roomId === rec.roomId);
      const roomNumber = room?.number || rec.roomId;
      const roomLabel = room ? `Phòng ${room.number}` : rec.roomId;
      const tenantName = tenant?.name || 'Chưa gán khách';

      const initialMeter = roundKwh(Number(rec.initialMeter) || 0);
      const hasFinalMeter =
        rec.finalMeter !== undefined &&
        rec.finalMeter !== null &&
        Number.isFinite(Number(rec.finalMeter));
      const finalMeter = hasFinalMeter ? roundKwh(Number(rec.finalMeter)) : null;

      const rawDiff = finalMeter !== null ? roundKwh(finalMeter - initialMeter) : null;
      const isMeterAnomaly = rawDiff !== null && rawDiff < 0;

      // Always calculate usage from (finalMeter - initialMeter) when finalMeter is present
      const computedUsage =
        rawDiff !== null
          ? isMeterAnomaly
            ? 0
            : rawDiff
          : Math.max(0, roundKwh(Number(rec.usage) || 0));

      const storedCost = Number(rec.cost);
      const unitPrice =
        Number.isFinite(storedCost) && storedCost > 0 && computedUsage > 0
          ? Math.round(storedCost / computedUsage)
          : DEFAULT_UNIT_PRICE;

      const billedAmount = isMeterAnomaly
        ? 0
        : Math.round(
            Number.isFinite(storedCost) && storedCost > 0
              ? storedCost
              : computedUsage * unitPrice
          );

      const collectedAmount = rec.status === 'paid' && !isMeterAnomaly ? billedAmount : 0;

      const maintenanceCount = maintenanceLogs.filter(
        m => m.roomId === rec.roomId || (room?.number && m.roomNumber === room.number)
      ).length;

      return {
        raw: rec,
        id: rec.id,
        month: rec.month || '',
        roomId: rec.roomId,
        roomNumber,
        roomLabel,
        tenantName,
        initialMeter,
        finalMeter,
        hasFinalMeter,
        rawDiff,
        isMeterAnomaly,
        usage: computedUsage,
        unitPrice,
        billedAmount,
        collectedAmount,
        status: rec.status,
        paymentMethod: rec.paymentMethod,
        paymentDate: rec.paymentDate,
        maintenanceCount,
      };
    });
  }, [electricityRecords, rooms, tenants, maintenanceLogs]);

  // Period-filtered records (before search/status filter, used for baseline averages & KPIs)
  const periodRows = useMemo(() => {
    if (selectedMonth === 'all') return enrichedAll;
    return enrichedAll.filter(r => r.month === selectedMonth);
  }, [enrichedAll, selectedMonth]);

  // Previous period map (roomId -> usage) when a single month is selected
  const prevMonthUsageMap = useMemo(() => {
    const map = new Map<string, { usage: number; month: string }>();
    if (selectedMonth === 'all') return map;
    const prevMonth = getPreviousMonth(selectedMonth);
    if (!prevMonth) return map;
    enrichedAll.forEach(r => {
      if (r.month === prevMonth && !r.isMeterAnomaly && r.usage > 0) {
        map.set(r.roomId, { usage: r.usage, month: prevMonth });
      }
    });
    return map;
  }, [enrichedAll, selectedMonth]);

  // Baseline stats & average kWh for the active period
  const periodStats = useMemo(() => {
    const validMeteredRows = periodRows.filter(r => !r.isMeterAnomaly && r.usage > 0);
    const totalKwh = roundKwh(validMeteredRows.reduce((s, r) => s + r.usage, 0));
    const avgKwh = validMeteredRows.length > 0 ? roundKwh(totalKwh / validMeteredRows.length) : 0;

    const totalBilled = periodRows.reduce((s, r) => s + r.billedAmount, 0);
    const totalCollected = periodRows.reduce((s, r) => s + r.collectedAmount, 0);
    const totalPending = Math.max(0, totalBilled - totalCollected);

    const paidCount = periodRows.filter(r => r.status === 'paid').length;
    const pendingCount = periodRows.filter(r => r.status === 'pending').length;
    const anomalyCount = periodRows.filter(r => r.isMeterAnomaly).length;
    const unclosedCount = periodRows.filter(r => !r.hasFinalMeter).length;

    const highConsumptionRows = validMeteredRows
      .filter(r => avgKwh > 0 && r.usage > avgKwh)
      .sort((a, b) => b.usage - a.usage);

    const topRoom = [...validMeteredRows].sort((a, b) => b.usage - a.usage)[0] || null;
    const topRoomPctVsAvg =
      topRoom && avgKwh > 0 ? Math.round(((topRoom.usage - avgKwh) / avgKwh) * 1000) / 10 : 0;

    // Previous period total comparison
    let prevTotalKwh = 0;
    if (selectedMonth !== 'all') {
      const prevMonth = getPreviousMonth(selectedMonth);
      if (prevMonth) {
        prevTotalKwh = roundKwh(
          enrichedAll
            .filter(r => r.month === prevMonth && !r.isMeterAnomaly && r.usage > 0)
            .reduce((s, r) => s + r.usage, 0)
        );
      }
    }

    return {
      totalKwh,
      avgKwh,
      validCount: validMeteredRows.length,
      totalBilled,
      totalCollected,
      totalPending,
      paidCount,
      pendingCount,
      anomalyCount,
      unclosedCount,
      highCount: highConsumptionRows.length,
      topRoom,
      topRoomPctVsAvg,
      prevTotalKwh,
    };
  }, [periodRows, enrichedAll, selectedMonth]);

  // High-consumption ranked entries (Top 5) with % vs average and % vs previous month
  const topHighConsumers = useMemo(() => {
    const valid = periodRows
      .filter(r => !r.isMeterAnomaly && r.usage > 0)
      .sort((a, b) => b.usage - a.usage);

    return valid.slice(0, 5).map((row, idx) => {
      const diffAvgKwh = roundKwh(row.usage - periodStats.avgKwh);
      const pctVsAvg =
        periodStats.avgKwh > 0
          ? Math.round(((row.usage - periodStats.avgKwh) / periodStats.avgKwh) * 1000) / 10
          : 0;

      const prevInfo = prevMonthUsageMap.get(row.roomId);
      const diffPrevKwh = prevInfo ? roundKwh(row.usage - prevInfo.usage) : null;
      const pctVsPrev =
        prevInfo && prevInfo.usage > 0
          ? Math.round(((row.usage - prevInfo.usage) / prevInfo.usage) * 1000) / 10
          : null;

      let alertLabel = 'Mức trung bình';
      let alertLevel: 'critical' | 'warning' | 'normal' = 'normal';

      if (idx === 0 && valid.length > 1) {
        alertLabel = 'Tiêu thụ cao nhất';
        alertLevel = 'critical';
      } else if (pctVsAvg >= 30) {
        alertLabel = `Cao hơn TB ${pctVsAvg}%`;
        alertLevel = 'critical';
      } else if (pctVsAvg > 5) {
        alertLabel = `Cao hơn TB ${pctVsAvg}%`;
        alertLevel = 'warning';
      } else if (pctVsPrev !== null && pctVsPrev >= 35) {
        alertLabel = `Tăng ${pctVsPrev}% kỳ trước`;
        alertLevel = 'warning';
      }

      const isSpikeVsPrev = pctVsPrev !== null && pctVsPrev >= 35;

      return {
        ...row,
        rank: idx + 1,
        diffAvgKwh,
        pctVsAvg,
        prevMonth: prevInfo?.month || null,
        prevUsage: prevInfo?.usage ?? null,
        diffPrevKwh,
        pctVsPrev,
        alertLabel,
        alertLevel,
        isSpikeVsPrev,
      };
    });
  }, [periodRows, periodStats.avgKwh, prevMonthUsageMap]);

  // BarChart data for rooms in selected period (aggregate by room if 'all' is selected)
  const chartData = useMemo(() => {
    if (selectedMonth === 'all') {
      const byRoom = new Map<
        string,
        { roomNumber: string; roomLabel: string; tenantName: string; usage: number; billedAmount: number }
      >();
      periodRows.forEach(r => {
        if (r.isMeterAnomaly) return;
        const cur = byRoom.get(r.roomId) || {
          roomNumber: r.roomNumber,
          roomLabel: r.roomLabel,
          tenantName: r.tenantName,
          usage: 0,
          billedAmount: 0,
        };
        cur.usage = roundKwh(cur.usage + r.usage);
        cur.billedAmount += r.billedAmount;
        byRoom.set(r.roomId, cur);
      });
      const list = Array.from(byRoom.values()).sort((a, b) => b.usage - a.usage);
      const avg =
        list.length > 0 ? roundKwh(list.reduce((s, i) => s + i.usage, 0) / list.length) : 0;
      return {
        avgLine: avg,
        items: list.map((item, idx) => ({
          name: `P.${item.roomNumber}`,
          roomLabel: item.roomLabel,
          tenantName: item.tenantName,
          usage: item.usage,
          billedAmount: item.billedAmount,
          pctVsAvg: avg > 0 ? Math.round(((item.usage - avg) / avg) * 1000) / 10 : 0,
          tier:
            idx === 0 || (avg > 0 && item.usage >= avg * 1.35)
              ? 'critical'
              : item.usage > avg
              ? 'warning'
              : 'normal',
        })),
      };
    }

    const list = periodRows
      .filter(r => !r.isMeterAnomaly)
      .sort((a, b) => b.usage - a.usage);

    return {
      avgLine: periodStats.avgKwh,
      items: list.map((r, idx) => {
        const pctVsAvg =
          periodStats.avgKwh > 0
            ? Math.round(((r.usage - periodStats.avgKwh) / periodStats.avgKwh) * 1000) / 10
            : 0;
        return {
          name: `P.${r.roomNumber}`,
          roomLabel: r.roomLabel,
          tenantName: r.tenantName,
          usage: r.usage,
          billedAmount: r.billedAmount,
          pctVsAvg,
          tier:
            r.usage > 0 && (idx === 0 || (periodStats.avgKwh > 0 && r.usage >= periodStats.avgKwh * 1.35))
              ? 'critical'
              : periodStats.avgKwh > 0 && r.usage > periodStats.avgKwh
              ? 'warning'
              : 'normal',
        };
      }),
    };
  }, [periodRows, periodStats.avgKwh, selectedMonth]);

  // Step 2: Filtered + sorted table rows
  const tableRows = useMemo(() => {
    const q = normalizeVi(searchQuery);
    const filtered = periodRows.filter(row => {
      if (filterMode === 'high') {
        if (row.isMeterAnomaly || row.usage <= 0 || row.usage <= periodStats.avgKwh) return false;
      } else if (filterMode === 'paid') {
        if (row.status !== 'paid') return false;
      } else if (filterMode === 'pending') {
        if (row.status !== 'pending') return false;
      } else if (filterMode === 'anomaly') {
        if (!row.isMeterAnomaly && row.hasFinalMeter) return false;
      }

      if (q) {
        const hay = normalizeVi(`${row.roomNumber} ${row.roomLabel} ${row.tenantName} ${row.month}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'room') {
        cmp = a.roomNumber.localeCompare(b.roomNumber, 'vi', { numeric: true });
        if (cmp === 0) cmp = b.month.localeCompare(a.month);
      } else if (sortField === 'usage') {
        cmp = a.usage - b.usage;
      } else if (sortField === 'collected') {
        cmp = a.collectedAmount - b.collectedAmount;
      } else if (sortField === 'month') {
        cmp = a.month.localeCompare(b.month);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [periodRows, filterMode, searchQuery, sortField, sortAsc, periodStats.avgKwh]);

  const tableTotals = useMemo(() => {
    const validRows = tableRows.filter(r => !r.isMeterAnomaly);
    return {
      count: tableRows.length,
      totalUsage: roundKwh(validRows.reduce((s, r) => s + r.usage, 0)),
      totalBilled: validRows.reduce((s, r) => s + r.billedAmount, 0),
      totalCollected: validRows.reduce((s, r) => s + r.collectedAmount, 0),
    };
  }, [tableRows]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'room');
    }
  };

  const handleConfirmQuickPay = async (row: EnrichedElectricityRow) => {
    setIsPaying(true);
    try {
      await payElectricity(row.id, quickPayMethod, quickPayDate);
      setQuickPayId(null);
      showFeedback(`Đã xác nhận thu ${formatVND(row.billedAmount)} tiền điện ${row.roomLabel}.`);
    } finally {
      setIsPaying(false);
    }
  };

  const exportCSV = () => {
    const headers = [
      'Kỳ',
      'Số phòng',
      'Người thuê',
      'Chỉ số đầu (kWh)',
      'Chỉ số cuối (kWh)',
      'Tổng điện sử dụng (kWh)',
      'Chênh lệch vs TB (%)',
      'Đơn giá (VNĐ/kWh)',
      'Thành tiền phát sinh (VNĐ)',
      'Số tiền đã thu (VNĐ)',
      'Trạng thái',
      'Hình thức thu',
      'Ngày thu',
    ];

    const lines = tableRows.map(r => {
      const pct =
        !r.isMeterAnomaly && periodStats.avgKwh > 0 && r.usage > 0
          ? `${Math.round(((r.usage - periodStats.avgKwh) / periodStats.avgKwh) * 100)}%`
          : '-';
      return [
        r.month,
        r.roomLabel,
        `"${r.tenantName.replace(/"/g, '""')}"`,
        r.initialMeter,
        r.finalMeter !== null ? r.finalMeter : 'Chưa chốt',
        r.isMeterAnomaly ? `Lỗi (${r.rawDiff})` : r.usage,
        pct,
        r.unitPrice,
        r.billedAmount,
        r.collectedAmount,
        r.isMeterAnomaly ? 'Cảnh báo chỉ số' : r.status === 'paid' ? 'Đã thu' : 'Chờ thu',
        r.status === 'paid' ? getPaymentMethodLabel(r.paymentMethod) : '-',
        r.paymentDate ? formatDate(r.paymentDate) : '-',
      ].join(',');
    });

    lines.push(
      [
        'TỔNG CỘNG',
        `${tableTotals.count} bản ghi`,
        '',
        '',
        '',
        tableTotals.totalUsage,
        '',
        '',
        tableTotals.totalBilled,
        tableTotals.totalCollected,
        '',
        '',
        '',
      ].join(',')
    );

    const csvContent = '\uFEFF' + [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-tien-dien-${selectedMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showFeedback('Đã xuất báo cáo tiền điện định dạng CSV.');
  };

  const exportExcel = async () => {
    setIsExportingExcel(true);
    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Báo cáo Tiền điện');

      ws.mergeCells('A1:L1');
      const titleCell = ws.getCell('A1');
      titleCell.value = `BÁO CÁO QUẢN LÝ TIỀN ĐIỆN — ${
        selectedMonth === 'all' ? 'Tất cả các kỳ' : formatMonthVi(selectedMonth)
      }`;
      titleCell.font = { size: 14, bold: true, color: { argb: 'FF0F172A' } };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(1).height = 28;

      ws.mergeCells('A2:L2');
      const subCell = ws.getCell('A2');
      subCell.value = `Tổng tiêu thụ: ${formatKwh(periodStats.totalKwh)} kWh | Trung bình: ${formatKwh(
        periodStats.avgKwh
      )} kWh/phòng | Tổng đã thu: ${formatVND(periodStats.totalCollected)}`;
      subCell.font = { size: 10, italic: true, color: { argb: 'FF475569' } };
      subCell.alignment = { horizontal: 'center' };

      ws.addRow([]);
      const headerRow = ws.addRow([
        'Kỳ',
        'Phòng',
        'Người thuê',
        'Chỉ số đầu (kWh)',
        'Chỉ số cuối (kWh)',
        'Tổng sử dụng (kWh)',
        'So với TB',
        'Đơn giá',
        'Thành tiền phát sinh',
        'Số tiền đã thu',
        'Trạng thái',
        'Ngày thu / Hình thức',
      ]);
      headerRow.eachCell(cell => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      });
      headerRow.height = 24;

      tableRows.forEach(r => {
        const pct =
          !r.isMeterAnomaly && periodStats.avgKwh > 0 && r.usage > 0
            ? `${Math.round(((r.usage - periodStats.avgKwh) / periodStats.avgKwh) * 100)}%`
            : '-';
        const row = ws.addRow([
          r.month,
          r.roomLabel,
          r.tenantName,
          r.initialMeter,
          r.finalMeter !== null ? r.finalMeter : 'Chưa chốt',
          r.isMeterAnomaly ? `Lỗi (${r.rawDiff})` : r.usage,
          pct,
          r.unitPrice,
          r.billedAmount,
          r.collectedAmount,
          r.isMeterAnomaly ? 'Cảnh báo chỉ số' : r.status === 'paid' ? 'Đã thu' : 'Chờ thu',
          r.status === 'paid'
            ? `${getPaymentMethodLabel(r.paymentMethod)} (${formatDate(r.paymentDate)})`
            : '-',
        ]);
        [8, 9, 10].forEach(colIdx => {
          row.getCell(colIdx).numFmt = '#,##0"đ"';
        });
      });

      const sumRow = ws.addRow([
        'TỔNG CỘNG',
        `${tableTotals.count} bản ghi`,
        '',
        '',
        '',
        tableTotals.totalUsage,
        '',
        '',
        tableTotals.totalBilled,
        tableTotals.totalCollected,
        '',
        '',
      ]);
      sumRow.font = { bold: true };
      [9, 10].forEach(colIdx => {
        sumRow.getCell(colIdx).numFmt = '#,##0"đ"';
      });

      ws.columns.forEach(col => {
        col.width = 18;
      });
      ws.getColumn(3).width = 24;

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bao-cao-tien-dien-${selectedMonth}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showFeedback('Đã xuất file Excel (.xlsx) báo cáo tiền điện.');
    } catch (e) {
      console.error('Excel export error:', e);
      showFeedback('Không thể xuất file Excel. Vui lòng thử xuất CSV.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feedback banner */}
      {feedbackMsg && (
        <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span>{feedbackMsg}</span>
          </div>
          <button
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-300/80 hover:text-emerald-200 p-1"
            aria-label="Đóng thông báo"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Report Toolbar: Period Filter + Quick Months + Export */}
      <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#f8fafc]">
              <EditableText
                value={getUiTitle('electricity.reportTitle', 'Báo cáo Quản lý Tiền điện & Phân tích Tiêu thụ')}
                onSave={val => updateUiTitle('electricity.reportTitle', val)}
                canEdit={isLandlord}
                editTooltip="Đổi tiêu đề báo cáo tiền điện"
              />
            </h2>
            <p className="text-xs text-[#94a3b8] mt-1">
              {selectedMonth === 'all'
                ? `Đang tổng hợp toàn bộ ${electricityRecords.length} bản ghi điện của khu căn hộ`
                : `Kỳ ${formatMonthVi(selectedMonth)} · ${periodRows.length} phòng có bản ghi · Định mức trung bình ${formatKwh(
                    periodStats.avgKwh
                  )} kWh/phòng`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isLandlord && (
              <Button
                size="sm"
                onClick={openCreateModal}
                className="whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus size={14} className="mr-1.5" />
                Ghi chỉ số mới
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={exportCSV}
              className="whitespace-nowrap shrink-0 border-white/10 text-[#f8fafc] hover:bg-[#334155] cursor-pointer"
            >
              <Download size={14} className="mr-1.5" />
              Xuất CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isExportingExcel}
              onClick={exportExcel}
              className="whitespace-nowrap shrink-0 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10 cursor-pointer"
            >
              <FileSpreadsheet size={14} className="mr-1.5" />
              {isExportingExcel ? 'Đang xuất...' : 'Xuất Excel'}
            </Button>
          </div>
        </div>

        {/* Period selection & search bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedMonth}
              onChange={e => {
                setHasUserPickedMonth(true);
                setSelectedMonth(e.target.value);
              }}
              className="bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
              aria-label="Chọn kỳ ghi điện"
            >
              {availableMonths.map(m => (
                <option key={m} value={m}>
                  {formatMonthVi(m)}
                </option>
              ))}
              <option value="all">Tất cả các kỳ</option>
            </select>

            <div className="flex items-center gap-1 p-1 bg-[#0f172a] rounded-lg border border-white/5 overflow-x-auto">
              {availableMonths.slice(0, 4).map(m => (
                <button
                  key={m}
                  onClick={() => {
                    setHasUserPickedMonth(true);
                    setSelectedMonth(m);
                  }}
                  className={cn(
                    'px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0',
                    selectedMonth === m
                      ? 'bg-[#38bdf8] text-[#0f172a] font-semibold'
                      : 'text-[#94a3b8] hover:text-[#f8fafc]'
                  )}
                >
                  {m.split('-')[1]}/{m.split('-')[0]}
                </button>
              ))}
              <button
                onClick={() => {
                  setHasUserPickedMonth(true);
                  setSelectedMonth('all');
                }}
                className={cn(
                  'px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0',
                  selectedMonth === 'all'
                    ? 'bg-[#38bdf8] text-[#0f172a] font-semibold'
                    : 'text-[#94a3b8] hover:text-[#f8fafc]'
                )}
              >
                Tất cả
              </button>
            </div>
          </div>

          <div className="relative w-full md:w-72">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94a3b8]" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Tìm số phòng (401, 302) hoặc khách..."
              className="w-full bg-[#0f172a] border border-white/10 rounded-lg pl-9 pr-8 py-2 text-sm text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94a3b8] hover:text-[#f8fafc]"
                aria-label="Xóa tìm kiếm"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Tổng điện tiêu thụ</span>
            <Zap size={16} className="text-[#38bdf8]" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[#f8fafc] font-mono tabular-nums">
              {formatKwh(periodStats.totalKwh)} <span className="text-sm font-normal text-[#94a3b8]">kWh</span>
            </div>
            <div className="text-xs text-[#94a3b8] mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span>TB {formatKwh(periodStats.avgKwh)} kWh/phòng</span>
              {selectedMonth !== 'all' && periodStats.prevTotalKwh > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={cn(
                      'font-mono tabular-nums',
                      periodStats.totalKwh > periodStats.prevTotalKwh ? 'text-amber-400' : 'text-emerald-400'
                    )}
                  >
                    {periodStats.totalKwh >= periodStats.prevTotalKwh ? '+' : ''}
                    {Math.round(((periodStats.totalKwh - periodStats.prevTotalKwh) / periodStats.prevTotalKwh) * 100)}% vs kỳ trước
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Tổng tiền điện đã thu</span>
            <CheckCircle2 size={16} className="text-emerald-400" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-emerald-400 font-mono tabular-nums">
              {formatVND(periodStats.totalCollected)}
            </div>
            <div className="text-xs text-[#94a3b8] mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span>Phát sinh {formatVND(periodStats.totalBilled)}</span>
              {periodStats.totalPending > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-400">Chờ thu {formatVND(periodStats.totalPending)}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Phòng dùng điện nhiều nhất</span>
            <Flame size={16} className="text-rose-400" />
          </div>
          <div className="mt-3">
            {periodStats.topRoom ? (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-[#f8fafc]">{periodStats.topRoom.roomLabel}</span>
                  <span className="text-sm font-mono tabular-nums font-semibold text-rose-400">
                    {formatKwh(periodStats.topRoom.usage)} kWh
                  </span>
                </div>
                <div className="text-xs text-[#94a3b8] mt-1.5 flex items-center gap-1.5 flex-wrap">
                  <span>{periodStats.topRoom.tenantName}</span>
                  {periodStats.topRoomPctVsAvg > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-rose-400 font-medium">Cao hơn TB {periodStats.topRoomPctVsAvg}%</span>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="text-sm text-[#64748b]">Chưa có dữ liệu chốt số</div>
            )}
          </div>
        </div>

        <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Theo dõi vượt mức &amp; chỉ số</span>
            <AlertTriangle size={16} className="text-amber-400" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[#f8fafc] font-mono tabular-nums">
              {periodStats.highCount}{' '}
              <span className="text-sm font-normal text-[#94a3b8]">phòng vượt TB</span>
            </div>
            <div className="text-xs text-[#94a3b8] mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span>Đã thu {periodStats.paidCount}/{periodRows.length}</span>
              {periodStats.unclosedCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-400">{periodStats.unclosedCount} chưa chốt số</span>
                </>
              )}
              {periodStats.anomalyCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-400 font-medium">{periodStats.anomalyCount} lỗi chỉ số</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 1: PHÂN TÍCH CÁC PHÒNG SỬ DỤNG ĐIỆN NHIỀU */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Bar chart comparing room consumption vs average */}
        <div className="lg:col-span-7 bg-[#1e293b]/80 border border-white/10 rounded-xl p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-white/10">
            <div>
              <h3 className="text-base font-semibold text-[#f8fafc]">
                <EditableText
                  value={getUiTitle('electricity.chartTitle', 'Biểu đồ tiêu thụ điện theo phòng (kWh)')}
                  onSave={val => updateUiTitle('electricity.chartTitle', val)}
                  canEdit={isLandlord}
                  editTooltip="Đổi tiêu đề biểu đồ"
                />
              </h3>
              <p className="text-xs text-[#94a3b8] mt-0.5">
                Đường nét đứt thể hiện mức trung bình ({formatKwh(chartData.avgLine)} kWh) · Sắp xếp giảm dần theo kWh
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#94a3b8] shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#f43f5e]" />
                Rất cao
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#f59e0b]" />
                Trên TB
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#38bdf8]" />
                Bình thường
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-[300px] pt-4">
            {chartData.items.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData.items} margin={{ top: 14, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#94a3b8"
                    fontSize={12}
                    tickLine={false}
                    axisLine={{ stroke: '#334155' }}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={v => `${v}`}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="bg-[#0f172a] border border-white/15 rounded-lg p-3 shadow-xl text-xs space-y-1">
                          <div className="font-semibold text-[#f8fafc]">
                            {d.roomLabel} · {d.tenantName}
                          </div>
                          <div className="text-[#38bdf8] font-mono tabular-nums font-bold">
                            Tiêu thụ: {formatKwh(d.usage)} kWh
                          </div>
                          <div className="text-[#94a3b8] font-mono tabular-nums">
                            Thành tiền: {formatVND(d.billedAmount)}
                          </div>
                          <div
                            className={cn(
                              'font-medium',
                              d.pctVsAvg > 0 ? 'text-amber-400' : 'text-emerald-400'
                            )}
                          >
                            {d.pctVsAvg >= 0 ? `Cao hơn TB +${d.pctVsAvg}%` : `Thấp hơn TB ${d.pctVsAvg}%`}
                          </div>
                        </div>
                      );
                    }}
                  />
                  {chartData.avgLine > 0 && (
                    <ReferenceLine
                      y={chartData.avgLine}
                      stroke="#94a3b8"
                      strokeDasharray="4 4"
                      label={{
                        value: `TB: ${formatKwh(chartData.avgLine)} kWh`,
                        position: 'insideTopRight',
                        fill: '#cbd5e1',
                        fontSize: 11,
                      }}
                    />
                  )}
                  <Bar dataKey="usage" radius={[6, 6, 0, 0]} maxBarSize={44}>
                    {chartData.items.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          entry.tier === 'critical'
                            ? '#f43f5e'
                            : entry.tier === 'warning'
                            ? '#f59e0b'
                            : '#38bdf8'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-sm text-[#64748b]">
                Chưa có dữ liệu chỉ số điện hợp lệ để vẽ biểu đồ trong kỳ này.
              </div>
            )}
          </div>
        </div>

        {/* Top High-Consumption Rooms Ranking & Diagnostic Panel */}
        <div className="lg:col-span-5 bg-[#1e293b]/80 border border-white/10 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-white/10">
            <div>
              <h3 className="text-base font-semibold text-[#f8fafc]">
                <EditableText
                  value={getUiTitle('electricity.topTitle', 'Top phòng sử dụng điện nhiều')}
                  onSave={val => updateUiTitle('electricity.topTitle', val)}
                  canEdit={isLandlord}
                  editTooltip="Đổi tiêu đề bảng xếp hạng"
                />
              </h3>
              <p className="text-xs text-[#94a3b8] mt-0.5">
                Xếp hạng kWh cao nhất · Rà soát thiết bị công suất lớn
              </p>
            </div>
            <TrendingUp size={18} className="text-rose-400 shrink-0" />
          </div>

          {topHighConsumers.length > 0 ? (
            <div className="divide-y divide-white/10 flex-1">
              {topHighConsumers.map(item => (
                <div key={item.id} className="py-3.5 first:pt-4 last:pb-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={cn(
                            'font-mono text-xs font-bold tabular-nums',
                            item.rank === 1
                              ? 'text-rose-400'
                              : item.rank <= 3
                              ? 'text-amber-400'
                              : 'text-[#94a3b8]'
                          )}
                        >
                          #{item.rank}
                        </span>
                        <span className="font-semibold text-[#f8fafc]">{item.roomLabel}</span>
                        {selectedMonth === 'all' && (
                          <span className="text-xs text-[#94a3b8] font-mono">{item.month}</span>
                        )}
                        <span className="text-xs text-[#64748b]" aria-hidden="true">·</span>
                        <span className="text-xs text-[#94a3b8] truncate">{item.tenantName}</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono tabular-nums font-bold text-[#f8fafc]">
                        {formatKwh(item.usage)} kWh
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#94a3b8]">
                        {formatVND(item.billedAmount)}
                      </div>
                    </div>
                  </div>

                  {/* Comparison & Alert indicators */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 font-medium',
                          item.alertLevel === 'critical'
                            ? 'text-rose-400'
                            : item.alertLevel === 'warning'
                            ? 'text-amber-400'
                            : 'text-[#94a3b8]'
                        )}
                      >
                        {item.alertLevel !== 'normal' && <AlertTriangle size={12} />}
                        {item.alertLabel}
                      </span>

                      {item.pctVsPrev !== null && item.diffPrevKwh !== null && (
                        <>
                          <span className="text-[#64748b]" aria-hidden="true">·</span>
                          <span
                            className={cn(
                              'font-mono tabular-nums',
                              item.diffPrevKwh > 0 ? 'text-amber-300' : 'text-emerald-400'
                            )}
                          >
                            {item.diffPrevKwh >= 0 ? '+' : ''}
                            {formatKwh(item.diffPrevKwh)} kWh ({item.pctVsPrev >= 0 ? '+' : ''}
                            {item.pctVsPrev}%) vs {item.prevMonth?.slice(5)}/{item.prevMonth?.slice(0, 4)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Operational inspection note for high-usage rooms */}
                  {(item.alertLevel !== 'normal' || item.isSpikeVsPrev) && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#94a3b8]">
                      <span className="truncate">
                        Kiểm tra máy lạnh, máy giặt, bình nóng lạnh hoặc rò điện
                      </span>
                      {item.maintenanceCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[#38bdf8] shrink-0">
                          <Wrench size={11} />
                          {item.maintenanceCount} lượt bảo trì
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center py-10 text-sm text-[#64748b]">
              Chưa có phòng nào có số điện tiêu thụ trong kỳ này.
            </div>
          )}
        </div>
      </div>

      {/* SECTION 2: BẢNG TỔNG HỢP CHỈ SỐ ĐIỆN & TIỀN ĐÃ THU */}
      <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#f8fafc]">
              <EditableText
                value={getUiTitle('electricity.tableTitle', 'Bảng tổng hợp chỉ số điện & số tiền đã thu')}
                onSave={val => updateUiTitle('electricity.tableTitle', val)}
                canEdit={isLandlord}
                editTooltip="Đổi tiêu đề bảng tổng hợp"
              />
            </h3>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              Tổng số điện = Chỉ số điện cuối − Chỉ số điện đầu · Tự động kiểm tra chênh lệch chỉ số âm
            </p>
          </div>

          {/* Filter segment tabs */}
          <div className="flex items-center gap-1 p-1 bg-[#0f172a] rounded-lg border border-white/5 overflow-x-auto">
            {(
              [
                { id: 'all', label: `Tất cả (${periodRows.length})` },
                { id: 'high', label: `Dùng nhiều > TB (${periodStats.highCount})` },
                { id: 'paid', label: `Đã thu (${periodStats.paidCount})` },
                { id: 'pending', label: `Chờ thu (${periodStats.pendingCount})` },
                ...(periodStats.anomalyCount > 0 || periodStats.unclosedCount > 0
                  ? [{ id: 'anomaly', label: `Cảnh báo (${periodStats.anomalyCount + periodStats.unclosedCount})` }]
                  : []),
              ] as { id: FilterMode; label: string }[]
            ).map(tab => (
              <button
                key={tab.id}
                onClick={() => setFilterMode(tab.id)}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  filterMode === tab.id
                    ? 'bg-[#38bdf8] text-[#0f172a] font-semibold'
                    : 'text-[#94a3b8] hover:text-[#f8fafc]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {isLandlord && selectedIds.length > 0 && (
          <div className="px-4 pt-3">
            <BatchActionBar
              selectedCount={selectedIds.length}
              totalCount={tableRows.length}
              onSelectAll={() => setSelectedIds(tableRows.map(r => r.id))}
              onClearSelection={() => setSelectedIds([])}
              onDeleteSelected={async () => {
                const count = selectedIds.length;
                await deleteElectricityRecordsBatch(selectedIds);
                setSelectedIds([]);
                showFeedback(`Đã xóa ${count} bản ghi tiền điện.`);
              }}
              itemLabel="bản ghi tiền điện"
            />
          </div>
        )}

        <ResponsiveTableContainer>
          <table className="w-full min-w-[880px] text-left text-xs sm:text-sm">
            <thead className="bg-[#0f172a] text-[#94a3b8] text-xs border-b border-white/10">
              <tr>
                <th className="sticky left-0 z-20 bg-[#0f172a] px-3 py-3 sm:px-4 sm:py-3.5 font-medium whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">
                  <div className="flex items-center gap-2">
                    {isLandlord && (
                      <input
                        type="checkbox"
                        checked={
                          tableRows.length > 0 &&
                          tableRows.every(r => selectedIds.includes(r.id))
                        }
                        onChange={e =>
                          setSelectedIds(e.target.checked ? tableRows.map(r => r.id) : [])
                        }
                        aria-label="Chọn tất cả bản ghi tiền điện"
                        className="w-4 h-4 rounded border-white/20 bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                      />
                    )}
                    <button
                      onClick={() => handleSort('room')}
                      className="inline-flex items-center gap-1 hover:text-[#f8fafc] cursor-pointer"
                    >
                      Phòng / Khách thuê <ArrowUpDown size={12} />
                    </button>
                  </div>
                </th>
                {selectedMonth === 'all' && (
                  <th className="px-3 py-3 sm:px-4 sm:py-3.5 font-medium whitespace-nowrap">
                    <button
                      onClick={() => handleSort('month')}
                      className="inline-flex items-center gap-1 hover:text-[#f8fafc]"
                    >
                      Kỳ <ArrowUpDown size={12} />
                    </button>
                  </th>
                )}
                <th className="px-3 py-3 sm:px-4 sm:py-3.5 font-medium text-right whitespace-nowrap">
                  Chỉ số điện đầu (kWh)
                </th>
                <th className="px-3 py-3 sm:px-4 sm:py-3.5 font-medium text-right whitespace-nowrap">
                  Chỉ số điện cuối (kWh)
                </th>
                <th className="px-3 py-3 sm:px-4 sm:py-3.5 font-medium text-right whitespace-nowrap">
                  <button
                    onClick={() => handleSort('usage')}
                    className="inline-flex items-center gap-1 ml-auto hover:text-[#f8fafc]"
                  >
                    Tổng điện sử dụng <ArrowUpDown size={12} />
                  </button>
                </th>
                <th className="px-3 py-3 sm:px-4 sm:py-3.5 font-medium text-right whitespace-nowrap">
                  Thành tiền phát sinh
                </th>
                <th className="px-3 py-3 sm:px-4 sm:py-3.5 font-medium text-right whitespace-nowrap">
                  <button
                    onClick={() => handleSort('collected')}
                    className="inline-flex items-center gap-1 ml-auto hover:text-[#f8fafc]"
                  >
                    Số tiền đã thu <ArrowUpDown size={12} />
                  </button>
                </th>
                <th className="px-3 py-3 sm:px-4 sm:py-3.5 font-medium whitespace-nowrap">Trạng thái thu</th>
                {isLandlord && (
                  <th className="px-3 py-3 sm:px-4 sm:py-3.5 font-medium text-right whitespace-nowrap">Thao tác</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {tableRows.map(row => {
                const pctVsAvg =
                  !row.isMeterAnomaly && periodStats.avgKwh > 0 && row.usage > 0
                    ? Math.round(((row.usage - periodStats.avgKwh) / periodStats.avgKwh) * 100)
                    : null;
                const isHigh = pctVsAvg !== null && pctVsAvg > 0;
                const isCriticalHigh = pctVsAvg !== null && pctVsAvg >= 35;

                const isChecked = selectedIds.includes(row.id);

                return (
                  <tr
                    key={row.id}
                    className={cn(
                      'transition-colors',
                      isChecked
                        ? 'bg-[#38bdf8]/5'
                        : row.isMeterAnomaly
                          ? 'bg-rose-500/5 hover:bg-rose-500/10'
                          : 'hover:bg-[#334155]/25'
                    )}
                  >
                    <td
                      className={cn(
                        'sticky left-0 z-10 px-3 py-3 sm:px-4 sm:py-3.5 whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]',
                        isChecked
                          ? 'bg-[#172b3d]'
                          : row.isMeterAnomaly
                            ? 'bg-[#2a1822]'
                            : 'bg-[#1e293b]'
                      )}
                    >
                      <div className="flex items-center gap-2">
                        {isLandlord && (
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() =>
                              setSelectedIds(prev =>
                                prev.includes(row.id)
                                  ? prev.filter(id => id !== row.id)
                                  : [...prev, row.id]
                              )
                            }
                            aria-label={`Chọn ${row.roomLabel}`}
                            className="w-4 h-4 rounded border-white/20 bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-[#f8fafc]">{row.roomLabel}</div>
                          <div className="text-[11px] text-[#94a3b8] max-w-[130px] truncate">{row.tenantName}</div>
                        </div>
                      </div>
                    </td>
                    {selectedMonth === 'all' && (
                      <td className="px-3 py-3 sm:px-4 sm:py-3.5 font-mono tabular-nums text-xs text-[#cbd5e1] whitespace-nowrap">
                        {row.month}
                      </td>
                    )}
                    <td className="px-3 py-3 sm:px-4 sm:py-3.5 text-right font-mono tabular-nums text-[#cbd5e1] whitespace-nowrap">
                      {formatKwh(row.initialMeter)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {row.finalMeter !== null ? (
                        <span className="text-[#f8fafc]">{formatKwh(row.finalMeter)}</span>
                      ) : (
                        <span className="text-xs text-amber-400">Chưa chốt số</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {row.isMeterAnomaly ? (
                        <div className="inline-flex flex-col items-end">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400">
                            <AlertTriangle size={13} />
                            Chỉ số cuối &lt; đầu ({formatKwh(row.rawDiff || 0)} kWh)
                          </span>
                          <span className="text-[11px] text-rose-300/80">
                            Cần kiểm tra lại công tơ
                          </span>
                        </div>
                      ) : !row.hasFinalMeter ? (
                        <span className="text-xs text-[#64748b]">—</span>
                      ) : (
                        <div className="inline-flex flex-col items-end">
                          <span
                            className={cn(
                              'font-mono tabular-nums font-bold',
                              isCriticalHigh
                                ? 'text-rose-400'
                                : isHigh
                                ? 'text-amber-400'
                                : 'text-[#38bdf8]'
                            )}
                          >
                            {formatKwh(row.usage)} kWh
                          </span>
                          {pctVsAvg !== null && (
                            <span
                              className={cn(
                                'text-[11px] font-mono tabular-nums',
                                isCriticalHigh
                                  ? 'text-rose-400/90'
                                  : isHigh
                                  ? 'text-amber-400/90'
                                  : 'text-[#94a3b8]'
                              )}
                            >
                              {pctVsAvg >= 0 ? `+${pctVsAvg}% vs TB` : `${pctVsAvg}% vs TB`}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="font-mono tabular-nums text-[#cbd5e1]">
                        {formatVND(row.billedAmount)}
                      </div>
                      <div className="text-[11px] text-[#64748b] font-mono tabular-nums">
                        {formatVND(row.unitPrice)}/kWh
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div
                        className={cn(
                          'font-mono tabular-nums font-bold',
                          row.collectedAmount > 0 ? 'text-emerald-400' : 'text-[#64748b]'
                        )}
                      >
                        {formatVND(row.collectedAmount)}
                      </div>
                      {row.status === 'paid' && row.paymentDate && (
                        <div className="text-[11px] text-[#94a3b8]">
                          {getPaymentMethodLabel(row.paymentMethod)} · {formatDate(row.paymentDate)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {row.isMeterAnomaly ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400">
                          <AlertTriangle size={13} />
                          Lỗi chỉ số
                        </span>
                      ) : row.status === 'paid' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                          <CheckCircle2 size={13} />
                          Đã thu
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                          <Clock size={13} />
                          Chờ thu
                        </span>
                      )}
                    </td>
                    {isLandlord && (
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {quickPayId === row.id ? (
                          <div className="inline-flex items-center gap-1.5 bg-[#0f172a] border border-white/10 rounded-lg p-1.5">
                            <input
                              type="date"
                              value={quickPayDate}
                              onChange={e => setQuickPayDate(e.target.value)}
                              className="bg-[#1e293b] border border-white/10 rounded px-2 py-1 text-xs text-[#f8fafc] outline-none"
                            />
                            <select
                              value={quickPayMethod}
                              onChange={e => setQuickPayMethod(e.target.value as 'cash' | 'transfer')}
                              className="bg-[#1e293b] border border-white/10 rounded px-2 py-1 text-xs text-[#f8fafc] outline-none"
                            >
                              <option value="transfer">Chuyển khoản</option>
                              <option value="cash">Tiền mặt</option>
                            </select>
                            <button
                              disabled={isPaying}
                              onClick={() => handleConfirmQuickPay(row)}
                              className="p-1.5 rounded bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 cursor-pointer"
                              title="Xác nhận thu tiền"
                            >
                              <Check size={14} />
                            </button>
                            <button
                              onClick={() => setQuickPayId(null)}
                              className="p-1.5 rounded bg-white/5 text-[#94a3b8] hover:text-[#f8fafc] cursor-pointer"
                              title="Hủy"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {row.status === 'pending' && !row.isMeterAnomaly && row.billedAmount > 0 && (
                              <button
                                onClick={() => {
                                  setQuickPayId(row.id);
                                  setQuickPayMethod('transfer');
                                  setQuickPayDate(new Date().toISOString().split('T')[0]);
                                }}
                                className="px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Thu tiền
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              className="p-1.5 rounded-md text-[#94a3b8] hover:text-[#38bdf8] hover:bg-white/5 transition-colors cursor-pointer"
                              title="Chỉnh sửa chỉ số điện"
                            >
                              <Edit2 size={14} />
                            </button>
                            <InlineDeleteControl
                              onConfirm={async () => {
                                await deleteElectricityRecord(row.id);
                                setSelectedIds(prev => prev.filter(id => id !== row.id));
                                showFeedback(`Đã xóa bản ghi điện ${row.roomLabel}.`);
                              }}
                              size="xs"
                              title={`Xóa bản ghi ${row.roomLabel}`}
                            />
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}

              {tableRows.length === 0 && (
                <tr>
                  <td
                    colSpan={
                      (selectedMonth === 'all' ? 8 : 7) + (isLandlord ? 2 : 0)
                    }
                    className="px-6 py-12 text-center text-[#94a3b8]"
                  >
                    Không tìm thấy bản ghi tiền điện phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              )}
            </tbody>

            {tableRows.length > 0 && (
              <tfoot className="bg-[#0f172a]/80 border-t border-white/15 text-sm font-semibold">
                <tr>
                  {isLandlord && <td className="px-3 py-4" />}
                  {selectedMonth === 'all' && <td className="px-4 py-4" />}
                  <td className="px-4 py-4 text-[#f8fafc] whitespace-nowrap">
                    TỔNG CỘNG ({tableTotals.count} bản ghi)
                  </td>
                  <td className="px-4 py-4" />
                  <td className="px-4 py-4" />
                  <td className="px-4 py-4 text-right font-mono tabular-nums text-[#38bdf8] whitespace-nowrap">
                    {formatKwh(tableTotals.totalUsage)} kWh
                  </td>
                  <td className="px-4 py-4 text-right font-mono tabular-nums text-[#f8fafc] whitespace-nowrap">
                    {formatVND(tableTotals.totalBilled)}
                  </td>
                  <td className="px-4 py-4 text-right font-mono tabular-nums text-emerald-400 whitespace-nowrap">
                    {formatVND(tableTotals.totalCollected)}
                  </td>
                  <td className="px-4 py-4" />
                  {isLandlord && <td className="px-4 py-4" />}
                </tr>
              </tfoot>
            )}
          </table>
        </ResponsiveTableContainer>
      </div>

      {/* Modal: Tạo / Chỉnh sửa bản ghi tiền điện từ tab Báo cáo */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-[#1e293b] border border-white/10 rounded-xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#0f172a]/60">
              <h3 className="text-base font-semibold text-[#f8fafc]">
                {editingRecordId ? 'Chỉnh sửa bản ghi tiền điện' : 'Ghi chỉ số điện mới'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-[#94a3b8] hover:text-[#f8fafc] p-1 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveModal} className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">Phòng</label>
                  <select
                    value={formRoomId}
                    onChange={e => {
                      const rId = e.target.value;
                      setFormRoomId(rId);
                      if (!editingRecordId) {
                        const last = electricityRecords
                          .filter(rec => rec.roomId === rId)
                          .sort((a, b) => b.month.localeCompare(a.month))[0];
                        setFormInitMeter(
                          String(
                            last?.finalMeter ??
                              rooms.find(r => r.id === rId)?.initialElectricityMeter ??
                              0
                          )
                        );
                      }
                    }}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc]"
                  >
                    {rooms.map(r => (
                      <option key={r.id} value={r.id}>
                        Phòng {r.number}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">Kỳ (Tháng/Năm)</label>
                  <input
                    type="month"
                    value={formMonth}
                    onChange={e => setFormMonth(e.target.value)}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">Chỉ số đầu</label>
                  <input
                    type="number"
                    step="any"
                    value={formInitMeter}
                    onChange={e => {
                      setFormInitMeter(e.target.value);
                      setFormError(null);
                    }}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc] font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">Chỉ số cuối</label>
                  <input
                    type="number"
                    step="any"
                    value={formFinalMeter}
                    onChange={e => {
                      setFormFinalMeter(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="Chưa chốt"
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">Đơn giá (đ)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={formUnitPrice}
                    onChange={e => setFormUnitPrice(e.target.value)}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc] font-mono"
                  />
                </div>
              </div>

              {formFinalMeter.trim() !== '' &&
                !Number.isNaN(Number(formFinalMeter)) &&
                !Number.isNaN(Number(formInitMeter)) && (
                  <div className="bg-[#0f172a]/70 border border-white/10 rounded-lg px-3 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-[#94a3b8]">Tạm tính tiêu thụ:</span>
                    {Number(formFinalMeter) < Number(formInitMeter) ? (
                      <span className="text-rose-400 font-medium">
                        Chỉ số cuối nhỏ hơn chỉ số đầu
                      </span>
                    ) : (
                      <span className="font-mono tabular-nums text-[#38bdf8] font-semibold">
                        {roundKwh(Number(formFinalMeter) - Number(formInitMeter))} kWh ·{' '}
                        {formatVND(
                          Math.round(
                            (Number(formFinalMeter) - Number(formInitMeter)) *
                              (Number(formUnitPrice) || DEFAULT_UNIT_PRICE)
                          )
                        )}
                      </span>
                    )}
                  </div>
                )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">Trạng thái thu</label>
                  <select
                    value={formStatus}
                    onChange={e => setFormStatus(e.target.value as 'pending' | 'paid')}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc]"
                  >
                    <option value="pending">Chờ thu</option>
                    <option value="paid">Đã thu</option>
                  </select>
                </div>
                {formStatus === 'paid' && (
                  <div>
                    <label className="block text-xs text-[#94a3b8] mb-1">Hình thức thu</label>
                    <select
                      value={formPayMethod}
                      onChange={e => setFormPayMethod(e.target.value as 'cash' | 'transfer')}
                      className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc]"
                    >
                      <option value="transfer">Chuyển khoản</option>
                      <option value="cash">Tiền mặt</option>
                    </select>
                  </div>
                )}
              </div>

              {formStatus === 'paid' && (
                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">Ngày thu</label>
                  <input
                    type="date"
                    value={formPayDate}
                    onChange={e => setFormPayDate(e.target.value)}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc]"
                  />
                </div>
              )}

              {formError && (
                <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                >
                  Hủy
                </Button>
                <Button type="submit">{editingRecordId ? 'Cập nhật' : 'Lưu chỉ số'}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
