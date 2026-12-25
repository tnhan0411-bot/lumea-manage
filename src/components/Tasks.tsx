import React, { useState } from 'react';
import { Card, CardHeader, CardContent, Badge, Button, EditableText, InlineDeleteControl, BatchActionBar, ResponsiveTableContainer } from './ui';
import { useAppContext } from '../lib/context';
import { Task, TaskItem } from '../lib/utils';
import { CheckSquare, Square, Plus, Trash2, CalendarClock, User, CheckCircle, Home, Printer, FileSpreadsheet, ListChecks, ClipboardList } from 'lucide-react';
import { cn, formatDate, formatCompletionDateTime } from '../lib/utils';
import ExcelJS from 'exceljs';
import { DailyTechnicianChecklist } from './DailyTechnicianChecklist';

export function Tasks() {
  const { user, role, tasks, addTask, updateTask, deleteTask, deleteTasksBatch, usersList, rooms, getUiTitle, updateUiTitle } = useAppContext();
  const [activeView, setActiveView] = useState<'daily_checklist' | 'assigned_tasks'>('daily_checklist');
  const [exportError, setExportError] = useState<string | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [title, setTitle] = useState('');
  const [roomId, setRoomId] = useState('');
  const [type, setType] = useState<'daily'|'ad_hoc'>('ad_hoc');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [deadline, setDeadline] = useState('');
  const [items, setItems] = useState<TaskItem[]>([]);
  const [newItemTitle, setNewItemTitle] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'daily' | 'ad_hoc'>('all');
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemTitle.trim()) return;
    setItems([...items, { id: `ti-${Date.now()}`, title: newItemTitle, isCompleted: false }]);
    setNewItemTitle('');
  };
  
  const handleRemoveItem = (id: string) => {
    setItems(items.filter(i => i.id !== id));
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !assignedTo) return;

    if (editingId) {
       updateTask(editingId, {
          title, type, description, assignedTo, deadline: deadline || undefined, items, roomId: roomId || undefined
       });
    } else {
       const newTask: Task = {
         id: `task-${Date.now()}`,
         title,
         type,
         roomId: roomId || undefined,
         description,
         assignedTo,
         deadline: deadline || undefined,
         status: 'pending',
         items,
         createdAt: new Date().toISOString()
       };
       addTask(newTask);
    }
    setShowForm(false);
    resetForm();
  };
  
  const handleEditTask = (task: Task) => {
     setEditingId(task.id);
     setTitle(task.title);
     setRoomId(task.roomId || '');
     setType(task.type || 'ad_hoc');
     setDescription(task.description || '');
     setAssignedTo(task.assignedTo);
     setDeadline(task.deadline || '');
     setItems(task.items || []);
     setShowForm(true);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setRoomId('');
    setType('ad_hoc');
    setDescription('');
    setAssignedTo('');
    setDeadline('');
    setItems([]);
  };

  const safeUsersList = usersList || [];
  const safeTasks = tasks || [];
  const technicians = safeUsersList.filter(u => u.role === 'technician');

  let visibleTasks = role === 'landlord' 
       ? safeTasks
       : safeTasks.filter(t => t.assignedTo === user?.id);

  if (filterType !== 'all') {
      visibleTasks = visibleTasks.filter(t => t.type === filterType);
  }

  visibleTasks = [...visibleTasks].sort((a,b) => {
      if (!a.deadline && !b.deadline) return 0;
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
  });

  const getStatusBadge = (status: Task['status']) => {
    const map = {
       'pending': <Badge variant="warning">CHỜ XỬ LÝ</Badge>,
       'in-progress': <Badge variant="info">ĐANG THỰC HIỆN</Badge>,
       'completed': <Badge variant="success">HOÀN THÀNH</Badge>
    };
    return map[status];
  };

  const calculateProgress = (taskParts: TaskItem[]) => {
    if (!taskParts || taskParts.length === 0) return 0;
    const completed = taskParts.filter(i => i.isCompleted).length;
    return Math.round((completed / taskParts.length) * 100);
  };
  
  const handleToggleSubtask = (taskId: string, itemId: string, currentVal: boolean) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    const nextDone = !currentVal;
    const nowIso = new Date().toISOString();
    const newItems = task.items.map(i =>
      i.id === itemId
        ? {
            ...i,
            isCompleted: nextDone,
            completedAt: nextDone ? nowIso : undefined,
            completedBy: nextDone ? user?.name || 'Kỹ thuật viên' : undefined,
          }
        : i
    );
    updateTask(taskId, { items: newItems });
  };

  // Excel Export Handler for Maintenance Report
  const handleExportMaintenanceExcel = async () => {
    try {
      setIsExportingExcel(true);
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Bao Cao Bao Tri');

      // Add main Title row
      const titleRow = worksheet.addRow(['BÁO CÁO BẢO TRÌ CHI TIẾT THEO PHÒNG']);
      titleRow.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
      titleRow.alignment = { horizontal: 'center', vertical: 'middle' };
      worksheet.mergeCells('A1:C1');
      titleRow.getCell(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0284C7' }
      };
      worksheet.getRow(1).height = 40;

      const headerRow = worksheet.addRow([
        'Số phòng', 
        'Nội dung bảo trì', 
        'Mô tả thực trạng'
      ]);
      worksheet.getRow(2).height = 25;

      headerRow.eachCell((cell) => {
        cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF0F172A' } 
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });

      rooms.forEach(room => {
        const roomTasks = safeTasks.filter(t => t.roomId === room.id);
        roomTasks.forEach(t => {
          const checklistDetails = t.items.length > 0 
            ? `\nChecklist:\n` + t.items.map(i => `${i.isCompleted ? '[x]' : '[ ]'} ${i.title}`).join('\n')
            : '';
          const statusText = t.status === 'completed' ? 'Đã hoàn thành' : t.status === 'in-progress' ? 'Đang thực hiện' : 'Chờ xử lý';
          const progressText = `Tiến độ: ${t.items.filter(i => i.isCompleted).length}/${t.items.length} hoàn thành.`;
          const descText = t.description ? ` Ghi chú: ${t.description}` : '';
          
          const dataRow = worksheet.addRow([
            `Phòng ${room.number}`,
            `${t.title} (${t.type === 'daily' ? 'Hàng ngày' : 'Đột xuất'})${checklistDetails}`,
            `[${statusText}] ${progressText}${descText}`
          ]);
          dataRow.alignment = { wrapText: true, vertical: 'top' };
        });
      });

      // format columns widths
      worksheet.columns[0].width = 18;
      worksheet.columns[1].width = 45;
      worksheet.columns[2].width = 45;

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `Bao_Cao_Bao_Tri_Room_${new Date().toISOString().split('T')[0]}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error(error);
      setExportError('Đã xảy ra lỗi khi xuất file Excel.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  // PDF Export Handler for Maintenance Report (hidden iframe to respect iframe environment)
  const handleExportMaintenancePDF = () => {

    let html = `
      <html>
        <head>
          <title>Báo Cáo Bảo Trì</title>
          <style>
            body { font-family: Arial, sans-serif; color: #1e293b; padding: 30px; }
            table { width: 100%; border-collapse: collapse; margin-top: 25px; }
            th, td { border: 1px solid #cbd5e1; padding: 12px; text-align: left; }
            th { background-color: #f1f5f9; font-weight: bold; color: #0f172a; }
            .header { text-align: center; margin-bottom: 25px; }
            .title { font-size: 24px; font-weight: bold; color: #0284c7; margin-bottom: 5px; text-transform: uppercase; }
            .subtitle { font-size: 14px; color: #64748b; }
            .checklist-list { margin-top: 8px; padding-left: 15px; font-size: 12px; color: #475569; }
            .badge { display: inline-block; padding: 3px 8px; font-size: 11px; font-weight: bold; border-radius: 4px; }
            .badge-success { background-color: #d1fae5; color: #065f46; }
            .badge-info { background-color: #e0f2fe; color: #0369a1; }
            .badge-warning { background-color: #fef3c7; color: #92400e; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="title">Báo Cáo Bảo Trì Theo Phòng</div>
            <div class="subtitle">Thống kê chi tiết các sự cố, bảo dưỡng nâng cấp phòng • Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width: 15%;">Số phòng</th>
                <th style="width: 45%;">Nội dung bảo trì</th>
                <th style="width: 40%;">Mô tả thực trạng</th>
              </tr>
            </thead>
            <tbody>
    `;

    rooms.forEach(room => {
      const roomTasks = safeTasks.filter(t => t.roomId === room.id);
      if (roomTasks.length === 0) return;
      
      roomTasks.forEach((t, idx) => {
        const checklistItems = t.items.map(i => `
          <li>
            ${i.isCompleted ? '✓' : '✗'} ${i.title}
          </li>
        `).join('');

        const checklistHtml = t.items.length > 0 
          ? `<ul class="checklist-list">${checklistItems}</ul>` 
          : '<div style="font-size: 11px; color: #94a3b8; font-style: italic; margin-top: 4px;">Không có checklist chi tiết</div>';

        const statusClass = t.status === 'completed' ? 'badge-success' : t.status === 'in-progress' ? 'badge-info' : 'badge-warning';
        const statusText = t.status === 'completed' ? 'Hoàn thành' : t.status === 'in-progress' ? 'Đang thực hiện' : 'Chờ xử lý';
        const progressPercent = t.items.length > 0 
          ? Math.round((t.items.filter(i => i.isCompleted).length / t.items.length) * 100) 
          : 0;

        html += `
          <tr>
            ${idx === 0 ? `<td rowspan="${roomTasks.length}" style="font-weight: bold; vertical-align: top; background-color: #fafafa; border-right: 2px solid #cbd5e1;">Phòng ${room.number}</td>` : ''}
            <td>
              <div style="font-weight: bold; font-size: 14px;">${t.title}</div>
              <div style="font-size: 11px; color: #64748b; margin-top: 2px;">${t.type === 'daily' ? 'Lặp lại hàng ngày' : 'Sự cố đột xuất'}</div>
              ${checklistHtml}
            </td>
            <td>
              <div style="margin-bottom: 6px;">
                <span class="badge ${statusClass}">${statusText}</span>
                <span style="font-size: 11px; color: #64748b; margin-left: 6px;">Tiến độ: ${progressPercent}%</span>
              </div>
              <div style="font-size: 13px; color: #334155; font-style: italic;">
                ${t.description ? `"${t.description}"` : '<span style="color: #94a3b8;">Không có mô tả chi tiết</span>'}
              </div>
            </td>
          </tr>
        `;
      });
    });

    html += `
            </tbody>
          </table>
        </body>
      </html>
    `;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 1000);
      }, 200);
    } else if (document.body.contains(iframe)) {
      document.body.removeChild(iframe);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Top View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#334155] pb-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveView('daily_checklist')}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[42px]',
              activeView === 'daily_checklist'
                ? 'bg-[#38bdf8] text-[#0f172a] font-semibold'
                : 'bg-[#1e293b]/80 text-[#94a3b8] hover:text-[#f8fafc] border border-white/10'
            )}
          >
            <ListChecks size={17} />
            Checklist hằng ngày
          </button>
          <button
            type="button"
            onClick={() => setActiveView('assigned_tasks')}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[42px]',
              activeView === 'assigned_tasks'
                ? 'bg-[#38bdf8] text-[#0f172a] font-semibold'
                : 'bg-[#1e293b]/80 text-[#94a3b8] hover:text-[#f8fafc] border border-white/10'
            )}
          >
            <ClipboardList size={17} />
            Công việc phân công &amp; Báo cáo ({visibleTasks.length})
          </button>
        </div>
      </div>

      {exportError && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex justify-between items-center">
          <span>{exportError}</span>
          <button onClick={() => setExportError(null)} className="underline ml-3">Đóng</button>
        </div>
      )}

      {activeView === 'daily_checklist' ? (
        <DailyTechnicianChecklist />
      ) : (
        <>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
           <h1 className="text-2xl font-bold text-[#f8fafc]">
             <EditableText
               value={getUiTitle('tasks.title', 'Công việc phân công theo phòng')}
               canEdit={role === 'landlord'}
               onSave={val => updateUiTitle('tasks.title', val)}
             />
           </h1>
           <div className="text-[#94a3b8] mt-1 text-sm">
             <EditableText
               value={getUiTitle('tasks.subtitle', 'Theo dõi tiến độ các phiếu giao việc chi tiết & xuất báo cáo theo phòng')}
               canEdit={role === 'landlord'}
               onSave={val => updateUiTitle('tasks.subtitle', val)}
             />
           </div>
        </div>
        
        <div className="flex flex-col sm:flex-row items-center gap-4">
           {showReport ? (
              <Button variant="outline" onClick={() => setShowReport(false)}>Quay lại Danh sách</Button>
           ) : (
              <>
                 <Button variant="outline" onClick={() => setShowReport(true)} className="flex items-center gap-2 text-[#38bdf8]">
                    Báo cáo theo phòng
                 </Button>
                 <div className="flex bg-[#1e293b] rounded-lg p-1 border border-[#334155]">
                    <button onClick={() => setFilterType('all')} className={cn("px-3 py-1.5 rounded-md text-sm transition-colors", filterType === 'all' ? "bg-[#38bdf8] text-[#0f172a] font-medium" : "text-[#94a3b8] hover:text-[#f8fafc]")}>Tất cả</button>
                    <button onClick={() => setFilterType('daily')} className={cn("px-3 py-1.5 rounded-md text-sm transition-colors", filterType === 'daily' ? "bg-[#38bdf8] text-[#0f172a] font-medium" : "text-[#94a3b8] hover:text-[#f8fafc]")}>Hàng ngày</button>
                    <button onClick={() => setFilterType('ad_hoc')} className={cn("px-3 py-1.5 rounded-md text-sm transition-colors", filterType === 'ad_hoc' ? "bg-[#38bdf8] text-[#0f172a] font-medium" : "text-[#94a3b8] hover:text-[#f8fafc]")}>Đột xuất</button>
                 </div>
                 {role === 'landlord' && (
                    <Button onClick={() => { setShowForm(!showForm); if(!showForm) resetForm(); }}>
                      {showForm ? 'Hủy' : 'Giao Việc Mới'}
                    </Button>
                 )}
              </>
           )}
        </div>
      </div>

      {showReport ? (
         <Card className="bg-[#1e293b] border-[#334155]">
            <div className="p-6 border-b border-[#334155] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
               <div>
                  <h2 className="text-xl font-bold text-[#f8fafc]">
                    <EditableText
                      value={getUiTitle('tasks.reportTitle', 'Báo cáo Bảo trì theo phòng')}
                      canEdit={role === 'landlord'}
                      onSave={val => updateUiTitle('tasks.reportTitle', val)}
                    />
                  </h2>
                  <div className="text-sm text-[#94a3b8] mt-1 font-sans">
                    <EditableText
                      value={getUiTitle('tasks.reportSubtitle', 'Thống kê các hạng mục đã / đang thực hiện tại mỗi phòng')}
                      canEdit={role === 'landlord'}
                      onSave={val => updateUiTitle('tasks.reportSubtitle', val)}
                    />
                  </div>
               </div>
               <div className="flex gap-2">
                  <Button onClick={handleExportMaintenanceExcel} disabled={isExportingExcel} className="flex items-center gap-2 bg-[#10b981]/20 text-[#10b981] hover:bg-[#10b981]/30 border-none">
                    <FileSpreadsheet size={16} /> {isExportingExcel ? 'Đang xuất...' : 'Xuất Excel'}
                  </Button>
                  <Button onClick={handleExportMaintenancePDF} className="flex items-center gap-2 bg-[#0284c7]/20 text-[#0284c7] hover:bg-[#0284c7]/30 border-none">
                    <Printer size={16} /> In PDF
                  </Button>
               </div>
            </div>
            <CardContent className="p-0">
              <ResponsiveTableContainer>
               <table className="w-full min-w-[660px] text-left border-collapse text-xs sm:text-sm">
                  <thead>
                     <tr className="bg-[#0f172a] text-[#94a3b8] text-xs uppercase tracking-wider font-bold">
                        <th className="sticky left-0 z-20 bg-[#0f172a] px-3 py-3 sm:px-6 sm:py-4 border-b border-r border-[#334155] whitespace-nowrap shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]">Số phòng</th>
                        <th className="px-3 py-3 sm:px-6 sm:py-4 border-b border-[#334155] w-[45%]">Nội dung bảo trì</th>
                        <th className="px-3 py-3 sm:px-6 sm:py-4 border-b border-[#334155] w-[40%]">Mô tả thực trạng</th>
                     </tr>
                  </thead>
                  <tbody>
                     {rooms.map(room => {
                        const roomTasks = safeTasks.filter(t => t.roomId === room.id);
                        if (roomTasks.length === 0) return null;
                        return (
                           <React.Fragment key={room.id}>
                              {roomTasks.map((t, idx) => (
                                 <tr key={t.id} className="border-b border-[#334155]/50 hover:bg-[#334155]/20">
                                    {idx === 0 && (
                                       <td className="sticky left-0 z-10 bg-[#1e293b] px-3 py-3 sm:px-6 sm:py-4 text-[#f8fafc] font-bold border-r border-[#334155] align-top whitespace-nowrap shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)]" rowSpan={roomTasks.length}>
                                          Phòng {room.number}
                                       </td>
                                    )}
                                    <td className="px-3 py-3 sm:px-6 sm:py-4 align-top">
                                       <div className="font-semibold text-[#f8fafc] text-sm">{t.title}</div>
                                       <div className="text-xs text-[#94a3b8] mt-1">{t.type === 'daily' ? 'Hàng ngày' : 'Đột xuất'}</div>
                                       {t.items.length > 0 && (
                                          <ul className="text-xs text-[#cbd5e1] space-y-1 mt-2 p-2 bg-[#0f172a]/30 rounded-lg">
                                             {t.items.map(item => (
                                                <li key={item.id} className="flex items-start gap-1.5">
                                                   {item.isCompleted ? <CheckSquare size={12} className="text-[#10b981] mt-0.5 shrink-0" /> : <Square size={12} className="text-[#64748b] mt-0.5 shrink-0" />}
                                                   <span className={cn(item.isCompleted && "text-[#94a3b8] line-through")}>{item.title}</span>
                                                </li>
                                             ))}
                                          </ul>
                                       )}
                                    </td>
                                    <td className="px-3 py-3 sm:px-6 sm:py-4 align-top">
                                       <div className="space-y-2">
                                          <div className="flex flex-wrap items-center gap-2">
                                             {getStatusBadge(t.status)}
                                             <span className="text-xs text-[#38bdf8] font-medium bg-[#38bdf8]/10 px-2 py-0.5 rounded">
                                               Tiến độ: {(t.items || []).filter(i => i.isCompleted).length}/{(t.items || []).length} hoàn thành
                                             </span>
                                          </div>
                                          {t.description ? (
                                             <p className="text-xs text-[#e2e8f0] bg-[#0f172a]/20 p-2 rounded border border-[#334155]/30 italic">"{t.description}"</p>
                                          ) : (
                                             <p className="text-xs text-[#64748b] italic">Không có mô tả chi tiết</p>
                                          )}
                                       </div>
                                    </td>
                                 </tr>
                              ))}
                           </React.Fragment>
                        );
                     })}
                  </tbody>
               </table>
              </ResponsiveTableContainer>
            </CardContent>
         </Card>
      ) : (
         <>
            {showForm && role === 'landlord' && (
        <Card className="bg-[#1e293b] border-2 border-[#38bdf8]">
          <CardHeader title={editingId ? "Thêm/Sửa Checklist" : "Giao Việc Mới"} subtitle="Điền thông tin và tạo các đầu mục Checklist chi tiết" />
          <CardContent className="space-y-6 p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
               <div>
                  <label className="block text-sm font-medium text-[#94a3b8] mb-1">Tên công việc</label>
                  <input 
                     type="text" 
                     className="w-full bg-[#0f172a] border border-[#334155] rounded-xl px-4 py-2.5 text-[#f8fafc] focus:outline-none focus:border-[#38bdf8] focus:ring-1 focus:ring-[#38bdf8]" 
                     placeholder="VD: Kiểm tra định kỳ cơ sở vật chất"
                     value={title} onChange={(e) => setTitle(e.target.value)} required 
                  />
               </div>
               <div>
                  <label className="block text-sm font-medium text-[#94a3b8] mb-1">Loại công việc</label>
                  <select 
                     className="w-full bg-[#0f172a] border border-[#334155] rounded-xl px-4 py-2.5 text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                     value={type} onChange={(e) => setType(e.target.value as 'daily' | 'ad_hoc')} required
                  >
                     <option value="ad_hoc">Đột xuất (Một lần)</option>
                     <option value="daily">Hàng ngày (Lặp lại)</option>
                  </select>
               </div>
               <div>
                  <label className="block text-sm font-medium text-[#94a3b8] mb-1">Gắn với phòng (Tùy chọn)</label>
                  <select 
                     className="w-full bg-[#0f172a] border border-[#334155] rounded-xl px-4 py-2.5 text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                     value={roomId} onChange={(e) => setRoomId(e.target.value)}
                  >
                     <option value="">Không gắn với phòng nào</option>
                     {rooms.map(r => <option key={r.id} value={r.id}>Phòng {r.number}</option>)}
                  </select>
               </div>
               <div>
                  <label className="block text-sm font-medium text-[#94a3b8] mb-1">Giao cho nhân viên</label>
                  <select 
                     className="w-full bg-[#0f172a] border border-[#334155] rounded-xl px-4 py-2.5 text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                     value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} required
                  >
                     <option value="" disabled>-- Chọn kỹ thuật viên --</option>
                     {technicians.map(t => <option key={t.id} value={t.id}>{t.name} ({t.phone})</option>)}
                  </select>
               </div>
               <div>
                  <label className="block text-sm font-medium text-[#94a3b8] mb-1">Hạn chót (Deadline - Tùy chọn)</label>
                  <input 
                     type="datetime-local" 
                     className="w-full bg-[#0f172a] border border-[#334155] rounded-xl px-4 py-2.5 text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]" 
                     value={deadline} onChange={(e) => setDeadline(e.target.value)}
                  />
               </div>
               <div>
                  <label className="block text-sm font-medium text-[#94a3b8] mb-1">Mô tả thêm (Tùy chọn)</label>
                  <input 
                     type="text" 
                     className="w-full bg-[#0f172a] border border-[#334155] rounded-xl px-4 py-2.5 text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]" 
                     placeholder="Ghi chú thêm..."
                     value={description} onChange={(e) => setDescription(e.target.value)} 
                  />
               </div>
            </div>

            <div className="bg-[#0f172a] p-4 rounded-xl border border-[#334155]">
               <h3 className="font-bold text-[#f8fafc] mb-4 text-sm flex items-center gap-2">
                 <CheckSquare size={16} className="text-[#38bdf8]" />
                 Danh sách đầu việc nhỏ (Sub-tasks / Checklist)
               </h3>
               
               <div className="space-y-2 mb-4">
                 {items.length === 0 && <p className="text-xs text-[#94a3b8] italic">Chưa có đầu việc nhỏ. Hãy thêm ít nhất 1 việc.</p>}
                 {items.map((item, idx) => (
                    <div key={item.id} className="flex items-center justify-between bg-[#1e293b] p-2 px-3 rounded-lg border border-[#334155]/50">
                       <span className="text-sm text-[#e2e8f0] flex gap-2 items-center">
                          <Square size={14} className="text-[#64748b]" /> {item.title}
                       </span>
                       <button type="button" onClick={() => handleRemoveItem(item.id)} className="text-[#ef4444] p-1.5 hover:bg-[#ef4444]/10 rounded-md transition-colors"><Trash2 size={14} /></button>
                    </div>
                 ))}
               </div>
               
               <div className="flex gap-2">
                 <input 
                    type="text" 
                    className="flex-1 bg-[#1e293b] border border-[#334155] rounded-lg px-3 py-2 text-sm text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]" 
                    placeholder="Nhập tên đầu việc nhỏ..."
                    value={newItemTitle} onChange={(e) => setNewItemTitle(e.target.value)}
                    onKeyDown={(e) => {
                       if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddItem(e);
                       }
                    }}
                 />
                 <Button type="button" variant="ghost" className="bg-[#38bdf8]/10 text-[#38bdf8] hover:bg-[#38bdf8]/20" onClick={handleAddItem}>
                   <Plus size={16} /> Thêm
                 </Button>
               </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
               <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>Hủy</Button>
               <Button type="button" className="bg-[#10b981] hover:bg-[#059669] text-[#0f172a]" onClick={handleCreateTask}>Lưu Giao Việc</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {role === 'landlord' && (
        <BatchActionBar
          selectedCount={selectedTaskIds.size}
          totalCount={visibleTasks.length}
          onSelectAll={() => setSelectedTaskIds(new Set(visibleTasks.map(t => t.id)))}
          onClearSelection={() => setSelectedTaskIds(new Set())}
          onDeleteSelected={async () => {
            await deleteTasksBatch(Array.from(selectedTaskIds));
            setSelectedTaskIds(new Set());
          }}
          itemLabel="phiếu công việc"
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
         {visibleTasks.map(task => {
            const assignee = safeUsersList.find(u => u.id === task.assignedTo);
            const progress = calculateProgress(task.items);
            const isSelected = selectedTaskIds.has(task.id);
            return (
               <Card key={task.id} className={cn("flex flex-col border-[#334155] bg-[#1e293b] transition-all hover:bg-[#334155]/20", isSelected && "ring-2 ring-[#38bdf8]")}>
                  <div className="p-5 border-b border-[#334155] bg-[#0f172a]/30">
                     <div className="flex justify-between items-start mb-2 gap-2">
                        <div className="flex items-start gap-2.5 pr-2 min-w-0">
                           {role === 'landlord' && (
                             <input
                               type="checkbox"
                               checked={isSelected}
                               onChange={() => {
                                 setSelectedTaskIds(prev => {
                                   const next = new Set(prev);
                                   if (next.has(task.id)) next.delete(task.id);
                                   else next.add(task.id);
                                   return next;
                                 });
                               }}
                               aria-label={`Chọn ${task.title}`}
                               className="mt-1.5 w-4 h-4 rounded border-[#334155] bg-[#0f172a] text-[#38bdf8] cursor-pointer shrink-0"
                             />
                           )}
                           <div className="flex flex-col gap-1 min-w-0">
                             <h3 className="font-bold text-[#f8fafc] text-lg">
                               <EditableText
                                 value={task.title}
                                 canEdit={role === 'landlord'}
                                 onSave={val => updateTask(task.id, { title: val })}
                               />
                             </h3>
                             <div>
                                <Badge variant="ghost" className={cn("text-[10px] font-normal tracking-wide", task.type === 'daily' ? "border-[#10b981]/30 text-[#10b981]" : "border-[#f59e0b]/30 text-[#f59e0b]")}>
                                   {task.type === 'daily' ? 'HẰNG NGÀY' : 'ĐỘT XUẤT'}
                                </Badge>
                             </div>
                           </div>
                        </div>
                        {getStatusBadge(task.status)}
                     </div>
                     {task.description && <p className="text-sm text-[#94a3b8] mb-4">{task.description}</p>}
                     
                     <div className="flex flex-wrap gap-4 text-xs font-medium text-[#94a3b8] mt-2">
                        {task.roomId && (() => {
                           const room = rooms.find(r => r.id === task.roomId);
                           return room ? (
                              <div className="flex items-center gap-1.5 text-[#38bdf8] bg-[#38bdf8]/10 px-2 py-0.5 rounded">
                                 <Home size={14} /> P.{room.number}
                              </div>
                           ) : null;
                        })()}
                        <div className="flex items-center gap-1.5"><CalendarClock size={14} className="text-[#f59e0b]"/> Hạn: {task.deadline && task.deadline.includes('T') ? `${formatDate(task.deadline.split('T')[0])} ${task.deadline.split('T')[1] || ''}` : 'Linh hoạt'}</div>
                        <div className="flex items-center gap-1.5"><User size={14} className="text-[#38bdf8]"/> {assignee?.name || 'Vô danh'}</div>
                     </div>
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                     <div className="mb-4">
                        <div className="flex justify-between items-center text-xs font-bold mb-1.5">
                           <span className="text-[#e2e8f0]">Tiến độ ({(task.items || []).filter(i => i.isCompleted).length}/{(task.items || []).length})</span>
                           <span className={cn(
                              progress === 100 ? "text-[#22c55e]" : "text-[#38bdf8]"
                           )}>{progress}%</span>
                        </div>
                        <div className="h-2 bg-[#0f172a] rounded-full overflow-hidden border border-[#334155]/50">
                           <div 
                              className={cn(
                                 "h-full transition-all duration-500",
                                 progress === 100 ? "bg-[#22c55e]" : "bg-gradient-to-r from-[#0284c7] to-[#38bdf8]"
                               )} 
                              style={{ width: `${progress}%` }}
                           ></div>
                        </div>
                     </div>

                     <div className="space-y-2 mt-auto">
                        {(task.items || []).map(item => (
                           <div key={item.id} className={cn(
                              "flex items-start gap-3 p-3 rounded-lg border transition-colors",
                              item.isCompleted ? "bg-[#22c55e]/5 border-[#22c55e]/20 text-[#94a3b8]" : "bg-[#0f172a] border-[#334155] hover:border-[#38bdf8]/50 text-[#f8fafc]"
                           )}>
                              <input 
                                 type="checkbox"
                                 checked={item.isCompleted}
                                 onChange={() => handleToggleSubtask(task.id, item.id, item.isCompleted)}
                                 className="mt-1 rounded border-[#334155] bg-transparent text-[#22c55e] focus:ring-[#22c55e] cursor-pointer"
                                 disabled={role !== 'technician' && role !== 'landlord'}
                              />
                              <div className="flex-1 min-w-0">
                                <span className={cn("block text-sm", item.isCompleted && "line-through italic")}>
                                  <EditableText
                                    value={item.title}
                                    canEdit={role === 'landlord'}
                                    onSave={val => {
                                      const updated = (task.items || []).map(si =>
                                        si.id === item.id ? { ...si, title: val } : si
                                      );
                                      updateTask(task.id, { items: updated });
                                    }}
                                  />
                                </span>
                                {item.isCompleted && item.completedAt && (
                                  <span className="block text-[11px] text-emerald-400 mt-0.5 tabular-nums">
                                    Đã hoàn thành lúc {formatCompletionDateTime(item.completedAt)}
                                    {item.completedBy ? ` · ${item.completedBy}` : ''}
                                  </span>
                                )}
                              </div>
                           </div>
                        ))}
                     </div>
                  </div>
                  {role === 'landlord' && (
                     <div className="p-3 bg-[#0f172a] border-t border-[#334155] rounded-b-xl flex justify-end items-center gap-2">
                        <Button variant="ghost" className="text-[#38bdf8] hover:bg-[#38bdf8]/10 h-8 px-3 text-xs" onClick={() => handleEditTask(task)}>Sửa</Button>
                        <InlineDeleteControl
                          size="xs"
                          label="Xóa Task"
                          className="h-8 px-3"
                          onConfirm={() => {
                            deleteTask(task.id);
                            setSelectedTaskIds(prev => {
                              const next = new Set(prev);
                              next.delete(task.id);
                              return next;
                            });
                          }}
                        />
                     </div>
                  )}
               </Card>
            );
         })}
         {visibleTasks.length === 0 && (
            <div className="col-span-2 text-center p-12 text-[#94a3b8] bg-[#1e293b]/50 rounded-xl border border-[#334155]/50 border-dashed">
               <CheckCircle size={48} className="mx-auto mb-4 text-[#334155]" />
               <p>Không có công việc nào cần xử lý lúc này.</p>
            </div>
         )}
      </div>
      </>
      )}
        </>
      )}
    </div>
  );
}
