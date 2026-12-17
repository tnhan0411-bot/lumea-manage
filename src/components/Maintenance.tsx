import React, { useMemo, useState } from 'react';
import { useAppContext } from '../lib/context';
import {
  Card,
  CardContent,
  Button,
  EditableText,
  InlineDeleteControl,
  BatchActionBar,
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
  MAINTENANCE_STATUSES,
  MAINTENANCE_TASK_TYPES,
  MaintenanceDeviceBranch,
  MaintenanceDeviceCategory,
  MaintenanceLog,
  MaintenanceStatus,
  MaintenanceTaskType,
  getDeviceLabel,
  getMaintenanceStatusLabel,
  getTaskTypeLabel,
  Room,
} from '../lib/utils';

const DEVICE_ICONS: Record<string, React.ComponentType<{ className?: string; size?: number }>> = {
  air_conditioner: AirVent,
  washing_machine: WashingMachine,
  tv: Tv,
  refrigerator: Refrigerator,
  range_hood: Fan,
  electric_stove: Flame,
  microwave: Microwave,
  other: Wrench,
};

const ICON_KEY_OPTIONS: { value: string; label: string }[] = [
  { value: 'other', label: 'Mặc định (Cờ lê)' },
  { value: 'air_conditioner', label: 'Máy lạnh' },
  { value: 'washing_machine', label: 'Máy giặt' },
  { value: 'tv', label: 'Tivi' },
  { value: 'refrigerator', label: 'Tủ lạnh' },
  { value: 'range_hood', label: 'Quạt / Hút mùi' },
  { value: 'electric_stove', label: 'Bếp điện' },
  { value: 'microwave', label: 'Lò vi sóng' },
];

function getDeviceIcon(category: string, branches: MaintenanceDeviceBranch[]) {
  const branch = branches.find(b => b.id === category);
  const key = branch?.iconKey || category;
  return DEVICE_ICONS[key] || Wrench;
}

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

