import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  RotateCcw,
  Plus,
  Pencil,
  Trash2,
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
} from 'lucide-react';
import { useAppContext } from '../lib/context';
import { Button } from './ui';
import {
  cn,
  DAILY_CHECKLIST_GROUPS,
  DailyChecklistGroupId,
  DailyChecklistItem,
  formatDate,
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

function formatTimeHHMM(isoStr?: string): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function formatTodayHeading(dateStr: string): string {
  const d = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  if (isNaN(d.getTime())) return formatDate(dateStr);
  return d.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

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
    dailyChecklist,
    toggleDailyChecklistItem,
    updateDailyChecklistItem,
    addDailyChecklistItem,
    deleteDailyChecklistItem,
    resetDailyChecklist,
  } = useAppContext();

  const canTick = role === 'technician' || role === 'landlord';
  const isLandlord = role === 'landlord';

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Quick Add / Edit Ad-Hoc Task Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingExtraId, setEditingExtraId] = useState<string | null>(null);
  const [extraTitle, setExtraTitle] = useState('');
  const [extraArea, setExtraArea] = useState('');
  const [extraTimeHint, setExtraTimeHint] = useState('');
  const [extraNote, setExtraNote] = useState('');
  const [extraFormError, setExtraFormError] = useState<string | null>(null);

  // Room Picker popover/panel for "Dọn phòng & Thiết bị"
  const [roomPickerItemId, setRoomPickerItemId] = useState<string | null>(null);

  // Inline Note / Fault editor (for kitchen checks or any item)
  const [noteEditorItemId, setNoteEditorItemId] = useState<string | null>(null);
  const [tempNote, setTempNote] = useState('');
  const [tempHasIssue, setTempHasIssue] = useState(false);

  // Reset confirmation modal
  const [showResetModal, setShowResetModal] = useState(false);
  const [clearCompletedExtraOnReset, setClearCompletedExtraOnReset] = useState(true);
  const [clearAllExtraOnReset, setClearAllExtraOnReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3200);
  };

  const items = dailyChecklist?.items || [];
  const activeDate = dailyChecklist?.activeDate || new Date().toISOString().split('T')[0];

  const stats = useMemo(() => {
    const total = items.length;
    const completed = items.filter(i => i.isCompleted).length;
    const pending = total - completed;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    const issueCount = items.filter(i => i.hasIssue).length;
    const extraCount = items.filter(i => i.groupId === 'extra_today').length;
    return { total, completed, pending, percent, issueCount, extraCount };
  }, [items]);

  const sortedRooms = useMemo(() => {
    return [...rooms].sort((a, b) => a.number.localeCompare(b.number, 'vi', { numeric: true }));
  }, [rooms]);

  const currentHour = new Date().getHours();

  const openAddExtraForm = () => {
    setEditingExtraId(null);
    setExtraTitle('');
    setExtraArea('');
    setExtraTimeHint('');
    setExtraNote('');
    setExtraFormError(null);
    setShowAddForm(true);
  };

  const openEditExtraForm = (item: DailyChecklistItem) => {
    setEditingExtraId(item.id);
    setExtraTitle(item.title);
    setExtraArea(item.roomOrArea || '');
    setExtraTimeHint(item.timeHint || '');
    setExtraNote(item.note || '');
    setExtraFormError(null);
    setShowAddForm(true);
  };

  const handleSaveExtraTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = extraTitle.trim();
    if (!cleanTitle) {
      setExtraFormError('Vui lòng nhập tên công việc giao thêm.');
      return;
    }

    if (editingExtraId) {
      await updateDailyChecklistItem(editingExtraId, {
        title: cleanTitle,
        roomOrArea: extraArea.trim() || undefined,
        timeHint: extraTimeHint.trim() || undefined,
        note: extraNote.trim() || undefined,
      });
      showFeedback('Đã cập nhật tác vụ giao thêm.');
    } else {
      await addDailyChecklistItem({
        id: `dc-extra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        groupId: 'extra_today',
        title: cleanTitle,
        recurrence: 'once',
        roomOrArea: extraArea.trim() || undefined,
        timeHint: extraTimeHint.trim() || undefined,
        note: extraNote.trim() || undefined,
        isCompleted: false,
        createdAt: new Date().toISOString(),
      });
      showFeedback('Đã thêm tác vụ giao riêng vào danh sách hôm nay.');
    }
    setShowAddForm(false);
    setEditingExtraId(null);
  };

  const handleToggleRoomOnItem = async (item: DailyChecklistItem, roomNumber: string) => {
    const current = item.appliedRooms || [];
    const exists = current.includes(roomNumber);
    const next = exists
      ? current.filter(r => r !== roomNumber)
      : [...current, roomNumber].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    await updateDailyChecklistItem(item.id, { appliedRooms: next });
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
    await updateDailyChecklistItem(item.id, {
      note: tempNote.trim() || undefined,
      hasIssue: tempHasIssue,
    });
    setNoteEditorItemId(null);
    showFeedback(
      tempHasIssue
        ? `Đã ghi nhận cảnh báo lỗi cho "${item.title}".`
        : `Đã lưu ghi chú cho "${item.title}".`
    );
  };

  const handleConfirmReset = async () => {
    setIsResetting(true);
    try {
      await resetDailyChecklist({
        clearCompletedExtra: clearCompletedExtraOnReset,
        clearAllExtra: clearAllExtraOnReset,
      });
      setShowResetModal(false);
      showFeedback('Đã reset checklist cho ngày mới (giữ nguyên các đầu việc lặp lại & định kỳ).');
    } finally {
      setIsResetting(false);
    }
  };

  const renderGroupCard = (groupId: DailyChecklistGroupId, fullWidth = false) => {
    const groupMeta = DAILY_CHECKLIST_GROUPS.find(g => g.id === groupId);
    if (!groupMeta) return null;

    const GroupIcon = getGroupIcon(groupId);
    const groupAllItems = items.filter(i => i.groupId === groupId);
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
        {/* Group Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-white/10 bg-[#0f172a]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#38bdf8]/10 text-[#38bdf8] flex items-center justify-center shrink-0 mt-0.5">
              <GroupIcon size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-[#f8fafc]">{groupMeta.title}</h2>
                <span className="text-xs font-mono tabular-nums text-[#94a3b8]">
                  <span aria-hidden="true">· </span>
                  {groupCompletedCount}/{groupAllItems.length} xong
                </span>
              </div>
              <p className="text-xs text-[#94a3b8] mt-0.5">{groupMeta.subtitle}</p>
            </div>
          </div>

          {groupId === 'extra_today' && isLandlord && (
            <Button
              size="sm"
              onClick={openAddExtraForm}
              className="whitespace-nowrap shrink-0 self-start sm:self-center min-h-[40px]"
            >
              <Plus size={15} className="mr-1.5" />
              Thêm tác vụ giao riêng hôm nay
            </Button>
          )}
        </div>

        {/* Checklist Items */}
        <div className="divide-y divide-white/10">
          {visibleGroupItems.map(item => {
            const isNightAlert =
              item.id === 'dc-night-patrol' && !item.isCompleted && currentHour >= 22;
            const isRoomPickerOpen = roomPickerItemId === item.id;
            const isNoteEditorOpen = noteEditorItemId === item.id;

            return (
              <div
                key={item.id}
                className={cn(
                  'transition-colors',
                  item.isCompleted ? 'bg-emerald-500/[0.04]' : 'hover:bg-white/[0.02]'
                )}
              >
                <div className="px-4 sm:px-5 py-3.5 flex items-start gap-3">
                  {/* Large 44x44px touch target checkbox button */}
                  <button
                    type="button"
                    disabled={!canTick}
                    onClick={() => toggleDailyChecklistItem(item.id)}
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

                  {/* Main Task Body (also tappable for fast mobile check) */}
                  <div className="flex-1 min-w-0 pt-0.5">
                    <button
                      type="button"
                      disabled={!canTick}
                      onClick={() => toggleDailyChecklistItem(item.id)}
                      className="text-left w-full focus:outline-none group"
                    >
                      <div
                        className={cn(
                          'text-sm sm:text-[15px] font-medium leading-snug transition-colors',
                          item.isCompleted
                            ? 'text-[#94a3b8] line-through'
                            : 'text-[#f8fafc] group-hover:text-[#38bdf8]'
                        )}
                      >
                        {item.title}
                      </div>

                      {/* Unboxed clean metadata line with · separators */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94a3b8] mt-1.5">
                        {item.isCompleted ? (
                          <span className="text-emerald-400 font-medium inline-flex items-center gap-1">
                            <CheckCircle2 size={12} />
                            Đã hoàn thành
                            {item.completedAt ? ` lúc ${formatTimeHHMM(item.completedAt)}` : ''}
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

                        {item.roomOrArea && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-[#cbd5e1]">
                              <Home size={12} />
                              {item.roomOrArea}
                            </span>
                          </>
                        )}

                        {item.appliedRooms && item.appliedRooms.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#38bdf8] font-medium">
                              Phòng: {item.appliedRooms.map(r => `P.${r}`).join(', ')}
                            </span>
                          </>
                        )}

                        {item.groupId === 'periodic' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{getPeriodicStatusText(item, activeDate)}</span>
                          </>
                        )}
                      </div>
                    </button>

                    {/* Note / Issue display */}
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

                    {/* Action strip for secondary task tools */}
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      {groupId === 'cleaning_devices' && canTick && (
                        <button
                          type="button"
                          onClick={() =>
                            setRoomPickerItemId(isRoomPickerOpen ? null : item.id)
                          }
                          className={cn(
                            'inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border transition-colors min-h-[36px]',
                            isRoomPickerOpen
                              ? 'bg-[#38bdf8]/15 border-[#38bdf8]/40 text-[#38bdf8]'
                              : 'bg-[#0f172a]/70 border-white/10 text-[#cbd5e1] hover:text-[#f8fafc]'
                          )}
                        >
                          <Home size={13} />
                          {item.appliedRooms && item.appliedRooms.length > 0
                            ? `Đổi phòng (${item.appliedRooms.length})`
                            : 'Chọn phòng đang dọn'}
                        </button>
                      )}

                      {(groupId === 'kitchen_check' || groupId === 'daily_evening' || groupId === 'cleaning_devices') &&
                        canTick && (
                          <button
                            type="button"
                            onClick={() => handleOpenNoteEditor(item)}
                            className={cn(
                              'inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border transition-colors min-h-[36px]',
                              item.hasIssue
                                ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                                : isNoteEditorOpen
                                ? 'bg-[#38bdf8]/15 border-[#38bdf8]/40 text-[#38bdf8]'
                                : 'bg-[#0f172a]/70 border-white/10 text-[#94a3b8] hover:text-[#f8fafc]'
                            )}
                          >
                            <MessageSquarePlus size={13} />
                            {item.note || item.hasIssue ? 'Sửa ghi chú / lỗi' : 'Ghi chú lỗi'}
                          </button>
                        )}

                      {groupId === 'extra_today' && isLandlord && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditExtraForm(item)}
                            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-[#0f172a]/70 border border-white/10 text-[#38bdf8] hover:bg-[#38bdf8]/10 min-h-[36px]"
                          >
                            <Pencil size={12} />
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteDailyChecklistItem(item.id);
                              showFeedback(`Đã xóa tác vụ "${item.title}".`);
                            }}
                            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-[#0f172a]/70 border border-white/10 text-rose-400 hover:bg-rose-500/10 min-h-[36px]"
                          >
                            <Trash2 size={12} />
                            Xóa
                          </button>
                        </>
                      )}
                    </div>

                    {/* Expandable Room Picker for Dọn phòng & Thiết bị */}
                    {isRoomPickerOpen && (
                      <div className="mt-3 p-3 rounded-xl bg-[#0f172a] border border-white/10 space-y-2">
                        <div className="flex items-center justify-between text-xs text-[#94a3b8]">
                          <span>Chạm để chọn các phòng đang thực hiện:</span>
                          <button
                            type="button"
                            onClick={() => setRoomPickerItemId(null)}
                            className="text-[#38bdf8] font-medium px-2 py-0.5"
                          >
                            Xong
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {sortedRooms.map(r => {
                            const selected = (item.appliedRooms || []).includes(r.number);
                            return (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => handleToggleRoomOnItem(item, r.number)}
                                className={cn(
                                  'px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-colors min-h-[38px]',
                                  selected
                                    ? 'bg-[#38bdf8] text-[#0f172a] border-[#38bdf8] font-bold'
                                    : 'bg-[#1e293b] text-[#cbd5e1] border-white/10 hover:border-[#38bdf8]/50'
                                )}
                              >
                                P.{r.number}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Expandable Quick Fault / Note Editor */}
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
                ? groupId === 'extra_today'
                  ? 'Chưa có tác vụ giao thêm nào hôm nay.'
                  : 'Chưa có đầu việc trong nhóm này.'
                : statusFilter === 'pending'
                ? 'Nhóm này đã hoàn thành toàn bộ công việc hôm nay.'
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
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-300/80 hover:text-emerald-200 p-1"
            aria-label="Đóng thông báo"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Daily Progress & Quick Controls Summary Card */}
      <div className="bg-[#1e293b]/85 border border-white/10 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-[#38bdf8] font-medium">
              <CalendarClock size={14} />
              <span className="capitalize">{formatTodayHeading(activeDate)}</span>
              {dailyChecklist?.lastResetAt && (
                <>
                  <span aria-hidden="true" className="text-[#64748b]">·</span>
                  <span className="text-[#94a3b8]">
                    Reset lúc {formatTimeHHMM(dailyChecklist.lastResetAt)}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#f8fafc]">
              Checklist Công Việc Kỹ Thuật Viên Hằng Ngày
            </h2>
            <p className="text-xs sm:text-sm text-[#94a3b8]">
              {stats.pending === 0 && stats.total > 0
                ? 'Toàn bộ công việc trong ngày đã được xác nhận hoàn thành.'
                : `Còn ${stats.pending} đầu việc cần kiểm tra & xác nhận trong ngày${
                    stats.issueCount > 0 ? ` · ${stats.issueCount} mục đang ghi nhận lỗi` : ''
                  }.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isLandlord && (
              <Button
                onClick={openAddExtraForm}
                className="min-h-[44px] px-4 whitespace-nowrap shrink-0"
              >
                <Plus size={16} className="mr-1.5" />
                Thêm tác vụ giao riêng hôm nay
              </Button>
            )}
            {canTick && (
              <Button
                variant="outline"
                onClick={() => setShowResetModal(true)}
                className="min-h-[44px] px-4 border-white/15 text-[#f8fafc] hover:bg-[#334155] whitespace-nowrap shrink-0"
              >
                <RotateCcw size={15} className="mr-1.5" />
                Reset cho ngày mới
              </Button>
            )}
          </div>
        </div>

        {/* Daily Progress Bar */}
        <div className="bg-[#0f172a]/70 border border-white/10 rounded-xl p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="font-medium text-[#e2e8f0]">
              Tiến độ hoàn thành trong ngày:{' '}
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
                  'px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]',
                  statusFilter === tab.id
                    ? 'bg-[#38bdf8] text-[#0f172a] font-semibold'
                    : 'text-[#94a3b8] hover:text-[#f8fafc]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {!isLandlord && (
            <p className="text-xs text-[#94a3b8]">
              Chạm vào ô vuông hoặc tên công việc để xác nhận hoàn thành nhanh.
            </p>
          )}
        </div>
      </div>

      {/* Inline Quick Form: + Thêm tác vụ giao riêng hôm nay */}
      {showAddForm && isLandlord && (
        <form
          onSubmit={handleSaveExtraTask}
          className="bg-[#1e293b] border border-[#38bdf8]/50 rounded-2xl p-4 sm:p-6 space-y-4 shadow-lg"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#f8fafc]">
                {editingExtraId
                  ? 'Chỉnh sửa tác vụ giao thêm'
                  : '+ Thêm tác vụ giao riêng hôm nay'}
              </h3>
              <p className="text-xs text-[#94a3b8] mt-0.5">
                Hiển thị ngay vào nhóm Giao thêm trong ngày cho kỹ thuật viên thực hiện.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-2 text-[#94a3b8] hover:text-[#f8fafc]"
              aria-label="Đóng biểu mẫu"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="md:col-span-2">
              <label className="block text-xs text-[#94a3b8] mb-1">
                Tên công việc cần giao *
              </label>
              <input
                type="text"
                autoFocus
                value={extraTitle}
                onChange={e => {
                  setExtraTitle(e.target.value);
                  setExtraFormError(null);
                }}
                placeholder="VD: Kiểm tra vòi sen phòng 401 hoặc thay bóng đèn hành lang tầng 3"
                className="w-full bg-[#0f172a] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8] min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#94a3b8] mb-1">
                Khung giờ / Hạn xong (tùy chọn)
              </label>
              <input
                type="text"
                value={extraTimeHint}
                onChange={e => setExtraTimeHint(e.target.value)}
                placeholder="VD: 15:00 hoặc Trước 18h"
                className="w-full bg-[#0f172a] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8] min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#94a3b8] mb-1">
                Phòng / Khu vực (tùy chọn)
              </label>
              <input
                type="text"
                value={extraArea}
                onChange={e => setExtraArea(e.target.value)}
                placeholder="VD: Phòng 401, Hành lang..."
                className="w-full bg-[#0f172a] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-[#f8fafc] placeholder-[#64748b] focus:outline-none focus:border-[#38bdf8] min-h-[44px]"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {sortedRooms.slice(0, 6).map(r => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setExtraArea(`Phòng ${r.number}`)}
                    className={cn(
                      'px-2 py-1 rounded text-[11px] font-mono border transition-colors',
                      extraArea === `Phòng ${r.number}`
                        ? 'bg-[#38bdf8]/20 border-[#38bdf8]/50 text-[#38bdf8]'
                        : 'bg-[#0f172a] border-white/10 text-[#94a3b8] hover:text-[#f8fafc]'
                    )}
                  >
                    P.{r.number}
                  </button>
                ))}
                {COMMON_AREAS.slice(0, 3).map(area => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setExtraArea(area)}
                    className={cn(
                      'px-2 py-1 rounded text-[11px] border transition-colors',
                      extraArea === area
                        ? 'bg-[#38bdf8]/20 border-[#38bdf8]/50 text-[#38bdf8]'
                        : 'bg-[#0f172a] border-white/10 text-[#94a3b8] hover:text-[#f8fafc]'
                    )}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs text-[#94a3b8] mb-1">
                Ghi chú chi tiết (tùy chọn)
              </label>
              <input
                type="text"
                value={extraNote}
                onChange={e => setExtraNote(e.target.value)}
                placeholder="Hướng dẫn thao tác hoặc lưu ý cho kỹ thuật viên..."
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
              {editingExtraId ? 'Lưu cập nhật' : 'Lưu tác vụ hôm nay'}
            </Button>
          </div>
        </form>
      )}

      {/* Checklist Groups Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Highlight "Giao thêm trong ngày" across full width when items exist or landlord wants quick view */}
        {renderGroupCard('extra_today', true)}
        {renderGroupCard('cleaning_devices')}
        {renderGroupCard('kitchen_check')}
        {renderGroupCard('daily_evening')}
        {renderGroupCard('periodic')}
      </div>

      {/* Mobile Sticky Quick Action Bar (only on small screens, compact <= 10% viewport height) */}
      {isLandlord && !showAddForm && (
        <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 p-3 bg-[#0f172a]/95 backdrop-blur-md border-t border-white/10">
          <button
            type="button"
            onClick={openAddExtraForm}
            className="w-full h-11 rounded-xl bg-[#38bdf8] text-[#0f172a] font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <Plus size={18} />
            Thêm tác vụ giao riêng hôm nay
          </button>
        </div>
      )}

      {/* Modal: Reset cho ngày mới */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="bg-[#1e293b] border border-white/10 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#0f172a]/60">
              <h3 className="text-base font-semibold text-[#f8fafc]">Reset checklist cho ngày mới</h3>
              <button
                onClick={() => setShowResetModal(false)}
                className="text-[#94a3b8] hover:text-[#f8fafc] p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm text-[#cbd5e1]">
              <div className="space-y-2 text-xs bg-[#0f172a]/70 border border-white/10 rounded-xl p-3.5 text-[#94a3b8]">
                <p className="text-[#f8fafc] font-medium">Thao tác này sẽ thực hiện:</p>
                <p>· Đưa toàn bộ đầu việc hằng ngày về trạng thái Chưa làm.</p>
                <p>· Giữ nguyên danh sách công việc lặp lại mặc định.</p>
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
                    <span>Xóa các tác vụ giao thêm trong ngày đã hoàn thành</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer select-none min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={clearAllExtraOnReset}
                      onChange={e => setClearAllExtraOnReset(e.target.checked)}
                      className="rounded border-white/20 bg-[#0f172a] text-rose-500"
                    />
                    <span>Xóa toàn bộ tác vụ giao thêm của ngày cũ</span>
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
                  {isResetting ? 'Đang reset...' : 'Xác nhận Reset ngày mới'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
