import React, { useMemo, useState } from 'react';
import { useAppContext } from '../lib/context';
import {
  Card,
  CardContent,
  Button,
} from './ui';
import {
  AirVent,
  WashingMachine,
  Tv,
  Refrigerator,
  Fan,
  Flame,
  Microwave,
  Wrench,
  ArrowLeft,
  Search,
  Plus,
  Edit2,
  Trash2,
  Calendar,
  User,
  Banknote,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ChevronRight,
  Building2,
  ClipboardList,
  X,
  Layers,
} from 'lucide-react';
import {
  cn,
  formatDate,
  formatVND,
  MAINTENANCE_DEVICES,
  MAINTENANCE_STATUSES,
  MAINTENANCE_TASK_TYPES,
  MaintenanceDeviceCategory,
  MaintenanceLog,
  MaintenanceStatus,
  MaintenanceTaskType,
  getDeviceLabel,
  getMaintenanceStatusLabel,
  getTaskTypeLabel,
  Room,
} from '../lib/utils';

const DEVICE_ICONS: Record<MaintenanceDeviceCategory, React.ComponentType<{ className?: string; size?: number }>> = {
  air_conditioner: AirVent,
  washing_machine: WashingMachine,
  tv: Tv,
  refrigerator: Refrigerator,
  range_hood: Fan,
  electric_stove: Flame,
  microwave: Microwave,
  other: Wrench,
};

const STATUS_STYLES: Record<
  MaintenanceStatus,
  {
    label: string;
    textClass: string;
    surfaceClass: string;
    Icon: React.ComponentType<{ className?: string; size?: number }>;
  }
> = {
  completed: {
    label: 'Đã hoàn tất',
    textClass: 'text-emerald-400',
    surfaceClass: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300',
    Icon: CheckCircle2,
  },
  monitoring: {
    label: 'Đang theo dõi',
    textClass: 'text-amber-400',
    surfaceClass: 'bg-amber-500/10 border-amber-500/25 text-amber-300',
    Icon: Clock,
  },
  recheck_needed: {
    label: 'Cần kiểm tra lại',
    textClass: 'text-rose-400',
    surfaceClass: 'bg-rose-500/10 border-rose-500/25 text-rose-300',
    Icon: AlertTriangle,
  },
};