function logMatchesSearch(
  log: MaintenanceLog,
  rawQuery: string,
  branches: MaintenanceDeviceBranch[]
): boolean {
  const q = normalizeVi(rawQuery);
  if (!q) return true;

  const deviceMeta = branches.find(d => d.id === log.deviceCategory);
  const aliasesText = deviceMeta ? deviceMeta.aliases.join(' ') : '';

  const haystack = normalizeVi(
    [
      log.roomNumber,
      `phong ${log.roomNumber}`,
      getDeviceLabel(log.deviceCategory, branches),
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
    addRoom,
    updateRoom,
    deleteRoom,
    maintenanceLogs,
    addMaintenanceLog,
    updateMaintenanceLog,
    deleteMaintenanceLog,
    deleteMaintenanceLogsBatch,
    maintenanceDevices,
    addMaintenanceDevice,
    updateMaintenanceDevice,
    deleteMaintenanceDevice,
    getUiTitle,
    updateUiTitle,
  } = useAppContext();

  const isLandlord = role === 'landlord';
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

  // Room & Device Branch CRUD + Batch Log Deletion state
  const [showAddRoomForm, setShowAddRoomForm] = useState(false);
  const [newRoomNumber, setNewRoomNumber] = useState('');
  const [newRoomPrice, setNewRoomPrice] = useState('5500000');
  const [newRoomStatus, setNewRoomStatus] = useState<'available' | 'occupied'>('available');
  const [roomFormError, setRoomFormError] = useState('');

  const [showAddDeviceForm, setShowAddDeviceForm] = useState(false);
  const [newDeviceLabel, setNewDeviceLabel] = useState('');
  const [newDeviceIconKey, setNewDeviceIconKey] = useState('other');

  const [selectedLogIds, setSelectedLogIds] = useState<string[]>([]);

  const resolveDeviceLabel = (category: string) => getDeviceLabel(category, maintenanceDevices);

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
      if (!logMatchesSearch(log, searchQuery, maintenanceDevices)) return false;
      return true;
    });
  }, [scopedLogs, filterDevice, filterStatus, searchQuery, maintenanceDevices]);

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
      if (!logMatchesSearch(log, roomSearchQuery, maintenanceDevices)) return false;
      return true;
    });
  }, [roomLogs, selectedDevice, roomStatusFilter, roomSearchQuery, maintenanceDevices]);

  // Handlers
  const openRoomDetail = (roomId: string, initialDevice: MaintenanceDeviceCategory | 'all' = 'all') => {
    setSelectedRoomId(roomId);
    setSelectedDevice(initialDevice);
    setRoomSearchQuery('');
    setRoomStatusFilter('all');
    setConfirmDeleteLogId(null);
    setSelectedLogIds([]);
  };

  const handleAddRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = newRoomNumber.trim();
    if (!num) {
      setRoomFormError('Vui lòng nhập số/tên phòng.');
      return;
    }
    if (rooms.some(r => r.number.trim().toLowerCase() === num.toLowerCase())) {
      setRoomFormError(`Phòng ${num} đã tồn tại.`);
      return;
    }
    const newRoom: Room = {
      id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      number: num,
      price: Math.max(0, Number(newRoomPrice) || 0),
      status: newRoomStatus,
      features: [],
      cleaningSchedule: [],
      attachments: [],
    };
    await addRoom(newRoom);
    setNewRoomNumber('');
    setRoomFormError('');
    setShowAddRoomForm(false);
  };

  const handleAddDeviceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newDeviceLabel.trim();
    if (!label) return;
    const newBranch: MaintenanceDeviceBranch = {
      id: `dev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      label,
      aliases: [label],
      iconKey: newDeviceIconKey,
      isDefault: false,
    };
    await addMaintenanceDevice(newBranch);
    setNewDeviceLabel('');
    setNewDeviceIconKey('other');
    setShowAddDeviceForm(false);
    setSelectedDevice(newBranch.id);
    setSelectedLogIds([]);
  };

  const openCreateModal = (
    presetRoomId?: string,
    presetDevice?: MaintenanceDeviceCategory,
    presetDescription?: string
  ) => {
    const defaultRoomId = presetRoomId || selectedRoom?.id || sortedRooms[0]?.id || '';
    const defaultDevice: MaintenanceDeviceCategory =
      presetDevice ||
      (selectedDevice !== 'all' ? selectedDevice : maintenanceDevices[0]?.id || 'air_conditioner');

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
                    setSelectedLogIds([]);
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
                    <span className="text-[#38bdf8] font-medium">{resolveDeviceLabel(selectedDevice)}</span>
                  </>
                )}
              </>
            ) : (
              <span>Vận hành tòa nhà · Lịch sử thiết bị</span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-[#f8fafc] tracking-tight flex items-center gap-2">
            {activeTab === 'devices' && selectedRoom ? (
              <span className="inline-flex items-center gap-1.5 flex-wrap">
                <span>Bảo trì Phòng</span>
                <EditableText
                  value={selectedRoom.number}
                  onSave={val => updateRoom(selectedRoom.id, { number: val })}
                  canEdit={isLandlord}
                  editTooltip="Đổi số/tên phòng"
                />
              </span>
            ) : (
              <EditableText
                value={getUiTitle('maintenance.title', 'Quản lý Bảo trì Thiết bị')}
                onSave={val => updateUiTitle('maintenance.title', val)}
                canEdit={isLandlord}
                editTooltip="Đổi tiêu đề trang Bảo trì"
              />
            )}
          </h1>
          <div className="text-sm text-[#94a3b8]">
            {activeTab === 'devices' && selectedRoom ? (
              <span>
                Theo dõi chi tiết {maintenanceDevices.length} nhánh thiết bị và toàn bộ lịch sử sửa chữa, bảo dưỡng theo thời gian.
              </span>
            ) : (
              <EditableText
                value={getUiTitle(
                  'maintenance.subtitle',
                  'Tra cứu nhanh lịch sử bảo trì theo từng phòng, phân nhánh nhóm thiết bị và ghi nhận xử lý sự cố.'
                )}
                onSave={val => updateUiTitle('maintenance.subtitle', val)}
                canEdit={isLandlord}
                editTooltip="Chỉnh sửa mô tả"
              />
            )}
          </div>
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

          {activeTab === 'devices' && isLandlord && (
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
                  ? `Thêm ${resolveDeviceLabel(selectedDevice)}`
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
                      <option value="all">Tất cả {maintenanceDevices.length} thiết bị</option>
                      {maintenanceDevices.map(dev => (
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
                  {maintenanceDevices.map(dev => {
                    const Icon = getDeviceIcon(dev.id, maintenanceDevices);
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
                        const DevIcon = getDeviceIcon(log.deviceCategory, maintenanceDevices);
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
                                  {resolveDeviceLabel(log.deviceCategory)} - Phòng {log.roomNumber}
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
                                  Mở P.{matchedRoom.number} → {resolveDeviceLabel(log.deviceCategory)}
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
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-[#f8fafc] flex items-center gap-1.5">
                      <EditableText
                        value={getUiTitle('maintenance.roomsTitle', 'Danh sách phòng')}
                        onSave={val => updateUiTitle('maintenance.roomsTitle', val)}
                        canEdit={isLandlord}
                        editTooltip="Đổi tiêu đề danh sách phòng"
                      />
                      <span className="text-[#94a3b8] font-normal tabular-nums">({filteredRooms.length})</span>
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-[#94a3b8] hidden sm:inline">
                      Chọn một phòng để xem {maintenanceDevices.length} nhánh thiết bị và lịch sử bảo trì
                    </span>
                    {isLandlord && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setShowAddRoomForm(v => !v);
                          setRoomFormError('');
                        }}
                        className="gap-1.5 text-xs text-[#38bdf8] border-[#38bdf8]/40 hover:bg-[#38bdf8]/10 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus size={14} />
                        {showAddRoomForm ? 'Đóng' : 'Thêm phòng mới'}
                      </Button>
                    )}
                  </div>
                </div>

                {showAddRoomForm && isLandlord && (
                  <form
                    onSubmit={handleAddRoomSubmit}
                    className="bg-[#1e293b]/90 border border-[#38bdf8]/30 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#f8fafc]">Thêm phòng mới vào hệ thống</h3>
                      <button
                        type="button"
                        onClick={() => setShowAddRoomForm(false)}
                        className="text-xs text-[#94a3b8] hover:text-[#f8fafc] cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                    {roomFormError && (
                      <p className="text-xs text-rose-400">{roomFormError}</p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                      <div>
                        <label className="block text-xs text-[#94a3b8] mb-1">Số / Tên phòng *</label>
                        <input
                          type="text"
                          required
                          value={newRoomNumber}
                          onChange={e => setNewRoomNumber(e.target.value)}
                          placeholder="VD: 501"
                          className="w-full rounded-lg bg-[#0f172a] border border-white/15 px-3 py-2 text-sm text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#94a3b8] mb-1">Giá thuê mặc định (VNĐ)</label>
                        <input
                          type="number"
                          min="0"
                          step="100000"
                          value={newRoomPrice}
                          onChange={e => setNewRoomPrice(e.target.value)}
                          className="w-full rounded-lg bg-[#0f172a] border border-white/15 px-3 py-2 text-sm text-[#f8fafc] focus:outline-none focus:border-[#38bdf8] tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#94a3b8] mb-1">Trạng thái</label>
                        <select
                          value={newRoomStatus}
                          onChange={e => setNewRoomStatus(e.target.value as 'available' | 'occupied')}
                          className="w-full rounded-lg bg-[#0f172a] border border-white/15 px-3 py-2 text-sm text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                        >
                          <option value="available">Phòng trống</option>
                          <option value="occupied">Đang có khách</option>
                        </select>
                      </div>
                      <Button type="submit" size="sm" className="w-full cursor-pointer whitespace-nowrap">
                        Lưu phòng mới
                      </Button>
                    </div>
                  </form>
                )}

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
                      const devicesWithLogs = maintenanceDevices.map(dev => ({
                        ...dev,
                        count: logsForRoom.filter(l => l.deviceCategory === dev.id).length,
                      })).filter(d => d.count > 0);
                      const roomCost = logsForRoom.reduce((sum, l) => sum + (Number(l.cost) || 0), 0);

                      return (
                        <div
                          key={room.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => openRoomDetail(room.id, 'all')}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openRoomDetail(room.id, 'all');
                            }
                          }}
                          className="text-left group bg-[#1e293b]/80 hover:bg-[#1e293b] border border-white/10 hover:border-[#38bdf8]/50 rounded-xl p-5 transition-all flex flex-col justify-between gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] cursor-pointer"
                        >
                          <div className="space-y-3 w-full">
                            {/* Card Header */}
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-lg font-bold text-[#f8fafc] group-hover:text-[#38bdf8] transition-colors inline-flex items-center gap-1">
                                    <span>Phòng</span>
                                    <EditableText
                                      value={room.number}
                                      onSave={val => updateRoom(room.id, { number: val })}
                                      canEdit={isLandlord}
                                      editTooltip="Đổi tên/số phòng"
                                    />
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
                              <div className="flex items-center gap-1 shrink-0">
                                {isLandlord && (
                                  <InlineDeleteControl
                                    onConfirm={() => deleteRoom(room.id)}
                                    title={`Xóa phòng ${room.number}`}
                                    size="xs"
                                  />
                                )}
                                <ChevronRight
                                  size={18}
                                  className="text-[#64748b] group-hover:text-[#38bdf8] group-hover:translate-x-0.5 transition-all shrink-0"
                                />
                              </div>
                            </div>

                            {/* Unboxed Metadata Line */}
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8] tabular-nums">
                              <span className={logsForRoom.length > 0 ? 'text-[#f8fafc] font-medium' : ''}>
                                {logsForRoom.length} lượt bảo trì
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{devicesWithLogs.length}/{maintenanceDevices.length} thiết bị có lịch sử</span>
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
                                      Gần nhất: {resolveDeviceLabel(latestLog.deviceCategory)}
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
                                  Chưa có lịch sử bảo trì nào. Bấm để xem {maintenanceDevices.length} nhánh thiết bị.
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
                              <span>{maintenanceDevices.length} nhánh thiết bị sẵn sàng theo dõi</span>
                            )}
                          </div>
                        </div>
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
                {/* LEFT COLUMN: DEVICE BRANCHES */}
                <div className="lg:col-span-4 bg-[#1e293b]/80 border border-white/10 rounded-xl overflow-hidden">
                  <div className="px-4 py-3.5 border-b border-white/10 bg-[#0f172a]/50 flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#f8fafc] flex items-center gap-1.5 min-w-0">
                      <EditableText
                        value={getUiTitle('maintenance.branchesTitle', 'Nhánh thiết bị')}
                        onSave={val => updateUiTitle('maintenance.branchesTitle', val)}
                        canEdit={isLandlord}
                        editTooltip="Đổi tiêu đề nhánh thiết bị"
                      />
                      <span className="text-[#94a3b8] font-normal shrink-0">· P.{selectedRoom.number}</span>
                    </h2>
                    <span className="text-xs text-[#94a3b8] tabular-nums shrink-0">{roomLogs.length} bản ghi</span>
                  </div>

                  <div className="p-2 space-y-1">
                    {/* All Devices Node */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDevice('all');
                        setSelectedLogIds([]);
                      }}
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

                    {/* Device Branches (8 defaults + custom branches) */}
                    {maintenanceDevices.map((device, index) => {
                      const Icon = getDeviceIcon(device.id, maintenanceDevices);
                      const devLogs = roomLogs.filter(l => l.deviceCategory === device.id);
                      const latest = devLogs[0] || null;
                      const needsAttention = devLogs.some(
                        l => l.status === 'monitoring' || l.status === 'recheck_needed'
                      );
                      const isActive = selectedDevice === device.id;

                      return (
                        <div
                          key={device.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setSelectedDevice(device.id);
                            setSelectedLogIds([]);
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedDevice(device.id);
                              setSelectedLogIds([]);
                            }
                          }}
                          className={cn(
                            'w-full text-left px-3 py-2.5 rounded-lg border transition-colors flex items-start justify-between gap-2 cursor-pointer group/branch',
                            isActive
                              ? 'bg-[#38bdf8]/15 border-[#38bdf8]/40 text-[#f8fafc]'
                              : 'bg-transparent border-transparent text-[#cbd5e1] hover:bg-white/5'
                          )}
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <Icon
                              size={16}
                              className={cn(
                                'mt-0.5 shrink-0',
                                isActive ? 'text-[#38bdf8]' : devLogs.length > 0 ? 'text-[#cbd5e1]' : 'text-[#64748b]'
                              )}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs text-[#64748b] tabular-nums shrink-0">{index + 1}.</span>
                                <EditableText
                                  value={device.label}
                                  onSave={label =>
                                    updateMaintenanceDevice(device.id, {
                                      label,
                                      aliases: Array.from(new Set([...(device.aliases || []), label])),
                                    })
                                  }
                                  canEdit={isLandlord}
                                  editTooltip="Đổi tên nhánh thiết bị"
                                  className="text-sm font-medium"
                                />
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

                          <div className="flex items-center gap-1 shrink-0">
                            {isLandlord && maintenanceDevices.length > 1 && (
                              <div className="opacity-70 sm:opacity-0 sm:group-hover/branch:opacity-100 transition-opacity">
                                <InlineDeleteControl
                                  onConfirm={async () => {
                                    await deleteMaintenanceDevice(device.id);
                                    if (selectedDevice === device.id) setSelectedDevice('all');
                                  }}
                                  title={`Xóa nhánh ${device.label}`}
                                  size="xs"
                                />
                              </div>
                            )}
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
                          </div>
                        </div>
                      );
                    })}

                    {/* Add New Device Branch */}
                    {isLandlord && (
                      <div className="pt-2 mt-2 border-t border-white/10">
                        {showAddDeviceForm ? (
                          <form onSubmit={handleAddDeviceSubmit} className="p-2.5 rounded-lg bg-[#0f172a]/80 border border-[#38bdf8]/30 space-y-2">
                            <input
                              type="text"
                              required
                              value={newDeviceLabel}
                              onChange={e => setNewDeviceLabel(e.target.value)}
                              placeholder="Tên nhánh thiết bị mới..."
                              className="w-full px-2.5 py-1.5 rounded bg-[#1e293b] border border-white/15 text-xs text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                            />
                            <select
                              value={newDeviceIconKey}
                              onChange={e => setNewDeviceIconKey(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded bg-[#1e293b] border border-white/15 text-xs text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                            >
                              {ICON_KEY_OPTIONS.map(opt => (
                                <option key={opt.value} value={opt.value}>
                                  Biểu tượng: {opt.label}
                                </option>
                              ))}
                            </select>
                            <div className="flex items-center gap-2">
                              <Button type="submit" size="sm" className="flex-1 text-xs py-1.5 cursor-pointer">
                                Lưu nhánh
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setShowAddDeviceForm(false)}
                                className="text-xs py-1.5 cursor-pointer"
                              >
                                Hủy
                              </Button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowAddDeviceForm(true)}
                            className="w-full px-3 py-2 rounded-lg border border-dashed border-white/15 hover:border-[#38bdf8]/50 text-xs font-medium text-[#38bdf8] hover:bg-[#38bdf8]/5 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Plus size={14} />
                            Thêm nhánh thiết bị
                          </button>
                        )}
                      </div>
                    )}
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
                            React.createElement(getDeviceIcon(selectedDevice, maintenanceDevices), { size: 20 })
                          )}
                        </div>
                        <div>
                          <h2 className="text-lg font-bold text-[#f8fafc]">
                            {selectedDevice === 'all'
                              ? `Tất cả thiết bị — Phòng ${selectedRoom.number}`
                              : `${resolveDeviceLabel(selectedDevice)} — Phòng ${selectedRoom.number}`}
                          </h2>
                          <p className="text-xs text-[#94a3b8] mt-0.5">
                            {branchLogs.length > 0 && selectedDevice !== 'all'
                              ? `${resolveDeviceLabel(selectedDevice)} - Phòng ${selectedRoom.number}: Đã từng ${getTaskTypeLabel(branchLogs[0].taskType).toLowerCase()} vào ngày ${formatDate(branchLogs[0].performedDate)}.`
                              : `Hiển thị ${branchLogs.length} bản ghi lịch sử, sắp xếp mới nhất lên trước.`}
                          </p>
                        </div>
                      </div>

                      {isLandlord && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            openCreateModal(
                              selectedRoom.id,
                              selectedDevice !== 'all'
                                ? selectedDevice
                                : maintenanceDevices[0]?.id || 'air_conditioner'
                            )
                          }
                          className="gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Plus size={15} />
                          {selectedDevice === 'all'
                            ? `Thêm bảo trì P.${selectedRoom.number}`
                            : `Thêm lịch sử ${resolveDeviceLabel(selectedDevice)}`}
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

                  {/* Multi-Select Batch Action Bar */}
                  {isLandlord && (
                    <BatchActionBar
                      selectedCount={selectedLogIds.length}
                      totalCount={branchLogs.length}
                      onSelectAll={() => setSelectedLogIds(branchLogs.map(l => l.id))}
                      onClearSelection={() => setSelectedLogIds([])}
                      onDeleteSelected={async () => {
                        await deleteMaintenanceLogsBatch(selectedLogIds);
                        setSelectedLogIds([]);
                      }}
                      itemLabel="lịch sử bảo trì"
                    />
                  )}

                  {/* Chronological History List */}
                  {branchLogs.length === 0 ? (
                    <div className="bg-[#1e293b]/60 border border-dashed border-white/15 rounded-xl p-10 text-center space-y-3">
                      <CheckCircle2 className="mx-auto h-10 w-10 text-[#64748b]" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#f8fafc]">
                          Chưa có lịch sử bảo trì cho{' '}
                          {selectedDevice === 'all'
                            ? `Phòng ${selectedRoom.number}`
                            : `${resolveDeviceLabel(selectedDevice)} tại Phòng ${selectedRoom.number}`}
                        </p>
                        <p className="text-xs text-[#94a3b8]">
                          Mọi lần vệ sinh, sửa chữa sự cố hoặc thay linh kiện sẽ được lưu lại tại đây để tiện tra cứu.
                        </p>
                      </div>
                      {isLandlord && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            openCreateModal(
                              selectedRoom.id,
                              selectedDevice !== 'all'
                                ? selectedDevice
                                : maintenanceDevices[0]?.id || 'air_conditioner'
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
                        const DevIcon = getDeviceIcon(log.deviceCategory, maintenanceDevices);
                        const statusInfo = STATUS_STYLES[log.status];
                        const StatusIcon = statusInfo.Icon;
                        const isConfirmingDelete = confirmDeleteLogId === log.id;
                        const isChecked = selectedLogIds.includes(log.id);

                        return (
                          <div
                            key={log.id}
                            className={cn(
                              'bg-[#1e293b]/80 border rounded-xl p-5 space-y-3.5 transition-colors',
                              isChecked ? 'border-[#38bdf8]/60 bg-[#38bdf8]/5' : 'border-white/10 hover:border-white/20'
                            )}
                          >
                            {/* Top Row: Checkbox + Device + Room + Task Type + Date + Status */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-white/5 pb-3">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                {isLandlord && (
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() =>
                                      setSelectedLogIds(prev =>
                                        prev.includes(log.id)
                                          ? prev.filter(id => id !== log.id)
                                          : [...prev, log.id]
                                      )
                                    }
                                    aria-label={`Chọn bản ghi ${resolveDeviceLabel(log.deviceCategory)}`}
                                    className="w-4 h-4 rounded border-white/20 bg-[#0f172a] text-[#38bdf8] focus:ring-[#38bdf8] cursor-pointer shrink-0"
                                  />
                                )}
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#f8fafc] text-sm">
                                  <DevIcon size={15} className="text-[#38bdf8]" />
                                  {resolveDeviceLabel(log.deviceCategory)}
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

                              {isLandlord && (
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
              <h2 className="text-lg font-bold text-[#f8fafc]">
                <EditableText
                  value={getUiTitle('maintenance.issuesTitle', 'Yêu cầu & Lệnh sửa chữa sự cố')}
                  onSave={val => updateUiTitle('maintenance.issuesTitle', val)}
                  canEdit={isLandlord}
                  editTooltip="Đổi tiêu đề mục sự cố"
                />
              </h2>
              <p className="text-xs text-[#94a3b8]">
                Tiếp nhận báo hỏng từ khách thuê hoặc tạo lệnh giao việc sửa chữa nhanh
              </p>
            </div>
            {role !== 'technician' && (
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
            )}
          </div>

          {showIssueForm && role !== 'technician' && (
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
                      {isLandlord && roomObj && (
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
                    {maintenanceDevices.map(dev => (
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
