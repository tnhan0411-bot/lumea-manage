import React, { useState } from 'react';
import { useAppContext } from '../lib/context';
import { Button, Badge, EditableText, InlineDeleteControl, BatchActionBar, ResponsiveTableContainer } from './ui';
import { BarChart3, Calculator, Plus, AlertTriangle, X, Edit2, CheckCircle2 } from 'lucide-react';
import { ElectricityRecord, cn, formatVND } from '../lib/utils';
import { ElectricityReport } from './ElectricityReport';

export function Electricity() {
  const {
    role,
    rooms,
    electricityRecords,
    addElectricityRecord,
    updateElectricityRecord,
    deleteElectricityRecord,
    deleteElectricityRecordsBatch,
    payElectricity,
    getUiTitle,
    updateUiTitle,
  } = useAppContext();

  const isLandlord = role === 'landlord';
  const [activeTab, setActiveTab] = useState<'pending' | 'history' | 'report'>('pending');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tempInitMeter, setTempInitMeter] = useState<string>('');
  const [tempFinalMeter, setTempFinalMeter] = useState<string>('');
  const [editWarning, setEditWarning] = useState<string | null>(null);

  // Full Create/Edit modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [modalEditingId, setModalEditingId] = useState<string | null>(null);
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [newRoomId, setNewRoomId] = useState<string>(rooms[0]?.id || '');
  const [newMonth, setNewMonth] = useState<string>(currentMonth);
  const [newInitMeter, setNewInitMeter] = useState<string>('0');
  const [newFinalMeter, setNewFinalMeter] = useState<string>('');
  const [newUnitPrice, setNewUnitPrice] = useState<string>('4000');
  const [newStatus, setNewStatus] = useState<'pending' | 'paid'>('pending');
  const [newPayMethod, setNewPayMethod] = useState<'cash' | 'transfer'>('transfer');
  const [newPayDate, setNewPayDate] = useState<string>(now.toISOString().split('T')[0]);
  const [createError, setCreateError] = useState<string | null>(null);

  // Inline payment confirm & batch selection
  const [confirmPayId, setConfirmPayId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const handleEdit = (record: ElectricityRecord) => {
    setEditingId(record.id);
    setTempInitMeter(String(record.initialMeter ?? 0));
    setTempFinalMeter(
      record.finalMeter !== undefined && record.finalMeter !== null ? String(record.finalMeter) : ''
    );
    setEditWarning(null);
  };

  const handleOpenEditModal = (record: ElectricityRecord) => {
    const computedUsage =
      record.finalMeter !== undefined && record.finalMeter !== null
        ? Math.max(0, record.finalMeter - record.initialMeter)
        : record.usage || 0;
    const derivedUnitPrice =
      computedUsage > 0 && record.cost > 0 ? Math.round(record.cost / computedUsage) : 4000;
    setModalEditingId(record.id);
    setNewRoomId(record.roomId);
    setNewMonth(record.month);
    setNewInitMeter(String(record.initialMeter ?? 0));
    setNewFinalMeter(
      record.finalMeter !== undefined && record.finalMeter !== null ? String(record.finalMeter) : ''
    );
    setNewUnitPrice(String(derivedUnitPrice));
    setNewStatus(record.status);
    setNewPayMethod(record.paymentMethod || 'transfer');
    setNewPayDate(record.paymentDate || new Date().toISOString().split('T')[0]);
    setCreateError(null);
    setShowCreateModal(true);
  };

  const handleJumpToEditFromReport = (record: ElectricityRecord) => {
    setActiveTab(record.status === 'paid' ? 'history' : 'pending');
    handleOpenEditModal(record);
  };

  const handleSave = async (record: ElectricityRecord) => {
    const init = Number(tempInitMeter);
    const hasFinal = tempFinalMeter.trim() !== '';
    const final = hasFinal ? Number(tempFinalMeter) : undefined;

    if (Number.isNaN(init) || (final !== undefined && Number.isNaN(final))) {
      setEditWarning('Vui lòng nhập chỉ số điện hợp lệ.');
      return;
    }

    if (final !== undefined && final < init) {
      setEditWarning('Cảnh báo: Chỉ số điện cuối không thể nhỏ hơn chỉ số điện đầu.');
      return;
    }

    const usage = final !== undefined ? Math.round((final - init) * 100) / 100 : 0;
    const prevUsage =
      record.finalMeter !== undefined && record.finalMeter !== null
        ? Math.max(0, record.finalMeter - record.initialMeter)
        : record.usage || 0;
    const unitPrice = prevUsage > 0 && record.cost > 0 ? Math.round(record.cost / prevUsage) : 4000;
    const cost = Math.round(usage * unitPrice);

    await updateElectricityRecord(record.id, {
      initialMeter: init,
      finalMeter: final,
      usage,
      cost,
    });
    setEditingId(null);
    setEditWarning(null);
    showFeedback('Đã cập nhật chỉ số điện.');
  };

  const handleGenerateMonth = async () => {
    const occupiedRooms = rooms.filter(r => r.status === 'occupied');
    let addedCount = 0;
    for (const room of occupiedRooms) {
      const hasRecord = electricityRecords.some(
        e => e.roomId === room.id && e.month === currentMonth
      );
      if (!hasRecord) {
        const lastRecords = electricityRecords
          .filter(e => e.roomId === room.id)
          .sort((a, b) => b.month.localeCompare(a.month));
        const lastMeter =
          lastRecords.length > 0 && lastRecords[0].finalMeter
            ? lastRecords[0].finalMeter
            : room.initialElectricityMeter || 0;

        await addElectricityRecord({
          id: `elec-${room.id}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          roomId: room.id,
          month: currentMonth,
          initialMeter: lastMeter,
          usage: 0,
          cost: 0,
          status: 'pending',
        });
        addedCount += 1;
      }
    }
    if (addedCount > 0) {
      showFeedback(`Đã khởi tạo chỉ số điện tháng ${currentMonth} cho ${addedCount} phòng.`);
    }
  };

  const handleOpenCreateModal = () => {
    const defaultRoomId = rooms[0]?.id || '';
    const lastForRoom = electricityRecords
      .filter(e => e.roomId === defaultRoomId)
      .sort((a, b) => b.month.localeCompare(a.month))[0];
    setModalEditingId(null);
    setNewRoomId(defaultRoomId);
    setNewMonth(currentMonth);
    setNewInitMeter(
      String(
        lastForRoom?.finalMeter ??
          rooms.find(r => r.id === defaultRoomId)?.initialElectricityMeter ??
          0
      )
    );
    setNewFinalMeter('');
    setNewUnitPrice('4000');
    setNewStatus('pending');
    setNewPayMethod('transfer');
    setNewPayDate(new Date().toISOString().split('T')[0]);
    setCreateError(null);
    setShowCreateModal(true);
  };

  const handleSaveModalRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomId || !newMonth) {
      setCreateError('Vui lòng chọn phòng và kỳ ghi điện.');
      return;
    }
    const init = Number(newInitMeter);
    const hasFinal = newFinalMeter.trim() !== '';
    const final = hasFinal ? Number(newFinalMeter) : undefined;
    const unitPrice = Math.max(0, Number(newUnitPrice) || 4000);
    if (Number.isNaN(init) || (final !== undefined && Number.isNaN(final))) {
      setCreateError('Chỉ số điện phải là số hợp lệ.');
      return;
    }
    if (final !== undefined && final < init) {
      setCreateError('Cảnh báo: Chỉ số điện cuối nhỏ hơn chỉ số điện đầu. Vui lòng kiểm tra lại.');
      return;
    }

    const usage = final !== undefined ? Math.round((final - init) * 100) / 100 : 0;
    const cost = Math.round(usage * unitPrice);

    if (modalEditingId) {
      await updateElectricityRecord(modalEditingId, {
        roomId: newRoomId,
        month: newMonth,
        initialMeter: init,
        finalMeter: final,
        usage,
        cost,
        status: newStatus,
        paymentMethod: newStatus === 'paid' ? newPayMethod : undefined,
        paymentDate: newStatus === 'paid' ? newPayDate : undefined,
      });
      showFeedback('Đã cập nhật bản ghi tiền điện.');
    } else {
      await addElectricityRecord({
        id: `elec-${newRoomId}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        roomId: newRoomId,
        month: newMonth,
        initialMeter: init,
        finalMeter: final,
        usage,
        cost,
        status: newStatus,
        ...(newStatus === 'paid'
          ? { paymentMethod: newPayMethod, paymentDate: newPayDate }
          : {}),
      });
      showFeedback('Đã thêm bản ghi chỉ số điện mới.');
    }
    setShowCreateModal(false);
  };

  const displayRecords =
    activeTab === 'pending'
      ? electricityRecords.filter(e => e.status === 'pending')
      : electricityRecords.filter(e => e.status === 'paid');

  const [selectedMethod, setSelectedMethod] = useState<Record<string, 'cash' | 'transfer'>>({});
  const [selectedPaymentDate, setSelectedPaymentDate] = useState<Record<string, string>>({});

  const handleConfirmLandlordPay = async (id: string) => {
    const method = selectedMethod[id] || 'transfer';
    const payDate = selectedPaymentDate[id] || new Date().toISOString().split('T')[0];
    await payElectricity(id, method, payDate);
    setConfirmPayId(null);
    showFeedback(`Đã xác nhận thu tiền điện (${method === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'}).`);
  };

  const unrecordedRooms = rooms.filter(
    room =>
      room.status === 'occupied' &&
      !electricityRecords.some(e => e.roomId === room.id && e.month === currentMonth)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#f8fafc]">
            <EditableText
              value={getUiTitle('electricity.title', 'Quản lý Tiền Điện')}
              onSave={val => updateUiTitle('electricity.title', val)}
              canEdit={isLandlord}
              editTooltip="Đổi tiêu đề Quản lý Tiền Điện"
            />
          </h1>
          <div className="text-[#94a3b8] text-sm mt-0.5">
            <EditableText
              value={getUiTitle(
                'electricity.subtitle',
                'Nhập, theo dõi chỉ số điện và phân tích mức tiêu thụ điện theo từng phòng.'
              )}
              onSave={val => updateUiTitle('electricity.subtitle', val)}
              canEdit={isLandlord}
              editTooltip="Chỉnh sửa mô tả"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLandlord && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleOpenCreateModal}
              className="whitespace-nowrap shrink-0 border-white/15 text-[#f8fafc] hover:bg-[#334155] cursor-pointer"
            >
              <Plus size={15} className="mr-1.5" />
              Ghi chỉ số mới
            </Button>
          )}
          {isLandlord && unrecordedRooms.length > 0 && (
            <Button
              size="sm"
              onClick={handleGenerateMonth}
              className="bg-[#10b981] text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calculator size={15} className="mr-1.5" />
              Khởi tạo tháng {currentMonth} ({unrecordedRooms.length} phòng)
            </Button>
          )}
        </div>
      </div>

      {feedbackMsg && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs sm:text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={15} />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-300/80 hover:text-emerald-200 p-1 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex items-center gap-6 border-b border-[#334155] overflow-x-auto">
        <button
          onClick={() => {
            setActiveTab('pending');
            setSelectedIds([]);
          }}
          className={cn(
            'pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer',
            activeTab === 'pending'
              ? 'border-[#38bdf8] text-[#38bdf8]'
              : 'border-transparent text-[#94a3b8] hover:text-[#f8fafc]'
          )}
        >
          Đang chờ thu ({electricityRecords.filter(e => e.status === 'pending').length})
        </button>
        <button
          onClick={() => {
            setActiveTab('history');
            setSelectedIds([]);
          }}
          className={cn(
            'pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer',
            activeTab === 'history'
              ? 'border-[#38bdf8] text-[#38bdf8]'
              : 'border-transparent text-[#94a3b8] hover:text-[#f8fafc]'
          )}
        >
          Lịch sử thu điện ({electricityRecords.filter(e => e.status === 'paid').length})
        </button>
        <button
          onClick={() => {
            setActiveTab('report');
            setSelectedIds([]);
          }}
          className={cn(
            'pb-3 text-sm font-medium border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer',
            activeTab === 'report'
              ? 'border-[#38bdf8] text-[#38bdf8]'
              : 'border-transparent text-[#94a3b8] hover:text-[#f8fafc]'
          )}
        >
          <BarChart3 size={15} />
          Báo cáo &amp; Phân tích điện
        </button>
      </div>

      {activeTab === 'report' ? (
        <ElectricityReport onJumpToEdit={handleJumpToEditFromReport} />
      ) : (
        <div className="space-y-3">
          {isLandlord && (
            <BatchActionBar
              selectedCount={selectedIds.length}
              totalCount={displayRecords.length}
              onSelectAll={() => setSelectedIds(displayRecords.map(r => r.id))}
              onClearSelection={() => setSelectedIds([])}
              onDeleteSelected={async () => {
                const count = selectedIds.length;
                await deleteElectricityRecordsBatch(selectedIds);
                setSelectedIds([]);
                showFeedback(`Đã xóa ${count} bản ghi tiền điện.`);
              }}
              itemLabel="bản ghi tiền điện"
            />
          )}

          <div className="bg-[#1e293b] rounded-xl border border-[#334155] overflow-hidden">
            <ResponsiveTableContainer>
              <table className="w-full min-w-[740px] text-left text-xs sm:text-sm whitespace-nowrap">
                <thead className="bg-[#0f172a] uppercase text-[#94a3b8] text-xs tracking-wider border-b border-[#334155]">
                  <tr>
                    <th className="sticky left-0 z-20 bg-[#0f172a] px-3 py-3 sm:px-5 sm:py-4 font-medium border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">
                      <div className="flex items-center gap-2">
                        {isLandlord && (
                          <input
                            type="checkbox"
                            checked={
                              displayRecords.length > 0 &&
                              displayRecords.every(r => selectedIds.includes(r.id))
                            }
                            onChange={e =>
                              setSelectedIds(e.target.checked ? displayRecords.map(r => r.id) : [])
                            }
                            aria-label="Chọn tất cả bản ghi"
                            className="w-4 h-4 rounded border-white/20 bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                          />
                        )}
                        <span>Phòng</span>
                      </div>
                    </th>
                    <th className="px-3 py-3 sm:px-6 sm:py-4 font-medium">Tháng</th>
                    <th className="px-3 py-3 sm:px-6 sm:py-4 font-medium">Chỉ số đầu/cuối</th>
                    <th className="px-3 py-3 sm:px-6 sm:py-4 font-medium">Tiêu thụ / Thành tiền</th>
                    <th className="px-3 py-3 sm:px-6 sm:py-4 font-medium">Trạng thái</th>
                    <th className="px-3 py-3 sm:px-6 sm:py-4 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#334155]/50">
                  {displayRecords.map(record => {
                    const room = rooms.find(r => r.id === record.roomId);
                    const isChecked = selectedIds.includes(record.id);
                    const isConfirmingPay = confirmPayId === record.id;
                    return (
                      <tr
                        key={record.id}
                        className={cn(
                          'transition-colors',
                          isChecked ? 'bg-[#38bdf8]/5' : 'hover:bg-[#334155]/30'
                        )}
                      >
                        <td
                          className={cn(
                            'sticky left-0 z-10 px-3 py-3 sm:px-5 sm:py-4 font-semibold text-[#f8fafc] border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]',
                            isChecked ? 'bg-[#172b3d]' : 'bg-[#1e293b]'
                          )}
                        >
                          <div className="flex items-center gap-2">
                            {isLandlord && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() =>
                                  setSelectedIds(prev =>
                                    prev.includes(record.id)
                                      ? prev.filter(id => id !== record.id)
                                      : [...prev, record.id]
                                  )
                                }
                                aria-label={`Chọn Phòng ${room?.number || record.roomId}`}
                                className="w-4 h-4 rounded border-white/20 bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                              />
                            )}
                            <span>Phòng {room?.number || record.roomId}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 sm:px-6 sm:py-4 font-bold font-mono tabular-nums">
                          Tháng {record.month}
                        </td>
                        <td className="px-3 py-3 sm:px-6 sm:py-4">
                        {editingId === record.id ? (
                          <div className="flex flex-col gap-2 bg-[#0f172a] p-2.5 rounded border border-[#334155] max-w-[230px] whitespace-normal">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-[#94a3b8]">Số đầu:</span>
                              <input
                                type="number"
                                step="any"
                                className="w-24 bg-[#1e293b] rounded px-2 py-1 text-xs text-white font-mono"
                                value={tempInitMeter}
                                onChange={e => {
                                  setTempInitMeter(e.target.value);
                                  setEditWarning(null);
                                }}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-[#94a3b8]">Số cuối:</span>
                              <input
                                type="number"
                                step="any"
                                className="w-24 bg-[#1e293b] border border-[#38bdf8] rounded px-2 py-1 text-xs text-white font-mono"
                                value={tempFinalMeter}
                                onChange={e => {
                                  setTempFinalMeter(e.target.value);
                                  setEditWarning(null);
                                }}
                              />
                            </div>
                            {editWarning && (
                              <p className="text-[11px] text-rose-400 flex items-start gap-1">
                                <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                                <span>{editWarning}</span>
                              </p>
                            )}
                            <div className="flex justify-end gap-2 mt-1">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 text-[10px]"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditWarning(null);
                                }}
                              >
                                Hủy
                              </Button>
                              <Button
                                size="sm"
                                className="h-6 text-[10px]"
                                onClick={() => handleSave(record)}
                              >
                                Lưu
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col text-sm group">
                            <span className="font-mono tabular-nums">
                              Đầu: {record.initialMeter}
                            </span>
                            <span className="text-white font-mono tabular-nums">
                              Cuối: {record.finalMeter ?? '?'}
                            </span>
                            {isLandlord && (
                              <div className="flex gap-2 opacity-60 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity mt-1">
                                <button
                                  type="button"
                                  onClick={() => handleEdit(record)}
                                  className="text-[11px] text-[#38bdf8] hover:underline cursor-pointer"
                                >
                                  Sửa nhanh
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-white font-medium font-mono tabular-nums">
                          {parseFloat(Number(record.usage || 0).toFixed(2))} kWh
                        </p>
                        <p className="text-[#10b981] font-bold mt-1 text-base font-mono tabular-nums">
                          {Math.round(record.cost || 0).toLocaleString('vi-VN')}đ
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        {record.status === 'paid' ? (
                          <Badge variant="success">Đã thu</Badge>
                        ) : (
                          <Badge variant="warning">Chờ thu</Badge>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex flex-col items-end gap-2">
                          {record.status === 'pending' && isLandlord && (
                            <>
                              <div className="flex items-center gap-2">
                                <input
                                  type="date"
                                  className="bg-[#0f172a] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc] outline-none"
                                  value={
                                    selectedPaymentDate[record.id] ||
                                    new Date().toISOString().split('T')[0]
                                  }
                                  onChange={e =>
                                    setSelectedPaymentDate({
                                      ...selectedPaymentDate,
                                      [record.id]: e.target.value,
                                    })
                                  }
                                />
                                <select
                                  className="bg-[#0f172a] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc] outline-none"
                                  value={selectedMethod[record.id] || 'transfer'}
                                  onChange={e =>
                                    setSelectedMethod({
                                      ...selectedMethod,
                                      [record.id]: e.target.value as 'cash' | 'transfer',
                                    })
                                  }
                                >
                                  <option value="transfer">Chuyển khoản</option>
                                  <option value="cash">Tiền mặt</option>
                                </select>
                              </div>
                              <div className="flex items-center gap-2">
                                {isConfirmingPay ? (
                                  <div className="inline-flex items-center gap-1.5 bg-emerald-950/90 border border-emerald-500/40 rounded-lg px-2 py-1">
                                    <span className="text-[11px] text-emerald-200">Xác nhận thu?</span>
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmLandlordPay(record.id)}
                                      className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      Thu ngay
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmPayId(null)}
                                      className="px-1.5 py-0.5 rounded bg-white/10 text-[#cbd5e1] text-[11px] cursor-pointer"
                                    >
                                      Hủy
                                    </button>
                                  </div>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setConfirmPayId(record.id)}
                                    className="cursor-pointer"
                                  >
                                    Thu tiền điện
                                  </Button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(record)}
                                  className="p-1.5 rounded-lg text-[#94a3b8] hover:text-[#38bdf8] hover:bg-[#38bdf8]/10 cursor-pointer"
                                  title="Chỉnh sửa đầy đủ"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <InlineDeleteControl
                                  onConfirm={async () => {
                                    await deleteElectricityRecord(record.id);
                                    setSelectedIds(prev => prev.filter(id => id !== record.id));
                                    showFeedback('Đã xóa bản ghi tiền điện.');
                                  }}
                                  size="xs"
                                  title="Xóa bản ghi"
                                />
                              </div>
                            </>
                          )}
                          {record.status === 'paid' && (
                            <div className="flex items-center gap-2">
                              <div className="text-[10px] text-[#94a3b8] flex flex-col items-end">
                                <span className="uppercase">
                                  {record.paymentMethod === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'}
                                </span>
                                <span className="text-[#38bdf8]">{record.paymentDate}</span>
                              </div>
                              {isLandlord && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditModal(record)}
                                    className="p-1.5 rounded-lg text-[#94a3b8] hover:text-[#38bdf8] hover:bg-[#38bdf8]/10 cursor-pointer"
                                    title="Chỉnh sửa đầy đủ"
                                  >
                                    <Edit2 size={14} />
                                  </button>
                                  <InlineDeleteControl
                                    onConfirm={async () => {
                                      await deleteElectricityRecord(record.id);
                                      setSelectedIds(prev => prev.filter(id => id !== record.id));
                                      showFeedback('Đã xóa bản ghi tiền điện.');
                                    }}
                                    size="xs"
                                    title="Xóa bản ghi"
                                  />
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {displayRecords.length === 0 && (
                  <tr>
                    <td colSpan={isLandlord ? 7 : 6} className="px-6 py-12 text-center text-[#94a3b8]">
                      Không có bản ghi nào.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </ResponsiveTableContainer>
        </div>
        </div>
      )}

      {/* Modal: Tạo / Chỉnh sửa bản ghi chỉ số điện */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-[#1e293b] border border-white/10 rounded-xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#0f172a]/60">
              <h3 className="text-base font-semibold text-[#f8fafc]">
                {modalEditingId ? 'Chỉnh sửa bản ghi tiền điện' : 'Ghi chỉ số điện mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-[#94a3b8] hover:text-[#f8fafc] p-1 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveModalRecord} className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">Phòng</label>
                  <select
                    value={newRoomId}
                    onChange={e => {
                      const rId = e.target.value;
                      setNewRoomId(rId);
                      if (!modalEditingId) {
                        const last = electricityRecords
                          .filter(rec => rec.roomId === rId)
                          .sort((a, b) => b.month.localeCompare(a.month))[0];
                        setNewInitMeter(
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
                    value={newMonth}
                    onChange={e => setNewMonth(e.target.value)}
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
                    value={newInitMeter}
                    onChange={e => {
                      setNewInitMeter(e.target.value);
                      setCreateError(null);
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
                    value={newFinalMeter}
                    onChange={e => {
                      setNewFinalMeter(e.target.value);
                      setCreateError(null);
                    }}
                    placeholder="Chưa chốt"
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">Đơn giá (đ/kWh)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={newUnitPrice}
                    onChange={e => setNewUnitPrice(e.target.value)}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc] font-mono"
                  />
                </div>
              </div>

              {newFinalMeter.trim() !== '' &&
                !Number.isNaN(Number(newFinalMeter)) &&
                !Number.isNaN(Number(newInitMeter)) && (
                  <div className="bg-[#0f172a]/70 border border-white/10 rounded-lg px-3 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-[#94a3b8]">Tạm tính tiêu thụ:</span>
                    {Number(newFinalMeter) < Number(newInitMeter) ? (
                      <span className="text-rose-400 font-medium">
                        Chỉ số cuối nhỏ hơn chỉ số đầu
                      </span>
                    ) : (
                      <span className="font-mono tabular-nums text-[#38bdf8] font-semibold">
                        {Math.round((Number(newFinalMeter) - Number(newInitMeter)) * 100) / 100}{' '}
                        kWh ·{' '}
                        {formatVND(
                          Math.round(
                            (Number(newFinalMeter) - Number(newInitMeter)) *
                              (Number(newUnitPrice) || 4000)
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
                    value={newStatus}
                    onChange={e => setNewStatus(e.target.value as 'pending' | 'paid')}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc]"
                  >
                    <option value="pending">Chờ thu</option>
                    <option value="paid">Đã thu</option>
                  </select>
                </div>
                {newStatus === 'paid' && (
                  <div>
                    <label className="block text-xs text-[#94a3b8] mb-1">Hình thức thu</label>
                    <select
                      value={newPayMethod}
                      onChange={e => setNewPayMethod(e.target.value as 'cash' | 'transfer')}
                      className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc]"
                    >
                      <option value="transfer">Chuyển khoản</option>
                      <option value="cash">Tiền mặt</option>
                    </select>
                  </div>
                )}
              </div>

              {newStatus === 'paid' && (
                <div>
                  <label className="block text-xs text-[#94a3b8] mb-1">Ngày thu</label>
                  <input
                    type="date"
                    value={newPayDate}
                    onChange={e => setNewPayDate(e.target.value)}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2 text-[#f8fafc]"
                  />
                </div>
              )}

              {createError && (
                <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateModal(false)}
                >
                  Hủy
                </Button>
                <Button type="submit">{modalEditingId ? 'Cập nhật' : 'Lưu chỉ số'}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