function normalizeVi(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function logMatchesRoom(log: MaintenanceLog, room: Room): boolean {
  return log.roomId === room.id || log.roomNumber === room.number;
}

function sortLogsNewestFirst(logs: MaintenanceLog[]): MaintenanceLog[] {
  return [...logs].sort((a, b) => {
    const dateDiff = (b.performedDate || '').localeCompare(a.performedDate || '');
    if (dateDiff !== 0) return dateDiff;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

function logMatchesSearch(log: MaintenanceLog, rawQuery: string): boolean {
  const q = normalizeVi(rawQuery);
  if (!q) return true;

  const deviceMeta = MAINTENANCE_DEVICES.find(d => d.id === log.deviceCategory);
  const aliasesText = deviceMeta ? deviceMeta.aliases.join(' ') : '';

  const haystack = normalizeVi(
    [
      log.roomNumber,
      `phong ${log.roomNumber}`,
      getDeviceLabel(log.deviceCategory),
      aliasesText,
      getTaskTypeLabel(log.taskType),
      getMaintenanceStatusLabel(log.status),
      log.description,
      log.technician || '',
      formatDate(log.performedDate),
      log.performedDate,
    ].join(' ')
  );

  return haystack.includes(q);
}

interface LogFormState {
  roomId: string;
  deviceCategory: MaintenanceDeviceCategory;
  performedDate: string;
  taskType: MaintenanceTaskType;
  status: MaintenanceStatus;
  description: string;
  technician: string;
  cost: string;
}

export function Maintenance() {
  const {
    role,
    rooms,
    tenants,
    currentTenantId,
    issues,
    addIssue,
    updateIssue,
    editIssue,
    deleteIssue,
    maintenanceLogs,
    addMaintenanceLog,
    updateMaintenanceLog,
    deleteMaintenanceLog,
  } = useAppContext();

  const isStaff = role === 'landlord' || role === 'technician';

  // Primary navigation tabs: hierarchical device maintenance vs tenant/staff repair issues
  const [activeTab, setActiveTab] = useState<'devices' | 'issues'>('devices');

  // Hierarchical selection state
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [selectedDevice, setSelectedDevice] = useState<MaintenanceDeviceCategory | 'all'>('all');

  // Global search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDevice, setFilterDevice] = useState<MaintenanceDeviceCategory | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<MaintenanceStatus | 'all'>('all');

  // Room detail local search/filter
  const [roomSearchQuery, setRoomSearchQuery] = useState('');
  const [roomStatusFilter, setRoomStatusFilter] = useState<MaintenanceStatus | 'all'>('all');

  // Modal state for adding/editing MaintenanceLog
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [isSavingLog, setIsSavingLog] = useState(false);
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string | null>(null);

  // Secondary tab (Issues) state
  const [showIssueForm, setShowIssueForm] = useState(false);
  const [editIssueId, setEditIssueId] = useState<string | null>(null);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueDesc, setIssueDesc] = useState('');
  const [issueRoomId, setIssueRoomId] = useState(rooms[0]?.id || '');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [issueDueDate, setIssueDueDate] = useState('');
  const [issueFilterStatus, setIssueFilterStatus] = useState<'all' | 'open' | 'in-progress' | 'resolved'>('all');
  const [confirmDeleteIssueId, setConfirmDeleteIssueId] = useState<string | null>(null);

  // Sorted rooms list (filtered for tenant if tenant role)
  const sortedRooms = useMemo(() => {
    const base = [...rooms].sort((a, b) => a.number.localeCompare(b.number, 'vi', { numeric: true }));
    if (role === 'tenant') {
      const myTenant = tenants.find(t => t.id === currentTenantId);
      if (myTenant?.roomId) {
        return base.filter(r => r.id === myTenant.roomId);
      }
      return base.slice(0, 1);
    }
    return base;
  }, [rooms, role, tenants, currentTenantId]);

  const selectedRoom = useMemo(
    () => sortedRooms.find(r => r.id === selectedRoomId) || null,
    [sortedRooms, selectedRoomId]
  );

  const [formState, setFormState] = useState<LogFormState>({
    roomId: sortedRooms[0]?.id || '',
    deviceCategory: 'air_conditioner',
    performedDate: new Date().toISOString().split('T')[0],
    taskType: 'incident_repair',
    status: 'completed',
    description: '',
    technician: '',
    cost: '',
  });

  // Visible logs respecting tenant role boundary
  const scopedLogs = useMemo(() => {
    if (role === 'tenant') {
      const myRoomIds = new Set(sortedRooms.map(r => r.id));
      const myRoomNumbers = new Set(sortedRooms.map(r => r.number));
      return sortLogsNewestFirst(
        maintenanceLogs.filter(l => myRoomIds.has(l.roomId) || myRoomNumbers.has(l.roomNumber))
      );
    }
    return sortLogsNewestFirst(maintenanceLogs);
  }, [maintenanceLogs, role, sortedRooms]);

  // Global KPI stats
  const overviewStats = useMemo(() => {
    const totalCount = scopedLogs.length;
    const roomsWithHistory = sortedRooms.filter(r => scopedLogs.some(l => logMatchesRoom(l, r))).length;
    const attentionCount = scopedLogs.filter(
      l => l.status === 'monitoring' || l.status === 'recheck_needed'
    ).length;
    const totalCost = scopedLogs.reduce((sum, l) => sum + (Number(l.cost) || 0), 0);
    return { totalCount, roomsWithHistory, attentionCount, totalCost };
  }, [scopedLogs, sortedRooms]);

  // Global search / filter matches
  const hasGlobalFilter = Boolean(searchQuery.trim()) || filterDevice !== 'all' || filterStatus !== 'all';

  const globalMatchingLogs = useMemo(() => {
    return scopedLogs.filter(log => {
      if (filterDevice !== 'all' && log.deviceCategory !== filterDevice) return false;
      if (filterStatus !== 'all' && log.status !== filterStatus) return false;
      if (!logMatchesSearch(log, searchQuery)) return false;
      return true;
    });
  }, [scopedLogs, filterDevice, filterStatus, searchQuery]);

  const filteredRooms = useMemo(() => {
    if (!hasGlobalFilter) return sortedRooms;
    return sortedRooms.filter(room => {
      const q = normalizeVi(searchQuery);
      const roomNumberMatch = q && normalizeVi(`phong ${room.number}`).includes(q);
      const hasMatchingLog = globalMatchingLogs.some(l => logMatchesRoom(l, room));
      if (filterDevice === 'all' && filterStatus === 'all' && roomNumberMatch) return true;
      return hasMatchingLog;
    });
  }, [sortedRooms, hasGlobalFilter, searchQuery, filterDevice, filterStatus, globalMatchingLogs]);

  // Room-level logs
  const roomLogs = useMemo(() => {
    if (!selectedRoom) return [];
    return scopedLogs.filter(l => logMatchesRoom(l, selectedRoom));
  }, [scopedLogs, selectedRoom]);

  const roomStats = useMemo(() => {
    const total = roomLogs.length;
    const attention = roomLogs.filter(l => l.status === 'monitoring' || l.status === 'recheck_needed').length;
    const cost = roomLogs.reduce((sum, l) => sum + (Number(l.cost) || 0), 0);
    return { total, attention, cost };
  }, [roomLogs]);

  const branchLogs = useMemo(() => {
    return roomLogs.filter(log => {
      if (selectedDevice !== 'all' && log.deviceCategory !== selectedDevice) return false;
      if (roomStatusFilter !== 'all' && log.status !== roomStatusFilter) return false;
      if (!logMatchesSearch(log, roomSearchQuery)) return false;
      return true;
    });
  }, [roomLogs, selectedDevice, roomStatusFilter, roomSearchQuery]);

  // Handlers
  const openRoomDetail = (roomId: string, initialDevice: MaintenanceDeviceCategory | 'all' = 'all') => {
    setSelectedRoomId(roomId);
    setSelectedDevice(initialDevice);
    setRoomSearchQuery('');
    setRoomStatusFilter('all');
    setConfirmDeleteLogId(null);
  };

  const openCreateModal = (
    presetRoomId?: string,
    presetDevice?: MaintenanceDeviceCategory,
    presetDescription?: string
  ) => {
    const defaultRoomId = presetRoomId || selectedRoom?.id || sortedRooms[0]?.id || '';
    const defaultDevice: MaintenanceDeviceCategory =
      presetDevice || (selectedDevice !== 'all' ? selectedDevice : 'air_conditioner');

    setEditingLogId(null);
    setFormError('');
    setFormState({
      roomId: defaultRoomId,
      deviceCategory: defaultDevice,
      performedDate: new Date().toISOString().split('T')[0],
      taskType: 'incident_repair',
      status: 'completed',
      description: presetDescription || '',
      technician: '',
      cost: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (log: MaintenanceLog) => {
    const matchedRoom = sortedRooms.find(r => logMatchesRoom(log, r));
    setEditingLogId(log.id);
    setFormError('');
    setFormState({
      roomId: matchedRoom?.id || log.roomId,
      deviceCategory: log.deviceCategory,
      performedDate: log.performedDate,
      taskType: log.taskType,
      status: log.status,
      description: log.description,
      technician: log.technician || '',
      cost: typeof log.cost === 'number' && log.cost > 0 ? String(log.cost) : '',
    });
    setIsModalOpen(true);
  };

  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.roomId) {
      setFormError('Vui lòng chọn phòng.');
      return;
    }
    if (!formState.performedDate) {
      setFormError('Vui lòng chọn ngày thực hiện.');
      return;
    }
    if (!formState.description.trim()) {
      setFormError('Vui lòng nhập nội dung tình trạng & cách xử lý.');
      return;
    }

    const targetRoom = rooms.find(r => r.id === formState.roomId);
    const roomNumber = targetRoom?.number || '';
    const parsedCost = formState.cost.trim() ? Math.max(0, Number(formState.cost)) : 0;

    setIsSavingLog(true);
    setFormError('');
    try {
      if (editingLogId) {
        await updateMaintenanceLog(editingLogId, {
          roomId: formState.roomId,
          roomNumber,
          deviceCategory: formState.deviceCategory,
          performedDate: formState.performedDate,
          taskType: formState.taskType,
          status: formState.status,
          description: formState.description.trim(),
          technician: formState.technician.trim() || undefined,
          cost: parsedCost,
        });
      } else {
        const newLog: MaintenanceLog = {
          id: `ml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          roomId: formState.roomId,
          roomNumber,
          deviceCategory: formState.deviceCategory,
          performedDate: formState.performedDate,
          taskType: formState.taskType,
          status: formState.status,
          description: formState.description.trim(),
          technician: formState.technician.trim() || undefined,
          cost: parsedCost,
          createdAt: new Date().toISOString(),
        };
        await addMaintenanceLog(newLog);
      }

      // If currently inside a room and created a log for this room, keep user on that room/device
      if (selectedRoomId && formState.roomId === selectedRoomId) {
        setSelectedDevice(formState.deviceCategory);
      }
      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Không thể lưu lịch sử bảo trì. Vui lòng thử lại.');
    } finally {
      setIsSavingLog(false);
    }
  };

  const handleConfirmDeleteLog = async (id: string) => {
    await deleteMaintenanceLog(id);
    setConfirmDeleteLogId(null);
  };

  // Secondary tab: Issues helpers
  const allRepairIssues = useMemo(() => issues.filter(i => i.type === 'repair'), [issues]);
  const openRepairCount = useMemo(
    () => allRepairIssues.filter(i => i.status !== 'resolved').length,
    [allRepairIssues]
  );

  const displayedIssues = useMemo(() => {
    let list =
      role === 'tenant'
        ? allRepairIssues.filter(i => sortedRooms.some(r => r.id === i.roomId))
        : allRepairIssues;
    if (issueFilterStatus !== 'all') {
      list = list.filter(i => i.status === issueFilterStatus);
    }
    return list;
  }, [allRepairIssues, role, sortedRooms, issueFilterStatus]);

  const handleIssueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTitle.trim()) return;

    const targetRoomId = role === 'tenant' ? sortedRooms[0]?.id || 'r1' : issueRoomId || sortedRooms[0]?.id || 'r1';

    if (editIssueId) {
      editIssue(editIssueId, {
        roomId: targetRoomId,
        title: issueTitle.trim(),
        description: issueDesc.trim(),
        createdAt: issueDate,
        dueDate: issueDueDate || undefined,
      });
      setEditIssueId(null);
    } else {
      addIssue({
        id: `i${Date.now()}`,
        roomId: targetRoomId,
        title: issueTitle.trim(),
        description: issueDesc.trim(),
        status: 'open',
        createdAt: issueDate,
        dueDate: issueDueDate || undefined,
        type: 'repair',
      });
    }

    setShowIssueForm(false);
    setIssueTitle('');
    setIssueDesc('');
    setIssueDueDate('');
  };

  return (
    <div className="space-y-6">
      {/* Top Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-white/10 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#94a3b8]">
            {activeTab === 'devices' && selectedRoom ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRoomId(null);
                    setSelectedDevice('all');
                  }}
                  className="hover:text-[#38bdf8] transition-colors inline-flex items-center gap-1 font-medium cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  Danh sách phòng
                </button>
                <span aria-hidden="true">/</span>
                <span className="text-[#f8fafc] font-semibold">Phòng {selectedRoom.number}</span>
                {selectedDevice !== 'all' && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span className="text-[#38bdf8] font-medium">{getDeviceLabel(selectedDevice)}</span>
                  </>
                )}
              </>
            ) : (
              <span>Vận hành tòa nhà · Lịch sử thiết bị</span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-[#f8fafc] tracking-tight">
            {activeTab === 'devices' && selectedRoom
              ? `Bảo trì Phòng ${selectedRoom.number}`
              : 'Quản lý Bảo trì Thiết bị'}
          </h1>
          <p className="text-sm text-[#94a3b8]">
            {activeTab === 'devices' && selectedRoom
              ? 'Theo dõi chi tiết 8 nhánh thiết bị và toàn bộ lịch sử sửa chữa, bảo dưỡng theo thời gian.'
              : 'Tra cứu nhanh lịch sử bảo trì theo từng phòng, phân nhánh 8 nhóm thiết bị và ghi nhận xử lý sự cố.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Segmented Sub-Tab Switch */}
          <div className="flex items-center gap-1 p-1 bg-[#0f172a]/80 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('devices')}
              className={cn(
                'px-3.5 py-2 text-xs font-semibold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                activeTab === 'devices'
                  ? 'bg-[#38bdf8] text-[#0f172a]'
                  : 'text-[#94a3b8] hover:text-[#f8fafc]'
              )}
            >
              <Layers size={14} />
              Thiết bị theo Phòng
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('issues')}
              className={cn(
                'px-3.5 py-2 text-xs font-semibold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                activeTab === 'issues'
                  ? 'bg-[#38bdf8] text-[#0f172a]'
                  : 'text-[#94a3b8] hover:text-[#f8fafc]'
              )}
            >
              <ClipboardList size={14} />
              Yêu cầu sự cố
              {openRepairCount > 0 && (
                <span
                  className={cn(
                    'tabular-nums text-[11px] font-bold px-1.5 py-0.2 rounded',
                    activeTab === 'issues' ? 'bg-[#0f172a]/20 text-[#0f172a]' : 'bg-rose-500/20 text-rose-300'
                  )}
                >
                  {openRepairCount}
                </span>
              )}
            </button>
          </div>

          {activeTab === 'devices' && isStaff && (
            <Button
              type="button"
              onClick={() =>
                openCreateModal(
                  selectedRoom?.id,
                  selectedDevice !== 'all' ? selectedDevice : undefined
                )
              }
              className="gap-2 whitespace-nowrap shrink-0 text-sm font-semibold cursor-pointer"
            >
              <Plus size={16} />
              {selectedRoom
                ? selectedDevice !== 'all'
                  ? `Thêm ${getDeviceLabel(selectedDevice)}`
                  : `Thêm bảo trì P.${selectedRoom.number}`
                : 'Ghi nhận bảo trì'}
            </Button>
          )}
        </div>
      </div>

      {/* TAB 1: HIERARCHICAL ROOM -> 8 DEVICE BRANCHES -> CHRONOLOGICAL HISTORY */}
      {activeTab === 'devices' && (
        <>
          {/* LEVEL 1: ROOM OVERVIEW & GLOBAL QUICK SEARCH */}
          {!selectedRoom && (
            <div className="space-y-6">
              {/* 4 Clean KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="border-white/10">
                  <CardContent className="p-4">
                    <p className="text-xs font-medium text-[#94a3b8]">Tổng lượt bảo trì</p>
                    <p className="mt-2 text-2xl font-bold text-[#f8fafc] tabular-nums">
                      {overviewStats.totalCount}
                    </p>
                    <p className="mt-1 text-xs text-[#64748b]">Bản ghi thiết bị toàn tòa</p>
                  </CardContent>
                </Card>

                <Card className="border-white/10">
                  <CardContent className="p-4">
                    <p className="text-xs font-medium text-[#94a3b8]">Phòng có lịch sử</p>
                    <p className="mt-2 text-2xl font-bold text-[#38bdf8] tabular-nums">
                      {overviewStats.roomsWithHistory}
                      <span className="text-sm font-normal text-[#94a3b8]"> / {sortedRooms.length}</span>
                    </p>
                    <p className="mt-1 text-xs text-[#64748b]">Đã phát sinh bảo dưỡng</p>
                  </CardContent>
                </Card>

                <Card className="border-white/10">
                  <CardContent className="p-4">
                    <p className="text-xs font-medium text-[#94a3b8]">Đang theo dõi / Kiểm tra</p>
                    <p
                      className={cn(
                        'mt-2 text-2xl font-bold tabular-nums',
                        overviewStats.attentionCount > 0 ? 'text-amber-400' : 'text-emerald-400'
                      )}
                    >
                      {overviewStats.attentionCount}
                    </p>
                    <p className="mt-1 text-xs text-[#64748b]">Thiết bị cần lưu ý hậu kiểm</p>
                  </CardContent>
                </Card>

                <Card className="border-white/10">
                  <CardContent className="p-4">
                    <p className="text-xs font-medium text-[#94a3b8]">Tổng chi phí bảo trì</p>
                    <p className="mt-2 text-2xl font-bold text-[#f8fafc] tabular-nums">
                      {formatVND(overviewStats.totalCost)}
                    </p>
                    <p className="mt-1 text-xs text-[#64748b]">Lũy kế vật tư & nhân công</p>
                  </CardContent>
                </Card>
              </div>

              {/* Search & Filter Toolbar */}
              <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-4 space-y-3">
                <div className="flex flex-col lg:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94a3b8] pointer-events-none"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Tìm nhanh theo mã phòng (401), thiết bị (Máy lạnh, điều hòa, Máy giặt...), từ khóa sự cố (chạm điện)..."
                      className="w-full pl-10 pr-9 py-2.5 rounded-lg bg-[#0f172a] border border-white/10 text-sm text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Xóa từ khóa"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94a3b8] hover:text-[#f8fafc] cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={filterDevice}
                      onChange={e => setFilterDevice(e.target.value as MaintenanceDeviceCategory | 'all')}
                      className="px-3 py-2.5 rounded-lg bg-[#0f172a] border border-white/10 text-sm text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                    >
                      <option value="all">Tất cả 8 thiết bị</option>
                      {MAINTENANCE_DEVICES.map(dev => (
                        <option key={dev.id} value={dev.id}>
                          {dev.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filterStatus}
                      onChange={e => setFilterStatus(e.target.value as MaintenanceStatus | 'all')}
                      className="px-3 py-2.5 rounded-lg bg-[#0f172a] border border-white/10 text-sm text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                    >
                      <option value="all">Mọi trạng thái</option>
                      {MAINTENANCE_STATUSES.map(st => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>

                    {hasGlobalFilter && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSearchQuery('');
                          setFilterDevice('all');
                          setFilterStatus('all');
                        }}
                        className="text-xs text-[#94a3b8] hover:text-[#f8fafc] cursor-pointer"
                      >
                        Đặt lại
                      </Button>
                    )}
                  </div>
                </div>

                {/* Quick Device Filter Chips (Interactive Filter Buttons) */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setFilterDevice('all')}
                    className={cn(
                      'px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                      filterDevice === 'all'
                        ? 'bg-[#38bdf8]/20 text-[#38bdf8] border border-[#38bdf8]/40'
                        : 'bg-[#0f172a]/70 text-[#94a3b8] border border-white/5 hover:text-[#f8fafc]'
                    )}
                  >
                    Tất cả
                  </button>
                  {MAINTENANCE_DEVICES.map(dev => {
                    const Icon = DEVICE_ICONS[dev.id];
                    const isSelected = filterDevice === dev.id;
                    return (
                      <button
                        key={dev.id}
                        type="button"
                        onClick={() => setFilterDevice(isSelected ? 'all' : dev.id)}
                        className={cn(
                          'px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer',
                          isSelected
                            ? 'bg-[#38bdf8]/20 text-[#38bdf8] border border-[#38bdf8]/40'
                            : 'bg-[#0f172a]/70 text-[#94a3b8] border border-white/5 hover:text-[#f8fafc]'
                        )}
                      >
                        <Icon size={13} />
                        {dev.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Instant Lookup Results when Searching or Filtering */}
              {hasGlobalFilter && (
                <div className="bg-[#1e293b]/80 border border-[#38bdf8]/30 rounded-xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <h2 className="text-base font-semibold text-[#f8fafc]">
                        Kết quả tra cứu nhanh ({globalMatchingLogs.length} bản ghi)
                      </h2>
                      <p className="text-xs text-[#94a3b8]">
                        Bấm vào một bản ghi để mở thẳng đúng phòng và nhánh thiết bị tương ứng
                      </p>
                    </div>
                  </div>

                  {globalMatchingLogs.length === 0 ? (
                    <div className="py-6 text-center text-sm text-[#94a3b8]">
                      Không tìm thấy lịch sử bảo trì nào khớp với điều kiện lọc hiện tại.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/5">
                      {globalMatchingLogs.map(log => {
                        const DevIcon = DEVICE_ICONS[log.deviceCategory];
                        const statusInfo = STATUS_STYLES[log.status];
                        const StatusIcon = statusInfo.Icon;
                        const matchedRoom = sortedRooms.find(r => logMatchesRoom(log, r));
                        return (
                          <div
                            key={log.id}
                            className="py-3.5 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold text-[#f8fafc] inline-flex items-center gap-1.5">
                                  <DevIcon size={14} className="text-[#38bdf8]" />
                                  {getDeviceLabel(log.deviceCategory)} - Phòng {log.roomNumber}
                                </span>
                                <span aria-hidden="true" className="text-[#64748b]">·</span>
                                <span className="font-mono tabular-nums text-[#38bdf8]">
                                  {formatDate(log.performedDate)}
                                </span>
                                <span aria-hidden="true" className="text-[#64748b]">·</span>
                                <span className="text-[#cbd5e1]">{getTaskTypeLabel(log.taskType)}</span>
                                <span aria-hidden="true" className="text-[#64748b]">·</span>
                                <span className={cn('inline-flex items-center gap-1 font-medium', statusInfo.textClass)}>
                                  <StatusIcon size={13} />
                                  {statusInfo.label}
                                </span>
                              </div>
                              <p className="text-sm text-[#cbd5e1] leading-relaxed">{log.description}</p>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-[#94a3b8] tabular-nums">
                                {log.technician && <span>Kỹ thuật: {log.technician}</span>}
                                {typeof log.cost === 'number' && log.cost > 0 && (
                                  <span>Chi phí: {formatVND(log.cost)}</span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {matchedRoom && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openRoomDetail(matchedRoom.id, log.deviceCategory)}
                                  className="text-xs text-[#38bdf8] border-[#38bdf8]/40 hover:bg-[#38bdf8]/10 whitespace-nowrap cursor-pointer"
                                >
                                  Mở P.{matchedRoom.number} → {getDeviceLabel(log.deviceCategory)}
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Room List Grid */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#f8fafc]">
                    Danh sách phòng ({filteredRooms.length})
                  </h2>
                  <span className="text-xs text-[#94a3b8]">
                    Chọn một phòng để xem 8 nhánh thiết bị và lịch sử bảo trì
                  </span>
                </div>

                {filteredRooms.length === 0 ? (
                  <Card className="border-white/10">
                    <CardContent className="py-12 text-center space-y-3">
                      <Building2 className="mx-auto h-10 w-10 text-[#64748b]" />
                      <p className="text-sm text-[#94a3b8]">Không có phòng nào khớp với bộ lọc hiện tại.</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredRooms.map(room => {
                      const logsForRoom = scopedLogs.filter(l => logMatchesRoom(l, room));
                      const latestLog = logsForRoom[0] || null;
                      const attentionLogs = logsForRoom.filter(
                        l => l.status === 'monitoring' || l.status === 'recheck_needed'
                      );
                      const tenant = tenants.find(t => t.roomId === room.id);
                      const devicesWithLogs = MAINTENANCE_DEVICES.map(dev => ({
                        ...dev,
                        count: logsForRoom.filter(l => l.deviceCategory === dev.id).length,
                      })).filter(d => d.count > 0);
                      const roomCost = logsForRoom.reduce((sum, l) => sum + (Number(l.cost) || 0), 0);

                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => openRoomDetail(room.id, 'all')}
                          className="text-left group bg-[#1e293b]/80 hover:bg-[#1e293b] border border-white/10 hover:border-[#38bdf8]/50 rounded-xl p-5 transition-all flex flex-col justify-between gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] cursor-pointer"
                        >
                          <div className="space-y-3 w-full">
                            {/* Card Header */}
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-2.5">
                                  <span className="text-lg font-bold text-[#f8fafc] group-hover:text-[#38bdf8] transition-colors">
                                    Phòng {room.number}
                                  </span>
                                  {attentionLogs.length > 0 && (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-md">
                                      <AlertTriangle size={12} />
                                      {attentionLogs.length} cần chú ý
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[#94a3b8] mt-1">
                                  {tenant ? `Khách: ${tenant.name}` : room.status === 'occupied' ? 'Đang có khách' : 'Phòng trống'}
                                </p>
                              </div>
                              <ChevronRight
                                size={18}
                                className="text-[#64748b] group-hover:text-[#38bdf8] group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
                              />
                            </div>

                            {/* Unboxed Metadata Line */}
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8] tabular-nums">
                              <span className={logsForRoom.length > 0 ? 'text-[#f8fafc] font-medium' : ''}>
                                {logsForRoom.length} lượt bảo trì
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{devicesWithLogs.length}/8 thiết bị có lịch sử</span>
                              {roomCost > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{formatVND(roomCost)}</span>
                                </>
                              )}
                            </div>

                            {/* Latest Maintenance Summary */}
                            <div className="pt-3 border-t border-white/5">
                              {latestLog ? (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-medium text-[#38bdf8]">
                                      Gần nhất: {getDeviceLabel(latestLog.deviceCategory)}
                                    </span>
                                    <span className="font-mono tabular-nums text-[#94a3b8]">
                                      {formatDate(latestLog.performedDate)}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#cbd5e1] line-clamp-2 leading-relaxed">
                                    {latestLog.description}
                                  </p>
                                </div>
                              ) : (
                                <p className="text-xs text-[#64748b] italic">
                                  Chưa có lịch sử bảo trì nào. Bấm để xem 8 nhánh thiết bị.
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Active Devices Coverage Summary */}
                          <div className="w-full pt-2 border-t border-white/5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#94a3b8]">
                            {devicesWithLogs.length > 0 ? (
                              devicesWithLogs.map((d, idx) => (
                                <React.Fragment key={d.id}>
                                  {idx > 0 && <span aria-hidden="true" className="text-[#475569]">·</span>}
                                  <span className="tabular-nums">
                                    {d.label} ({d.count})
                                  </span>
                                </React.Fragment>
                              ))
                            ) : (
                              <span>8 nhánh thiết bị sẵn sàng theo dõi</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* LEVEL 2 & 3: ROOM DETAIL -> 8 DEVICE BRANCHES -> CHRONOLOGICAL HISTORY */}
          {selectedRoom && (
            <div className="space-y-5">
              {/* Room Toolbar / Quick Room Switcher */}
              <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedRoomId(null);
                      setSelectedDevice('all');
                    }}
                    className="gap-1.5 text-xs text-[#f8fafc] border-white/15 hover:bg-white/5 cursor-pointer"
                  >
                    <ArrowLeft size={14} />
                    Quay lại danh sách phòng
                  </Button>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#94a3b8] tabular-nums">
                    <span>
                      Tổng lượt bảo trì: <strong className="text-[#f8fafc]">{roomStats.total}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Cần chú ý:{' '}
                      <strong className={roomStats.attention > 0 ? 'text-amber-400' : 'text-emerald-400'}>
                        {roomStats.attention}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Chi phí phòng: <strong className="text-[#f8fafc]">{formatVND(roomStats.cost)}</strong>
                    </span>
                  </div>
                </div>

                {sortedRooms.length > 1 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <label htmlFor="quick-room-switch" className="text-xs text-[#94a3b8] whitespace-nowrap">
                      Chuyển phòng:
                    </label>
                    <select
                      id="quick-room-switch"
                      value={selectedRoom.id}
                      onChange={e => openRoomDetail(e.target.value, selectedDevice)}
                      className="px-3 py-1.5 rounded-lg bg-[#0f172a] border border-white/10 text-sm font-medium text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                    >
                      {sortedRooms.map(r => (
                        <option key={r.id} value={r.id}>
                          Phòng {r.number}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Hierarchical 2-Column Workspace */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* LEFT COLUMN: 8 DEVICE BRANCHES */}
                <div className="lg:col-span-4 bg-[#1e293b]/80 border border-white/10 rounded-xl overflow-hidden">
                  <div className="px-4 py-3.5 border-b border-white/10 bg-[#0f172a]/50 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#f8fafc]">
                      8 Nhánh thiết bị · Phòng {selectedRoom.number}
                    </h2>
                    <span className="text-xs text-[#94a3b8] tabular-nums">{roomLogs.length} bản ghi</span>
                  </div>

                  <div className="p-2 space-y-1">
                    {/* All Devices Node */}
                    <button
                      type="button"
                      onClick={() => setSelectedDevice('all')}
                      className={cn(
                        'w-full text-left px-3 py-2.5 rounded-lg border transition-colors flex items-center justify-between gap-2 cursor-pointer',
                        selectedDevice === 'all'
                          ? 'bg-[#38bdf8]/15 border-[#38bdf8]/40 text-[#f8fafc]'
                          : 'bg-transparent border-transparent text-[#cbd5e1] hover:bg-white/5'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Layers
                          size={16}
                          className={selectedDevice === 'all' ? 'text-[#38bdf8] shrink-0' : 'text-[#94a3b8] shrink-0'}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">Tất cả thiết bị</p>
                          <p className="text-[11px] text-[#94a3b8]">Toàn bộ lịch sử phòng {selectedRoom.number}</p>
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded bg-[#0f172a]/80 text-[#cbd5e1]">
                        {roomLogs.length}
                      </span>
                    </button>

                    <div className="my-1.5 border-t border-white/5" />

                    {/* Exact 8 Mandatory Device Branches */}
                    {MAINTENANCE_DEVICES.map((device, index) => {
                      const Icon = DEVICE_ICONS[device.id];
                      const devLogs = roomLogs.filter(l => l.deviceCategory === device.id);
                      const latest = devLogs[0] || null;
                      const needsAttention = devLogs.some(
                        l => l.status === 'monitoring' || l.status === 'recheck_needed'
                      );
                      const isActive = selectedDevice === device.id;

                      return (
                        <button
                          key={device.id}
                          type="button"
                          onClick={() => setSelectedDevice(device.id)}
                          className={cn(
                            'w-full text-left px-3 py-2.5 rounded-lg border transition-colors flex items-start justify-between gap-2 cursor-pointer',
                            isActive
                              ? 'bg-[#38bdf8]/15 border-[#38bdf8]/40 text-[#f8fafc]'
                              : 'bg-transparent border-transparent text-[#cbd5e1] hover:bg-white/5'
                          )}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <Icon
                              size={16}
                              className={cn(
                                'mt-0.5 shrink-0',
                                isActive ? 'text-[#38bdf8]' : devLogs.length > 0 ? 'text-[#cbd5e1]' : 'text-[#64748b]'
                              )}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium truncate">
                                  {index + 1}. {device.label}
                                </span>
                                {needsAttention && (
                                  <AlertTriangle size={12} className="text-amber-400 shrink-0" />
                                )}
                              </div>
                              {latest ? (
                                <p className="text-[11px] text-[#94a3b8] truncate mt-0.5 tabular-nums">
                                  Gần nhất: {formatDate(latest.performedDate)} · {getTaskTypeLabel(latest.taskType)}
                                </p>
                              ) : (
                                <p className="text-[11px] text-[#64748b] mt-0.5">Chưa có lịch sử</p>
                              )}
                            </div>
                          </div>

                          <span
                            className={cn(
                              'text-xs font-mono tabular-nums px-2 py-0.5 rounded shrink-0',
                              devLogs.length > 0
                                ? isActive
                                  ? 'bg-[#38bdf8] text-[#0f172a] font-bold'
                                  : 'bg-[#0f172a]/80 text-[#f8fafc]'
                                : 'text-[#64748b]'
                            )}
                          >
                            {devLogs.length}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* RIGHT COLUMN: CHRONOLOGICAL HISTORY FOR SELECTED DEVICE BRANCH */}
                <div className="lg:col-span-8 space-y-4">
                  {/* Branch Context Header */}
                  <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-[#38bdf8]/15 border border-[#38bdf8]/30 flex items-center justify-center text-[#38bdf8] shrink-0">
                          {selectedDevice === 'all' ? (
                            <Building2 size={20} />
                          ) : (
                            React.createElement(DEVICE_ICONS[selectedDevice], { size: 20 })
                          )}
                        </div>
                        <div>
                          <h2 className="text-lg font-bold text-[#f8fafc]">
                            {selectedDevice === 'all'
                              ? `Tất cả thiết bị — Phòng ${selectedRoom.number}`
                              : `${getDeviceLabel(selectedDevice)} — Phòng ${selectedRoom.number}`}
                          </h2>
                          <p className="text-xs text-[#94a3b8] mt-0.5">
                            {branchLogs.length > 0 && selectedDevice !== 'all'
                              ? `${getDeviceLabel(selectedDevice)} - Phòng ${selectedRoom.number}: Đã từng ${getTaskTypeLabel(branchLogs[0].taskType).toLowerCase()} vào ngày ${formatDate(branchLogs[0].performedDate)}.`
                              : `Hiển thị ${branchLogs.length} bản ghi lịch sử, sắp xếp mới nhất lên trước.`}
                          </p>
                        </div>
                      </div>

                      {isStaff && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            openCreateModal(
                              selectedRoom.id,
                              selectedDevice !== 'all' ? selectedDevice : 'air_conditioner'
                            )
                          }
                          className="gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Plus size={15} />
                          {selectedDevice === 'all'
                            ? `Thêm bảo trì P.${selectedRoom.number}`
                            : `Thêm lịch sử ${getDeviceLabel(selectedDevice)}`}
                        </Button>
                      )}
                    </div>

                    {/* Local Search & Status Filters */}
                    <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-white/5">
                      <div className="relative flex-1">
                        <Search
                          size={14}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94a3b8] pointer-events-none"
                        />
                        <input
                          type="text"
                          value={roomSearchQuery}
                          onChange={e => setRoomSearchQuery(e.target.value)}
                          placeholder="Tìm sự cố (ví dụ: chạm điện), linh kiện, kỹ thuật viên..."
                          className="w-full pl-9 pr-8 py-2 rounded-lg bg-[#0f172a] border border-white/10 text-xs text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                        />
                        {roomSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setRoomSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94a3b8] hover:text-[#f8fafc] cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>

                      <select
                        value={roomStatusFilter}
                        onChange={e => setRoomStatusFilter(e.target.value as MaintenanceStatus | 'all')}
                        className="px-3 py-2 rounded-lg bg-[#0f172a] border border-white/10 text-xs text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                      >
                        <option value="all">Tất cả trạng thái</option>
                        {MAINTENANCE_STATUSES.map(st => (
                          <option key={st.id} value={st.id}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Chronological History List */}
                  {branchLogs.length === 0 ? (
                    <div className="bg-[#1e293b]/60 border border-dashed border-white/15 rounded-xl p-10 text-center space-y-3">
                      <CheckCircle2 className="mx-auto h-10 w-10 text-[#64748b]" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#f8fafc]">
                          Chưa có lịch sử bảo trì cho{' '}
                          {selectedDevice === 'all'
                            ? `Phòng ${selectedRoom.number}`
                            : `${getDeviceLabel(selectedDevice)} tại Phòng ${selectedRoom.number}`}
                        </p>
                        <p className="text-xs text-[#94a3b8]">
                          Mọi lần vệ sinh, sửa chữa sự cố hoặc thay linh kiện sẽ được lưu lại tại đây để tiện tra cứu.
                        </p>
                      </div>
                      {isStaff && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            openCreateModal(
                              selectedRoom.id,
                              selectedDevice !== 'all' ? selectedDevice : 'air_conditioner'
                            )
                          }
                          className="gap-1.5 cursor-pointer"
                        >
                          <Plus size={15} />
                          Ghi nhận lần bảo trì đầu tiên
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {branchLogs.map(log => {
                        const DevIcon = DEVICE_ICONS[log.deviceCategory];
                        const statusInfo = STATUS_STYLES[log.status];
                        const StatusIcon = statusInfo.Icon;
                        const isConfirmingDelete = confirmDeleteLogId === log.id;

                        return (
                          <div
                            key={log.id}
                            className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-5 space-y-3.5 transition-colors hover:border-white/20"
                          >
                            {/* Top Row: Device + Room + Task Type + Date + Status */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-white/5 pb-3">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#f8fafc] text-sm">
                                  <DevIcon size={15} className="text-[#38bdf8]" />
                                  {getDeviceLabel(log.deviceCategory)}
                                </span>
                                <span aria-hidden="true" className="text-[#64748b]">·</span>
                                <span className="text-[#cbd5e1] font-medium">Phòng {log.roomNumber}</span>
                                <span aria-hidden="true" className="text-[#64748b]">·</span>
                                <span className="text-[#38bdf8] font-medium">
                                  {getTaskTypeLabel(log.taskType)}
                                </span>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#cbd5e1]">
                                  <Calendar size={13} className="text-[#94a3b8]" />
                                  {formatDate(log.performedDate)}
                                </span>
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap',
                                    statusInfo.surfaceClass
                                  )}
                                >
                                  <StatusIcon size={13} />
                                  {statusInfo.label}
                                </span>
                              </div>
                            </div>

                            {/* Description */}
                            <div className="space-y-1">
                              <p className="text-xs font-medium text-[#94a3b8]">
                                Nội dung / Tình trạng & Cách xử lý
                              </p>
                              <p className="text-sm text-[#f8fafc] leading-relaxed whitespace-pre-wrap">
                                {log.description}
                              </p>
                            </div>

                            {/* Metadata Footer & Edit/Delete Controls */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/5">
                              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#94a3b8]">
                                <span className="inline-flex items-center gap-1.5">
                                  <User size={13} className="text-[#64748b]" />
                                  Kỹ thuật:{' '}
                                  <strong className="text-[#cbd5e1] font-medium">
                                    {log.technician || 'Chưa ghi nhận'}
                                  </strong>
                                </span>
                                <span className="inline-flex items-center gap-1.5 tabular-nums">
                                  <Banknote size={13} className="text-[#64748b]" />
                                  Chi phí:{' '}
                                  <strong className="text-[#f8fafc] font-semibold">
                                    {typeof log.cost === 'number' && log.cost > 0
                                      ? formatVND(log.cost)
                                      : '0đ'}
                                  </strong>
                                </span>
                              </div>

                              {isStaff && (
                                <div className="flex items-center gap-2 shrink-0">
                                  {isConfirmingDelete ? (
                                    <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1">
                                      <span className="text-xs text-rose-300">Xóa bản ghi này?</span>
                                      <button
                                        type="button"
                                        onClick={() => handleConfirmDeleteLog(log.id)}
                                        className="text-xs font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
                                      >
                                        Xóa
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteLogId(null)}
                                        className="text-xs text-[#94a3b8] hover:text-[#f8fafc] cursor-pointer"
                                      >
                                        Hủy
                                      </button>
                                    </div>
                                  ) : (
                                    <>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => openEditModal(log)}
                                        className="gap-1.5 text-xs text-[#cbd5e1] border-white/10 hover:bg-white/5 cursor-pointer"
                                      >
                                        <Edit2 size={13} />
                                        Sửa
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setConfirmDeleteLogId(log.id)}
                                        className="gap-1.5 text-xs text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                      >
                                        <Trash2 size={13} />
                                        Xóa
                                      </Button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: REPAIR ISSUES QUEUE (Preserves tenant/technician issue reporting & allows 1-click logging to device history) */}
      {activeTab === 'issues' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#f8fafc]">Yêu cầu & Lệnh sửa chữa sự cố</h2>
              <p className="text-xs text-[#94a3b8]">
                Tiếp nhận báo hỏng từ khách thuê hoặc tạo lệnh giao việc sửa chữa nhanh
              </p>
            </div>
            <Button
              type="button"
              onClick={() => {
                if (showIssueForm) {
                  setShowIssueForm(false);
                  setEditIssueId(null);
                  setIssueTitle('');
                  setIssueDesc('');
                } else {
                  setShowIssueForm(true);
                }
              }}
              className="gap-1.5 cursor-pointer"
            >
              {showIssueForm ? (
                'Đóng biểu mẫu'
              ) : (
                <>
                  <Plus size={16} />
                  {role === 'tenant' ? 'Báo cáo sự cố phòng' : 'Tạo yêu cầu sửa chữa'}
                </>
              )}
            </Button>
          </div>

          {showIssueForm && (
            <Card className="border-white/15">
              <CardContent className="p-6">
                <form onSubmit={handleIssueSubmit} className="space-y-4 max-w-xl">
                  <h3 className="font-semibold text-base text-[#f8fafc]">
                    {editIssueId ? 'Chỉnh sửa yêu cầu sửa chữa' : 'Tạo yêu cầu sửa chữa mới'}
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {role !== 'tenant' && (
                      <div className="md:col-span-2">
                        <label className="block text-xs font-medium text-[#94a3b8] mb-1">Chọn phòng</label>
                        <select
                          value={issueRoomId}
                          onChange={e => setIssueRoomId(e.target.value)}
                          className="w-full rounded-lg bg-[#0f172a] border border-white/10 text-[#f8fafc] p-2.5 text-sm focus:outline-none focus:border-[#38bdf8]"
                        >
                          {sortedRooms.map(r => (
                            <option key={r.id} value={r.id}>
                              Phòng {r.number}
                            </option>
                          ))}
                          <option value="other">Khu vực chung / Khác</option>
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-[#94a3b8] mb-1">Ngày báo cáo</label>
                      <input
                        type="date"
                        value={issueDate}
                        onChange={e => setIssueDate(e.target.value)}
                        className="w-full rounded-lg bg-[#0f172a] border border-white/10 text-[#f8fafc] p-2.5 text-sm focus:outline-none focus:border-[#38bdf8]"
                      />
                    </div>

                    {role === 'landlord' && (
                      <div>
                        <label className="block text-xs font-medium text-[#94a3b8] mb-1">Hạn xử lý</label>
                        <input
                          type="date"
                          value={issueDueDate}
                          onChange={e => setIssueDueDate(e.target.value)}
                          className="w-full rounded-lg bg-[#0f172a] border border-white/10 text-[#f8fafc] p-2.5 text-sm focus:outline-none focus:border-[#38bdf8]"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#94a3b8] mb-1">Thiết bị / Vấn đề</label>
                    <input
                      type="text"
                      value={issueTitle}
                      onChange={e => setIssueTitle(e.target.value)}
                      required
                      placeholder="Ví dụ: Máy lạnh chảy nước, Máy giặt báo lỗi..."
                      className="w-full rounded-lg bg-[#0f172a] border border-white/10 text-[#f8fafc] p-2.5 text-sm focus:outline-none focus:border-[#38bdf8]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#94a3b8] mb-1">Mô tả chi tiết</label>
                    <textarea
                      value={issueDesc}
                      onChange={e => setIssueDesc(e.target.value)}
                      rows={3}
                      placeholder="Mô tả cụ thể tình trạng thiết bị..."
                      className="w-full rounded-lg bg-[#0f172a] border border-white/10 text-[#f8fafc] p-2.5 text-sm focus:outline-none focus:border-[#38bdf8]"
                    />
                  </div>

                  <div className="flex gap-2">
                    <Button type="submit" className="cursor-pointer">
                      {editIssueId ? 'Cập nhật' : 'Gửi yêu cầu'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setShowIssueForm(false);
                        setEditIssueId(null);
                      }}
                      className="cursor-pointer"
                    >
                      Hủy
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {isStaff && (
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'open', label: 'Chưa xử lý' },
                  { id: 'in-progress', label: 'Đang sửa' },
                  { id: 'resolved', label: 'Đã hoàn thành' },
                ] as const
              ).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setIssueFilterStatus(f.id)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                    issueFilterStatus === f.id
                      ? 'bg-[#38bdf8] text-[#0f172a]'
                      : 'bg-[#1e293b] text-[#94a3b8] border border-white/10 hover:text-[#f8fafc]'
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {displayedIssues.length === 0 ? (
            <div className="text-center py-12 bg-[#1e293b]/50 rounded-xl border border-dashed border-white/15">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#64748b] mb-3" />
              <p className="text-[#94a3b8] text-sm font-medium">Không có yêu cầu sự cố nào.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {displayedIssues.map(issue => {
                const roomObj = rooms.find(r => r.id === issue.roomId);
                const roomText = roomObj ? `Phòng ${roomObj.number}` : 'Khu vực chung';
                const statusBadgeClass =
                  issue.status === 'resolved'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                    : issue.status === 'in-progress'
                      ? 'bg-sky-500/10 border-sky-500/25 text-sky-300'
                      : 'bg-amber-500/10 border-amber-500/25 text-amber-300';
                const statusText =
                  issue.status === 'resolved'
                    ? 'Đã xong'
                    : issue.status === 'in-progress'
                      ? 'Đang sửa'
                      : 'Chưa xử lý';

                return (
                  <div
                    key={issue.id}
                    className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-5 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-base text-[#f8fafc]">{issue.title}</span>
                        <span className={cn('px-2 py-0.5 rounded-md border text-xs font-medium', statusBadgeClass)}>
                          {statusText}
                        </span>
                      </div>
                      {issue.description && (
                        <p className="text-sm text-[#94a3b8]">{issue.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748b] tabular-nums">
                        <span className="text-[#cbd5e1] font-medium">{roomText}</span>
                        <span aria-hidden="true">·</span>
                        <span>Ngày báo: {formatDate(issue.createdAt)}</span>
                        {issue.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400">Hạn: {formatDate(issue.dueDate)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isStaff && roomObj && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            openCreateModal(
                              roomObj.id,
                              'other',
                              `${issue.title}${issue.description ? ': ' + issue.description : ''}`
                            )
                          }
                          className="text-xs text-[#38bdf8] border-[#38bdf8]/40 hover:bg-[#38bdf8]/10 cursor-pointer"
                        >
                          Lưu vào lịch sử thiết bị
                        </Button>
                      )}

                      {role === 'technician' && issue.status !== 'resolved' && (
                        <>
                          {issue.status === 'open' && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => updateIssue(issue.id, 'in-progress')}
                              className="text-xs cursor-pointer"
                            >
                              Tiếp nhận
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => updateIssue(issue.id, 'resolved')}
                            className="text-xs cursor-pointer"
                          >
                            Hoàn thành
                          </Button>
                        </>
                      )}

                      {role === 'landlord' && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditIssueId(issue.id);
                              setIssueTitle(issue.title);
                              setIssueDesc(issue.description);
                              setIssueRoomId(issue.roomId);
                              setIssueDate(issue.createdAt || new Date().toISOString().split('T')[0]);
                              setIssueDueDate(issue.dueDate || '');
                              setShowIssueForm(true);
                            }}
                            className="text-xs cursor-pointer"
                          >
                            Sửa
                          </Button>
                          {confirmDeleteIssueId === issue.id ? (
                            <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteIssue(issue.id);
                                  setConfirmDeleteIssueId(null);
                                }}
                                className="text-xs font-semibold text-rose-400 cursor-pointer"
                              >
                                Xác nhận xóa
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteIssueId(null)}
                                className="text-xs text-[#94a3b8] cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              onClick={() => setConfirmDeleteIssueId(issue.id)}
                              className="text-xs cursor-pointer"
                            >
                              Xóa
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: ADD / EDIT MAINTENANCE LOG */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="maintenance-modal-title"
        >
          <div className="bg-[#0f172a] border border-white/15 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#1e293b]/70">
              <div>
                <h2 id="maintenance-modal-title" className="text-lg font-bold text-[#f8fafc]">
                  {editingLogId ? 'Chỉnh sửa lịch sử bảo trì' : 'Ghi nhận lịch sử bảo trì mới'}
                </h2>
                <p className="text-xs text-[#94a3b8] mt-0.5">
                  Lưu trữ vào nhánh thiết bị của từng phòng để tra cứu nhanh
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Đóng"
                className="p-1.5 rounded-lg text-[#94a3b8] hover:text-[#f8fafc] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveLog} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">
                    Phòng <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={formState.roomId}
                    onChange={e => setFormState(prev => ({ ...prev, roomId: e.target.value }))}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                    required
                  >
                    {sortedRooms.map(r => (
                      <option key={r.id} value={r.id}>
                        Phòng {r.number}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">
                    Nhánh thiết bị <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={formState.deviceCategory}
                    onChange={e =>
                      setFormState(prev => ({
                        ...prev,
                        deviceCategory: e.target.value as MaintenanceDeviceCategory,
                      }))
                    }
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                    required
                  >
                    {MAINTENANCE_DEVICES.map(dev => (
                      <option key={dev.id} value={dev.id}>
                        {dev.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">
                    Ngày thực hiện <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="date"
                    value={formState.performedDate}
                    onChange={e => setFormState(prev => ({ ...prev, performedDate: e.target.value }))}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">
                    Loại tác vụ <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={formState.taskType}
                    onChange={e =>
                      setFormState(prev => ({
                        ...prev,
                        taskType: e.target.value as MaintenanceTaskType,
                      }))
                    }
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                    required
                  >
                    {MAINTENANCE_TASK_TYPES.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">
                  Nội dung / Tình trạng & Cách xử lý <span className="text-rose-400">*</span>
                </label>
                <textarea
                  value={formState.description}
                  onChange={e => setFormState(prev => ({ ...prev, description: e.target.value }))}
                  rows={3}
                  required
                  placeholder="Ví dụ: Sửa chữa bị chạm điện ra vỏ máy, kiểm tra dây nối đất và thay tụ lọc nguồn..."
                  className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-3 focus:outline-none focus:border-[#38bdf8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Trạng thái</label>
                  <select
                    value={formState.status}
                    onChange={e =>
                      setFormState(prev => ({
                        ...prev,
                        status: e.target.value as MaintenanceStatus,
                      }))
                    }
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                  >
                    {MAINTENANCE_STATUSES.map(st => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">
                    Người thực hiện / Đơn vị
                  </label>
                  <input
                    type="text"
                    value={formState.technician}
                    onChange={e => setFormState(prev => ({ ...prev, technician: e.target.value }))}
                    placeholder="VD: Anh Tuấn - Điện lạnh"
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                  />
                </div>

                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Chi phí (VNĐ)</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formState.cost}
                    onChange={e => setFormState(prev => ({ ...prev, cost: e.target.value }))}
                    placeholder="VD: 450000"
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsModalOpen(false)}
                  className="cursor-pointer"
                >
                  Hủy
                </Button>
                <Button type="submit" disabled={isSavingLog} className="cursor-pointer">
                  {isSavingLog
                    ? 'Đang lưu...'
                    : editingLogId
                      ? 'Cập nhật lịch sử'
                      : 'Lưu lịch sử bảo trì'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
