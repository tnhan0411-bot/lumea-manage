import React, { useState } from 'react';
import ExcelJS from 'exceljs';
import { useAppContext } from '../lib/context';
import { Card, CardHeader, CardContent, Badge, Button, EditableText, InlineDeleteControl, BatchActionBar } from './ui';
import { CreditCard, Plus, Trash2, Calendar, DollarSign, Tag, FileText, Edit2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';

const EXPENSE_CATEGORIES = [
  { id: 'salary', label: 'Lương nhân sự', color: 'text-blue-400 bg-blue-400/10', fill: '#60a5fa' },
  { id: 'cleaning', label: 'Dịch vụ vệ sinh', color: 'text-purple-400 bg-purple-400/10', fill: '#c084fc' },
  { id: 'meals', label: 'Chi phí cơm ca', color: 'text-cyan-400 bg-cyan-400/10', fill: '#22d3ee' },
  { id: 'tools', label: 'Mua công cụ/dụng cụ', color: 'text-amber-400 bg-amber-400/10', fill: '#fbbf24' },
  { id: 'operation', label: 'Chi phí vận hành khác', color: 'text-emerald-400 bg-emerald-400/10', fill: '#34d399' },
  { id: 'maintenance', label: 'Chi phí bảo trì/sửa chữa', color: 'text-rose-400 bg-rose-400/10', fill: '#fb7185' },
  { id: 'interest', label: 'Chi phí lãi vay', color: 'text-indigo-400 bg-indigo-400/10', fill: '#818cf8' },
];

export function Expenses() {
  const { role, expenses, addExpense, deleteExpense, deleteExpensesBatch, updateExpense, getUiTitle, updateUiTitle } = useAppContext();
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Set<string>>(new Set());

  const [filterMode, setFilterMode] = useState<'period' | 'range'>('period');
  const [period, setPeriod] = useState(`${new Date().getFullYear()}-Q${Math.floor(new Date().getMonth()/3) + 1}`);
  const [dateRange, setDateRange] = useState({ start: '', end: '' });

  const [category, setCategory] = useState('salary');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [pieLabelType, setPieLabelType] = useState<'none' | 'value' | 'percent'>('none');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || parseFloat(amount) <= 0) return;

    if (editingExpenseId) {
      await updateExpense(editingExpenseId, {
        category: category as any,
        amount: parseFloat(amount),
        date,
        description
      });
      setEditingExpenseId(null);
    } else {
      await addExpense({
        id: `exp-${Date.now()}`,
        category: category as any,
        amount: parseFloat(amount),
        date,
        description
      });
    }

    setAmount('');
    setDescription('');
    setShowAddForm(false);
  };

  const handleEdit = (exp: any) => {
    setEditingExpenseId(exp.id);
    setCategory(exp.category);
    setAmount(exp.amount.toString());
    setDate(exp.date);
    setDescription(exp.description);
    setShowAddForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancel = () => {
    setShowAddForm(false);
    setEditingExpenseId(null);
    setAmount('');
    setDescription('');
    setCategory('salary');
    setDate(new Date().toISOString().split('T')[0]);
  };

  const getCategoryLabel = (catId: string) => {
    return EXPENSE_CATEGORIES.find(c => c.id === catId)?.label || catId;
  };

  const getCategoryColor = (catId: string) => {
    return EXPENSE_CATEGORIES.find(c => c.id === catId)?.color || 'text-gray-400 bg-gray-400/10';
  };

  const filteredExpenses = expenses.filter(exp => {
    if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false;
    if (filterMode === 'period') {
       if (period.includes('Q')) {
          const [year, q] = period.split('-');
          const [y, m, d] = exp.date.split('-');
          if (y !== year) return false;
          const month = parseInt(m);
          if (q === 'Q1') return month >= 1 && month <= 3;
          if (q === 'Q2') return month >= 4 && month <= 6;
          if (q === 'Q3') return month >= 7 && month <= 9;
          if (q === 'Q4') return month >= 10 && month <= 12;
       } else {
          return exp.date.startsWith(period);
       }
    } else { // range
       if (dateRange.start && exp.date < dateRange.start) return false;
       if (dateRange.end && exp.date > dateRange.end) return false;
    }
    return true;
  });

  const totalExpense = filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0);

  const handleExportExcel = async () => {
    const workbook = new ExcelJS.Workbook();
    
    // Summary Sheet
    const summarySheet = workbook.addWorksheet('Tổng hợp chi phí');
    summarySheet.columns = [
      { header: 'Hạng mục', key: 'category', width: 30 },
      { header: 'Tổng tiền', key: 'total', width: 20 },
      { header: 'Tỷ trọng', key: 'percent', width: 15 },
    ];
    
    summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    summarySheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };

    EXPENSE_CATEGORIES.forEach(cat => {
      const catTotal = filteredExpenses.filter(e => e.category === cat.id).reduce((sum, e) => sum + e.amount, 0);
      const percent = totalExpense > 0 ? (catTotal / totalExpense) * 100 : 0;
      if (catTotal > 0) {
        const row = summarySheet.addRow({
          category: cat.label,
          total: catTotal,
          percent: `${percent.toFixed(1)}%`
        });
        row.getCell('total').numFmt = '#,##0';
      }
    });

    summarySheet.addRow({ category: 'TỔNG CỘNG', total: totalExpense, percent: '100%' })
      .font = { bold: true, color: { argb: 'FFEF4444' } };

    // All Details Sheet
    const detailSheet = workbook.addWorksheet('Chi tiết tất cả');
    detailSheet.columns = [
      { header: 'Ngày', key: 'date', width: 15 },
      { header: 'Hạng mục', key: 'category', width: 25 },
      { header: 'Số tiền', key: 'amount', width: 20 },
      { header: 'Mô tả', key: 'description', width: 40 },
    ];
    detailSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    detailSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };

    filteredExpenses.sort((a, b) => a.date.localeCompare(b.date)).forEach(exp => {
      const row = detailSheet.addRow({
        date: exp.date,
        category: getCategoryLabel(exp.category),
        amount: exp.amount,
        description: exp.description || ''
      });
      row.getCell('amount').numFmt = '#,##0';
    });

    // Individual Category Sheets
    EXPENSE_CATEGORIES.forEach(cat => {
      const catExpenses = filteredExpenses.filter(e => e.category === cat.id);
      if (catExpenses.length > 0) {
        // limit sheet name length to 31 chars as per Excel limit
        const sheetName = cat.label.substring(0, 31).replace(/[\\/?*[\]]/g, '');
        const catSheet = workbook.addWorksheet(sheetName);
        catSheet.columns = [
          { header: 'Ngày', key: 'date', width: 15 },
          { header: 'Số tiền', key: 'amount', width: 20 },
          { header: 'Mô tả', key: 'description', width: 40 },
        ];
        catSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        catSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };

        catExpenses.sort((a, b) => a.date.localeCompare(b.date)).forEach(exp => {
          const row = catSheet.addRow({
            date: exp.date,
            amount: exp.amount,
            description: exp.description || ''
          });
          row.getCell('amount').numFmt = '#,##0';
        });
      }
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Bao_Cao_Chi_Phi_${new Date().toISOString().split('T')[0]}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderPieLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, value }: any) => {
    if (pieLabelType === 'none') return null;
    const RADIAN = Math.PI / 180;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);
    const text = pieLabelType === 'percent' ? `${((value / totalExpense) * 100).toFixed(1)}%` : value.toLocaleString();
    return (
      <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize="10px" fontWeight="bold">
        {text}
      </text>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#f8fafc]">
            <EditableText
              value={getUiTitle('expenses.title', 'Quản lý Chi phí')}
              canEdit={role === 'landlord'}
              onSave={val => updateUiTitle('expenses.title', val)}
            />
          </h1>
          <div className="text-[#94a3b8] text-sm">
            <EditableText
              value={getUiTitle('expenses.subtitle', 'Theo dõi các khoản chi lương, vệ sinh, vật dụng...')}
              canEdit={role === 'landlord'}
              onSave={val => updateUiTitle('expenses.subtitle', val)}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <div className="bg-[#1e293b] border border-[#334155] rounded-xl p-1 flex">
            <button 
              onClick={() => setFilterMode('period')}
              className={cn("px-4 py-1.5 text-xs font-medium rounded-lg transition-colors", filterMode === 'period' ? "bg-[#38bdf8]/20 text-[#38bdf8]" : "text-[#94a3b8] hover:text-[#f8fafc]")}
            >
              Quý / Tháng
            </button>
            <button 
              onClick={() => setFilterMode('range')}
              className={cn("px-4 py-1.5 text-xs font-medium rounded-lg transition-colors", filterMode === 'range' ? "bg-[#38bdf8]/20 text-[#38bdf8]" : "text-[#94a3b8] hover:text-[#f8fafc]")}
            >
              Khoảng ngày
            </button>
          </div>

          {filterMode === 'range' ? (
            <div className="flex items-center gap-2 bg-[#1e293b] border border-[#334155] rounded-xl px-3 py-1.5">
               <input 
                type="date" 
                value={dateRange.start}
                onChange={(e) => setDateRange({...dateRange, start: e.target.value})}
                className="bg-transparent text-xs text-[#f8fafc] outline-none w-[110px]"
               />
               <span className="text-[#64748b]">-</span>
               <input 
                type="date" 
                value={dateRange.end}
                onChange={(e) => setDateRange({...dateRange, end: e.target.value})}
                className="bg-transparent text-xs text-[#f8fafc] outline-none w-[110px]"
               />
            </div>
          ) : (
            <select 
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="bg-[#1e293b] border border-[#334155] rounded-xl px-4 py-1.5 text-sm text-[#f8fafc] outline-none hover:bg-[#334155]/50 transition-colors h-9"
            >
              <option value="2026-Q1">Quý 1 / 2026</option>
              <option value="2026-Q2">Quý 2 / 2026</option>
              <option value="2026-Q3">Quý 3 / 2026</option>
              <option value="2026-Q4">Quý 4 / 2026</option>
              <option value="2026-01">Tháng 1 / 2026</option>
              <option value="2026-02">Tháng 2 / 2026</option>
              <option value="2026-03">Tháng 3 / 2026</option>
              <option value="2026-04">Tháng 4 / 2026</option>
              <option value="2026-05">Tháng 5 / 2026</option>
              <option value="2026-06">Tháng 6 / 2026</option>
              <option value="2026-07">Tháng 7 / 2026</option>
              <option value="2026-08">Tháng 8 / 2026</option>
              <option value="2026-09">Tháng 9 / 2026</option>
              <option value="2026-10">Tháng 10 / 2026</option>
              <option value="2026-11">Tháng 11 / 2026</option>
              <option value="2026-12">Tháng 12 / 2026</option>
            </select>
          )}

          <select 
             value={categoryFilter}
             onChange={(e) => setCategoryFilter(e.target.value)}
             className="bg-[#1e293b] border border-[#334155] rounded-xl px-4 py-1.5 text-sm text-[#f8fafc] outline-none hover:bg-[#334155]/50 transition-colors h-9"
          >
             <option value="all">Tất cả hạng mục</option>
             {EXPENSE_CATEGORIES.map(cat => (
                <option key={cat.id} value={cat.id}>{cat.label}</option>
             ))}
          </select>
          
          <Button variant="outline" onClick={handleExportExcel}>
            <FileText size={18} className="mr-2" /> Xuất Excel
          </Button>

          <Button onClick={showAddForm ? handleCancel : () => setShowAddForm(true)} variant={showAddForm ? "outline" : "primary"}>
            {showAddForm ? 'Hủy' : (
              <div className="flex items-center gap-2">
                <Plus size={18} />
                Nhập chi phí
              </div>
            )}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-1 h-fit">
          <CardHeader
            title={
              <EditableText
                value={getUiTitle('expenses.overviewTitle', 'Tổng quan chi phí')}
                canEdit={role === 'landlord'}
                onSave={val => updateUiTitle('expenses.overviewTitle', val)}
              />
            }
          />
          <CardContent className="space-y-6">
            <div className="p-4 bg-[#1e293b]/50 rounded-xl border border-[#334155]">
              <div className="flex justify-between items-center mb-2">
                <span className="text-[#94a3b8] text-sm">Tổng chi tiêu</span>
                <DollarSign size={18} className="text-[#38bdf8]" />
              </div>
              <div className="text-2xl font-bold text-[#f8fafc]">
                {totalExpense.toLocaleString()} <span className="text-sm font-normal text-[#94a3b8]">VND</span>
              </div>
            </div>

            {totalExpense > 0 && (
              <div className="space-y-4">
                <div className="flex bg-[#1e293b] p-1 rounded-lg border border-[#334155]">
                   <button onClick={() => setPieLabelType('none')} className={cn("flex-1 text-xs py-1 rounded-md transition-colors", pieLabelType === 'none' ? "bg-[#334155] text-white" : "text-[#94a3b8] hover:text-white")}>Ẩn nhãn</button>
                   <button onClick={() => setPieLabelType('value')} className={cn("flex-1 text-xs py-1 rounded-md transition-colors", pieLabelType === 'value' ? "bg-[#334155] text-white" : "text-[#94a3b8] hover:text-white")}>Số tiền</button>
                   <button onClick={() => setPieLabelType('percent')} className={cn("flex-1 text-xs py-1 rounded-md transition-colors", pieLabelType === 'percent' ? "bg-[#334155] text-white" : "text-[#94a3b8] hover:text-white")}>Phần trăm</button>
                </div>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={EXPENSE_CATEGORIES.map(cat => ({
                          name: cat.label,
                          value: filteredExpenses.filter(e => e.category === cat.id).reduce((sum, e) => sum + e.amount, 0),
                          fill: cat.fill
                        })).filter(d => d.value > 0)}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={70}
                        paddingAngle={2}
                        dataKey="value"
                        labelLine={false}
                        label={renderPieLabel}
                      >
                        {EXPENSE_CATEGORIES.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip 
                        formatter={(value: number) => `${value.toLocaleString()} đ`}
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc', fontSize: '12px' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <h4 className="text-xs font-bold text-[#64748b] uppercase tracking-wider">Phân bổ theo hạng mục</h4>
              {EXPENSE_CATEGORIES.map(cat => {
                const catTotal = filteredExpenses.filter(e => e.category === cat.id).reduce((sum, e) => sum + e.amount, 0);
                const percentage = totalExpense > 0 ? (catTotal / totalExpense) * 100 : 0;
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#94a3b8]">{cat.label}</span>
                      <span className="text-[#f8fafc] font-medium">{catTotal.toLocaleString()}</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#1e293b] rounded-full overflow-hidden">
                      <div 
                        className={cn("h-full rounded-full transition-all duration-1000", cat.color.split(' ')[1])}
                        style={{ width: `${percentage}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-2 space-y-6">
          {showAddForm && (
            <Card className="bg-[#1e293b]/50 border-dashed border-[#38bdf8]/50 animate-in fade-in slide-in-from-top-4">
              <CardContent className="p-6">
                <form onSubmit={handleAdd} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-[#94a3b8]">Hạng mục chi</label>
                      <select 
                        value={category}
                        onChange={e => setCategory(e.target.value)}
                        className="w-full rounded-lg bg-[#0f172a] border-[#334155] text-[#f8fafc] p-2.5 text-sm focus:ring-[#38bdf8] focus:border-[#38bdf8] border"
                      >
                        {EXPENSE_CATEGORIES.map(cat => (
                          <option key={cat.id} value={cat.id}>{cat.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-[#94a3b8]">Ngày chi</label>
                      <input 
                        type="date"
                        value={date}
                        onChange={e => setDate(e.target.value)}
                        className="w-full rounded-lg bg-[#0f172a] border-[#334155] text-[#f8fafc] p-2.5 text-sm focus:ring-[#38bdf8] focus:border-[#38bdf8] border"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-[#94a3b8]">Số tiền (VND)</label>
                      <div className="relative">
                        <input 
                          type="number"
                          value={amount}
                          onChange={e => setAmount(e.target.value)}
                          className="w-full rounded-lg bg-[#0f172a] border-[#334155] text-[#f8fafc] p-2.5 pl-10 text-sm focus:ring-[#38bdf8] focus:border-[#38bdf8] border"
                          placeholder="Ví dụ: 5000000"
                        />
                        <DollarSign className="absolute left-3 top-2.5 text-[#64748b]" size={18} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-[#94a3b8]">Ghi chú / Mô tả</label>
                      <input 
                        type="text"
                        value={description}
                        onChange={e => setDescription(e.target.value)}
                        className="w-full rounded-lg bg-[#0f172a] border-[#334155] text-[#f8fafc] p-2.5 text-sm focus:ring-[#38bdf8] focus:border-[#38bdf8] border"
                        placeholder="Mua công cụ dọn dẹp, Trả lương tháng 4..."
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full">
                    {editingExpenseId ? 'Cập nhật khoản chi' : 'Lưu khoản chi'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#64748b] uppercase tracking-wider mb-2">
              <EditableText
                value={getUiTitle('expenses.historyTitle', 'Lịch sử chi trong kỳ')}
                canEdit={role === 'landlord'}
                onSave={val => updateUiTitle('expenses.historyTitle', val)}
              />
            </h3>

            <BatchActionBar
              selectedCount={selectedExpenseIds.size}
              totalCount={filteredExpenses.length}
              onSelectAll={() => setSelectedExpenseIds(new Set(filteredExpenses.map(e => e.id)))}
              onClearSelection={() => setSelectedExpenseIds(new Set())}
              onDeleteSelected={async () => {
                await deleteExpensesBatch(Array.from(selectedExpenseIds));
                setSelectedExpenseIds(new Set());
              }}
              itemLabel="khoản chi"
            />

            {filteredExpenses.length === 0 ? (
              <div className="text-center py-12 bg-[#1e293b]/50 rounded-xl border border-dashed border-[#334155]">
                <FileText className="mx-auto h-12 w-12 text-[#334155] mb-3" />
                <p className="text-[#94a3b8] font-medium">Chưa có dữ liệu chi phí nào.</p>
              </div>
            ) : (
              [...filteredExpenses].sort((a,b) => b.date.localeCompare(a.date)).map(exp => {
                const isSelected = selectedExpenseIds.has(exp.id);
                return (
                <div key={exp.id} className={cn("flex items-center justify-between p-4 bg-[#1e293b]/30 rounded-xl border border-[#334155] hover:bg-[#1e293b]/50 transition-colors group", isSelected && "ring-1 ring-[#38bdf8] bg-[#38bdf8]/[0.06]")}>
                  <div className="flex items-center gap-3.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {
                        setSelectedExpenseIds(prev => {
                          const next = new Set(prev);
                          if (next.has(exp.id)) next.delete(exp.id);
                          else next.add(exp.id);
                          return next;
                        });
                      }}
                      aria-label={`Chọn khoản chi ${exp.description || exp.date}`}
                      className="rounded border-[#334155] bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                    />
                    <div className={cn("p-2.5 rounded-lg shrink-0", getCategoryColor(exp.category))}>
                      <Tag size={20} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-semibold text-[#f8fafc]">{getCategoryLabel(exp.category)}</h4>
                        <span className="text-xs text-[#64748b]">|</span>
                        <span className="text-xs text-[#94a3b8] flex items-center gap-1">
                          <Calendar size={12} /> {exp.date}
                        </span>
                      </div>
                      <p className="text-[#64748b] text-sm truncate">{exp.description || 'Không có mô tả'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-[#f8fafc]">{exp.amount.toLocaleString()} VND</span>
                    <div className="flex items-center gap-1">
                      <button 
                        onClick={() => handleEdit(exp)}
                        className="p-2 text-[#64748b] hover:text-[#38bdf8] transition-colors sm:opacity-0 sm:group-hover:opacity-100"
                        title="Sửa"
                      >
                        <Edit2 size={16} />
                      </button>
                      <InlineDeleteControl
                        size="xs"
                        title="Xóa khoản chi"
                        onConfirm={async () => {
                          await deleteExpense(exp.id);
                          setSelectedExpenseIds(prev => {
                            const next = new Set(prev);
                            next.delete(exp.id);
                            return next;
                          });
                        }}
                      />
                    </div>
                  </div>
                </div>
              )})
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
