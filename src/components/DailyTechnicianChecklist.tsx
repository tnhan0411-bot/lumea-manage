import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  RotateCcw,
  Plus,
  Pencil,
  AlertTriangle,
  MessageSquarePlus,
  Home,
  X,
  CalendarClock,
  Sparkles,
  Utensils,
  Moon,
  Repeat,
  ClipboardPlus,
  CalendarDays,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Copy,
  CalendarPlus,
  Building2,
} from 'lucide-react';
import { useAppContext } from '../lib/context';
import { Button, EditableText, InlineDeleteControl, BatchActionBar } from './ui';
import {
  cn,
  DAILY_CHECKLIST_GROUPS,
  DailyChecklistGroupId,
  DailyChecklistItem,
  DailyChecklistRecurrence,
  formatDate,
  formatCompletionDateTime,
  Room,
  RoomCleaningStepDef,
  RoomCleaningTaskCheck,
  ROOM_CLEANING_STEPS,
  countRoomCleaningStepsDone,
  isRoomCleaningStepDone,
  toLocalIsoDate,
  getMondayOfWeek,
  shiftWeek,
  formatWeekRangeVi,
  getWeekDates,
} from '../lib/utils';

type StatusFilter = 'all' | 'pending' | 'completed';

const COMMON_AREAS = [
  'Sảnh tầng 1',
  'Hành lang các tầng',
  'Khu bếp chung',
  'Sân nhà',
  'Thang máy',
  'Sân thượng',
];

function getPeriodicStatusText(item: DailyChecklistItem, activeDate: string): string {
  const cycleDays = item.recurrence === 'weekly' ? 7 : 14;
  const cycleLabel = item.recurrence === 'weekly' ? 'Hằng tuần' : '2 tuần/lần';
  if (!item.lastCompletedDate) {
    return `${cycleLabel} · Chưa có lịch sử gần đây`;
  }
  const activeMs = new Date(`${activeDate}T00:00:00`).getTime();
  const lastMs = new Date(`${item.lastCompletedDate}T00:00:00`).getTime();
  const diffDays = Math.floor((activeMs - lastMs) / (1000 * 60 * 60 * 24));
  const remaining = cycleDays - diffDays;
  if (remaining > 0) {
    return `${cycleLabel} · Xong ${formatDate(item.lastCompletedDate)} (còn ${remaining} ngày đến kỳ)`;
  }
  return `${cycleLabel} · Đã đến hạn (lần cuối ${formatDate(item.lastCompletedDate)})`;
}

function getGroupIcon(groupId: DailyChecklistGroupId) {
  switch (groupId) {
    case 'cleaning_devices':
      return Sparkles;
    case 'kitchen_check':
      return Utensils;
    case 'daily_evening':
      return Moon;
    case 'periodic':
      return Repeat;
    case 'extra_today':
      return ClipboardPlus;
  }
}

