import React from 'react';
import ExcelJS from 'exceljs';
import { useAppContext } from '../lib/context';
import { Card, CardContent, CardHeader, Badge, Button, ResponsiveTableContainer } from './ui';
import { Users, Home, AlertCircle, DollarSign, Wrench, Calendar, CheckCircle, Sparkles, BarChart as BarChartIcon, X, CheckCircle2, FileDown } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { cn, formatVND, formatDate, ROOM_CLEANING_STEPS, countRoomCleaningStepsDone } from '../lib/utils';

export function Dashboard({ onNavigate }: { onNavigate?: (screen: string) => void } = {}) {
  const { user, role, rooms, tenants, issues, invoices, currentTenantId, expenses, checkMonthlyBilling, updateIssue, updateRoom, tasks, dailyChecklist, appName, customMonths, updateCustomMonth, updateTenant } = useAppContext();
  const [period, setPeriod] = React.useState('2026-06');
  const [dateRange, setDateRange] = React.useState({ start: '', end: '' });
  
  const [revenueTitle, setRevenueTitle] = React.useState('Biểu đồ doanh thu');
  const [isEditingRevTitle, setIsEditingRevTitle] = React.useState(false);
  const [costTitle, setCostTitle] = React.useState('Cơ cấu chi phí');
  const [isEditingCostTitle, setIsEditingCostTitle] = React.useState(false);

  // Custom Month Editing states (YÊU CẦU 3)
  const [editingMonthKey, setEditingMonthKey] = React.useState<string | null>(null);
  const [editingMonthValue, setEditingMonthValue] = React.useState('');

  const handleStartEditMonth = (monthKey: string, currentLabel: string) => {
    setEditingMonthKey(monthKey);
    setEditingMonthValue(customMonths[monthKey] || currentLabel);
  };

  const handleSaveMonthName = async (monthKey: string) => {
    await updateCustomMonth(monthKey, editingMonthValue);
    setEditingMonthKey(null);
  };

  // Import states and upload handler (YÊU CẦU 3)
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isImporting, setIsImporting] = React.useState(false);
  const [importMessage, setImportMessage] = React.useState<{type: 'success' | 'error', text: string} | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    setImportMessage(null);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = (reader.result as string).split(',')[1];
        const response = await fetch('/api/import-revenue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileBase64: base64,
            fileName: file.name,
            mimeType: file.type
          })
        });
        const data = await response.json();
        if (response.ok) {
          setImportMessage({ type: 'success', text: data.message });
        } else {
          setImportMessage({ type: 'error', text: data.error || 'Lỗi bất ngờ.' });
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setImportMessage({ type: 'error', text: 'Không thể đọc file: ' + err.message });
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };
  
  // Technician role filter states
  const [techFilterMode, setTechFilterMode] = React.useState<'period' | 'range'>('period');
  const [techPeriod, setTechPeriod] = React.useState('2026-Q2');
  const [techDateRange, setTechDateRange] = React.useState({ start: '', end: '' });
  
  const billingStatus = role === 'landlord' ? checkMonthlyBilling() : { pendingRooms: [], generateAll: () => {} };

  // Technician View
  if (role === 'technician') {
    const techIssues = issues.filter(i => i.status !== 'resolved');
    
    // Filter resolved tasks
    let resolvedIssues = issues.filter(i => i.status === 'resolved');
    if (techFilterMode === 'range' && techDateRange.start && techDateRange.end) {
      resolvedIssues = resolvedIssues.filter(i => i.createdAt >= techDateRange.start && i.createdAt <= techDateRange.end);
    } else if (techFilterMode === 'period' && techPeriod) {
      const year = techPeriod.includes('-') ? techPeriod.split('-')[0] : '';
      const part = techPeriod.includes('-') ? techPeriod.split('-')[1] : '';
      resolvedIssues = resolvedIssues.filter(i => {
        if (!i.createdAt || !i.createdAt.includes('-')) return false;
        const parts = i.createdAt.split('-');
        const iYear = parts[0];
        const iMonth = parseInt(parts[1], 10);
        if (iYear !== year) return false;
        if (part === 'Q1' && iMonth >= 1 && iMonth <= 3) return true;
        if (part === 'Q2' && iMonth >= 4 && iMonth <= 6) return true;
        if (part === 'Q3' && iMonth >= 7 && iMonth <= 9) return true;
        if (part === 'Q4' && iMonth >= 10 && iMonth <= 12) return true;
        return false;
      });
    }

    const cleaningTasks = rooms.filter(r => (r.cleaningSchedule?.length ?? 0) > 0)
      .flatMap(r => r.cleaningSchedule?.map(item => ({ 
        roomId: r.id, 
        roomNumber: r.number, 
        date: typeof item === 'string' ? item : item.date,
        note: typeof item === 'string' ? '' : item.note 
      })) || [])
      .sort((a, b) => a.date.localeCompare(b.date));

    // Handle CSV Export
    const handleExport = () => {
      const headings = ['ID', 'Loại công việc', 'Phòng', 'Mô tả', 'Ngày báo cáo'];
      const rows = resolvedIssues.map(i => [
        i.id,
        i.type === 'repair' ? 'Sửa chữa' : 'Dọn dẹp',
        i.roomId === 'elevator' ? 'Thang máy' : i.roomId === 'other' ? 'Khác' : rooms.find(r => r.id === i.roomId)?.number || '',
        i.title,
        i.createdAt
      ]);
      const csvContent = "data:text/csv;charset=utf-8,\uFEFF" 
        + headings.join(",") + "\n" 
        + rows.map(e => e.join(",")).join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `Bao_Cao_Cong_Viec_${techFilterMode === 'range' ? techDateRange.start + '_' + techDateRange.end : techPeriod}.csv`);
      document.body.appendChild(link); // Required for FF
      link.click();
    };

    const todayDay = new Date().getDay();
    const todayCleaningRooms = rooms
      .filter(r => r.recurringCleaning?.daysOfWeek?.includes(todayDay))
      .sort((a, b) => a.number.localeCompare(b.number, 'vi', { numeric: true }));
    const checklistItems = (dailyChecklist?.items || []).filter(
      i => i.groupId !== 'cleaning_devices' && i.groupId !== 'kitchen_check'
    );
    const roomChecks = dailyChecklist?.roomCleaningChecks || {};
    const roomStepsTotal = todayCleaningRooms.length * ROOM_CLEANING_STEPS.length;
    const roomStepsDone = todayCleaningRooms.reduce(
      (acc, r) => acc + countRoomCleaningStepsDone(roomChecks[r.id]),
      0
    );
    const totalDailySteps = roomStepsTotal + checklistItems.length;
    const doneDailySteps = roomStepsDone + checklistItems.filter(i => i.isCompleted).length;
    const dailyPct = totalDailySteps > 0 ? Math.round((doneDailySteps / totalDailySteps) * 100) : 0;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#f8fafc]">Chào kỹ thuật viên, {user?.name}</h1>
            <p className="text-sm text-[#94a3b8]">Dưới đây là checklist hằng ngày, lịch dọn phòng và sự cố cần xử lý</p>
          </div>
          {onNavigate && (
            <Button onClick={() => onNavigate('tasks')} className="min-h-[44px] whitespace-nowrap shrink-0">
              <CheckCircle2 size={16} className="mr-1.5" />
              Mở Checklist công việc ({dailyPct}%)
            </Button>
          )}
        </div>

        {/* Daily Checklist Quick Summary */}
        <div className="bg-[#1e293b]/80 border border-white/10 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-[#f8fafc]">Checklist công việc hôm nay</h2>
              <span className="text-xs font-mono tabular-nums text-[#38bdf8] font-semibold">
                {doneDailySteps}/{totalDailySteps} hoàn thành ({dailyPct}%)
              </span>
            </div>
            <p className="text-xs text-[#94a3b8]">
              {todayCleaningRooms.length > 0
                ? `Lịch vệ sinh hôm nay: ${todayCleaningRooms.map(r => `Phòng ${r.number} (${r.recurringCleaning?.time || '09:00'})`).join(', ')}`
                : 'Hôm nay không có phòng theo lịch vệ sinh hàng tuần.'}
            </p>
          </div>
          <div className="w-full md:w-56 space-y-1.5 shrink-0">
            <div className="h-2.5 bg-[#0f172a] rounded-full overflow-hidden border border-white/10">
              <div
                className={cn('h-full rounded-full transition-all', dailyPct === 100 ? 'bg-emerald-500' : 'bg-[#38bdf8]')}
                style={{ width: `${dailyPct}%` }}
              />
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs text-[#38bdf8] hover:underline font-medium"
              >
                Vào tick xác nhận từng hạng mục →
              </button>
            )}
          </div>
        </div>

        {/* Overview Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-[#1e293b]/50 border-[#334155]/50">
            <CardContent className="p-4">
              <p className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest">Đã hoàn thành</p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#10b981]">{resolvedIssues.length}</span>
                <span className="text-xs text-[#94a3b8]">lệnh</span>
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-[#1e293b]/50 border-[#334155]/50">
            <CardContent className="p-4">
              <p className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest">Đang xử lý</p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#38bdf8]">{techIssues.filter(i => i.status === 'in-progress').length}</span>
                <span className="text-xs text-[#94a3b8]">lệnh</span>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-[#1e293b]/50 border-[#334155]/50">
            <CardContent className="p-4">
              <p className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest">Chưa xử lý</p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#fbbf24]">{techIssues.filter(i => i.status === 'open').length}</span>
                <span className="text-xs text-[#94a3b8]">lệnh</span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-white/5 flex flex-col justify-between">
            <CardContent className="p-4 flex flex-col h-full justify-between">
              <div>
                <p className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest">Tỉ lệ hoàn thành</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-[#f8fafc]">
                    {(() => {
                      const total = techIssues.length + resolvedIssues.length;
                      return total > 0 ? Math.round((resolvedIssues.length / total) * 100) : 0;
                    })()}%
                  </span>
                  <span className="text-xs text-[#94a3b8]">hiệu suất</span>
                </div>
              </div>
              <div className="mt-4 w-full bg-[#334155] rounded-full h-1.5">
                <div 
                  className="bg-[#38bdf8] h-1.5 rounded-full" 
                  style={{ width: `${(() => {
                    const total = techIssues.length + resolvedIssues.length;
                    return total > 0 ? Math.round((resolvedIssues.length / total) * 100) : 0;
                  })()}%` }}
                ></div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Existing Blocks for Pending Tasks */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="border-[#ef4444]/20">
            <CardHeader title="Sự cố cần sửa chữa" />
            <CardContent>
              <div className="space-y-4">
                {techIssues.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center bg-[#1e293b]/50 rounded-xl border border-[#334155]/50">
                    <CheckCircle2 className="w-16 h-16 text-[#10b981] mb-4" />
                    <h3 className="text-lg font-semibold text-[#f8fafc]">Tuyệt vời!</h3>
                    <p className="text-[#94a3b8] mt-2 max-w-[250px]">Hiện tại không có sự cố nào cần xử lý. Hãy nghỉ ngơi một chút nhé!</p>
                  </div>
                ) : 
                  techIssues.map(issue => (
                    <div key={issue.id} className="p-4 bg-[#ef4444]/5 rounded-xl border border-[#ef4444]/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                       <div>
                          <p className="font-bold text-[#f8fafc]">{issue.title}</p>
                          <p className="text-xs text-[#94a3b8] mt-1">Phòng {rooms.find(r => r.id === issue.roomId)?.number} • Báo cáo: {issue.createdAt}</p>
                       </div>
                       <div className="flex items-center gap-3">
                         <Badge variant={issue.status === 'in-progress' ? 'info' : 'warning'}>
                           {issue.status === 'in-progress' ? 'Đang sửa' : 'Chưa xử lý'}
                         </Badge>
                         {issue.status === 'open' && (
                           <Button variant="outline" size="sm" onClick={() => updateIssue(issue.id, 'in-progress')}>
                             Tiếp nhận
                           </Button>
                         )}
                         <Button variant="primary" size="sm" onClick={() => updateIssue(issue.id, 'resolved')}>
                           Hoàn thành
                         </Button>
                       </div>
                    </div>
                  ))
                }
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#10b981]/20">
            <CardHeader title="Lịch dọn vệ sinh" />
            <CardContent>
              <div className="space-y-4">
                {cleaningTasks.length === 0 ? (
                  <div className="text-center py-8 text-[#94a3b8]">Không có lịch dọn vệ sinh.</div>
                ) : cleaningTasks.slice(0, 5).map((task, idx) => (
                  <div key={idx} className="p-4 bg-[#10b981]/5 rounded-xl border border-[#10b981]/10 flex items-center justify-between">
                     <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-[#10b981]/10 rounded-lg flex items-center justify-center font-bold text-[#10b981]">
                          {task.roomNumber}
                        </div>
                        <div>
                           <p className="font-bold text-[#f8fafc]">Vệ sinh phòng</p>
                           <p className="text-xs text-[#94a3b8] mt-1">Dự kiến: {task.date}</p>
                           {task.note && <p className="text-[10px] text-[#10b981] mt-1 italic">Ghi chú: {task.note}</p>}
                        </div>
                     </div>
                     <Badge variant="success">Yêu cầu</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Dashboard for Completed Tasks & Report Export */}
        <Card className="border-[#38bdf8]/20">
          <div className="p-6 border-b border-[#334155] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="text-lg font-bold text-[#f8fafc] flex items-center gap-2">
                <CheckCircle2 size={20} className="text-[#38bdf8]" />
                Công việc đã hoàn thành
              </h2>
              <p className="text-sm text-[#94a3b8] mt-1">Thống kê và xuất báo cáo công việc</p>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="flex bg-[#0f172a] border border-[#334155] rounded-lg p-1">
                <button 
                  onClick={() => setTechFilterMode('period')}
                  className={cn("px-4 py-1.5 text-xs font-medium rounded-lg transition-colors", techFilterMode === 'period' ? "bg-[#38bdf8]/20 text-[#38bdf8]" : "text-[#94a3b8] hover:text-[#f8fafc]")}
                >
                  Theo Quý
                </button>
                <button 
                  onClick={() => setTechFilterMode('range')}
                  className={cn("px-4 py-1.5 text-xs font-medium rounded-lg transition-colors", techFilterMode === 'range' ? "bg-[#38bdf8]/20 text-[#38bdf8]" : "text-[#94a3b8] hover:text-[#f8fafc]")}
                >
                  Tùy chọn
                </button>
              </div>

              {techFilterMode === 'range' ? (
                <div className="flex items-center gap-2">
                  <input type="date" value={techDateRange.start} onChange={e => setTechDateRange({...techDateRange, start: e.target.value})} className="bg-[#0f172a] border border-[#334155] rounded-lg p-2 text-sm text-[#f8fafc]" />
                  <span className="text-[#94a3b8]">-</span>
                  <input type="date" value={techDateRange.end} onChange={e => setTechDateRange({...techDateRange, end: e.target.value})} className="bg-[#0f172a] border border-[#334155] rounded-lg p-2 text-sm text-[#f8fafc]" />
                </div>
              ) : (
                <select 
                  value={techPeriod} 
                  onChange={e => setTechPeriod(e.target.value)}
                  className="bg-[#0f172a] border border-[#334155] rounded-lg p-2 text-sm text-[#f8fafc]"
                >
                  <option value="2026-Q1">Quý 1 / 2026</option>
                  <option value="2026-Q2">Quý 2 / 2026</option>
                  <option value="2026-Q3">Quý 3 / 2026</option>
                  <option value="2026-Q4">Quý 4 / 2026</option>
                </select>
              )}

              <Button onClick={handleExport} variant="primary" className="flex items-center gap-2 shadow-[0_0_15px_rgba(56,189,248,0.3)] min-w-[140px]">
                {/* FileDown import icon is not defined, we'll use a standard text or if imported, use it. But wait, I see `AlertCircle` is imported but I need to make sure `FileDown` is available or just use another icon, let's use BarChartIcon */}
                <BarChartIcon size={16} /> Xuất báo cáo
              </Button>
            </div>
          </div>
          <CardContent className="p-0 sm:p-6">
            {resolvedIssues.length === 0 ? (
              <div className="py-8 text-center text-[#94a3b8]">Không có công việc nào hoàn thành trong thời gian này.</div>
            ) : (
              <ResponsiveTableContainer>
                <table className="w-full min-w-[580px] text-left text-xs sm:text-sm text-[#94a3b8]">
                  <thead className="bg-[#0f172a] border-b border-[#334155]">
                    <tr>
                      <th className="sticky left-0 z-20 bg-[#0f172a] px-3 py-2.5 sm:px-4 sm:py-3 font-medium uppercase text-xs tracking-wider text-[#f8fafc] whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">Phòng/Vị trí</th>
                      <th className="px-3 py-2.5 sm:px-4 sm:py-3 font-medium uppercase text-xs tracking-wider text-[#f8fafc] whitespace-nowrap">Ngày báo cáo</th>
                      <th className="px-3 py-2.5 sm:px-4 sm:py-3 font-medium uppercase text-xs tracking-wider text-[#f8fafc]">Sự cố</th>
                      <th className="px-3 py-2.5 sm:px-4 sm:py-3 font-medium uppercase text-xs tracking-wider text-[#f8fafc] whitespace-nowrap">Loại</th>
                      <th className="px-3 py-2.5 sm:px-4 sm:py-3 font-medium uppercase text-xs tracking-wider text-[#f8fafc] whitespace-nowrap">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#334155]">
                    {resolvedIssues.map(issue => (
                      <tr key={issue.id} className="hover:bg-[#334155]/20 transition-colors">
                        <td className="sticky left-0 z-10 bg-[#1e293b] px-3 py-2.5 sm:px-4 sm:py-3 font-medium text-[#f8fafc] whitespace-nowrap border-r border-white/10 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">
                          {issue.roomId === 'elevator' ? 'Thang máy' : issue.roomId === 'other' ? 'Khác' : `Phòng ${rooms.find(r => r.id === issue.roomId)?.number || ''}`}
                        </td>
                        <td className="px-3 py-2.5 sm:px-4 sm:py-3 text-[#cbd5e1] whitespace-nowrap tabular-nums">{issue.createdAt}</td>
                        <td className="px-3 py-2.5 sm:px-4 sm:py-3 text-[#f8fafc]">{issue.title}</td>
                        <td className="px-3 py-2.5 sm:px-4 sm:py-3 whitespace-nowrap">
                          <span className="text-[#38bdf8] font-medium">{issue.type === 'repair' ? 'Sửa chữa' : 'Dọn dẹp'}</span>
                        </td>
                        <td className="px-3 py-2.5 sm:px-4 sm:py-3 whitespace-nowrap">
                          <Badge variant="success">Hoàn thành</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTableContainer>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (role === 'tenant') {
    const myTenant = tenants.find(t => t.id === currentTenantId);
    const myRoom = rooms.find(r => r.id === myTenant?.roomId);
    const myInvoices = invoices.filter(i => i.tenantId === currentTenantId);
    const pendingInvoices = myInvoices.filter(i => i.status === 'pending' || i.status === 'overdue');
    const myIssues = issues.filter(i => i.roomId === myRoom?.id);

    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-[#f8fafc]">Chào mừng quay trở lại, {user?.name}!</h1>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Card className="border-[#38bdf8]/20 bg-[#38bdf8]/5">
            <CardContent className="p-6 flex items-center space-x-4">
              <div className="p-3 bg-[#38bdf8]/10 text-[#38bdf8] rounded-lg">
                <DollarSign size={24} />
              </div>
              <div>
                <p className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest">Tiền phòng tháng này</p>
                <p className="text-2xl font-bold text-[#f8fafc] mt-1">
                  {pendingInvoices.reduce((sum, inv) => sum + inv.total, 0).toLocaleString()}đ
                </p>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6 flex items-center space-x-4">
              <div className="p-3 bg-[#f59e0b]/10 text-[#f59e0b] rounded-lg">
                <Wrench size={24} />
              </div>
              <div>
                <p className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest">Yêu cầu đang xử lý</p>
                <p className="text-2xl font-bold text-[#f8fafc] mt-1">
                  {myIssues.filter(i => i.status !== 'resolved').length}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 flex items-center space-x-4">
              <div className="p-3 bg-[#10b981]/10 text-[#10b981] rounded-lg">
                <Calendar size={24} />
              </div>
              <div>
                <p className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest">Ngày dọn phòng tiếp theo</p>
                <p className="text-lg font-bold text-[#f8fafc] mt-1">
                  {typeof myRoom?.cleaningSchedule?.[0] === 'string' ? myRoom?.cleaningSchedule?.[0] : (myRoom?.cleaningSchedule?.[0]?.date || 'Chưa có lịch')}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader title="Thông báo & Nhắc nhở" />
            <CardContent>
              <div className="space-y-4">
                {pendingInvoices.length > 0 && (
                   <div className="p-4 bg-[#ef4444]/5 hover:bg-[#ef4444]/10 transition-colors rounded-lg border border-[#ef4444]/20 flex items-start gap-3">
                     <AlertCircle className="w-5 h-5 text-[#ef4444] mt-0.5" />
                     <div>
                       <p className="font-medium text-[#f8fafc]">Vui lòng thanh toán tiền phòng!</p>
                       <p className="text-sm text-[#94a3b8] mt-1">Hạn thanh toán là ngày 05/05. Tổng tiền: {formatVND(pendingInvoices[0].total)}</p>
                       <Button size="sm" className="mt-3">Thanh toán ngay</Button>
                     </div>
                   </div>
                )}
                {myIssues.filter(i => i.status === 'in-progress').length > 0 && (
                  <div className="p-4 bg-[#f59e0b]/5 hover:bg-[#f59e0b]/10 transition-colors rounded-lg border border-[#f59e0b]/20 flex items-start gap-3">
                    <Wrench className="w-5 h-5 text-[#f59e0b] mt-0.5" />
                    <div>
                      <p className="font-medium text-[#f8fafc]">Cập nhật báo cáo sự cố</p>
                      <p className="text-sm text-[#94a3b8] mt-1">Kỹ thuật viên đang xử lý yêu cầu "{myIssues.find(i=>i.status==='in-progress')?.title}".</p>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
             <CardHeader title="Hoạt động gần đây" />
             <CardContent>
                <div className="space-y-3">
                  {myIssues.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-6 text-center bg-[#1e293b]/50 rounded-xl border border-[#334155]/50">
                      <CheckCircle2 className="w-12 h-12 text-[#10b981] mb-3" />
                      <h3 className="text-base font-semibold text-[#f8fafc]">Tuyệt vời!</h3>
                      <p className="text-[#94a3b8] text-sm mt-1 max-w-[250px]">Hiện tại không có sự cố nào cần xử lý. Hãy nghỉ ngơi một chút nhé!</p>
                    </div>
                  ) : 
                    myIssues.slice(0, 5).map(issue => (
                      <div key={issue.id} className="flex justify-between items-center py-3 border-b last:border-0 border-[#334155]/30">
                        <div className="flex items-center gap-3">
                          <div className={cn("p-2 rounded-lg", issue.type === 'cleaning' ? "bg-[#10b981]/10 text-[#10b981]" : "bg-[#38bdf8]/10 text-[#38bdf8]")}>
                            {issue.type === 'cleaning' ? <Sparkles size={14} /> : <Wrench size={14} />}
                          </div>
                          <div>
                            <p className="font-medium text-sm text-[#f8fafc]">{issue.title}</p>
                            <p className="text-[10px] text-[#94a3b8] mt-0.5">{issue.createdAt}</p>
                          </div>
                        </div>
                        <Badge variant={issue.status === 'resolved' ? 'success' : issue.status === 'in-progress' ? 'info' : 'warning'}>
                          {issue.status === 'resolved' ? 'Xong' : issue.status === 'in-progress' ? 'Đang làm' : 'Mới'}
                        </Badge>
                      </div>
                    ))
                  }
                </div>
             </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Landlord Dashboard
  const occupiedRooms = rooms.filter(r => r.status === 'occupied').length;
  const maintenanceRooms = rooms.filter(r => r.status === 'maintenance').length;
  const activeIssuesCount = (issues || []).filter(i => i.status !== 'resolved').length;
  const activeTasksCount = activeIssuesCount;
  
  const [filterMode, setFilterMode] = React.useState<'period' | 'range'>('period');
  const [showAllVisas, setShowAllVisas] = React.useState(false);

  // Visa Expiration Tracking
  const visaExpirations = tenants.reduce((acc, t) => {
    // Only check active tenants in occupied rooms
    const room = rooms.find(r => r.id === t.roomId);
    if (!room || room.status !== 'occupied') return acc;

    const parseRobustDate = (dStr: string) => {
       if (dStr.includes('/')) {
          const parts = dStr.split('/');
          if (parts.length === 3 && parts[2].length === 4) {
             return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
          }
       }
       if (dStr.includes('-')) {
          const parts = dStr.split('-');
          if (parts.length === 3 && parts[2].length === 4) {
             return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
          }
       }
       return new Date(dStr);
    };

    if (t.visaExpiry && !t.visaHandled) {
      const expiryDate = parseRobustDate(t.visaExpiry);
      if (!isNaN(expiryDate.getTime())) {
        expiryDate.setHours(0, 0, 0, 0);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const diffTime = expiryDate.getTime() - today.getTime();
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
        acc.push({ ...t, daysLeft: diffDays, _isSecondary: false, displayTitle: t.name, displayPassportInfo: t.passportNumber });
      }
    }
    if (t.secondaryVisaExpiry && t.secondaryName && !t.secondaryVisaHandled) {
      const expiryDate = parseRobustDate(t.secondaryVisaExpiry);
      if (!isNaN(expiryDate.getTime())) {
        expiryDate.setHours(0, 0, 0, 0);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const diffTime = expiryDate.getTime() - today.getTime();
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
        acc.push({ ...t, daysLeft: diffDays, _isSecondary: true, displayTitle: t.secondaryName, visaExpiry: t.secondaryVisaExpiry, displayPassportInfo: t.secondaryPassportNumber });
      }
    }
    return acc;
  }, [] as any[]).sort((a, b) => a.daysLeft - b.daysLeft);

  const criticalVisas = visaExpirations.filter(v => v.daysLeft <= 15);

  const unregisteredTenants = tenants.reduce((acc, t) => {
    const room = rooms.find(r => r.id === t.roomId);
    if (!room || room.status !== 'occupied') return acc;
    
    // We explicitly check === false so we don't show prompt for older records without this field, or we can just check !t.residenceRegistered
    if (t.name && t.residenceRegistered === false) {
      acc.push({ ...t, _isSecondary: false, displayTitle: t.name, displayPassportInfo: t.passportNumber });
    }
    if (t.secondaryName && t.secondaryResidenceRegistered === false) {
      acc.push({ ...t, _isSecondary: true, displayTitle: t.secondaryName, displayPassportInfo: t.secondaryPassportNumber });
    }
    return acc;
  }, [] as any[]);

  const handleDismissVisa = (v: any) => {
    if (v._isSecondary) {
      updateTenant(v.id, { secondaryVisaHandled: true });
    } else {
      updateTenant(v.id, { visaHandled: true });
    }
  };

  const handleDismissResidence = (t: any) => {
    if (t._isSecondary) {
      updateTenant(t.id, { secondaryResidenceRegistered: true });
    } else {
      updateTenant(t.id, { residenceRegistered: true });
    }
  };

  // Refined Revenue Calculation based on Period or Date Range
  const getInvoicesForPeriod = () => {
    if (filterMode === 'range' && dateRange.start && dateRange.end) {
      return invoices.filter(inv => {
        // inv.month is YYYY-MM
        const invMonth = inv.month;
        const startMonth = dateRange.start.slice(0, 7);
        const endMonth = dateRange.end.slice(0, 7);
        return invMonth >= startMonth && invMonth <= endMonth;
      });
    }

    if (filterMode === 'period' && period) {
      return invoices.filter(inv => {
        // Use inv.month (YYYY-MM) for matching period
        if (period.includes('Q')) {
          const year = period.split('-')[0];
          const quarter = period.split('-')[1];
          if (!inv.month || typeof inv.month !== 'string' || !inv.month.includes('-')) return false;
          const invParts = inv.month.split('-');
          const monthPart = invParts[1];
          const invYear = invParts[0];
          if (invYear !== year) return false;
          if (quarter === 'Q1') return ['01', '02', '03'].includes(monthPart);
          if (quarter === 'Q2') return ['04', '05', '06'].includes(monthPart);
          if (quarter === 'Q3') return ['07', '08', '09'].includes(monthPart);
          if (quarter === 'Q4') return ['10', '11', '12'].includes(monthPart);
        } else {
          // Month format: YYYY-MM explicitly matches inv.month
          return inv.month === period;
        }
        return false;
      });
    }

    return [];
  };

  const currentPeriodInvoices = getInvoicesForPeriod();
  const totalRevenue = currentPeriodInvoices.filter(i => i.status === 'paid').reduce((sum, inv) => sum + inv.total, 0);
  const pendingRevenue = currentPeriodInvoices.filter(i => i.status === 'pending' || i.status === 'overdue').reduce((sum, inv) => sum + inv.total, 0);

  // Dynamic Chart Data based on period/range
  const getChartData = () => {
    if (filterMode === 'range' && dateRange.start && dateRange.end) {
      const data = [];
      const startDate = new Date(dateRange.start);
      const endDate = new Date(dateRange.end);
      
      // Calculate months
      let currentMonth = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
      const endMonthObj = new Date(endDate.getFullYear(), endDate.getMonth(), 1);

      while (currentMonth <= endMonthObj) {
        const m = currentMonth.getMonth() + 1;
        const y = currentMonth.getFullYear();
        const mStr = m < 10 ? `0${m}` : `${m}`;
        const p = `${y}-${mStr}`;
        const rev = invoices.filter(i => i.status === 'paid' && i.month === p).reduce((sum, inv) => sum + inv.total, 0);
        const exp = expenses.filter(e => e.date.startsWith(p)).reduce((sum, e) => sum + e.amount, 0);
        const defaultLabel = `Tháng ${m}/${y}`;
        data.push({ name: customMonths[p] || defaultLabel, revenue: rev, expenses: exp, monthKey: p });
        currentMonth.setMonth(currentMonth.getMonth() + 1);
      }
      return data;
    }

    if (filterMode === 'period' && period) {
      if (period.includes('Q')) {
        const parts = period.split('-');
        const year = parts[0];
        const quarter = parts[1];
        const months = quarter === 'Q1' ? ['01', '02', '03'] : quarter === 'Q2' ? ['04', '05', '06'] : quarter === 'Q3' ? ['07', '08', '09'] : ['10', '11', '12'];
        return months.map(m => {
          const p = `${year}-${m}`;
          const rev = invoices.filter(i => i.status === 'paid' && i.month === p).reduce((sum, inv) => sum + inv.total, 0);
          const exp = expenses.filter(e => e.date.startsWith(p)).reduce((sum, e) => sum + e.amount, 0);
          const defaultLabel = `Tháng ${parseInt(m)}`;
          return { name: customMonths[p] || defaultLabel, revenue: rev, expenses: exp, monthKey: p };
        });
      } else if (period.includes('-')) {
        // Show last 4 months up to current selection
        const [year, month] = period.split('-').map(Number);
        const data = [];
        for (let i = 3; i >= 0; i--) {
          let m = month - i;
          let y = year;
          if (m <= 0) {
            m += 12;
            y -= 1;
          }
          const mStr = m < 10 ? `0${m}` : `${m}`;
          const p = `${y}-${mStr}`;
          const rev = invoices.filter(i => i.status === 'paid' && i.month === p).reduce((sum, inv) => sum + inv.total, 0);
          const exp = expenses.filter(e => e.date.startsWith(p)).reduce((sum, e) => sum + e.amount, 0);
          const defaultLabel = `Tháng ${m}/${y}`;
          data.push({ name: customMonths[p] || defaultLabel, revenue: rev, expenses: exp, monthKey: p });
        }
        return data;
      }
    }

    return [];
  };

  const chartData = getChartData();

  const getPieChartData = () => {
    let filteredEx = expenses || [];
    if (filterMode === 'range' && dateRange.start && dateRange.end) {
      filteredEx = filteredEx.filter(e => e.date >= dateRange.start && e.date <= dateRange.end);
    } else if (filterMode === 'period' && period) {
      filteredEx = filteredEx.filter(e => {
        if (period.includes('Q')) {
          const year = period.split('-')[0];
          const quarter = period.split('-')[1];
          const months = quarter === 'Q1' ? ['01', '02', '03'] : quarter === 'Q2' ? ['04', '05', '06'] : quarter === 'Q3' ? ['07', '08', '09'] : ['10', '11', '12'];
          const exMonth = e.date.split('-')[1];
          const exYear = e.date.split('-')[0];
          return exYear === year && months.includes(exMonth);
        } else if (period.includes('-')) {
          return e.date.startsWith(period);
        }
        return true;
      });
    }

    const categories = {
      electricity: 'Điện',
      water: 'Nước',
      maintenance: 'Bảo trì',
      staff: 'Nhân sự',
      cleaning: 'Vệ sinh',
      tools: 'CCDC/Vật tư',
      operation: 'Vận hành',
      interest: 'Lãi vay',
      other: 'Khác'
    };
    
    const aggregated = filteredEx.reduce((acc, ex) => {
      const cat = categories[ex.category as keyof typeof categories] || 'Khác';
      if (!acc[cat]) acc[cat] = 0;
      acc[cat] += ex.amount;
      return acc;
    }, {} as Record<string, number>);

    return Object.keys(aggregated).map(k => ({ name: k, value: aggregated[k] }));
  };

  const pieChartData = getPieChartData();
  const PIE_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#64748b'];

  const [isExportingExcel, setIsExportingExcel] = React.useState(false);

  const handleExportLandlordExcel = async () => {
    try {
      setIsExportingExcel(true);
      
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Báo Cáo Doanh Thu');

      // Style setup
      const headerRow = worksheet.addRow([
        'STT', 
        'Số phòng', 
        'Tháng',
        'Tiền phòng',
        'Tiền điện',
        'Tiền nước',
        'Dịch vụ khác',
        'Tổng số tiền phải thu', 
        'Số tiền thực tế đã thu', 
        'Ngày nhận tiền', 
        'Hình thức TT', 
        'Trạng thái'
      ]);

      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF00566B' } 
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });

      let totalRent = 0;
      let totalElec = 0;
      let totalWater = 0;
      let totalOthers = 0;
      let totalExpected = 0;
      let totalActual = 0;

      // Add Data Rows
      currentPeriodInvoices.forEach((inv, index) => {
        const room = rooms.find(r => r.id === inv.roomId);
        const roomNumber = room?.number || '';

        let statusStr = inv.status;
        if (inv.status === 'paid') statusStr = 'Đã thu đủ';
        if (inv.status === 'pending') statusStr = 'Còn nợ';
        if (inv.status === 'overdue') statusStr = 'Quá hạn';

        let methodStr = '';
        if (inv.paymentMethod === 'cash') methodStr = 'Tiền mặt';
        if (inv.paymentMethod === 'transfer') methodStr = 'Chuyển khoản';
        if (inv.paymentMethod === 'ewallet') methodStr = 'Ví điện tử / QR';

        const actualPaid = inv.status === 'paid' ? inv.total : 0;
        
        const rent = inv.rentAmount || 0;
        const elec = inv.electricityCost || 0;
        const water = inv.waterCost || 0;
        const otherServices = (inv.internetCost || 0) + (inv.cleaningCost || 0);

        totalRent += rent;
        totalElec += elec;
        totalWater += water;
        totalOthers += otherServices;
        totalExpected += inv.total;
        totalActual += actualPaid;

        const row = worksheet.addRow([
          index + 1,
          roomNumber,
          inv.month || '',
          rent,
          elec,
          water,
          otherServices,
          inv.total || 0,
          actualPaid,
          inv.paymentDate || '',
          methodStr,
          statusStr
        ]);

        row.getCell(4).numFmt = '#,##0';
        row.getCell(5).numFmt = '#,##0';
        row.getCell(6).numFmt = '#,##0';
        row.getCell(7).numFmt = '#,##0';
        row.getCell(8).numFmt = '#,##0';
        row.getCell(9).numFmt = '#,##0';
      });

      // Total Row
      const totalRow = worksheet.addRow([
        'TỔNG CỘNG', 
        '', 
        '', 
        totalRent,
        totalElec,
        totalWater,
        totalOthers,
        totalExpected, 
        totalActual, 
        '',
        '',
        ''
      ]);

      totalRow.eachCell((cell, colNumber) => {
        cell.font = { bold: true };
        cell.border = { bottom: { style: 'double' } };
        if (colNumber >= 4 && colNumber <= 9) {
          cell.numFmt = '#,##0';
        }
      });
      // Merge first 3 cells for the total label
      worksheet.mergeCells(`A${totalRow.number}:C${totalRow.number}`);
      totalRow.getCell(1).alignment = { horizontal: 'right' };

      // Auto-fit columns
      worksheet.columns.forEach(column => {
        let maxLength = 0;
        column.eachCell?.({ includeEmpty: true }, (cell) => {
          const columnLength = cell.value ? cell.value.toString().length : 10;
          if (columnLength > maxLength) maxLength = columnLength;
        });
        column.width = maxLength < 10 ? 10 : maxLength + 2;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `Bao_Cao_Doanh_Thu_${period || 'Ky_moi'}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export error:', error);
      alert('Đã có lỗi xảy ra khi xuất file Excel.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportLandlordPDF = () => {
    // A simple method using print mode. Opens a new window with a table and calls print.
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    let html = `
      <html>
        <head>
          <title>Báo Cáo Doanh Thu</title>
          <style>
            body { font-family: sans-serif; color: #333; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
            th { background-color: #f3f4f6; }
            .header { text-align: center; margin-bottom: 30px; }
            .summary { margin-top: 20px; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>Báo Cáo Doanh Thu - ${appName}</h2>
            <p>Kỳ báo cáo: ${filterMode === 'period' ? period : `Từ ${dateRange.start} đến ${dateRange.end}`}</p>
          </div>
          <table>
            <thead>
              <tr>
                <th>Phòng</th>
                <th>Khách hàng</th>
                <th>Tháng</th>
                <th>Tổng tiền (VND)</th>
                <th>Trạng thái</th>
                <th>Ngày thu</th>
              </tr>
            </thead>
            <tbody>
    `;
    
    currentPeriodInvoices.forEach(inv => {
      const room = rooms.find(r => r.id === inv.roomId);
      const tenant = tenants.find(t => t.roomId === inv.roomId);
      const statusText = inv.status === 'paid' ? 'Đã thu' : inv.status === 'pending' ? 'Chờ thu' : 'Quá hạn';
      html += `
        <tr>
          <td>${room?.number || ''}</td>
          <td>${tenant?.name || ''}</td>
          <td>${inv.month}</td>
          <td>${inv.total.toLocaleString()}</td>
          <td>${statusText}</td>
          <td>${inv.paymentDate || ''}</td>
        </tr>
      `;
    });

    html += `
            </tbody>
          </table>
          <div class="summary">
            <p>Tổng doanh thu: ${totalRevenue.toLocaleString()} VND</p>
            <p>Chờ thu: ${pendingRevenue.toLocaleString()} VND</p>
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.onload = function() {
      printWindow.focus();
      printWindow.print();
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#f8fafc]">{appName}</h1>
          <p className="text-sm text-[#94a3b8]">Báo cáo hiệu suất kinh doanh • Chào {user?.name}</p>
        </div>
        <div className="flex flex-col lg:flex-row items-end lg:items-center gap-3">
          {criticalVisas.length > 0 && (
            <div className="bg-[#ef4444]/10 border border-[#ef4444]/20 px-3 py-1.5 rounded-xl flex items-center gap-3">
              <AlertCircle size={16} className="text-[#ef4444]" />
              <p className="text-[12px] font-bold text-[#ef4444]">
                {criticalVisas.length} khách sắp hết hạn Visa
              </p>
            </div>
          )}

          {billingStatus.pendingRooms.length > 0 && (
            <div className="bg-[#f59e0b]/10 border border-[#f59e0b]/20 px-3 py-1.5 rounded-xl flex items-center gap-3 animate-pulse">
              <AlertCircle size={16} className="text-[#f59e0b]" />
              <p className="text-[12px] font-bold text-[#f59e0b]">
                {billingStatus.pendingRooms.length} phòng tới hạn thu tiền
              </p>
              <Button size="sm" variant="warning" className="h-6 text-[9px] px-2" onClick={billingStatus.generateAll}>
                Tạo nhanh
              </Button>
            </div>
          )}

          <div className="bg-[#1e293b] border border-[#334155] rounded-xl p-1 flex">
            <button 
              onClick={() => setFilterMode('period')}
              className={cn("px-4 py-1.5 text-xs font-medium rounded-lg transition-colors", filterMode === 'period' ? "bg-[#38bdf8]/20 text-[#38bdf8]" : "text-[#94a3b8] hover:text-[#f8fafc]")}
            >
              Tháng / Quý
            </button>
            <button 
              onClick={() => setFilterMode('range')}
              className={cn("px-4 py-1.5 text-xs font-medium rounded-lg transition-colors", filterMode === 'range' ? "bg-[#38bdf8]/20 text-[#38bdf8]" : "text-[#94a3b8] hover:text-[#f8fafc]")}
            >
              Khoảng ngày
            </button>
          </div>

          {filterMode === 'range' ? (
            <div className="flex items-center gap-2 bg-[#1e293b] border border-[#334155] rounded-xl px-3 py-1.5 min-w-[280px]">
               <span className="text-[10px] uppercase font-bold text-[#64748b]">Từ</span>
               <input 
                type="date" 
                value={dateRange.start}
                onChange={(e) => setDateRange({...dateRange, start: e.target.value})}
                className="bg-transparent text-xs text-[#f8fafc] outline-none w-full"
               />
               <span className="text-[10px] uppercase font-bold text-[#64748b]">Đến</span>
               <input 
                type="date" 
                value={dateRange.end}
                onChange={(e) => setDateRange({...dateRange, end: e.target.value})}
                className="bg-transparent text-xs text-[#f8fafc] outline-none w-full"
               />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {/* Year Select */}
              <select 
                value={period.split('-')[0]}
                onChange={(e) => {
                  const newYear = e.target.value;
                  const currentSub = period.split('-')[1] || '06';
                  setPeriod(`${newYear}-${currentSub}`);
                }}
                className="bg-[#1e293b] border border-[#334155] rounded-xl px-3 py-1.5 text-xs text-[#f8fafc] outline-none hover:bg-[#334155]/50 transition-colors h-9 font-semibold"
              >
                <option value="2025">Năm 2025</option>
                <option value="2026">Năm 2026</option>
                <option value="2027">Năm 2027</option>
              </select>

              {/* Month or Quarter Select (YÊU CẦU 3) */}
              <select 
                value={period.split('-')[1]}
                onChange={(e) => {
                  const year = period.split('-')[0];
                  setPeriod(`${year}-${e.target.value}`);
                }}
                className="bg-[#1e293b] border border-[#334155] rounded-xl px-3 py-1.5 text-xs text-[#f8fafc] outline-none hover:bg-[#334155]/50 transition-colors h-9 font-semibold"
              >
                <optgroup label="Lọc theo Quý">
                  <option value="Q1">Quý I</option>
                  <option value="Q2">Quý II</option>
                  <option value="Q3">Quý III</option>
                  <option value="Q4">Quý IV</option>
                </optgroup>
                <optgroup label="Lọc theo Tháng">
                  <option value="01">Tháng 1</option>
                  <option value="02">Tháng 2</option>
                  <option value="03">Tháng 3</option>
                  <option value="04">Tháng 4</option>
                  <option value="05">Tháng 5</option>
                  <option value="06">Tháng 6</option>
                  <option value="07">Tháng 7</option>
                  <option value="08">Tháng 8</option>
                  <option value="09">Tháng 9</option>
                  <option value="10">Tháng 10</option>
                  <option value="11">Tháng 11</option>
                  <option value="12">Tháng 12</option>
                </optgroup>
              </select>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {/* Import Button (YÊU CẦU 3) */}
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileUpload}
              accept=".xlsx,.xls,.pdf"
              className="hidden"
            />
            <Button 
              variant="outline" 
              onClick={() => fileInputRef.current?.click()} 
              disabled={isImporting}
              className="gap-2 h-9 text-xs border-dashed border-[#10b981]/50 text-[#10b981] hover:bg-[#10b981]/10 hover:text-white"
            >
              <Sparkles size={14} /> {isImporting ? 'Đang đọc...' : 'Nhập Doanh Thu (Excel/PDF)'}
            </Button>

            <Button variant="outline" onClick={handleExportLandlordExcel} disabled={isExportingExcel} className="gap-2 h-9 text-xs">
              <BarChartIcon size={14} /> {isExportingExcel ? 'Đang xuất...' : 'Xuất Excel'}
            </Button>
            <Button variant="outline" onClick={handleExportLandlordPDF} className="gap-2 h-9 text-xs">
              <FileDown size={14} /> PDF
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-6 flex items-center space-x-4">
            <div className="p-3 bg-[#38bdf8]/10 text-[#38bdf8] rounded-lg">
              <Home size={24} />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-[#94a3b8]">Lấp đầy</p>
              <p className="text-2xl font-bold text-[#f8fafc] mt-1">{occupiedRooms}/{rooms.length} <span className="text-sm font-normal text-[#94a3b8]">phòng</span></p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 flex items-center space-x-4">
            <div className="p-3 bg-[#10b981]/10 text-[#10b981] rounded-lg">
              <DollarSign size={24} />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-[#94a3b8]">Doanh thu kỳ</p>
              <p className="text-2xl font-bold text-[#f8fafc] mt-1">{formatVND(totalRevenue)}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 flex items-center space-x-4">
            <div className="p-3 bg-[#ef4444]/10 text-[#ef4444] rounded-lg">
              <AlertCircle size={24} />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-[#94a3b8]">Chờ thanh toán</p>
              <p className="text-2xl font-bold text-[#f8fafc] mt-1">{formatVND(pendingRevenue)}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 flex items-center space-x-4">
            <div className="p-3 bg-[#f59e0b]/10 text-[#f59e0b] rounded-lg">
              <Wrench size={24} />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-[#94a3b8]">Tác vụ chưa xử lý</p>
              <p className="text-2xl font-bold text-[#f8fafc] mt-1">{activeTasksCount}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {importMessage && (
        <div className={cn("p-4 mb-6 rounded-xl border text-sm max-w-xl transition-all duration-300 flex items-center justify-between", 
          importMessage.type === 'success' ? "bg-[#10b981]/15 border-[#10b981]/40 text-[#10b981]" : "bg-[#ef4444]/15 border-[#ef4444]/40 text-[#ef4444]"
        )}>
          <span>{importMessage.text}</span>
          <button onClick={() => setImportMessage(null)} className="text-xs hover:underline ml-4 uppercase font-bold tracking-widest">Đóng</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader title={
            <div className="flex items-center gap-2">
              {isEditingRevTitle && role === 'landlord' ? (
                <input 
                  value={revenueTitle} 
                  onChange={e => setRevenueTitle(e.target.value)} 
                  onBlur={() => setIsEditingRevTitle(false)}
                  onKeyDown={(e) => e.key === 'Enter' && setIsEditingRevTitle(false)}
                  className="bg-[#0f172a] border border-[#38bdf8] text-[#f8fafc] px-2 py-1 rounded text-lg font-semibold w-64 outline-none"
                  autoFocus
                />
              ) : (
                <div 
                  className="text-lg font-semibold text-[#f8fafc] flex items-center gap-2 cursor-pointer hover:text-[#38bdf8] transition-colors" 
                  onClick={() => role === 'landlord' && setIsEditingRevTitle(true)}
                  title={role === 'landlord' ? "Nhấn để sửa tiêu đề" : ""}
                >
                  {revenueTitle} - {filterMode === 'range' && dateRange.start && dateRange.end ? `${dateRange.start} đến ${dateRange.end}` : period}
                </div>
              )}
            </div>
          } />
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tickFormatter={(value) => `${value / 1000000}Tr`}
                  tick={{fill: '#f8fafc', fontSize: 12}}
                />
                <Tooltip 
                  formatter={(value: number, name: string) => [`${value.toLocaleString()} ₫`, name]}
                  cursor={{fill: 'rgba(255,255,255,0.05)'}}
                  contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#f8fafc', borderRadius: '12px', border: '1px solid #334155' }}
                />
                <Legend iconType="circle" />
                <Bar dataKey="revenue" name="Doanh thu" fill="#38bdf8" radius={[6, 6, 0, 0]} maxBarSize={45} />
                <Bar dataKey="expenses" name="Chi phí" fill="#ef4444" radius={[6, 6, 0, 0]} maxBarSize={45} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>


        <Card>
          <CardHeader title="Theo dõi Visa (Stamp)" />
          <CardContent>
            <div className="space-y-4">
              {visaExpirations.length === 0 ? (
                <p className="text-sm text-[#94a3b8] italic">Không có dữ liệu visa.</p>
              ) : (
                (showAllVisas ? visaExpirations : visaExpirations.slice(0, 5)).map(v => (
                  <div key={v.id + (v._isSecondary ? '_2' : '_1')} className="group p-3 rounded-lg bg-[#0f172a] border border-[#334155] hover:border-[#38bdf8]/30 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                       <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-[#1e293b] flex items-center justify-center text-[10px] font-bold text-[#f8fafc]">
                          {(v.displayTitle || 'U').charAt(0)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-[#f8fafc]">{v.displayTitle}</p>
                          <p className="text-[10px] text-[#94a3b8]">Phòng {rooms.find(r => r.id === v.roomId)?.number} {v.displayPassportInfo ? `• HC: ${v.displayPassportInfo}` : ''}</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => handleDismissVisa(v)}
                        className="p-1.5 text-[#64748b] hover:text-[#ef4444] transition-colors bg-[#1e293b] rounded opacity-0 group-hover:opacity-100"
                        title="Đã xử lý (Ẩn thông báo)"
                      >
                        <X size={12} />
                      </button>
                    </div>
                    <div className="flex justify-between items-end mt-2 pt-2 border-t border-[#334155]/30">
                       <p className="text-[9px] text-[#64748b]">{formatDate(v.visaExpiry)}</p>
                       <p className={cn("text-[10px] font-bold", v.daysLeft <= 7 ? "text-[#ef4444]" : v.daysLeft <= 15 ? "text-[#f59e0b]" : "text-[#10b981]")}>
                         {v.daysLeft <= 0 ? 'Đã hết hạn' : `Còn ${v.daysLeft} ngày`}
                       </p>
                    </div>
                  </div>
                ))
              )}
              {visaExpirations.length > 5 && (
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="w-full text-[10px] text-[#38bdf8]"
                  onClick={() => setShowAllVisas(!showAllVisas)}
                >
                  {showAllVisas ? 'Thu gọn' : 'Xem tất cả'}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Quản lý hiển thị tên Tháng & Chi tiết doanh thu (YÊU CẦU 3) */}
        {role === 'landlord' && (
          <Card className="lg:col-span-3">
            <CardHeader title="Cấu hình hiển thị Tháng & Chi tiết doanh thu trên biểu đồ" />
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {chartData.map((dataItem: any) => {
                  const mKey = dataItem.monthKey;
                  if (!mKey) return null;
                  return (
                    <div key={mKey} className="p-3 bg-[#0f172a] border border-[#334155]/60 rounded-xl flex flex-col justify-between space-y-3 hover:border-[#38bdf8]/40 transition-colors">
                      <div>
                        {editingMonthKey === mKey ? (
                          <input 
                            type="text"
                            value={editingMonthValue}
                            onChange={e => setEditingMonthValue(e.target.value)}
                            onBlur={() => handleSaveMonthName(mKey)}
                            onKeyDown={e => e.key === 'Enter' && handleSaveMonthName(mKey)}
                            className="bg-[#1e293b] border border-[#38bdf8] text-[#f8fafc] text-xs px-2 py-1 rounded w-full outline-none"
                            autoFocus
                          />
                        ) : (
                          <div 
                            onClick={() => handleStartEditMonth(mKey, dataItem.name)}
                            className="text-xs font-bold text-[#38bdf8] hover:text-[#f8fafc] cursor-pointer flex items-center justify-between group"
                            title="Nhấn để đổi tên hiển thị trên biểu đồ"
                          >
                            <span>{dataItem.name}</span>
                            <span className="text-[9px] text-[#64748b] font-normal group-hover:text-[#38bdf8]">(Đổi tên)</span>
                          </div>
                        )}
                        <p className="text-[10px] text-[#64748b] mt-1 font-mono">Mã: {mKey}</p>
                      </div>
                      <div className="space-y-1 pt-2 border-t border-[#334155]/30">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#94a3b8]">Doanh thu:</span>
                          <span className="text-[#10b981] font-semibold">{dataItem.revenue.toLocaleString()}đ</span>
                        </div>
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#94a3b8]">Chi phí:</span>
                          <span className="text-[#ef4444] font-semibold">{dataItem.expenses.toLocaleString()}đ</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="lg:col-span-2">
          <CardHeader title={
            <div className="flex items-center gap-2">
              {isEditingCostTitle && role === 'landlord' ? (
                <input 
                  value={costTitle} 
                  onChange={e => setCostTitle(e.target.value)} 
                  onBlur={() => setIsEditingCostTitle(false)}
                  onKeyDown={(e) => e.key === 'Enter' && setIsEditingCostTitle(false)}
                  className="bg-[#0f172a] border border-[#38bdf8] text-[#f8fafc] px-2 py-1 rounded text-lg font-semibold w-64 outline-none"
                  autoFocus
                />
              ) : (
                <div 
                  className="text-lg font-semibold text-[#f8fafc] flex items-center gap-2 cursor-pointer hover:text-[#38bdf8] transition-colors" 
                  onClick={() => role === 'landlord' && setIsEditingCostTitle(true)}
                  title={role === 'landlord' ? "Nhấn để sửa tiêu đề" : ""}
                >
                  {costTitle} - {period}
                </div>
              )}
            </div>
          } />
          <CardContent className="h-80 flex justify-center items-center">
            {pieChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {pieChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value: number) => [`${value.toLocaleString()} ₫`, 'Chi phí']}
                    contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#f8fafc', borderRadius: '12px' }}
                  />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-[#94a3b8] italic">Chưa có dữ liệu chi phí.</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader title="Tình trạng kỹ thuật & Bảo trì" />
          <CardContent>
            <div className="space-y-4">
              {(() => {
                const repairIssues = issues.filter(i => i.type === 'repair');
                const resolved = repairIssues.filter(i => i.status === 'resolved').length;
                const inProgress = repairIssues.filter(i => i.status === 'in-progress').length;
                const open = repairIssues.filter(i => i.status === 'open').length;
                const total = repairIssues.length;
                const rate = total > 0 ? Math.round((resolved / total) * 100) : 0;

                return (
                  <>
                    <div className="p-4 bg-[#1e293b]/50 border border-[#334155]/50 rounded-xl">
                      <p className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest">Tỉ lệ hoàn thành</p>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-3xl font-bold text-[#f8fafc]">{rate}%</span>
                        <span className="text-xs text-[#94a3b8]">hiệu suất</span>
                      </div>
                      <div className="mt-3 w-full bg-[#334155] rounded-full h-1.5">
                        <div className="bg-[#38bdf8] h-1.5 rounded-full" style={{ width: `${rate}%` }}></div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 mt-4">
                      <div className="bg-[#0f172a] border border-[#334155] p-3 rounded-lg text-center">
                        <p className="text-xl font-bold text-[#10b981]">{resolved}</p>
                        <p className="text-[10px] uppercase font-bold text-[#94a3b8] mt-1">Đã xong</p>
                      </div>
                      <div className="bg-[#0f172a] border border-[#334155] p-3 rounded-lg text-center">
                        <p className="text-xl font-bold text-[#38bdf8]">{inProgress}</p>
                        <p className="text-[10px] uppercase font-bold text-[#94a3b8] mt-1">Đang sửa</p>
                      </div>
                      <div className="bg-[#0f172a] border border-[#334155] p-3 rounded-lg text-center col-span-2">
                        <p className="text-xl font-bold text-[#fbbf24]">{open}</p>
                        <p className="text-[10px] uppercase font-bold text-[#94a3b8] mt-1">Chưa xử lý (Mới)</p>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </CardContent>
        </Card>
      </div>

      {role === 'landlord' && unregisteredTenants.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3 w-80 pointer-events-none">
          {unregisteredTenants.slice(0, 3).map((t, idx) => (
            <div key={`${t.id}-${t._isSecondary ? 'sec' : 'pri'}-${idx}`} className="bg-[#1e293b] border border-[#8b5cf6]/50 shadow-lg shadow-[#8b5cf6]/10 rounded-xl p-4 flex flex-col gap-2 relative overflow-hidden pointer-events-auto transition-transform hover:-translate-y-1">
               <div className="absolute top-0 left-0 w-1 h-full bg-[#8b5cf6]"></div>
               <div className="flex justify-between items-start">
                 <div>
                   <h4 className="text-[#f8fafc] font-bold text-sm">Task: ĐK Tạm trú / Tạm vắng</h4>
                   <p className="text-[11px] text-[#94a3b8] mt-0.5 whitespace-nowrap overflow-hidden text-ellipsis max-w-[250px]">
                     Khách: <span className="text-[#38bdf8] font-bold">{t.displayTitle}</span> (Phòng {rooms.find(r => r.id === t.roomId)?.number})
                   </p>
                 </div>
               </div>
               <div className="flex justify-end mt-2">
                 <Button size="sm" className="bg-[#8b5cf6] hover:bg-[#7c3aed] text-white text-[10px] h-7 px-3 border-none shadow-none" onClick={() => handleDismissResidence(t)}>
                   <CheckCircle2 size={12} className="mr-1" /> Đã thực hiện
                 </Button>
               </div>
            </div>
          ))}
          {unregisteredTenants.length > 3 && (
            <div className="bg-[#8b5cf6]/20 border border-[#8b5cf6]/30 text-[#8b5cf6] text-center text-xs font-bold rounded-lg py-2 pointer-events-none">
              ... và {unregisteredTenants.length - 3} khách khác
            </div>
          )}
        </div>
      )}
    </div>
  );
}
