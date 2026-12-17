import React, { useState } from 'react';
import { useAppContext } from '../lib/context';
import { Card, CardHeader, CardContent, Badge, Button, EditableText, InlineDeleteControl, BatchActionBar, ResponsiveTableContainer } from './ui';
import { Receipt, Calendar, Clock, Trash2, Edit2, RefreshCw, Plus, X } from 'lucide-react';
import { PaymentMethod, getPaymentMethodLabel, cn } from '../lib/utils';

export function Billing() {
  const { role, invoices, rooms, tenants, payInvoice, addInvoice, expenses, checkMonthlyBilling, updateInvoice, updateRoom, deleteInvoice, deleteInvoicesBatch, getUiTitle, updateUiTitle } = useAppContext();
  const [activeTab, setActiveTab] = useState<'pending' | 'history' | 'calculator'>('pending');
  const [isGenerating, setIsGenerating] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmPayId, setConfirmPayId] = useState<string | null>(null);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<Set<string>>(new Set());
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newInvRoomId, setNewInvRoomId] = useState(rooms[0]?.id || '');
  const [newInvMonth, setNewInvMonth] = useState('2026-11');
  const [newInvRent, setNewInvRent] = useState<string>(String(rooms[0]?.price || 5000000));
  const [newInvWater, setNewInvWater] = useState<string>('0');
  const [newInvOther, setNewInvOther] = useState<string>('0');
  const [newInvStatus, setNewInvStatus] = useState<'pending' | 'paid'>('paid');
  const [newInvMethod, setNewInvMethod] = useState<PaymentMethod>('transfer');
  const [newInvPayDate, setNewInvPayDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [newInvDueDate, setNewInvDueDate] = useState<string>('2026-11-10');
  const [isCreatingInv, setIsCreatingInv] = useState(false);

  // Calculator State
  const [calcPrice, setCalcPrice] = useState<number>(9000000);
  const [calcCheckIn, setCalcCheckIn] = useState<string>('2026-05-17');
  const [calcCheckOut, setCalcCheckOut] = useState<string>('2026-06-20');
  const [calcResult, setCalcResult] = useState<any>(null);

  const handleCalculateRent = async () => {
    try {
      const { calculateRentDetails } = await import('../lib/utils');
      const result = calculateRentDetails(calcPrice, calcCheckIn, calcCheckOut);
      setCalcResult(result);
    } catch (e) {
      console.error(e);
    }
  };

  const [editingDateId, setEditingDateId] = useState<string | null>(null);
  const [tempIssueDate, setTempIssueDate] = useState<string>('');
  const [tempMonth, setTempMonth] = useState<string>('');

  const [editingFullId, setEditingFullId] = useState<string | null>(null);
  const [tempFullInvoice, setTempFullInvoice] = useState<any>(null);

  const handleEditFull = (inv: any) => {
    setEditingFullId(inv.id);
    setTempFullInvoice({ ...inv });
  };

  const handleSaveFull = async () => {
    if (!tempFullInvoice) return;
    const { rent, water, other } = tempFullInvoice;
    const total = rent + water + other;
    await updateInvoice(tempFullInvoice.id, { ...tempFullInvoice, total });
    setEditingFullId(null);
    setTempFullInvoice(null);
  };

  const handleDelete = async (id: string) => {
    await deleteInvoice(id);
    setSelectedInvoiceIds(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setFeedbackBanner({ type: 'success', message: 'Đã xóa hóa đơn.' });
  };

  const handleEditDate = (inv: any) => {
     setEditingDateId(inv.id);
     setTempIssueDate(inv.issueDate || new Date().toISOString().split('T')[0]);
     setTempMonth(inv.month || '');
  };

  const handleSaveDate = async (id: string) => {
     await updateInvoice(id, { issueDate: tempIssueDate, month: tempMonth });
     setEditingDateId(null);
  };

  const handleRecalculateRent = async (inv: any) => {
    const room = rooms.find(r => r.id === inv.roomId);
    if (!room) return;
    try {
      const { calculateRentForMonth } = await import('../lib/utils');
      const calculatedRent = calculateRentForMonth(room.price, room.leaseStart, room.leaseEnd, inv.month);
      const newTotal = calculatedRent + (inv.water || 0) + (inv.other || 0);
      await updateInvoice(inv.id, { rent: calculatedRent, total: newTotal });
      setFeedbackBanner({ type: 'success', message: `Đã tính lại tiền phòng thành công: ${calculatedRent.toLocaleString()}đ` });
    } catch (e) {
      console.error(e);
      setFeedbackBanner({ type: 'error', message: 'Có lỗi xảy ra khi tính lại tiền!' });
    }
  };

  const { pendingRooms, generateAll } = checkMonthlyBilling();

  const handleBulkGenerate = () => {
    setIsGenerating(true);
    generateAll();
    setTimeout(() => {
      setIsGenerating(false);
      setFeedbackBanner({ type: 'success', message: `Đã tạo hóa đơn cho ${pendingRooms.length} phòng.` });
    }, 500);
  };

  const myInvoices = role === 'tenant' 
    ? invoices.filter(i => i.tenantId === 't1') 
    : invoices;

  const displayInvoices = activeTab === 'pending'
    ? myInvoices.filter(i => i.status !== 'paid')
    : myInvoices.filter(i => i.status === 'paid');

  const [selectedMethod, setSelectedMethod] = useState<Record<string, PaymentMethod>>({});
  const [selectedPaymentDate, setSelectedPaymentDate] = useState<Record<string, string>>({});

  const handlePay = async (id: string) => {
    await payInvoice(id, 'transfer');
    setConfirmPayId(null);
    setFeedbackBanner({ type: 'success', message: 'Đã xác nhận thanh toán.' });
  };

  const handleLandlordPay = async (id: string) => {
    const method = selectedMethod[id] || 'transfer';
    const payDate = selectedPaymentDate[id] || new Date().toISOString().split('T')[0];
    await payInvoice(id, method, payDate);
    setConfirmPayId(null);
    setFeedbackBanner({ type: 'success', message: `Đã thu tiền (${getPaymentMethodLabel(method)}) ngày ${payDate}.` });
  };

  const handleOpenCreateModal = () => {
    const sorted = [...rooms].sort((a, b) => a.number.localeCompare(b.number, 'vi', { numeric: true }));
    const firstRoom = sorted[0];
    setNewInvRoomId(firstRoom?.id || '');
    setNewInvRent(String(firstRoom?.price || 5000000));
    setNewInvWater('0');
    setNewInvOther('0');
    const nowMonth = new Date().toISOString().slice(0, 7);
    setNewInvMonth(nowMonth);
    setNewInvPayDate(new Date().toISOString().split('T')[0]);
    setNewInvDueDate(`${nowMonth}-10`);
    setNewInvStatus('paid');
    setNewInvMethod('transfer');
    setShowCreateModal(true);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInvRoomId) return;
    setIsCreatingInv(true);
    try {
      const tenant = tenants.find(t => t.roomId === newInvRoomId);
      const rentNum = Math.max(0, Number(newInvRent) || 0);
      const waterNum = Math.max(0, Number(newInvWater) || 0);
      const otherNum = Math.max(0, Number(newInvOther) || 0);
      const total = rentNum + waterNum + otherNum;
      await addInvoice({
        id: `inv-${newInvRoomId}-${Date.now()}`,
        roomId: newInvRoomId,
        tenantId: tenant?.id || 'unknown',
        month: newInvMonth,
        rent: rentNum,
        water: waterNum,
        other: otherNum,
        total,
        status: newInvStatus,
        paymentMethod: newInvStatus === 'paid' ? newInvMethod : undefined,
        paymentDate: newInvStatus === 'paid' ? newInvPayDate : '',
        dueDate: newInvDueDate || `${newInvMonth}-10`,
        issueDate: new Date().toISOString().split('T')[0],
      });
      setShowCreateModal(false);
      setActiveTab(newInvStatus === 'paid' ? 'history' : 'pending');
    } finally {
      setIsCreatingInv(false);
    }
  };

  const totalRevenue = invoices.filter(i => i.status === 'paid').reduce((sum, i) => sum + i.total, 0);
  const totalPending = invoices.filter(i => i.status !== 'paid').reduce((sum, i) => sum + i.total, 0);

  return (
    <div className="space-y-6">
      {feedbackBanner && (
        <div
          className={cn(
            "px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3",
            feedbackBanner.type === 'error'
              ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
              : "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
          )}
        >
          <span>{feedbackBanner.message}</span>
          <button type="button" onClick={() => setFeedbackBanner(null)} className="p-1 hover:opacity-80">
            <X size={15} />
          </button>
        </div>
      )}

      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#f8fafc]">
            <EditableText
              value={getUiTitle('billing.title', role === 'landlord' ? 'Quản lý Hóa đơn & Thu chi' : 'Hóa đơn & Thanh toán')}
              canEdit={role === 'landlord'}
              onSave={val => updateUiTitle('billing.title', val)}
            />
          </h1>
          <div className="text-[#94a3b8] text-sm">
            <EditableText
              value={getUiTitle('billing.subtitle', 'Theo dõi doanh thu tiền phòng và dịch vụ hàng tháng.')}
              canEdit={role === 'landlord'}
              onSave={val => updateUiTitle('billing.subtitle', val)}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {role === 'landlord' && (
            <Button onClick={handleOpenCreateModal} className="gap-1.5 cursor-pointer">
              <Plus size={16} /> Tạo hóa đơn mới
            </Button>
          )}
          {role === 'landlord' && pendingRooms.length > 0 && (
            <Button 
              onClick={handleBulkGenerate} 
              disabled={isGenerating}
              className="bg-[#fbbf24] text-[#0f172a] hover:bg-[#fbbf24]/90 animate-pulse"
            >
              {isGenerating ? 'Đang tạo...' : `+ Tạo hóa đơn cho ${pendingRooms.length} phòng tới hạn`}
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="bg-[#10b981]/5 border-[#10b981]/20">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest">Doanh thu đã thu</p>
              <p className="text-2xl font-bold text-[#10b981] mt-1">{totalRevenue.toLocaleString()}đ</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-[#10b981]/10 flex items-center justify-center text-[#10b981]">
              <Receipt size={20} />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-[#fbbf24]/5 border-[#fbbf24]/20">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest">Tiền đang chờ thu</p>
              <p className="text-2xl font-bold text-[#fbbf24] mt-1">{totalPending.toLocaleString()}đ</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-[#fbbf24]/10 flex items-center justify-center text-[#fbbf24]">
              <Clock size={20} />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-4 border-b border-[#334155] overflow-x-auto">
        <button 
          onClick={() => setActiveTab('pending')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeTab === 'pending' ? 'border-[#38bdf8] text-[#38bdf8]' : 'border-transparent text-[#94a3b8] hover:text-[#f8fafc]'}`}
        >
          Cần thanh toán ({myInvoices.filter(i => i.status !== 'paid').length})
        </button>
        <button 
          onClick={() => setActiveTab('history')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeTab === 'history' ? 'border-[#38bdf8] text-[#38bdf8]' : 'border-transparent text-[#94a3b8] hover:text-[#f8fafc]'}`}
        >
          Lịch sử thanh toán
        </button>
        {role === 'landlord' && (
          <button 
            onClick={() => setActiveTab('calculator')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeTab === 'calculator' ? 'border-[#38bdf8] text-[#38bdf8]' : 'border-transparent text-[#94a3b8] hover:text-[#f8fafc]'}`}
          >
            Máy Tính Tiền Thuê
          </button>
        )}
      </div>

      {activeTab === 'calculator' && role === 'landlord' && (
        <Card className="bg-[#1e293b] border-[#334155]">
          <div className="px-6 py-4 border-b border-[#334155] bg-[#0f172a]">
            <h2 className="text-lg font-bold text-[#f8fafc]">Công cụ tính tiền thuê phòng lẻ</h2>
            <p className="text-xs text-[#94a3b8]">Tính toán chính xác tiền phòng theo chu kỳ tháng và ngày lẻ khi check-out.</p>
          </div>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
              <div>
                <label className="block text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-2">Giá Thuê Tháng</label>
                <input 
                  type="number" 
                  value={calcPrice}
                  onChange={(e) => setCalcPrice(Number(e.target.value))}
                  className="w-full bg-[#0f172a] border border-[#334155] rounded-lg px-4 py-2 text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-2">Check-in</label>
                <input 
                  type="date" 
                  value={calcCheckIn}
                  onChange={(e) => setCalcCheckIn(e.target.value)}
                  className="w-full bg-[#0f172a] border border-[#334155] rounded-lg px-4 py-2 text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-2">Check-out</label>
                <input 
                  type="date" 
                  value={calcCheckOut}
                  onChange={(e) => setCalcCheckOut(e.target.value)}
                  className="w-full bg-[#0f172a] border border-[#334155] rounded-lg px-4 py-2 text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                />
              </div>
            </div>
            
            <Button onClick={handleCalculateRent} className="w-full mb-8 bg-[#38bdf8] text-[#0f172a] hover:bg-[#0284c7]">
              Tính Tiền
            </Button>

            {calcResult && (
              <div className="bg-[#0f172a] rounded-lg border border-[#334155] p-6 space-y-4">
                <h3 className="font-bold text-[#f8fafc] flex items-center border-b border-[#334155] pb-2 mb-4">
                  Kết Quả Tính Toán
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <span className="text-[#94a3b8] block text-[10px] uppercase">Ngày tính tiền đầu</span>
                    <span className="font-medium text-[#f8fafc]">{calcResult.checkInDate}</span>
                  </div>
                  <div>
                    <span className="text-[#94a3b8] block text-[10px] uppercase">Ngày check-out</span>
                    <span className="font-medium text-[#f8fafc]">{calcResult.checkOutDate}</span>
                  </div>
                  <div>
                    <span className="text-[#94a3b8] block text-[10px] uppercase">Ngày tính tiền cuối</span>
                    <span className="font-medium text-[#f8fafc]">{calcResult.billingEndDate}</span>
                  </div>
                  <div>
                    <span className="text-[#94a3b8] block text-[10px] uppercase">Đơn giá tháng</span>
                    <span className="font-medium text-[#f8fafc]">{calcResult.monthlyRate.toLocaleString()}đ</span>
                  </div>
                  <div>
                    <span className="text-[#94a3b8] block text-[10px] uppercase">Tháng tròn</span>
                    <span className="font-medium text-[#f8fafc]">{calcResult.months} tháng</span>
                  </div>
                  <div>
                    <span className="text-[#94a3b8] block text-[10px] uppercase">Ngày lẻ</span>
                    <span className="font-medium text-[#f8fafc]">{calcResult.oddDays} ngày</span>
                  </div>
                  <div>
                    <span className="text-[#94a3b8] block text-[10px] uppercase">Đơn giá ngày (giá/ngày thực tế)</span>
                    <span className="font-medium text-[#f8fafc]">{calcResult.dailyRate.toLocaleString()}đ</span>
                  </div>
                  <div className="col-span-2 md:col-span-4 mt-4 pt-4 border-t border-[#334155] flex justify-between items-end">
                    <span className="text-[#94a3b8] text-sm uppercase font-bold tracking-widest">Tổng tiền thuê</span>
                    <span className="text-3xl font-bold text-[#10b981]">{calcResult.totalRent.toLocaleString()}đ</span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab !== 'calculator' && (
      <div className="space-y-3">
        {role === 'landlord' && (
          <BatchActionBar
            selectedCount={selectedInvoiceIds.size}
            totalCount={displayInvoices.length}
            onSelectAll={() => setSelectedInvoiceIds(new Set(displayInvoices.map(i => i.id)))}
            onClearSelection={() => setSelectedInvoiceIds(new Set())}
            onDeleteSelected={async () => {
              const ids = Array.from(selectedInvoiceIds);
              await deleteInvoicesBatch(ids);
              setSelectedInvoiceIds(new Set());
              setFeedbackBanner({ type: 'success', message: `Đã xóa ${ids.length} hóa đơn đã chọn.` });
            }}
            itemLabel="hóa đơn"
          />
        )}
      <div className="bg-[#1e293b] rounded-xl border border-[#334155] overflow-hidden">
        <ResponsiveTableContainer>
          <table className="w-full min-w-[680px] text-left text-xs sm:text-sm whitespace-nowrap">
            <thead className="bg-[#0f172a] uppercase text-[#94a3b8] text-xs tracking-wider border-b border-[#334155]">
              <tr>
                {role === 'landlord' ? (
                  <th className="sticky left-0 z-20 bg-[#0f172a] px-3 py-3 sm:px-5 sm:py-4 font-medium border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={displayInvoices.length > 0 && displayInvoices.every(i => selectedInvoiceIds.has(i.id))}
                        onChange={e => {
                          if (e.target.checked) setSelectedInvoiceIds(new Set(displayInvoices.map(i => i.id)));
                          else setSelectedInvoiceIds(new Set());
                        }}
                        aria-label="Chọn tất cả hóa đơn"
                        className="rounded border-[#334155] bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                      />
                      <span>Phòng / Người thuê</span>
                    </div>
                  </th>
                ) : (
                  <th className="sticky left-0 z-20 bg-[#0f172a] px-3 py-3 sm:px-5 sm:py-4 font-medium border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">
                    Kỳ Thu
                  </th>
                )}
                {role === 'landlord' && <th className="px-3 py-3 sm:px-6 sm:py-4 font-medium">Kỳ Thu</th>}
                <th className="px-3 py-3 sm:px-6 sm:py-4 font-medium">Tổng Tiền</th>
                <th className="px-3 py-3 sm:px-6 sm:py-4 font-medium">Trạng thái</th>
                <th className="px-3 py-3 sm:px-6 sm:py-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334155]/50">
              {displayInvoices.map((inv) => {
                const room = rooms.find(r => r.id === inv.roomId);
                const tenant = tenants.find(t => t.id === inv.tenantId) || tenants.find(t => t.roomId === inv.roomId);
                const isSelected = selectedInvoiceIds.has(inv.id);

                return (
                  <tr key={inv.id} className={cn("hover:bg-[#334155]/30 group", isSelected && "bg-[#38bdf8]/[0.08]")}>
                    {role === 'landlord' && (
                      <td
                        className={cn(
                          "sticky left-0 z-10 px-3 py-3 sm:px-5 sm:py-4 border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]",
                          isSelected ? "bg-[#172b3d]" : "bg-[#1e293b]"
                        )}
                      >
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              setSelectedInvoiceIds(prev => {
                                const next = new Set(prev);
                                if (next.has(inv.id)) next.delete(inv.id);
                                else next.add(inv.id);
                                return next;
                              });
                            }}
                            aria-label={`Chọn hóa đơn ${inv.month}`}
                            className="mt-1 rounded border-[#334155] bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#f8fafc]">
                              {room ? `Phòng ${room.number}` : ((inv as any).otherDesc || 'Doanh thu Q1')}
                            </p>
                            <p className="text-[#94a3b8] text-[11px] max-w-[140px] truncate">
                              {tenant?.name || 'Ghi nhận trước web app'}
                            </p>
                          </div>
                        </div>
                      </td>
                    )}
                    <td
                      className={cn(
                        "px-3 py-3 sm:px-6 sm:py-4",
                        role !== 'landlord' && "sticky left-0 z-10 bg-[#1e293b] border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]"
                      )}
                    >
                      <p className="font-bold text-[#f8fafc]">Tháng {inv.month}</p>
                      {editingFullId === inv.id ? (
                        <div className="flex flex-col gap-2 mt-1 min-w-[200px] bg-[#0f172a] p-3 rounded-lg border border-[#38bdf8]">
                           <div>
                              <label className="text-[9px] text-[#94a3b8] uppercase font-bold">Kỳ hạn (YYYY-MM)</label>
                              <input type="text" className="w-full bg-[#1e293b] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc]" value={tempFullInvoice.month} onChange={e => setTempFullInvoice({...tempFullInvoice, month: e.target.value})} />
                           </div>
                           <div>
                              <label className="text-[9px] text-[#94a3b8] uppercase font-bold">Ngày lập</label>
                              <input type="date" className="w-full bg-[#1e293b] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc]" value={tempFullInvoice.issueDate} onChange={e => setTempFullInvoice({...tempFullInvoice, issueDate: e.target.value})} />
                           </div>
                           <div>
                              <label className="text-[9px] text-[#94a3b8] uppercase font-bold">Hạn đóng</label>
                              <input type="date" className="w-full bg-[#1e293b] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc]" value={tempFullInvoice.dueDate} onChange={e => setTempFullInvoice({...tempFullInvoice, dueDate: e.target.value})} />
                           </div>
                        </div>
                      ) : editingDateId === inv.id ? (
                        <div className="flex flex-col gap-2 mt-1">
                          <input type="text" placeholder="Tháng (YYYY-MM)" className="bg-[#1e293b] border border-[#334155] rounded px-2 py-1 text-[10px] text-[#f8fafc] outline-none" value={tempMonth} onChange={e => setTempMonth(e.target.value)} />
                          <input type="date" className="bg-[#1e293b] border border-[#334155] rounded px-2 py-1 text-[10px] text-[#f8fafc] outline-none" value={tempIssueDate} onChange={e => setTempIssueDate(e.target.value)} />
                          <div className="flex gap-2">
                             <Button size="sm" variant="outline" onClick={() => setEditingDateId(null)} className="h-6 text-[9px]">Hủy</Button>
                             <Button size="sm" onClick={() => handleSaveDate(inv.id)} className="h-6 text-[9px]">Lưu</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-[10px] text-[#94a3b8] flex flex-col gap-0.5 mt-1 relative">
                          <span className="font-bold text-[#f8fafc] cursor-pointer" onClick={() => handleEditDate(inv)}>Tháng {inv.month} {role === 'landlord' && <span className="text-[9px] text-[#38bdf8] opacity-50 ml-1 underline">Sửa kỳ</span>}</span>
                          <span className="flex items-center gap-1 group/date cursor-pointer" onClick={() => handleEditDate(inv)}>
                             <Calendar size={10} /> Ngày lập: {inv.issueDate || 'Chưa cập nhật'}
                             {role === 'landlord' && <span className="text-[9px] text-[#38bdf8] opacity-0 group-hover/date:opacity-100 ml-1 underline">Sửa ngày</span>}
                          </span>
                          <span className="flex items-center gap-1"><Calendar size={10} /> Hạn: {inv.dueDate}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 sm:px-6 sm:py-4 min-w-[165px] sm:min-w-[230px]">
                      {editingFullId === inv.id ? (
                         <div className="flex flex-col gap-2 bg-[#0f172a] p-3 rounded-lg border border-[#38bdf8]">
                            <div className="grid grid-cols-2 gap-2">
                               <div>
                                  <label className="text-[9px] text-[#94a3b8] uppercase font-bold">Tiền nhà</label>
                                  <input type="number" className="w-full bg-[#1e293b] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc]" value={tempFullInvoice.rent} onChange={e => setTempFullInvoice({...tempFullInvoice, rent: Number(e.target.value)})} />
                               </div>
                               <div>
                                  <label className="text-[9px] text-[#94a3b8] uppercase font-bold">Khác</label>
                                  <input type="number" className="w-full bg-[#1e293b] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc]" value={tempFullInvoice.other} onChange={e => setTempFullInvoice({...tempFullInvoice, other: Number(e.target.value)})} />
                               </div>
                            </div>
                            <div className="flex gap-2 justify-end mt-2 pt-2 border-t border-[#334155]">
                               <Button variant="outline" size="sm" onClick={() => setEditingFullId(null)} className="h-7 text-[10px]">Hủy</Button>
                               <Button size="sm" onClick={handleSaveFull} className="h-7 text-[10px]">Lưu tất cả</Button>
                            </div>
                            {tempFullInvoice.status === 'paid' && (
                              <div className="grid grid-cols-2 gap-2 mt-2">
                                <div>
                                  <label className="text-[9px] text-[#94a3b8] uppercase font-bold">Ngày thanh toán</label>
                                  <input type="date" className="w-full bg-[#1e293b] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc]" value={tempFullInvoice.paymentDate || ''} onChange={e => setTempFullInvoice({...tempFullInvoice, paymentDate: e.target.value})} />
                                </div>
                                <div>
                                  <label className="text-[9px] text-[#94a3b8] uppercase font-bold">Phương thức</label>
                                  <select className="w-full bg-[#1e293b] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc]" value={tempFullInvoice.paymentMethod || 'transfer'} onChange={e => setTempFullInvoice({...tempFullInvoice, paymentMethod: e.target.value as PaymentMethod})}>
                                    <option value="transfer">Chuyển khoản</option>
                                    <option value="cash">Tiền mặt</option>
                                    <option value="ewallet">Ví điện tử / QR</option>
                                  </select>
                                </div>
                              </div>
                            )}
                         </div>
                       ) : (
                         <div>
                           <span className="font-bold text-[#10b981] text-base">{inv.total.toLocaleString()}đ</span>
                           <div className="text-[10px] text-[#94a3b8] mt-1 space-y-0.5">
                             <p>Phòng: {inv.rent.toLocaleString()}đ</p>
                            {(inv.water || inv.other) ? (
                               <p>Khác (Nước, DV..): {(inv.water + inv.other).toLocaleString()}đ</p>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {inv.status === 'paid' ? <Badge variant="success">Đã thu</Badge> : 
                       inv.status === 'overdue' ? <Badge variant="danger">Quá hạn</Badge> : 
                       <Badge variant="warning">Chờ thu</Badge>}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {role === 'landlord' && editingFullId !== inv.id && (
                        <div className="flex items-center justify-end gap-2 mb-2">
                           <button 
                             onClick={() => handleEditFull(inv)}
                             className="p-1.5 text-[#38bdf8] hover:bg-[#38bdf8]/10 rounded transition-colors"
                             title="Sửa chi tiết"
                           >
                             <Edit2 size={14} />
                           </button>
                           <button 
                             onClick={() => handleRecalculateRent(inv)}
                             className="p-1.5 text-[#10b981] hover:bg-[#10b981]/10 rounded transition-colors"
                             title="Tính lại tiền phòng"
                           >
                             <RefreshCw size={14} />
                           </button>
                           <InlineDeleteControl
                             size="xs"
                             title="Xóa hóa đơn"
                             onConfirm={() => handleDelete(inv.id)}
                           />
                        </div>
                      )}
                      {inv.status !== 'paid' && role === 'tenant' && (
                        confirmPayId === inv.id ? (
                          <span className="inline-flex items-center gap-1.5 bg-[#0f172a] border border-emerald-500/40 rounded-lg px-2 py-1 text-xs">
                            <span className="text-emerald-300">Xác nhận?</span>
                            <button type="button" onClick={() => handlePay(inv.id)} className="px-2 py-0.5 rounded bg-emerald-600 text-white font-semibold">Thanh toán</button>
                            <button type="button" onClick={() => setConfirmPayId(null)} className="px-1.5 py-0.5 rounded bg-white/10 text-[#cbd5e1]">Hủy</button>
                          </span>
                        ) : (
                          <Button size="sm" onClick={() => setConfirmPayId(inv.id)}>Thanh toán</Button>
                        )
                      )}
                      {inv.status !== 'paid' && role === 'landlord' && (
                        <div className="flex flex-col items-end gap-2">
                          <div className="flex items-center gap-2">
                            <input 
                              type="date"
                              className="bg-[#0f172a] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc] outline-none"
                              value={selectedPaymentDate[inv.id] || new Date().toISOString().split('T')[0]}
                              onChange={e => setSelectedPaymentDate({...selectedPaymentDate, [inv.id]: e.target.value})}
                              title="Ngày thanh toán"
                            />
                            <select 
                              className="bg-[#0f172a] border border-[#334155] rounded px-2 py-1 text-xs text-[#f8fafc] outline-none"
                              value={selectedMethod[inv.id] || 'transfer'}
                              onChange={e => setSelectedMethod({...selectedMethod, [inv.id]: e.target.value as PaymentMethod})}
                            >
                              <option value="transfer">Chuyển khoản</option>
                              <option value="cash">Tiền mặt</option>
                              <option value="ewallet">Ví điện tử / QR</option>
                            </select>
                          </div>
                          {confirmPayId === inv.id ? (
                            <span className="inline-flex items-center gap-1.5 bg-[#0f172a] border border-emerald-500/40 rounded-lg px-2 py-1 text-xs">
                              <span className="text-emerald-300">Thu tiền?</span>
                              <button type="button" onClick={() => handleLandlordPay(inv.id)} className="px-2 py-0.5 rounded bg-emerald-600 text-white font-semibold">Xác nhận</button>
                              <button type="button" onClick={() => setConfirmPayId(null)} className="px-1.5 py-0.5 rounded bg-white/10 text-[#cbd5e1]">Hủy</button>
                            </span>
                          ) : (
                            <Button variant="outline" size="sm" onClick={() => setConfirmPayId(inv.id)}>Đánh dấu Thu</Button>
                          )}
                        </div>
                      )}
                      {inv.status === 'paid' && (
                        <div className="flex items-center justify-end gap-2">
                          <div className="flex flex-col items-end mr-2">
                             {inv.paymentMethod && <span className="text-[10px] text-[#94a3b8] uppercase">{getPaymentMethodLabel(inv.paymentMethod)}</span>}
                             {inv.paymentDate && <span className="text-[10px] text-[#38bdf8]">{inv.paymentDate}</span>}
                          </div>
                          <Button variant="ghost" size="sm" className="opacity-0 group-hover:opacity-100">Biên lai</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {displayInvoices.length === 0 && (
                <tr>
                  <td colSpan={role === 'landlord' ? 6 : 5} className="px-6 py-12 text-center text-[#94a3b8] italic">
                    Không có hóa đơn nào trong mục này.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ResponsiveTableContainer>
      </div>
      </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-[#0f172a] border border-white/15 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#1e293b]/70">
              <h2 className="text-lg font-bold text-[#f8fafc]">Tạo hóa đơn hàng tháng mới</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-[#94a3b8] hover:text-[#f8fafc] hover:bg-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateInvoice} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Phòng</label>
                  <select
                    value={newInvRoomId}
                    onChange={e => {
                      const rId = e.target.value;
                      setNewInvRoomId(rId);
                      const rm = rooms.find(r => r.id === rId);
                      if (rm) setNewInvRent(String(rm.price));
                    }}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                    required
                  >
                    {[...rooms].sort((a, b) => a.number.localeCompare(b.number, 'vi', { numeric: true })).map(r => (
                      <option key={r.id} value={r.id}>Phòng {r.number}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Kỳ hóa đơn (Tháng/Năm)</label>
                  <input
                    type="month"
                    value={newInvMonth}
                    onChange={e => setNewInvMonth(e.target.value)}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Tiền thuê phòng (đ)</label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={newInvRent}
                    onChange={e => setNewInvRent(e.target.value)}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Tiền nước (đ)</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={newInvWater}
                    onChange={e => setNewInvWater(e.target.value)}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Phụ thu khác (đ)</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={newInvOther}
                    onChange={e => setNewInvOther(e.target.value)}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8] tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Trạng thái</label>
                  <select
                    value={newInvStatus}
                    onChange={e => setNewInvStatus(e.target.value as 'pending' | 'paid')}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                  >
                    <option value="paid">Đã thu tiền</option>
                    <option value="pending">Chờ thu (Công nợ)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Hạn thanh toán</label>
                  <input
                    type="date"
                    value={newInvDueDate}
                    onChange={e => setNewInvDueDate(e.target.value)}
                    className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                  />
                </div>
              </div>

              {newInvStatus === 'paid' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Hình thức thu</label>
                    <select
                      value={newInvMethod}
                      onChange={e => setNewInvMethod(e.target.value as PaymentMethod)}
                      className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                    >
                      <option value="transfer">Chuyển khoản</option>
                      <option value="cash">Tiền mặt</option>
                      <option value="ewallet">Ví điện tử / QR</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">Ngày thu tiền</label>
                    <input
                      type="date"
                      value={newInvPayDate}
                      onChange={e => setNewInvPayDate(e.target.value)}
                      className="w-full rounded-lg bg-[#1e293b] border border-white/15 text-sm text-[#f8fafc] p-2.5 focus:outline-none focus:border-[#38bdf8]"
                      required
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-white/10">
                <div className="text-xs text-[#94a3b8]">
                  Tổng cộng:{' '}
                  <strong className="text-sm text-[#10b981] tabular-nums">
                    {((Number(newInvRent) || 0) + (Number(newInvWater) || 0) + (Number(newInvOther) || 0)).toLocaleString('vi-VN')} đ
                  </strong>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={() => setShowCreateModal(false)}>Hủy</Button>
                  <Button type="submit" disabled={isCreatingInv}>
                    {isCreatingInv ? 'Đang tạo...' : 'Lưu hóa đơn'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