export function DailyTechnicianChecklist() {
  const {
    role,
    rooms,
    cleaningSchedules,
    dailyChecklist,
    addRoom,
    updateRoom,
    deleteRoom,
    getWeekChecklistSnapshot,
    createOrCopyWeekSchedule,
    toggleDailyChecklistItem,
    updateDailyChecklistItem,
    addDailyChecklistItem,
    deleteDailyChecklistItem,
    deleteDailyChecklistItemsBatch,
    updateDailyChecklistMeta,
    addRoomCleaningStep,
    updateRoomCleaningStep,
    deleteRoomCleaningStep,
    toggleRoomCleaningStep,
    completeAllRoomCleaningSteps,
    updateRoomCleaningNote,
    toggleExtraCleaningRoom,
    resetDailyChecklist,
  } = useAppContext();

  // Strict 2-level permission separation:
  // - Manager ('landlord') has full CRUD, schedule copy/create, room/step editing, and delete.
  // - Technician ('technician') can ONLY view current week, filter rooms, tick completion, and add fault/notes.
  const canTick = role === 'technician' || role === 'landlord';
  const canManage = role === 'landlord';

  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const currentWeekStart = useMemo(() => getMondayOfWeek(), []);
  const todayDayOfWeek = useMemo(() => new Date().getDay(), []);

  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(currentWeekStart);
  const effectiveWeekStart = canManage ? selectedWeekStart : currentWeekStart;

  const weekDates = useMemo(() => getWeekDates(effectiveWeekStart), [effectiveWeekStart]);
  const isCurrentWeek = effectiveWeekStart === currentWeekStart;

  const [selectedWeekday, setSelectedWeekday] = useState<number>(todayDayOfWeek);
  const [selectedRoomFilter, setSelectedRoomFilter] = useState<'all' | 'common' | string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [showAddRoomPicker, setShowAddRoomPicker] = useState(false);
  const [isWeekBusy, setIsWeekBusy] = useState(false);
  const [confirmWeekOverwrite, setConfirmWeekOverwrite] = useState<'copy_previous' | 'fresh_template' | null>(null);

  // Room CRUD & Room Step customization (Manager only)
  const [showNewRoomForm, setShowNewRoomForm] = useState(false);
  const [newRoomNumber, setNewRoomNumber] = useState('');
  const [newRoomPrice, setNewRoomPrice] = useState('5000000');
  const [newRoomAddToday, setNewRoomAddToday] = useState(true);
  const [newRoomError, setNewRoomError] = useState<string | null>(null);

  const [showStepConfig, setShowStepConfig] = useState(false);
  const [newStepLabel, setNewStepLabel] = useState('');
  const [newStepCategory, setNewStepCategory] = useState<'cleaning' | 'kitchen'>('cleaning');

  // Batch selection for checklist items (Manager only)
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());

  // Unified Add / Edit Task Form (Manager only)
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingExtraId, setEditingExtraId] = useState<string | null>(null);
  const [extraGroupId, setExtraGroupId] = useState<Exclude<DailyChecklistGroupId, 'cleaning_devices' | 'kitchen_check'>>('extra_today');
  const [extraRecurrence, setExtraRecurrence] = useState<DailyChecklistRecurrence>('once');
  const [extraTitle, setExtraTitle] = useState('');
  const [extraRoomId, setExtraRoomId] = useState<string>('common');
  const [extraArea, setExtraArea] = useState('');
  const [extraTimeHint, setExtraTimeHint] = useState('');
  const [extraNote, setExtraNote] = useState('');
  const [extraFormError, setExtraFormError] = useState<string | null>(null);

  // Inline Note / Fault editor
  const [noteEditorItemId, setNoteEditorItemId] = useState<string | null>(null);
  const [tempNote, setTempNote] = useState('');
  const [tempHasIssue, setTempHasIssue] = useState(false);

  // Room Note / Issue editor
  const [roomNoteId, setRoomNoteId] = useState<string | null>(null);
  const [tempRoomNote, setTempRoomNote] = useState('');
  const [tempRoomHasIssue, setTempRoomHasIssue] = useState(false);

  // Reset confirmation modal (Manager only)
  const [showResetModal, setShowResetModal] = useState(false);
  const [clearCompletedExtraOnReset, setClearCompletedExtraOnReset] = useState(true);
  const [clearAllExtraOnReset, setClearAllExtraOnReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3200);
  };

  const activeRoomSteps: RoomCleaningStepDef[] = useMemo(() => {
    return dailyChecklist?.roomSteps && dailyChecklist.roomSteps.length > 0
      ? dailyChecklist.roomSteps
      : ROOM_CLEANING_STEPS;
  }, [dailyChecklist?.roomSteps]);

  const weekSnapshot = useMemo(
    () => getWeekChecklistSnapshot(effectiveWeekStart),
    [getWeekChecklistSnapshot, effectiveWeekStart, dailyChecklist]
  );

  const sortedRooms = useMemo(() => {
    return [...rooms].sort((a, b) => a.number.localeCompare(b.number, 'vi', { numeric: true }));
  }, [rooms]);

  const selectedRoomObj = useMemo(() => {
    if (selectedRoomFilter === 'all' || selectedRoomFilter === 'common') return null;
    return rooms.find(r => r.id === selectedRoomFilter) || null;
  }, [rooms, selectedRoomFilter]);

  const weekItems = weekSnapshot?.items || [];
  const roomCleaningChecks = weekSnapshot?.roomCleaningChecks || {};
  const extraCleaningRoomIds = weekSnapshot?.extraCleaningRoomIds || [];

  // Map a weekday number (0=Sun..6=Sat) to its Gregorian ISO date within effectiveWeekStart
  const selectedWeekdayDateIso = useMemo(() => {
    const match = weekDates.find(wd => (wd.dayIndex === 6 ? 0 : wd.dayIndex + 1) === selectedWeekday);
    return match?.isoDate || todayIso;
  }, [weekDates, selectedWeekday, todayIso]);

  // Compute rooms scheduled for a given weekday in the selected week
  const getScheduledRoomsForDay = useMemo(() => {
    return (dayOfWeek: number, dayIso: string, includeWeekExtras: boolean) => {
      const map = new Map<
        string,
        { room: Room; time: string; source: 'weekly' | 'override' | 'extra' }
      >();

      sortedRooms.forEach(room => {
        if (room.recurringCleaning?.daysOfWeek?.includes(dayOfWeek)) {
          map.set(room.id, {
            room,
            time: room.recurringCleaning.time || '09:00',
            source: 'weekly',
          });
        }
      });

      cleaningSchedules.forEach(cs => {
        if (cs.status !== 'completed' && cs.scheduledDate === dayIso) {
          const room = rooms.find(r => r.id === cs.roomId);
          if (room && !map.has(room.id)) {
            map.set(room.id, {
              room,
              time: cs.scheduledTime || '09:00',
              source: 'override',
            });
          }
        }
      });

      if (includeWeekExtras) {
        extraCleaningRoomIds.forEach(rId => {
          const room = rooms.find(r => r.id === rId);
          if (room && !map.has(room.id)) {
            map.set(room.id, {
              room,
              time: 'Phát sinh',
              source: 'extra',
            });
          }
        });
      }

      return Array.from(map.values()).sort((a, b) => {
        const tCmp = a.time.localeCompare(b.time);
        if (tCmp !== 0) return tCmp;
        return a.room.number.localeCompare(b.room.number, 'vi', { numeric: true });
      });
    };
  }, [sortedRooms, cleaningSchedules, rooms, extraCleaningRoomIds]);

  const activeDayScheduledRooms = useMemo(
    () => getScheduledRoomsForDay(selectedWeekday, selectedWeekdayDateIso, true),
    [getScheduledRoomsForDay, selectedWeekday, selectedWeekdayDateIso]
  );

  // Room-scoped + general items
  const generalItems = useMemo(() => {
    return weekItems.filter(
      i => i.groupId !== 'cleaning_devices' && i.groupId !== 'kitchen_check'
    );
  }, [weekItems]);

  const matchesRoomFilter = (item: DailyChecklistItem): boolean => {
    if (selectedRoomFilter === 'all') return true;
    if (selectedRoomFilter === 'common') {
      return !item.roomId || item.roomId === 'common';
    }
    if (item.roomId === selectedRoomFilter) return true;
    if (selectedRoomObj && item.roomOrArea) {
      return item.roomOrArea.toLowerCase().includes(selectedRoomObj.number.toLowerCase());
    }
    return false;
  };

  const filteredGeneralItems = useMemo(
    () => generalItems.filter(matchesRoomFilter),
    [generalItems, selectedRoomFilter, selectedRoomObj]
  );

  // Rooms displayed in Section 1 taking into account selectedRoomFilter & statusFilter
  const displayedRoomsForDay = useMemo(() => {
    if (selectedRoomFilter === 'common') return [];
    let list = activeDayScheduledRooms;
    if (selectedRoomObj) {
      const existsInDay = list.some(item => item.room.id === selectedRoomObj.id);
      if (existsInDay) {
        list = list.filter(item => item.room.id === selectedRoomObj.id);
      } else {
        list = [
          {
            room: selectedRoomObj,
            time: selectedRoomObj.recurringCleaning?.time || 'Theo dõi riêng',
            source: 'extra',
          },
        ];
      }
    }
    return list.filter(({ room }) => {
      const totalSteps = activeRoomSteps.length;
      const allDone =
        totalSteps > 0 && countRoomCleaningStepsDone(roomCleaningChecks[room.id], activeRoomSteps) === totalSteps;
      if (statusFilter === 'pending') return !allDone;
      if (statusFilter === 'completed') return allDone;
      return true;
    });
  }, [
    selectedRoomFilter,
    selectedRoomObj,
    activeDayScheduledRooms,
    activeRoomSteps,
    roomCleaningChecks,
    statusFilter,
  ]);

  // Overall stats for the active week + selected day + room filter
  const stats = useMemo(() => {
    let roomStepsTotal = 0;
    let roomStepsDone = 0;
    let roomsCompletedCount = 0;
    let roomIssueCount = 0;

    const statRooms =
      selectedRoomFilter === 'common'
        ? []
        : selectedRoomObj
        ? [{ room: selectedRoomObj }]
        : activeDayScheduledRooms;

    statRooms.forEach(({ room }) => {
      const check = roomCleaningChecks[room.id];
      roomStepsTotal += activeRoomSteps.length;
      const doneForRoom = countRoomCleaningStepsDone(check, activeRoomSteps);
      roomStepsDone += doneForRoom;
      if (activeRoomSteps.length > 0 && doneForRoom === activeRoomSteps.length) roomsCompletedCount += 1;
      if (check?.hasIssue) roomIssueCount += 1;
    });

    const generalTotal = filteredGeneralItems.length;
    const generalDone = filteredGeneralItems.filter(i => i.isCompleted).length;

    const total = roomStepsTotal + generalTotal;
    const completed = roomStepsDone + generalDone;
    const pending = Math.max(0, total - completed);
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    const issueCount = filteredGeneralItems.filter(i => i.hasIssue).length + roomIssueCount;
    const extraCount = filteredGeneralItems.filter(i => i.groupId === 'extra_today').length;

    return {
      total,
      completed,
      pending,
      percent,
      issueCount,
      extraCount,
      roomsTotal: statRooms.length,
      roomsCompletedCount,
      roomStepsDone,
      roomStepsTotal,
    };
  }, [
    selectedRoomFilter,
    selectedRoomObj,
    activeDayScheduledRooms,
    roomCleaningChecks,
    filteredGeneralItems,
    activeRoomSteps,
  ]);

  const currentHour = new Date().getHours();

  const getGroupDisplay = (groupId: Exclude<DailyChecklistGroupId, 'cleaning_devices' | 'kitchen_check'>) => {
    const def = DAILY_CHECKLIST_GROUPS.find(g => g.id === groupId);
    const custom = dailyChecklist?.groupMeta?.[groupId];
    return {
      title: custom?.title || def?.title || groupId,
      subtitle: custom?.subtitle || def?.subtitle || '',
    };
  };

  const handleRunWeekScheduleAction = async (mode: 'copy_previous' | 'fresh_template') => {
    setIsWeekBusy(true);
    try {
      await createOrCopyWeekSchedule(effectiveWeekStart, { mode });
      setConfirmWeekOverwrite(null);
      showFeedback(
        mode === 'copy_previous'
          ? `Đã sao chép lịch từ tuần trước sang tuần ${formatWeekRangeVi(effectiveWeekStart)}.`
          : `Đã tạo lịch mới cho tuần ${formatWeekRangeVi(effectiveWeekStart)}.`
      );
    } finally {
      setIsWeekBusy(false);
    }
  };

  const openAddTaskForm = (
    targetGroupId: Exclude<DailyChecklistGroupId, 'cleaning_devices' | 'kitchen_check'> = 'extra_today'
  ) => {
    if (!canManage) return;
    setEditingExtraId(null);
    setExtraGroupId(targetGroupId);
    setExtraRecurrence(
      targetGroupId === 'daily_evening'
        ? 'daily'
        : targetGroupId === 'periodic'
        ? 'weekly'
        : 'once'
    );
    setExtraTitle('');
    if (selectedRoomObj) {
      setExtraRoomId(selectedRoomObj.id);
      setExtraArea(`Phòng ${selectedRoomObj.number}`);
    } else {
      setExtraRoomId('common');
      setExtraArea('');
    }
    setExtraTimeHint('');
    setExtraNote('');
    setExtraFormError(null);
    setShowAddForm(true);
  };

  const openEditTaskForm = (item: DailyChecklistItem) => {
    if (!canManage) return;
    setEditingExtraId(item.id);
    const gId =
      item.groupId === 'daily_evening' || item.groupId === 'periodic' || item.groupId === 'extra_today'
        ? item.groupId
        : 'extra_today';
    setExtraGroupId(gId);
    setExtraRecurrence(item.recurrence || 'once');
    setExtraTitle(item.title);
    setExtraRoomId(item.roomId || 'common');
    setExtraArea(item.roomOrArea || '');
    setExtraTimeHint(item.timeHint || '');
    setExtraNote(item.note || '');
    setExtraFormError(null);
    setShowAddForm(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    const cleanTitle = extraTitle.trim();
    if (!cleanTitle) {
      setExtraFormError('Vui lòng nhập tên công việc.');
      return;
    }

    const pickedRoom = extraRoomId !== 'common' ? rooms.find(r => r.id === extraRoomId) : null;
    const resolvedArea =
      extraArea.trim() || (pickedRoom ? `Phòng ${pickedRoom.number}` : 'Khu vực chung');

    if (editingExtraId) {
      await updateDailyChecklistItem(
        editingExtraId,
        {
          groupId: extraGroupId,
          recurrence: extraRecurrence,
          title: cleanTitle,
          roomId: extraRoomId === 'common' ? 'common' : extraRoomId,
          roomOrArea: resolvedArea,
          timeHint: extraTimeHint.trim() || undefined,
          note: extraNote.trim() || undefined,
        },
        effectiveWeekStart
      );
      showFeedback('Đã cập nhật công việc.');
    } else {
      await addDailyChecklistItem(
        {
          id: `dc-${extraGroupId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          groupId: extraGroupId,
          title: cleanTitle,
          recurrence: extraRecurrence,
          roomId: extraRoomId === 'common' ? 'common' : extraRoomId,
          roomOrArea: resolvedArea,
          timeHint: extraTimeHint.trim() || undefined,
          note: extraNote.trim() || undefined,
          isCompleted: false,
          createdAt: new Date().toISOString(),
        },
        effectiveWeekStart
      );
      showFeedback('Đã thêm công việc mới vào lịch tuần.');
    }
    setShowAddForm(false);
    setEditingExtraId(null);
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    const num = newRoomNumber.trim();
    if (!num) {
      setNewRoomError('Vui lòng nhập số/tên phòng.');
      return;
    }
    if (rooms.some(r => r.number.toLowerCase() === num.toLowerCase())) {
      setNewRoomError(`Phòng ${num} đã tồn tại.`);
      return;
    }
    const newId = `r-${Date.now()}`;
    await addRoom({
      id: newId,
      number: num,
      status: 'available',
      price: Math.max(0, Number(newRoomPrice) || 5000000),
      features: [],
      cleaningSchedule: [],
      attachments: [],
      recurringCleaning: { daysOfWeek: [selectedWeekday], time: '09:00' },
    });
    if (newRoomAddToday) {
      await toggleExtraCleaningRoom(newId, effectiveWeekStart);
    }
    setNewRoomNumber('');
    setNewRoomError(null);
    setShowNewRoomForm(false);
    showFeedback(`Đã thêm Phòng ${num}.`);
  };

  const handleAddRoomStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    const clean = newStepLabel.trim();
    if (!clean) return;
    const newKey = `step_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    await addRoomCleaningStep({
      key: newKey,
      label: clean,
      category: newStepCategory,
    });
    setNewStepLabel('');
    showFeedback(`Đã thêm hạng mục "${clean}".`);
  };

  const toggleSelectItem = (id: string) => {
    if (!canManage) return;
    setSelectedItemIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchDeleteItems = async () => {
    if (!canManage) return;
    const ids = Array.from(selectedItemIds);
    if (ids.length === 0) return;
    await deleteDailyChecklistItemsBatch(ids, effectiveWeekStart);
    setSelectedItemIds(new Set());
    showFeedback(`Đã xóa ${ids.length} công việc đã chọn.`);
  };

  const handleOpenNoteEditor = (item: DailyChecklistItem) => {
    if (noteEditorItemId === item.id) {
      setNoteEditorItemId(null);
      return;
    }
    setNoteEditorItemId(item.id);
    setTempNote(item.note || '');
    setTempHasIssue(Boolean(item.hasIssue));
  };

  const handleSaveNote = async (item: DailyChecklistItem) => {
    await updateDailyChecklistItem(
      item.id,
      {
        note: tempNote.trim() || undefined,
        hasIssue: tempHasIssue,
      },
      effectiveWeekStart
    );
    setNoteEditorItemId(null);
    showFeedback(
      tempHasIssue
        ? `Đã ghi nhận cảnh báo lỗi cho "${item.title}".`
        : `Đã lưu ghi chú cho "${item.title}".`
    );
  };

  const handleConfirmReset = async () => {
    if (!canManage) return;
    setIsResetting(true);
    try {
      await resetDailyChecklist(
        {
          clearCompletedExtra: clearCompletedExtraOnReset,
          clearAllExtra: clearAllExtraOnReset,
        },
        effectiveWeekStart
      );
      setShowResetModal(false);
      showFeedback(`Đã reset checklist tuần ${formatWeekRangeVi(effectiveWeekStart)}.`);
    } finally {
      setIsResetting(false);
    }
  };

  const renderGroupCard = (
    groupId: Exclude<DailyChecklistGroupId, 'cleaning_devices' | 'kitchen_check'>,
    fullWidth = false
  ) => {
    const groupDisplay = getGroupDisplay(groupId);
    const GroupIcon = getGroupIcon(groupId);
    const groupAllItems = filteredGeneralItems.filter(i => i.groupId === groupId);
    const groupCompletedCount = groupAllItems.filter(i => i.isCompleted).length;

    const visibleGroupItems = groupAllItems.filter(item => {
      if (statusFilter === 'pending') return !item.isCompleted;
      if (statusFilter === 'completed') return item.isCompleted;
      return true;
    });

    return (
      <section
        key={groupId}
        className={cn(
          'bg-[#1e293b]/85 border border-white/10 rounded-2xl overflow-hidden flex flex-col',
          fullWidth && 'lg:col-span-2'
        )}
      >
        <div className="px-4 sm:px-5 py-4 border-b border-white/10 bg-[#0f172a]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-[#38bdf8]/10 text-[#38bdf8] flex items-center justify-center shrink-0 mt-0.5">
              <GroupIcon size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-[#f8fafc] min-w-0">
                  <EditableText
                    value={groupDisplay.title}
                    canEdit={canManage}
                    onSave={async val => {
                      await updateDailyChecklistMeta({
                        groupMeta: { [groupId]: { title: val, subtitle: groupDisplay.subtitle } },
                      });
                    }}
                  />
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#94a3b8]">
                  <span aria-hidden="true">· </span>
                  {groupCompletedCount}/{groupAllItems.length} xong
                </span>
              </div>
              <div className="text-xs text-[#94a3b8] mt-0.5">
                <EditableText
                  value={groupDisplay.subtitle}
                  canEdit={canManage}
                  onSave={async val => {
                    await updateDailyChecklistMeta({
                      groupMeta: { [groupId]: { title: groupDisplay.title, subtitle: val } },
                    });
                  }}
                />
              </div>
            </div>
          </div>

          {canManage && (
            <Button
              size="sm"
              variant={groupId === 'extra_today' ? 'primary' : 'outline'}
              onClick={() => openAddTaskForm(groupId)}
              className="whitespace-nowrap shrink-0 self-start sm:self-center min-h-[38px]"
            >
              <Plus size={15} className="mr-1" />
              {groupId === 'extra_today' ? 'Thêm tác vụ giao riêng' : 'Thêm mới'}
            </Button>
          )}
        </div>

        <div className="divide-y divide-white/10">
          {visibleGroupItems.map(item => {
            const isNightAlert =
              item.id === 'dc-night-patrol' && !item.isCompleted && currentHour >= 22;
            const isNoteEditorOpen = noteEditorItemId === item.id;
            const isSelected = selectedItemIds.has(item.id);

            return (
              <div
                key={item.id}
                className={cn(
                  'transition-colors group/row',
                  isSelected
                    ? 'bg-[#38bdf8]/[0.08]'
                    : item.isCompleted
                    ? 'bg-emerald-500/[0.04]'
                    : 'hover:bg-white/[0.02]'
                )}
              >
                <div className="px-4 sm:px-5 py-3.5 flex items-start gap-2.5 sm:gap-3">
                  {canManage && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectItem(item.id)}
                      aria-label={`Chọn ${item.title}`}
                      className="mt-3.5 w-4 h-4 rounded border-white/25 bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                    />
                  )}

                  <button
                    type="button"
                    disabled={!canTick}
                    onClick={() => toggleDailyChecklistItem(item.id, effectiveWeekStart)}
                    aria-label={
                      item.isCompleted
                        ? `Bỏ đánh dấu ${item.title}`
                        : `Đánh dấu hoàn thành ${item.title}`
                    }
                    className={cn(
                      'w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-all border active:scale-95',
                      item.isCompleted
                        ? 'bg-emerald-500 border-emerald-400 text-[#0f172a] shadow-sm'
                        : 'bg-[#0f172a] border-white/20 text-transparent hover:border-[#38bdf8]',
                      !canTick && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    <Check size={20} strokeWidth={3} />
                  </button>

                  <div className="flex-1 min-w-0 pt-0.5">
                    <div
                      onClick={() => canTick && toggleDailyChecklistItem(item.id, effectiveWeekStart)}
                      className={cn('text-left w-full group', canTick && 'cursor-pointer')}
                    >
                      <div
                        className={cn(
                          'text-sm sm:text-[15px] font-medium leading-snug transition-colors',
                          item.isCompleted
                            ? 'text-[#94a3b8] line-through'
                            : 'text-[#f8fafc] group-hover:text-[#38bdf8]'
                        )}
                      >
                        <EditableText
                          value={item.title}
                          canEdit={canManage}
                          onSave={async val => {
                            await updateDailyChecklistItem(item.id, { title: val }, effectiveWeekStart);
                            showFeedback('Đã đổi tên công việc.');
                          }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94a3b8] mt-1.5">
                        {item.isCompleted ? (
                          <span className="text-emerald-400 font-medium inline-flex items-center gap-1">
                            <CheckCircle2 size={12} />
                            Đã hoàn thành
                            {item.completedAt ? ` lúc ${formatCompletionDateTime(item.completedAt)}` : ''}
                            {item.completedBy ? ` · ${item.completedBy}` : ''}
                          </span>
                        ) : (
                          <span className="text-amber-400/90 font-medium">Chưa làm</span>
                        )}

                        {item.timeHint && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 font-mono tabular-nums',
                                isNightAlert ? 'text-amber-300 font-semibold' : 'text-[#38bdf8]'
                              )}
                            >
                              <Clock size={12} />
                              {item.timeHint === '23:00' ? 'Mốc trước 23:00' : item.timeHint}
                            </span>
                          </>
                        )}

                        {(item.roomOrArea || item.roomId) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-[#cbd5e1] bg-[#0f172a]/70 px-2 py-0.5 rounded border border-white/10">
                              <Home size={11} className="text-[#38bdf8]" />
                              {item.roomOrArea ||
                                (item.roomId && item.roomId !== 'common'
                                  ? `Phòng ${rooms.find(r => r.id === item.roomId)?.number || ''}`
                                  : 'Khu vực chung')}
                            </span>
                          </>
                        )}

                        {item.groupId === 'periodic' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{getPeriodicStatusText(item, selectedWeekdayDateIso)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {(item.note || item.hasIssue) && (
                      <div
                        className={cn(
                          'mt-2 text-xs flex items-start gap-1.5',
                          item.hasIssue ? 'text-rose-300' : 'text-[#cbd5e1]'
                        )}
                      >
                        {item.hasIssue && (
                          <AlertTriangle size={13} className="text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <span>
                          {item.hasIssue ? 'Báo lỗi: ' : 'Ghi chú: '}
                          {item.note || 'Cần kiểm tra sửa chữa'}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      {canTick && (
                        <button
                          type="button"
                          onClick={() => handleOpenNoteEditor(item)}
                          className={cn(
                            'inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border transition-colors min-h-[36px] cursor-pointer',
                            item.hasIssue
                              ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                              : isNoteEditorOpen
                              ? 'bg-[#38bdf8]/15 border-[#38bdf8]/40 text-[#38bdf8]'
                              : 'bg-[#0f172a]/70 border-white/10 text-[#94a3b8] hover:text-[#f8fafc]'
                          )}
                        >
                          <MessageSquarePlus size={12} />
                          {item.note || item.hasIssue ? 'Sửa ghi chú / lỗi' : 'Ghi chú / báo lỗi'}
                        </button>
                      )}

                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditTaskForm(item)}
                            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-[#0f172a]/70 border border-white/10 text-[#38bdf8] hover:bg-[#38bdf8]/10 min-h-[36px] cursor-pointer"
                          >
                            <Pencil size={12} />
                            Sửa
                          </button>
                          <InlineDeleteControl
                            size="xs"
                            label="Xóa"
                            className="bg-[#0f172a]/70 border-white/10 px-2.5 py-1.5 min-h-[36px]"
                            onConfirm={async () => {
                              await deleteDailyChecklistItem(item.id, effectiveWeekStart);
                              setSelectedItemIds(prev => {
                                const next = new Set(prev);
                                next.delete(item.id);
                                return next;
                              });
                              showFeedback(`Đã xóa công việc "${item.title}".`);
                            }}
                          />
                        </>
                      )}
                    </div>

                    {isNoteEditorOpen && (
                      <div className="mt-3 p-3 rounded-xl bg-[#0f172a] border border-white/10 space-y-2.5">
                        <label className="flex items-center gap-2 text-xs text-rose-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={tempHasIssue}
                            onChange={e => setTempHasIssue(e.target.checked)}
                            className="rounded border-white/20 bg-[#1e293b] text-rose-500"
                          />
                          <span>Đánh dấu thiết bị / hạng mục này đang có lỗi hoặc hỏng</span>
                        </label>
                        <input
                          type="text"
                          value={tempNote}
                          onChange={e => setTempNote(e.target.value)}
                          placeholder="Nhập ghi chú nhanh (VD: Bếp từ lỗi E2, cần thợ kiểm tra)..."
                          className="w-full bg-[#1e293b] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setNoteEditorItemId(null)}
                            className="h-8 text-xs"
                          >
                            Hủy
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleSaveNote(item)}
                            className="h-8 text-xs"
                          >
                            Lưu ghi chú
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {visibleGroupItems.length === 0 && (
            <div className="px-5 py-8 text-center text-xs text-[#94a3b8]">
              {groupAllItems.length === 0
                ? selectedRoomFilter !== 'all'
                  ? 'Không có công việc riêng nào thuộc phạm vi phòng/khu vực đang lọc.'
                  : 'Chưa có công việc nào trong nhóm này.'
                : statusFilter === 'pending'
                ? 'Nhóm này đã hoàn thành toàn bộ công việc.'
                : 'Chưa có công việc nào được tick hoàn thành trong nhóm này.'}
            </div>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-5 pb-20 sm:pb-6">
      {/* Inline toast / feedback */}
      {feedbackMsg && (
        <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-300/80 hover:text-emerald-200 p-1"
            aria-label="Đóng thông báo"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* GREGORIAN WEEKLY CALENDAR NAVIGATION BAR */}
      <div className="bg-[#1e293b]/90 border border-[#38bdf8]/25 rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#38bdf8]/15 border border-[#38bdf8]/30 text-[#38bdf8] flex items-center justify-center shrink-0">
              <CalendarDays size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm sm:text-base font-bold text-[#f8fafc]">
                  {isCurrentWeek ? 'Tuần hiện tại:' : 'Tuần đang chọn:'}{' '}
                  <span className="text-[#38bdf8] font-mono tabular-nums">
                    {formatWeekRangeVi(effectiveWeekStart)}
                  </span>
                </span>
                {isCurrentWeek ? (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Tuần này
                  </span>
                ) : effectiveWeekStart < currentWeekStart ? (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-500/20 text-slate-300 border border-white/10">
                    Lịch sử tuần trước
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    Kế hoạch tuần tới
                  </span>
                )}
              </div>
              <p className="text-xs text-[#94a3b8] mt-0.5">
                {canManage
                  ? 'Điều hướng lịch dương theo tuần (Thứ 2 – Chủ nhật), tạo hoặc sao chép lịch làm việc theo từng tuần và lưu riêng lịch sử hoàn thành.'
                  : 'Chế độ Kỹ thuật viên: Xem danh sách việc tuần hiện tại, chạm ô vuông để xác nhận hoàn thành và ghi chú lỗi thiết bị.'}
              </p>
            </div>
          </div>

          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl bg-[#0f172a] border border-white/10 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmWeekOverwrite(null);
                    setSelectedWeekStart(shiftWeek(effectiveWeekStart, -1));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#cbd5e1] hover:text-white hover:bg-white/10 cursor-pointer min-h-[36px]"
                >
                  <ChevronLeft size={14} />
                  Tuần trước
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmWeekOverwrite(null);
                    setSelectedWeekStart(currentWeekStart);
                    setSelectedWeekday(todayDayOfWeek);
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer min-h-[36px] transition-colors',
                    isCurrentWeek
                      ? 'bg-[#38bdf8] text-[#0f172a]'
                      : 'text-[#38bdf8] hover:bg-[#38bdf8]/15'
                  )}
                >
                  Tuần này
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmWeekOverwrite(null);
                    setSelectedWeekStart(shiftWeek(effectiveWeekStart, 1));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#cbd5e1] hover:text-white hover:bg-white/10 cursor-pointer min-h-[36px]"
                >
                  Tuần sau
                  <ChevronRight size={14} />
                </button>
              </div>

              <label className="inline-flex items-center gap-1.5 bg-[#0f172a] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-[#94a3b8] min-h-[40px]">
                <span className="hidden sm:inline">Chọn ngày:</span>
                <input
                  type="date"
                  value={effectiveWeekStart}
                  onChange={e => {
                    if (!e.target.value) return;
                    const targetMonday = getMondayOfWeek(e.target.value);
                    setSelectedWeekStart(targetMonday);
                    setConfirmWeekOverwrite(null);
                  }}
                  aria-label="Chọn ngày dương lịch để nhảy tới tuần"
                  className="bg-transparent text-[#f8fafc] font-mono text-xs focus:outline-none cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>

        {/* Manager Week Schedule Creation / Copy Bar */}
        {canManage && weekSnapshot && (
          <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs text-[#94a3b8]">
              {weekSnapshot.copiedFromWeek ? (
                <span>
                  Lịch tuần này được sao chép từ tuần{' '}
                  <strong className="text-[#cbd5e1] font-mono">
                    {formatWeekRangeVi(weekSnapshot.copiedFromWeek)}
                  </strong>
                </span>
              ) : (
                <span>Lịch sử hoàn thành và ghi chú tuần {formatWeekRangeVi(effectiveWeekStart)} được lưu tách biệt.</span>
              )}
            </div>

            {confirmWeekOverwrite ? (
              <div className="inline-flex flex-wrap items-center gap-2 bg-amber-950/70 border border-amber-500/35 rounded-xl px-3 py-1.5 text-xs">
                <span className="text-amber-200 font-medium">
                  {confirmWeekOverwrite === 'copy_previous'
                    ? 'Ghi đè lịch tuần này bằng bản sao tuần trước?'
                    : 'Đặt lại tuần này theo danh mục mẫu chuẩn?'}
                </span>
                <button
                  type="button"
                  disabled={isWeekBusy}
                  onClick={() => handleRunWeekScheduleAction(confirmWeekOverwrite)}
                  className="px-2.5 py-1 rounded-lg bg-[#38bdf8] text-[#0f172a] font-semibold cursor-pointer"
                >
                  {isWeekBusy ? 'Đang xử lý...' : 'Xác nhận'}
                </button>
                <button
                  type="button"
                  disabled={isWeekBusy}
                  onClick={() => setConfirmWeekOverwrite(null)}
                  className="px-2 py-1 rounded-lg bg-white/10 text-[#cbd5e1] cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isWeekBusy}
                  onClick={() => setConfirmWeekOverwrite('copy_previous')}
                  className="border-white/15 text-[#cbd5e1] hover:text-white min-h-[36px] text-xs"
                >
                  <Copy size={13} className="mr-1.5 text-[#38bdf8]" />
                  Sao chép lịch tuần trước
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isWeekBusy}
                  onClick={() => setConfirmWeekOverwrite('fresh_template')}
                  className="border-white/15 text-[#cbd5e1] hover:text-white min-h-[36px] text-xs"
                >
                  <CalendarPlus size={13} className="mr-1.5 text-emerald-400" />
                  Tạo lịch tuần mới
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Empty Week State for Uncreated Future / Historical Weeks (Manager only) */}
      {!weekSnapshot && canManage ? (
        <div className="bg-[#1e293b]/85 border border-white/10 rounded-2xl p-6 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#38bdf8]/15 text-[#38bdf8] border border-[#38bdf8]/30 flex items-center justify-center mx-auto">
            <CalendarDays size={24} />
          </div>
          <div className="space-y-1 max-w-lg mx-auto">
            <h3 className="text-lg font-bold text-[#f8fafc]">
              Tuần {formatWeekRangeVi(effectiveWeekStart)} chưa có dữ liệu lịch làm việc
            </h3>
            <p className="text-xs sm:text-sm text-[#94a3b8]">
              Bạn có thể sao chép toàn bộ công việc và phòng từ tuần trước (tự động đưa trạng thái về Chưa làm) hoặc khởi tạo lịch mới từ danh mục chuẩn.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button
              disabled={isWeekBusy}
              onClick={() => handleRunWeekScheduleAction('copy_previous')}
              className="min-h-[44px]"
            >
              <Copy size={15} className="mr-1.5" />
              {isWeekBusy ? 'Đang tạo...' : 'Sao chép lịch từ tuần trước'}
            </Button>
            <Button
              variant="outline"
              disabled={isWeekBusy}
              onClick={() => handleRunWeekScheduleAction('fresh_template')}
              className="min-h-[44px] border-white/15 text-[#f8fafc]"
            >
              <CalendarPlus size={15} className="mr-1.5" />
              Tạo lịch tuần mới (mẫu chuẩn)
            </Button>
            <Button
              variant="ghost"
              onClick={() => setSelectedWeekStart(currentWeekStart)}
              className="min-h-[44px]"
            >
              Quay về tuần hiện tại
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Daily Progress & Room Filter Summary Card */}
          <div className="bg-[#1e293b]/85 border border-white/10 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-[#38bdf8] font-medium">
                  <CalendarClock size={14} />
                  <span>
                    {weekDates.find(wd => (wd.dayIndex === 6 ? 0 : wd.dayIndex + 1) === selectedWeekday)?.label} ·{' '}
                    {formatDate(selectedWeekdayDateIso)}
                  </span>
                  {dailyChecklist?.lastResetAt && isCurrentWeek && (
                    <>
                      <span aria-hidden="true" className="text-[#64748b]">·</span>
                      <span className="text-[#94a3b8]">
                        Reset gần nhất lúc {formatCompletionDateTime(dailyChecklist.lastResetAt)}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#f8fafc]">
                  <EditableText
                    value={dailyChecklist?.mainTitle || 'Checklist Công Việc Kỹ Thuật Viên Hằng Ngày'}
                    canEdit={canManage}
                    onSave={val => updateDailyChecklistMeta({ mainTitle: val })}
                  />
                </h2>
                <div className="text-xs sm:text-sm text-[#94a3b8] space-y-0.5">
                  <div>
                    <EditableText
                      value={dailyChecklist?.mainSubtitle || 'Theo dõi & xác nhận hoàn thành công việc hằng ngày, định kỳ và theo phòng'}
                      canEdit={canManage}
                      onSave={val => updateDailyChecklistMeta({ mainSubtitle: val })}
                    />
                  </div>
                  <p className="text-xs text-[#94a3b8]">
                    {selectedRoomFilter === 'common'
                      ? 'Đang lọc riêng: Khu vực chung'
                      : selectedRoomObj
                      ? `Đang lọc riêng: Phòng ${selectedRoomObj.number}`
                      : stats.roomsTotal > 0
                      ? `Ngày này có ${stats.roomsTotal} phòng trong lịch dọn (${stats.roomsCompletedCount}/${stats.roomsTotal} phòng xong)`
                      : 'Ngày này không có phòng theo lịch cố định'}
                    <span aria-hidden="true"> · </span>
                    {stats.pending === 0 && stats.total > 0
                      ? 'Đã hoàn tất toàn bộ công việc.'
                      : `Còn ${stats.pending} đầu việc cần xác nhận`}
                    {stats.issueCount > 0 ? ` · ${stats.issueCount} mục đang báo lỗi` : ''}
                  </p>
                </div>
              </div>

              {canManage && (
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <Button
                    onClick={() => openAddTaskForm('extra_today')}
                    className="min-h-[44px] px-4 whitespace-nowrap shrink-0"
                  >
                    <Plus size={16} className="mr-1.5" />
                    Thêm tác vụ giao riêng
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setShowResetModal(true)}
                    className="min-h-[44px] px-4 border-white/15 text-[#f8fafc] hover:bg-[#334155] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw size={15} className="mr-1.5" />
                    Reset tuần này
                  </Button>
                </div>
              )}
            </div>

            {/* Room & Common Area Selector Strip */}
            <div className="bg-[#0f172a]/70 border border-white/10 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                  <Building2 size={14} className="text-[#38bdf8]" />
                  Lọc theo phòng hoặc khu vực chung
                </span>
                {selectedRoomFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedRoomFilter('all')}
                    className="text-[11px] text-[#38bdf8] hover:underline font-medium cursor-pointer"
                  >
                    Xem tất cả
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll-x pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedRoomFilter('all')}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 min-h-[36px] transition-colors cursor-pointer',
                    selectedRoomFilter === 'all'
                      ? 'bg-[#38bdf8] text-[#0f172a] border-[#38bdf8]'
                      : 'bg-[#1e293b] text-[#cbd5e1] border-white/10 hover:border-[#38bdf8]/50'
                  )}
                >
                  Tất cả
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRoomFilter('common')}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 min-h-[36px] transition-colors cursor-pointer',
                    selectedRoomFilter === 'common'
                      ? 'bg-[#38bdf8] text-[#0f172a] border-[#38bdf8]'
                      : 'bg-[#1e293b] text-[#cbd5e1] border-white/10 hover:border-[#38bdf8]/50'
                  )}
                >
                  Khu vực chung
                </button>
                {sortedRooms.map(r => {
                  const check = roomCleaningChecks[r.id];
                  const doneCount = countRoomCleaningStepsDone(check, activeRoomSteps);
                  const isScheduledThisDay = activeDayScheduledRooms.some(sr => sr.room.id === r.id);
                  const isAllDone = activeRoomSteps.length > 0 && doneCount === activeRoomSteps.length;
                  const isSelected = selectedRoomFilter === r.id;

                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRoomFilter(r.id)}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border whitespace-nowrap shrink-0 min-h-[36px] inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                        isSelected
                          ? 'bg-[#38bdf8] text-[#0f172a] border-[#38bdf8]'
                          : isAllDone
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:border-emerald-400'
                          : isScheduledThisDay
                          ? 'bg-[#1e293b] text-[#f8fafc] border-[#38bdf8]/35 hover:border-[#38bdf8]'
                          : 'bg-[#1e293b]/60 text-[#94a3b8] border-white/10 hover:text-white'
                      )}
                    >
                      <span>P.{r.number}</span>
                      {(isScheduledThisDay || doneCount > 0) && (
                        <span
                          className={cn(
                            'text-[10px] px-1 py-0.2 rounded font-sans',
                            isSelected
                              ? 'bg-[#0f172a]/20 text-[#0f172a]'
                              : isAllDone
                              ? 'text-emerald-300'
                              : 'text-[#38bdf8]'
                          )}
                        >
                          {doneCount}/{activeRoomSteps.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Daily Progress Bar */}
            <div className="bg-[#0f172a]/70 border border-white/10 rounded-xl p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="font-medium text-[#e2e8f0]">
                  Tiến độ hoàn thành:{' '}
                  <span className="font-mono tabular-nums font-bold text-[#f8fafc]">
                    {stats.completed}/{stats.total}
                  </span>{' '}
                  đầu việc
                </span>
                <span
                  className={cn(
                    'font-mono tabular-nums font-bold text-base',
                    stats.percent === 100 ? 'text-emerald-400' : 'text-[#38bdf8]'
                  )}
                >
                  {stats.percent}%
                </span>
              </div>
              <div className="h-3 bg-[#1e293b] rounded-full overflow-hidden border border-white/5">
                <div
                  className={cn(
                    'h-full transition-all duration-300 rounded-full',
                    stats.percent === 100
                      ? 'bg-emerald-500'
                      : 'bg-gradient-to-r from-[#0284c7] to-[#38bdf8]'
                  )}
                  style={{ width: `${stats.percent}%` }}
                />
              </div>
            </div>

            {/* Filter Segmented Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="grid grid-cols-3 sm:inline-flex gap-1 p-1 bg-[#0f172a] rounded-xl border border-white/10 w-full sm:w-auto">
                {(
                  [
                    { id: 'all', label: `Tất cả (${stats.total})` },
                    { id: 'pending', label: `Chưa làm (${stats.pending})` },
                    { id: 'completed', label: `Đã xong (${stats.completed})` },
                  ] as { id: StatusFilter; label: string }[]
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={cn(
                      'px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer',
                      statusFilter === tab.id
                        ? 'bg-[#38bdf8] text-[#0f172a] font-semibold'
                        : 'text-[#94a3b8] hover:text-[#f8fafc]'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <p className="text-xs text-[#94a3b8]">
                Chạm vào ô vuông hoặc dòng công việc để tick xác nhận hoàn thành nhanh.
              </p>
            </div>
          </div>

          {/* Inline Quick Form: + Thêm / Sửa công việc (Manager only) */}
          {showAddForm && canManage && (
            <form
              onSubmit={handleSaveTask}
              className="bg-[#1e293b] border border-[#38bdf8]/50 rounded-2xl p-4 sm:p-6 space-y-4 shadow-lg"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-[#f8fafc]">
                    {editingExtraId
                      ? 'Chỉnh sửa công việc'
                      : `+ Thêm công việc mới vào tuần ${formatWeekRangeVi(effectiveWeekStart)}`}
                  </h3>
                  <p className="text-xs text-[#94a3b8] mt-0.5">
                    Chọn nhóm danh mục, phòng/khu vực áp dụng và tần suất phù hợp.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="p-2 text-[#94a3b8] hover:text-[#f8fafc] cursor-pointer"
                  aria-label="Đóng biểu mẫu"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
                <div className="md:col-span-2">
                  <label className="block text-xs text-[#94a3b8] mb-1">
                    Tên công việc *
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={extraTitle}
                    onChange={e => {
                      setExtraTitle(e.target.value);
                      setExtraFormError(null);
                    }}
                    placeholder="VD: Kiểm tra vòi sen phòng 401 hoặc thay bóng đèn hành lang"
                    className="w-full bg-[#0f172a] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8] min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">
                    Nhóm danh mục
                  </label>
                  <select
                    value={extraGroupId}
                    onChange={e => {
                      const nextGroup = e.target.value as Exclude<DailyChecklistGroupId, 'cleaning_devices' | 'kitchen_check'>;
                      setExtraGroupId(nextGroup);
                      if (!editingExtraId) {
                        setExtraRecurrence(
                          nextGroup === 'daily_evening'
                            ? 'daily'
                            : nextGroup === 'periodic'
                            ? 'weekly'
                            : 'once'
                        );
                      }
                    }}
                    className="w-full bg-[#0f172a] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-[#f8fafc] focus:outline-none focus:border-[#38bdf8] min-h-[44px]"
                  >
                    <option value="extra_today">{getGroupDisplay('extra_today').title}</option>
                    <option value="daily_evening">{getGroupDisplay('daily_evening').title}</option>
                    <option value="periodic">{getGroupDisplay('periodic').title}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">
                    Chu kỳ lặp
                  </label>
                  <select
                    value={extraRecurrence}
                    onChange={e => setExtraRecurrence(e.target.value as DailyChecklistRecurrence)}
                    className="w-full bg-[#0f172a] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-[#f8fafc] focus:outline-none focus:border-[#38bdf8] min-h-[44px]"
                  >
                    <option value="once">Giao riêng trong tuần (1 lần)</option>
                    <option value="daily">Hằng ngày</option>
                    <option value="weekly">Hằng tuần (7 ngày)</option>
                    <option value="biweekly">2 tuần/lần (14 ngày)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">
                    Phạm vi Phòng / Khu vực
                  </label>
                  <select
                    value={extraRoomId}
                    onChange={e => {
                      const val = e.target.value;
                      setExtraRoomId(val);
                      if (val === 'common') {
                        if (extraArea.startsWith('Phòng ')) setExtraArea('');
                      } else {
                        const r = rooms.find(rm => rm.id === val);
                        if (r) setExtraArea(`Phòng ${r.number}`);
                      }
                    }}
                    className="w-full bg-[#0f172a] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-[#f8fafc] focus:outline-none focus:border-[#38bdf8] min-h-[44px]"
                  >
                    <option value="common">Khu vực chung</option>
                    {sortedRooms.map(r => (
                      <option key={r.id} value={r.id}>
                        Phòng {r.number}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">
                    Vị trí cụ thể (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={extraArea}
                    onChange={e => setExtraArea(e.target.value)}
                    placeholder="VD: Sảnh tầng 1, Ban công..."
                    className="w-full bg-[#0f172a] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8] min-h-[44px]"
                  />
                  {extraRoomId === 'common' && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {COMMON_AREAS.slice(0, 4).map(area => (
                        <button
                          key={area}
                          type="button"
                          onClick={() => setExtraArea(area)}
                          className={cn(
                            'px-2 py-1 rounded text-[11px] border transition-colors cursor-pointer',
                            extraArea === area
                              ? 'bg-[#38bdf8]/20 border-[#38bdf8]/50 text-[#38bdf8]'
                              : 'bg-[#0f172a] border-white/10 text-[#94a3b8] hover:text-[#f8fafc]'
                          )}
                        >
                          {area}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">
                    Khung giờ / Hạn xong (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={extraTimeHint}
                    onChange={e => setExtraTimeHint(e.target.value)}
                    placeholder="VD: 15:00 hoặc Trước 23:00"
                    className="w-full bg-[#0f172a] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8] min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">
                    Ghi chú chi tiết (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={extraNote}
                    onChange={e => setExtraNote(e.target.value)}
                    placeholder="Hướng dẫn thao tác hoặc lưu ý..."
                    className="w-full bg-[#0f172a] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8] min-h-[44px]"
                  />
                </div>
              </div>

              {extraFormError && (
                <p className="text-xs text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle size={14} />
                  <span>{extraFormError}</span>
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddForm(false)}
                  className="min-h-[42px]"
                >
                  Hủy
                </Button>
                <Button type="submit" className="min-h-[42px]">
                  {editingExtraId ? 'Lưu cập nhật' : 'Lưu công việc'}
                </Button>
              </div>
            </form>
          )}

          {/* SECTION 1: DỌN PHÒNG & THIẾT BỊ (hidden only if filtered exclusively to Khu vực chung) */}
          {selectedRoomFilter !== 'common' && (
            <section className="bg-[#1e293b]/85 border border-white/10 rounded-2xl overflow-hidden">
              <div className="px-4 sm:px-5 py-4 border-b border-white/10 bg-[#0f172a]/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-[#38bdf8]/10 text-[#38bdf8] flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-semibold text-[#f8fafc]">
                        <EditableText
                          value={
                            dailyChecklist?.roomSectionTitle ||
                            'Dọn phòng, Thiết bị & Khu vực bếp (Theo Danh mục Vệ sinh hàng tuần)'
                          }
                          canEdit={canManage}
                          onSave={val => updateDailyChecklistMeta({ roomSectionTitle: val })}
                        />
                      </h2>
                      <span className="text-xs font-mono tabular-nums text-[#94a3b8]">
                        <span aria-hidden="true">· </span>
                        {stats.roomStepsDone}/{stats.roomStepsTotal} hạng mục
                      </span>
                    </div>
                    <div className="text-xs text-[#94a3b8] mt-0.5">
                      <EditableText
                        value={
                          dailyChecklist?.roomSectionSubtitle ||
                          'Mỗi phòng đến lịch gồm các đầu việc vệ sinh thiết bị và kiểm tra tình trạng tài sản khu vực bếp.'
                        }
                        canEdit={canManage}
                        onSave={val => updateDailyChecklistMeta({ roomSectionSubtitle: val })}
                      />
                    </div>
                  </div>
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowStepConfig(v => !v)}
                      className={cn(
                        'whitespace-nowrap shrink-0 border-white/15 min-h-[38px]',
                        showStepConfig ? 'bg-[#38bdf8]/15 text-[#38bdf8] border-[#38bdf8]/40' : 'text-[#cbd5e1]'
                      )}
                    >
                      <SlidersHorizontal size={14} className="mr-1" />
                      Đầu việc phòng ({activeRoomSteps.length})
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowNewRoomForm(v => !v)}
                      className="whitespace-nowrap shrink-0 border-white/15 text-[#38bdf8] min-h-[38px]"
                    >
                      <Plus size={14} className="mr-1" />
                      Thêm phòng mới
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAddRoomPicker(!showAddRoomPicker)}
                      className="whitespace-nowrap shrink-0 border-white/15 text-[#f8fafc] min-h-[38px]"
                    >
                      <Plus size={14} className="mr-1" />
                      Chọn phòng dọn phát sinh
                    </Button>
                  </div>
                )}
              </div>

              {/* Inline Add New Room Form (Manager only) */}
              {showNewRoomForm && canManage && (
                <form
                  onSubmit={handleCreateRoom}
                  className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#0f172a]/70 flex flex-col sm:flex-row sm:items-end gap-3"
                >
                  <div className="flex-1 min-w-[140px]">
                    <label className="block text-[11px] text-[#94a3b8] mb-1">Số / Tên phòng mới *</label>
                    <input
                      type="text"
                      value={newRoomNumber}
                      onChange={e => {
                        setNewRoomNumber(e.target.value);
                        setNewRoomError(null);
                      }}
                      placeholder="VD: 505"
                      className="w-full bg-[#1e293b] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                    />
                  </div>
                  <div className="w-full sm:w-40">
                    <label className="block text-[11px] text-[#94a3b8] mb-1">Giá thuê mặc định (đ)</label>
                    <input
                      type="number"
                      value={newRoomPrice}
                      onChange={e => setNewRoomPrice(e.target.value)}
                      className="w-full bg-[#1e293b] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#cbd5e1] pb-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newRoomAddToday}
                      onChange={e => setNewRoomAddToday(e.target.checked)}
                      className="rounded border-white/20 bg-[#1e293b] text-[#38bdf8]"
                    />
                    <span>Hiển thị trong tuần này</span>
                  </label>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => setShowNewRoomForm(false)}>
                      Hủy
                    </Button>
                    <Button type="submit" size="sm">
                      Lưu phòng
                    </Button>
                  </div>
                  {newRoomError && <span className="text-xs text-rose-400">{newRoomError}</span>}
                </form>
              )}

              {/* Customizable Per-Room Steps Panel (Manager only) */}
              {showStepConfig && canManage && (
                <div className="px-4 sm:px-5 py-4 border-b border-white/10 bg-[#0f172a]/70 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-semibold text-[#f8fafc] uppercase tracking-wider">
                        Tùy chỉnh danh sách đầu việc cho từng phòng
                      </h4>
                      <p className="text-[11px] text-[#94a3b8]">
                        Bấm đúp hoặc biểu tượng bút để đổi tên đầu việc, thêm mới hoặc xóa bớt hạng mục.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowStepConfig(false)}
                      className="text-xs text-[#38bdf8] hover:underline cursor-pointer"
                    >
                      Thu gọn
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(['cleaning', 'kitchen'] as const).map(cat => {
                      const catSteps = activeRoomSteps.filter(s => s.category === cat);
                      return (
                        <div key={cat} className="rounded-xl bg-[#1e293b]/70 border border-white/10 p-3 space-y-2">
                          <div className="text-xs font-semibold text-[#38bdf8] flex items-center gap-1.5">
                            {cat === 'cleaning' ? <Sparkles size={13} /> : <Utensils size={13} />}
                            <span>{cat === 'cleaning' ? 'Vệ sinh thiết bị phòng' : 'Kiểm tra tài sản khu vực bếp'}</span>
                          </div>
                          <div className="space-y-1.5">
                            {catSteps.map(step => (
                              <div
                                key={step.key}
                                className="flex items-center justify-between gap-2 bg-[#0f172a]/80 border border-white/5 rounded-lg px-2.5 py-1.5"
                              >
                                <div className="text-xs text-[#f8fafc] min-w-0 flex-1">
                                  <EditableText
                                    value={step.label}
                                    alwaysShowIcon
                                    onSave={val => updateRoomCleaningStep(step.key, { label: val })}
                                  />
                                </div>
                                <InlineDeleteControl
                                  size="xs"
                                  title="Xóa hạng mục này"
                                  onConfirm={() => deleteRoomCleaningStep(step.key)}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <form onSubmit={handleAddRoomStep} className="flex flex-col sm:flex-row gap-2 pt-1">
                    <select
                      value={newStepCategory}
                      onChange={e => setNewStepCategory(e.target.value as 'cleaning' | 'kitchen')}
                      className="bg-[#1e293b] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                    >
                      <option value="cleaning">Nhóm: Vệ sinh thiết bị phòng</option>
                      <option value="kitchen">Nhóm: Kiểm tra tài sản bếp</option>
                    </select>
                    <input
                      type="text"
                      value={newStepLabel}
                      onChange={e => setNewStepLabel(e.target.value)}
                      placeholder="Nhập tên hạng mục kiểm tra phòng mới..."
                      className="flex-1 bg-[#1e293b] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                    />
                    <Button type="submit" size="sm">
                      <Plus size={14} className="mr-1" /> Thêm hạng mục
                    </Button>
                  </form>
                </div>
              )}

              {/* Gregorian Weekday Tabs (T2 DD/MM .. CN DD/MM) */}
              <div className="px-4 sm:px-5 py-3 border-b border-white/10 bg-[#0f172a]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll-x pb-0.5">
                  {weekDates.map(wd => {
                    const jsDay = wd.dayIndex === 6 ? 0 : wd.dayIndex + 1;
                    const dayCount = getScheduledRoomsForDay(jsDay, wd.isoDate, true).length;
                    const isTodayDate = wd.isoDate === todayIso;
                    const isSelected = jsDay === selectedWeekday;
                    return (
                      <button
                        key={wd.isoDate}
                        type="button"
                        onClick={() => setSelectedWeekday(jsDay)}
                        className={cn(
                          'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] border cursor-pointer',
                          isSelected
                            ? 'bg-[#38bdf8] text-[#0f172a] border-[#38bdf8] font-semibold'
                            : isTodayDate
                            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/20'
                            : 'bg-[#0f172a]/70 text-[#94a3b8] border-white/10 hover:text-[#f8fafc]'
                        )}
                      >
                        {isTodayDate ? `Hôm nay (${wd.dayCode} ${wd.shortDate})` : `${wd.dayCode} ${wd.shortDate}`}
                        <span className={cn('ml-1 font-mono', isSelected ? 'text-[#0f172a]/80' : 'text-[#64748b]')}>
                          ({dayCount})
                        </span>
                      </button>
                    );
                  })}
                </div>

                {selectedWeekdayDateIso !== todayIso && isCurrentWeek && (
                  <button
                    type="button"
                    onClick={() => setSelectedWeekday(todayDayOfWeek)}
                    className="text-xs text-[#38bdf8] underline font-medium self-start sm:self-center cursor-pointer"
                  >
                    Về hôm nay ({formatDate(todayIso)})
                  </button>
                )}
              </div>

              {/* Ad-hoc Cleaning Room Picker (Manager only) */}
              {showAddRoomPicker && canManage && (
                <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#0f172a]/60 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#cbd5e1]">
                    <span>Chọn thêm phòng cần dọn phát sinh trong tuần này:</span>
                    <button
                      type="button"
                      onClick={() => setShowAddRoomPicker(false)}
                      className="text-[#38bdf8] font-medium cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sortedRooms.map(r => {
                      const inSchedule = activeDayScheduledRooms.some(
                        item => item.room.id === r.id && item.source !== 'extra'
                      );
                      const isExtra = extraCleaningRoomIds.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          disabled={inSchedule && !isExtra}
                          onClick={() => toggleExtraCleaningRoom(r.id, effectiveWeekStart)}
                          className={cn(
                            'px-3 py-1.5 rounded-lg text-xs font-mono border min-h-[38px] transition-colors cursor-pointer',
                            isExtra
                              ? 'bg-[#38bdf8] text-[#0f172a] border-[#38bdf8] font-bold'
                              : inSchedule
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 opacity-75 cursor-not-allowed'
                              : 'bg-[#1e293b] text-[#cbd5e1] border-white/10 hover:border-[#38bdf8]'
                          )}
                        >
                          P.{r.number}
                          {inSchedule && !isExtra ? ' (theo lịch)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Per-Room Cleaning & Kitchen Asset Inspection Cards */}
              <div className="p-4 sm:p-5">
                {displayedRoomsForDay.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {displayedRoomsForDay.map(({ room, time, source }) => {
                      const check: RoomCleaningTaskCheck = {
                        acFilter: false,
                        bathroomDrain: false,
                        ceilingFan: false,
                        kitchenStove: false,
                        kitchenFridge: false,
                        kitchenMicrowave: false,
                        kitchenHood: false,
                        kitchenOther: false,
                        ...(roomCleaningChecks[room.id] || {}),
                      };
                      const doneCount = countRoomCleaningStepsDone(check, activeRoomSteps);
                      const totalSteps = activeRoomSteps.length;
                      const allDone = totalSteps > 0 && doneCount === totalSteps;
                      const isEditingRoomNote = roomNoteId === room.id;
                      const cleaningSteps = activeRoomSteps.filter(s => s.category === 'cleaning');
                      const kitchenSteps = activeRoomSteps.filter(s => s.category === 'kitchen');

                      return (
                        <div
                          key={room.id}
                          className={cn(
                            'rounded-xl border p-4 flex flex-col justify-between transition-colors',
                            check.hasIssue
                              ? 'bg-rose-500/[0.04] border-rose-500/35'
                              : allDone
                              ? 'bg-emerald-500/[0.06] border-emerald-500/30'
                              : 'bg-[#0f172a]/70 border-white/10'
                          )}
                        >
                          <div>
                            {/* Room Header */}
                            <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-lg font-bold text-[#f8fafc] font-mono inline-flex items-center gap-1">
                                    <span>Phòng</span>
                                    <EditableText
                                      value={room.number}
                                      canEdit={canManage}
                                      onSave={async val => {
                                        await updateRoom(room.id, { number: val });
                                        showFeedback(`Đã đổi tên thành Phòng ${val}.`);
                                      }}
                                    />
                                  </span>
                                  {source === 'extra' && (
                                    <span className="text-[11px] text-[#38bdf8]">Phát sinh</span>
                                  )}
                                </div>
                                <div className="text-xs text-[#94a3b8] mt-0.5 flex items-center gap-1.5">
                                  <Clock size={12} className="text-[#38bdf8]" />
                                  <span>Khung giờ: {time}</span>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={cn(
                                      'font-mono tabular-nums font-semibold',
                                      allDone ? 'text-emerald-400' : 'text-amber-400'
                                    )}
                                  >
                                    {doneCount}/{totalSteps} xong
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {canTick && (
                                  <button
                                    type="button"
                                    onClick={() => completeAllRoomCleaningSteps(room.id, effectiveWeekStart)}
                                    className={cn(
                                      'px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer',
                                      allDone
                                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                                        : 'bg-[#1e293b] border-white/15 text-[#cbd5e1] hover:border-[#38bdf8] hover:text-[#38bdf8]'
                                    )}
                                  >
                                    {allDone ? `Đã xong ${totalSteps}/${totalSteps}` : 'Tick xong hết'}
                                  </button>
                                )}
                                {canManage && (
                                  <InlineDeleteControl
                                    size="xs"
                                    title={`Xóa Phòng ${room.number}`}
                                    onConfirm={async () => {
                                      await deleteRoom(room.id);
                                      showFeedback(`Đã xóa Phòng ${room.number}.`);
                                    }}
                                  />
                                )}
                              </div>
                            </div>

                            {/* Sub-group 1: Vệ sinh thiết bị phòng */}
                            <div className="mt-3">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#38bdf8] pb-1">
                                <Sparkles size={12} />
                                <span>Vệ sinh thiết bị phòng</span>
                              </div>
                              <div className="divide-y divide-white/5">
                                {cleaningSteps.map(step => {
                                  const checked = isRoomCleaningStepDone(check, step.key);
                                  return (
                                    <button
                                      key={step.key}
                                      type="button"
                                      disabled={!canTick}
                                      onClick={() => toggleRoomCleaningStep(room.id, step.key, effectiveWeekStart)}
                                      className={cn(
                                        'w-full py-2 flex items-center gap-3 text-left transition-colors min-h-[44px]',
                                        canTick
                                          ? 'hover:bg-white/[0.02] cursor-pointer'
                                          : 'opacity-70 cursor-default'
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors',
                                          checked
                                            ? 'bg-emerald-500 border-emerald-400 text-[#0f172a]'
                                            : 'bg-[#1e293b] border-white/20 text-transparent'
                                        )}
                                      >
                                        <Check size={15} strokeWidth={3} />
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <span
                                          className={cn(
                                            'block text-xs sm:text-[13px] leading-snug',
                                            checked ? 'text-[#94a3b8] line-through' : 'text-[#e2e8f0]'
                                          )}
                                        >
                                          {step.label}
                                        </span>
                                        {checked && (check.stepCompletedAt?.[step.key] || check.completedAt) && (
                                          <span className="block text-[11px] text-emerald-400/90 mt-0.5 tabular-nums">
                                            Xong lúc {formatCompletionDateTime(check.stepCompletedAt?.[step.key] || check.completedAt)}
                                          </span>
                                        )}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Sub-group 2: Kiểm tra tình trạng tài sản khu vực bếp */}
                            <div className="mt-3 pt-3 border-t border-white/10">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 pb-1">
                                <Utensils size={12} />
                                <span>Kiểm tra tài sản khu vực bếp</span>
                              </div>
                              <div className="divide-y divide-white/5">
                                {kitchenSteps.map(step => {
                                  const checked = isRoomCleaningStepDone(check, step.key);
                                  return (
                                    <button
                                      key={step.key}
                                      type="button"
                                      disabled={!canTick}
                                      onClick={() => toggleRoomCleaningStep(room.id, step.key, effectiveWeekStart)}
                                      className={cn(
                                        'w-full py-2 flex items-center gap-3 text-left transition-colors min-h-[44px]',
                                        canTick
                                          ? 'hover:bg-white/[0.02] cursor-pointer'
                                          : 'opacity-70 cursor-default'
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors',
                                          checked
                                            ? 'bg-emerald-500 border-emerald-400 text-[#0f172a]'
                                            : 'bg-[#1e293b] border-white/20 text-transparent'
                                        )}
                                      >
                                        <Check size={15} strokeWidth={3} />
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <span
                                          className={cn(
                                            'block text-xs sm:text-[13px] leading-snug',
                                            checked ? 'text-[#94a3b8] line-through' : 'text-[#e2e8f0]'
                                          )}
                                        >
                                          {step.label}
                                        </span>
                                        {checked && (check.stepCompletedAt?.[step.key] || check.completedAt) && (
                                          <span className="block text-[11px] text-emerald-400/90 mt-0.5 tabular-nums">
                                            Xong lúc {formatCompletionDateTime(check.stepCompletedAt?.[step.key] || check.completedAt)}
                                          </span>
                                        )}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          {/* Completion timestamp & Room / Kitchen Note & Fault report */}
                          <div className="pt-2.5 mt-2 border-t border-white/10 space-y-2">
                            {allDone && check.completedAt && (
                              <div className="text-[11px] text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 size={12} />
                                <span>
                                  Hoàn tất lúc {formatCompletionDateTime(check.completedAt)}
                                  {check.completedBy ? ` · ${check.completedBy}` : ''}
                                </span>
                              </div>
                            )}

                            {(check.note || check.hasIssue) && !isEditingRoomNote && (
                              <div
                                className={cn(
                                  'text-xs flex items-start gap-1.5',
                                  check.hasIssue ? 'text-rose-300' : 'text-amber-300'
                                )}
                              >
                                {check.hasIssue && (
                                  <AlertTriangle size={13} className="text-rose-400 shrink-0 mt-0.5" />
                                )}
                                <span>
                                  {check.hasIssue ? 'Báo lỗi: ' : 'Ghi chú: '}
                                  {check.note || 'Thiết bị phòng / bếp cần kiểm tra sửa chữa'}
                                </span>
                              </div>
                            )}

                            {isEditingRoomNote ? (
                              <div className="space-y-2 pt-1">
                                <label className="flex items-center gap-2 text-xs text-rose-300 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={tempRoomHasIssue}
                                    onChange={e => setTempRoomHasIssue(e.target.checked)}
                                    className="rounded border-white/20 bg-[#1e293b] text-rose-500"
                                  />
                                  <span>Báo lỗi thiết bị phòng hoặc khu vực bếp</span>
                                </label>
                                <input
                                  type="text"
                                  value={tempRoomNote}
                                  onChange={e => setTempRoomNote(e.target.value)}
                                  placeholder="VD: Bếp từ lỗi E2, hút mùi kêu to, lọc điều hòa bẩn..."
                                  className="w-full bg-[#1e293b] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                                />
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setRoomNoteId(null)}
                                    className="px-2.5 py-1 text-xs text-[#94a3b8] hover:text-[#f8fafc] cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await updateRoomCleaningNote(room.id, tempRoomNote, tempRoomHasIssue, effectiveWeekStart);
                                      setRoomNoteId(null);
                                      showFeedback(
                                        tempRoomHasIssue
                                          ? `Đã ghi nhận báo lỗi thiết bị cho Phòng ${room.number}.`
                                          : `Đã lưu ghi chú cho Phòng ${room.number}.`
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded bg-[#38bdf8] text-[#0f172a] text-xs font-semibold cursor-pointer"
                                  >
                                    Lưu
                                  </button>
                                </div>
                              </div>
                            ) : (
                              canTick && (
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRoomNoteId(room.id);
                                      setTempRoomNote(check.note || '');
                                      setTempRoomHasIssue(Boolean(check.hasIssue));
                                    }}
                                    className={cn(
                                      'text-[11px] inline-flex items-center gap-1 py-1 cursor-pointer',
                                      check.hasIssue
                                        ? 'text-rose-300 hover:text-rose-200'
                                        : 'text-[#94a3b8] hover:text-[#38bdf8]'
                                    )}
                                  >
                                    <MessageSquarePlus size={12} />
                                    {check.note || check.hasIssue ? 'Sửa ghi chú / báo lỗi' : 'Ghi chú / báo lỗi'}
                                  </button>
                                  {canManage && source === 'extra' && (
                                    <button
                                      type="button"
                                      onClick={() => toggleExtraCleaningRoom(room.id, effectiveWeekStart)}
                                      className="text-[11px] text-rose-400 hover:underline py-1 cursor-pointer"
                                    >
                                      Bỏ phòng này
                                    </button>
                                  )}
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-8 text-center text-sm text-[#94a3b8] space-y-2">
                    <p>
                      {activeDayScheduledRooms.length === 0
                        ? `Ngày ${formatDate(selectedWeekdayDateIso)} không có phòng nào trong danh mục vệ sinh hàng tuần.`
                        : statusFilter === 'pending'
                        ? `Tất cả các phòng trong ngày đều đã hoàn tất ${activeRoomSteps.length} hạng mục vệ sinh & kiểm tra bếp.`
                        : `Chưa có phòng nào hoàn tất đủ ${activeRoomSteps.length} hạng mục vệ sinh & kiểm tra bếp.`}
                    </p>
                    {canManage && activeDayScheduledRooms.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAddRoomPicker(true)}
                        className="text-xs text-[#38bdf8] underline font-medium cursor-pointer"
                      >
                        + Chọn phòng cần dọn phát sinh trong tuần
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Batch delete action bar for checklist items (Manager only) */}
          {canManage && (
            <BatchActionBar
              selectedCount={selectedItemIds.size}
              totalCount={filteredGeneralItems.length}
              onSelectAll={() => setSelectedItemIds(new Set(filteredGeneralItems.map(i => i.id)))}
              onClearSelection={() => setSelectedItemIds(new Set())}
              onDeleteSelected={handleBatchDeleteItems}
              itemLabel="công việc"
            />
          )}

          {/* SECTION 2-4: GIAO THÊM TRONG TUẦN, THƯỜNG NGÀY & CA TỐI, ĐỊNH KỲ */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {renderGroupCard('extra_today', true)}
            {renderGroupCard('daily_evening')}
            {renderGroupCard('periodic')}
          </div>
        </>
      )}

      {/* Mobile Sticky Quick Action Bar (Manager only) */}
      {canManage && weekSnapshot && !showAddForm && (
        <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 p-3 bg-[#0f172a]/95 backdrop-blur-md border-t border-white/10">
          <button
            type="button"
            onClick={() => openAddTaskForm('extra_today')}
            className="w-full h-11 rounded-xl bg-[#38bdf8] text-[#0f172a] font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <Plus size={18} />
            Thêm tác vụ giao riêng
          </button>
        </div>
      )}

      {/* Modal: Reset tuần (Manager only) */}
      {showResetModal && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="bg-[#1e293b] border border-white/10 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#0f172a]/60">
              <h3 className="text-base font-semibold text-[#f8fafc]">
                Reset checklist tuần {formatWeekRangeVi(effectiveWeekStart)}
              </h3>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="text-[#94a3b8] hover:text-[#f8fafc] p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm text-[#cbd5e1]">
              <div className="space-y-2 text-xs bg-[#0f172a]/70 border border-white/10 rounded-xl p-3.5 text-[#94a3b8]">
                <p className="text-[#f8fafc] font-medium">Thao tác này sẽ thực hiện:</p>
                <p>· Đưa trạng thái dọn phòng theo lịch tuần và đầu việc hằng ngày về Chưa làm.</p>
                <p>· Giữ nguyên lịch sử các tuần khác không bị ảnh hưởng.</p>
                <p>
                  · Giữ nguyên lịch sử chu kỳ của nhóm Định kỳ (Lau thang máy hằng tuần / Sân thượng 2 tuần/lần).
                </p>
              </div>

              {stats.extraCount > 0 && (
                <div className="space-y-2.5 text-xs">
                  <label className="flex items-center gap-2.5 cursor-pointer select-none min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={clearCompletedExtraOnReset}
                      disabled={clearAllExtraOnReset}
                      onChange={e => setClearCompletedExtraOnReset(e.target.checked)}
                      className="rounded border-white/20 bg-[#0f172a] text-[#38bdf8]"
                    />
                    <span>Xóa các tác vụ giao thêm đã hoàn thành</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer select-none min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={clearAllExtraOnReset}
                      onChange={e => setClearAllExtraOnReset(e.target.checked)}
                      className="rounded border-white/20 bg-[#0f172a] text-rose-500"
                    />
                    <span>Xóa toàn bộ tác vụ giao thêm của tuần này</span>
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => setShowResetModal(false)}
                  className="min-h-[42px]"
                >
                  Hủy
                </Button>
                <Button
                  disabled={isResetting}
                  onClick={handleConfirmReset}
                  className="min-h-[42px]"
                >
                  <RotateCcw size={15} className="mr-1.5" />
                  {isResetting ? 'Đang reset...' : 'Xác nhận Reset'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
