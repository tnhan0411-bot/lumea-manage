import React, { useState } from 'react';
import ExcelJS from 'exceljs';
import { useAppContext } from '../lib/context';
import { Card, CardContent, Badge, Button, EditableText, InlineDeleteControl } from './ui';
import { User, Check, Clock, X, Save, FileText, Plus, Trash2, Calendar, Paperclip, LogOut, Receipt, Download } from 'lucide-react';
import { Room, cn, Attachment, formatDate, calculateRentForMonth } from '../lib/utils';
import { RoomReports } from './RoomReports';

export function RoomList() {
  const { rooms, tenants, issues, invoices, updateRoom, updateTenant, addTenant, addRoom, deleteRoom, checkoutRoom, addInvoice, role, cleaningSchedules, getUiTitle, updateUiTitle } = useAppContext();
  const [activeTab, setActiveTab] = useState<'grid' | 'reports'>('grid');
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmCheckoutId, setConfirmCheckoutId] = useState<string | null>(null);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [tempRoom, setTempRoom] = useState<Room | null>(null);
  const [tempTenantName, setTempTenantName] = useState('');
  const [tempPassportExpiry, setTempPassportExpiry] = useState('');
  const [tempPassportNumber, setTempPassportNumber] = useState('');
  const [tempSecondaryName, setTempSecondaryName] = useState('');
  const [tempSecondaryPassportExpiry, setTempSecondaryPassportExpiry] = useState('');
  const [tempSecondaryPassportNumber, setTempSecondaryPassportNumber] = useState('');
  const [newAttachmentName, setNewAttachmentName] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [showExtensionReminder, setShowExtensionReminder] = useState<boolean>(false);

  const [isExporting, setIsExporting] = useState(false);
  const [isExportingLayout, setIsExportingLayout] = useState(false);

  const handleExportRoomLayoutExcel = async () => {
    try {
      setIsExportingLayout(true);
      
      const roomsData = rooms.map(room => {
        const tenant = tenants.find(t => t.roomId === room.id);
        
        let statusStr = "Phòng trống sạch";
        let statusCode = "available";
        
        if (room.status === 'maintenance') {
          statusStr = "Đang bảo trì";
          statusCode = "maintenance";
        } else if (room.status === 'occupied') {
          if (room.isExtended) {
            statusStr = "Khách gia hạn";
            statusCode = "extended";
          } else {
            statusStr = "Đang có khách";
            statusCode = "occupied";
          }
        } else {
          if (room.cleanStatus === 'dirty') {
            statusStr = "Phòng bẩn chưa dọn";
            statusCode = "dirty";
          } else if (room.cleanStatus === 'cleaning') {
            statusStr = "Đang dọn dẹp";
            statusCode = "cleaning";
          } else {
            statusStr = "Phòng trống sạch";
            statusCode = "available";
          }
        }

        let nextCleaningStr = "-";
        const pendingSchedule = cleaningSchedules?.find(s => s.roomId === room.id && s.status !== 'completed');
        if (pendingSchedule) {
          const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
          try {
            const d = new Date(pendingSchedule.scheduledDate);
            const dayName = isNaN(d.getTime()) ? "" : days[d.getDay()];
            const formattedDate = pendingSchedule.scheduledDate.split('-').reverse().join('/');
            nextCleaningStr = `${dayName ? dayName + ', ' : ''}${formattedDate} ${pendingSchedule.scheduledTime || ''}`.trim();
          } catch {
            nextCleaningStr = `${pendingSchedule.scheduledDate} ${pendingSchedule.scheduledTime || ''}`.trim();
          }
        } else if (room.recurringCleaning && room.recurringCleaning.daysOfWeek?.length > 0) {
          const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
          const dayNames = room.recurringCleaning.daysOfWeek.map(d => days[d]).join(', ');
          nextCleaningStr = `Định kỳ (${dayNames}) lúc ${room.recurringCleaning.time}`;
        }

        return {
          roomNumber: room.number,
          status: statusStr,
          statusCode: statusCode,
          guestName: tenant?.name || '',
          passport: tenant?.passportNumber || '',
          visaExpiry: tenant?.visaExpiry ? formatDate(tenant.visaExpiry) : '',
          checkIn: room.leaseStart ? formatDate(room.leaseStart) : '',
          checkOut: room.leaseEnd ? formatDate(room.leaseEnd) : '',
          nextCleaning: nextCleaningStr
        };
      });

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Sơ đồ phòng');

      worksheet.addRow([
        'Số phòng', 
        'Trạng thái', 
        'Mã TT',
        'Tên khách', 
        'Số Passport',
        'Hạn Visa', 
        'Ngày check-in', 
        'Ngày check-out',
        'Lịch dọn phòng'
      ]);

      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).alignment = { horizontal: 'center' };

      roomsData.forEach(row => {
        worksheet.addRow([
          row.roomNumber,
          row.status,
          row.statusCode,
          row.guestName,
          row.passport,
          row.visaExpiry,
          row.checkIn,
          row.checkOut,
          row.nextCleaning
        ]);
      });

      // Auto-fit columns
      worksheet.columns.forEach(column => {
        let maxLength = 0;
        column.eachCell?.({ includeEmpty: true }, (cell) => {
          const columnLength = cell.value ? cell.value.toString().length : 12;
          if (columnLength > maxLength) maxLength = columnLength;
        });
        column.width = maxLength < 12 ? 12 : maxLength + 2;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      
      const filename = `Bao_Cao_So_Do_Phong_${new Date().toISOString().split('T')[0]}.xlsx`;

      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
       console.error("Chi tiết lỗi xuất Excel:", error);
       setFeedbackBanner({ type: 'error', message: error instanceof Error ? error.message : "Lỗi xuất file Excel sơ đồ phòng!" });
    } finally {
      setIsExportingLayout(false);
    }
  };

  const handleExportReport = async () => {
    try {
      setIsExporting(true);
      const roomsData = rooms.map((r, index) => {
        const tenant = tenants.find(t => t.roomId === r.id);
          
        return {
          stt: index + 1,
          number: r.number || 'N/A',
          tenantName: tenant?.name || 'Trống',
          price: r.price || 0,
          initialElectricityMeter: r.initialElectricityMeter || '',
          passport: tenant?.passportNumber || 'N/A',
          visa: tenant?.visaExpiry ? formatDate(tenant.visaExpiry) : 'N/A',
          checkIn: r.leaseStart ? formatDate(r.leaseStart) : '',
          checkOut: r.leaseEnd ? formatDate(r.leaseEnd) : ''
        };
      });

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Quản lý phòng');

      worksheet.addRow([
        'STT', 
        'Số phòng', 
        'Tên người thuê', 
        'Giá thuê (VND)', 
        'Số điện đầu',
        'Số Passport',
        'Hạn Visa', 
        'Ngày ở', 
        'Ngày đi'
      ]);

      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).alignment = { horizontal: 'center' };

      roomsData.forEach(row => {
        const itemRow = worksheet.addRow([
          row.stt,
          row.number,
          row.tenantName,
          row.price,
          row.initialElectricityMeter,
          row.passport,
          row.visa,
          row.checkIn,
          row.checkOut
        ]);
        
        itemRow.getCell(4).numFmt = '#,##0';
      });

      // Auto-fit columns
      worksheet.columns.forEach(column => {
        let maxLength = 0;
        column.eachCell?.({ includeEmpty: true }, (cell) => {
          const columnLength = cell.value ? cell.value.toString().length : 12;
          if (columnLength > maxLength) maxLength = columnLength;
        });
        column.width = maxLength < 12 ? 12 : maxLength + 2;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      
      const filename = `Bao_Cao_Phong_${new Date().toISOString().split('T')[0]}.xlsx`;

      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
       console.error("Chi tiết lỗi xuất Excel:", error);
       setFeedbackBanner({ type: 'error', message: error instanceof Error ? error.message : "Lỗi xuất file Excel báo cáo. Vui lòng thử lại!" });
    } finally {
      setIsExporting(false);
    }
  };

  const extendLease = (months: number) => {
    if (tempRoom) {
      let date = new Date();
      if (tempRoom.leaseEnd) {
        date = new Date(tempRoom.leaseEnd);
      }
      date.setMonth(date.getMonth() + months);
      setTempRoom({ ...tempRoom, leaseEnd: date.toISOString().split('T')[0] });
    }
  };

  const handleEditClick = (room: Room) => {
    if (role === 'tenant') return;
    setEditingRoomId(room.id);
    setTempRoom({ 
      ...room, 
      attachments: room.attachments || [], 
      features: room.features || [] 
    });
    const tenant = tenants.find(t => t.roomId === room.id);
    setTempTenantName(tenant ? tenant.name : '');
    setTempPassportExpiry(tenant?.visaExpiry || '');
    setTempPassportNumber(tenant?.passportNumber || '');
    setTempSecondaryName(tenant?.secondaryName || '');
    setTempSecondaryPassportExpiry(tenant?.secondaryVisaExpiry || '');
    setTempSecondaryPassportNumber(tenant?.secondaryPassportNumber || '');
  };

  const handleSave = async () => {
    if (tempRoom) {
      setIsSaving(true);
      try {
        const originalRoom = rooms.find(r => r.id === tempRoom.id);
        
        // Ensure we pass all fields from tempRoom
        await updateRoom(tempRoom.id, { ...tempRoom });
        
        // Check for lease extension to remind about related tasks
        let isLeaseExtended = false;
        if (originalRoom?.status === 'occupied' && originalRoom.leaseEnd && tempRoom.leaseEnd) {
          const d1 = new Date(originalRoom.leaseEnd);
          const d2 = new Date(tempRoom.leaseEnd);
          if (d2 > d1) {
            isLeaseExtended = true;
          }
        }
        
        // Handle tenant detachment if room becomes available/maintenance
        if (tempRoom.status !== 'occupied') {
          const tenant = tenants.find(t => t.roomId === tempRoom.id);
          if (tenant) {
            await updateTenant(tenant.id, { roomId: "" });
          }
        } else {
          // Room is occupied
          const tenant = tenants.find(t => t.roomId === tempRoom.id);
          if (tenant) {
            await updateTenant(tenant.id, { 
              name: tempTenantName, 
              visaExpiry: tempPassportExpiry || "",
              passportNumber: tempPassportNumber || "",
              secondaryName: tempSecondaryName || "",
              secondaryVisaExpiry: tempSecondaryPassportExpiry || "",
              secondaryPassportNumber: tempSecondaryPassportNumber || "",
              contractEnd: tempRoom.leaseEnd || ""
            });
          } else if (tempTenantName) {
            // ... (keep the rest of adding tenant logic)
            // If no tenant exists but name is provided, create one
            const newTenantId = `t-${Date.now()}`;
            await addTenant({
              id: newTenantId,
              name: tempTenantName,
              roomId: tempRoom.id,
              phone: '',
              email: '',
              contractStart: tempRoom.leaseStart || new Date().toISOString().split('T')[0],
              contractEnd: tempRoom.leaseEnd || '',
              visaExpiry: tempPassportExpiry || "",
              passportNumber: tempPassportNumber || "",
              secondaryName: tempSecondaryName || "",
              secondaryVisaExpiry: tempSecondaryPassportExpiry || "",
              secondaryPassportNumber: tempSecondaryPassportNumber || "",
              residenceRegistered: false,
              secondaryResidenceRegistered: false
            });

            // Auto-generate invoice for the new stay
            const now = new Date();
            const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            await addInvoice({
              id: `inv-${Date.now()}`,
              roomId: tempRoom.id,
              tenantId: newTenantId,
              month: currentMonth,
              rent: tempRoom.price,
              electricity: 0,
              water: 0,
              other: 0,
              total: tempRoom.price,
              status: 'pending',
              dueDate: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-05`,
              issueDate: now.toISOString().split('T')[0]
            });
          }
        }
        setEditingRoomId(null);
        if (isLeaseExtended) {
           setShowExtensionReminder(true);
        }
      } catch (error) {
        console.error("Error saving room data:", error);
        setFeedbackBanner({ type: 'error', message: "Có lỗi xảy ra khi lưu dữ liệu. Vui lòng thử lại." });
      } finally {
        setIsSaving(false);
      }
    }
  };

  const handleAddNewRoom = () => {
    const maxId = rooms.reduce((max, r) => {
      const num = parseInt(r.id.replace('r', ''));
      return !isNaN(num) && num > max ? num : max;
    }, 0);
    const newId = `r${maxId + 1}-${Date.now()}`;
    const numericRooms = rooms.map(r => parseInt(r.number)).filter(n => !isNaN(n));
    const nextRoomNum = numericRooms.length > 0 ? (Math.max(...numericRooms) + 1).toString() : "101";

    addRoom({
      id: newId,
      number: nextRoomNum,
      status: 'available',
      price: 5000000,
      features: [],
      cleaningSchedule: [],
      attachments: []
    });
    setFeedbackBanner({ type: 'success', message: `Đã thêm Phòng ${nextRoomNum}.` });
  };

  const handleConfirmCheckout = (id: string) => {
    checkoutRoom(id);
    setConfirmCheckoutId(null);
    setEditingRoomId(null);
    setFeedbackBanner({ type: 'success', message: 'Đã xác nhận trả phòng.' });
  };

  const handleDeleteRoom = (id: string) => {
    deleteRoom(id);
    setEditingRoomId(null);
    setFeedbackBanner({ type: 'success', message: 'Đã xóa phòng khỏi hệ thống.' });
  };

  const addAttachment = () => {
    if (newAttachmentName && tempRoom) {
      const newAtt: Attachment = {
        id: `att-${Date.now()}`,
        name: newAttachmentName,
        url: '#',
        type: 'other',
        uploadedAt: new Date().toISOString().split('T')[0]
      };
      setTempRoom({
        ...tempRoom,
        attachments: [...tempRoom.attachments, newAtt]
      });
      setNewAttachmentName('');
    }
  };

  const removeAttachment = (id: string) => {
    if (tempRoom) {
      setTempRoom({
        ...tempRoom,
        attachments: tempRoom.attachments.filter(a => a.id !== id)
      });
    }
  };

  const getStatusColor = (status: Room['status']) => {
    switch (status) {
      case 'occupied': return 'border-l-4 border-l-[#38bdf8] border-[#334155]';
      case 'available': return 'border-l-4 border-l-[#10b981] border-[#334155]';
      case 'maintenance': return 'border-l-4 border-l-[#ef4444] border-[#334155]';
    }
  };

  const getStatusBadge = (status: Room['status']) => {
    switch (status) {
      case 'occupied': return <span className="bg-[#38bdf8]/10 text-[#38bdf8] px-2 py-0.5 rounded text-[10px] uppercase font-bold">Đang thuê</span>;
      case 'available': return <span className="bg-[#10b981]/10 text-[#10b981] px-2 py-0.5 rounded text-[10px] uppercase font-bold">Trống</span>;
      case 'maintenance': return <Badge variant="danger">Bảo trì</Badge>;
    }
  };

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
        <h1 className="text-2xl font-bold text-[#f8fafc]">
          <EditableText
            value={getUiTitle('rooms.title', 'Quản lý Phòng')}
            canEdit={role === 'landlord'}
            onSave={val => updateUiTitle('rooms.title', val)}
          />
        </h1>
        <div className="flex flex-wrap gap-3">
           {activeTab === 'grid' && role === 'landlord' && (
             <Button 
               variant="outline" 
               onClick={handleExportRoomLayoutExcel} 
               disabled={isExportingLayout} 
               className="gap-2 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300 transition-colors"
             >
               <Download size={18} /> {isExportingLayout ? 'Đang xuất...' : 'Xuất Excel Sơ đồ'}
             </Button>
           )}
           {activeTab === 'grid' && role === 'landlord' && (
             <Button variant="outline" onClick={handleExportReport} disabled={isExporting} className="gap-2">
               <FileText size={18} /> {isExporting ? 'Đang xuất...' : 'Xuất báo cáo'}
             </Button>
           )}
           {activeTab === 'grid' && role === 'landlord' && <Button onClick={handleAddNewRoom}>Thêm phòng</Button>}
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex border-b border-white/5 gap-4 mb-4">
        <button
          onClick={() => {
            setActiveTab('grid');
            setEditingRoomId(null);
          }}
          className={cn(
            "pb-3 text-sm font-semibold border-b-2 transition-all px-1",
            activeTab === 'grid'
              ? "border-[#38bdf8] text-[#38bdf8]"
              : "border-transparent text-[#94a3b8] hover:text-[#f8fafc]"
          )}
        >
          Sơ đồ &amp; Trạng thái phòng
        </button>
        <button
          onClick={() => {
            setActiveTab('reports');
            setEditingRoomId(null);
          }}
          className={cn(
            "pb-3 text-sm font-semibold border-b-2 transition-all px-1 flex items-center gap-1.5",
            activeTab === 'reports'
              ? "border-[#38bdf8] text-[#38bdf8]"
              : "border-transparent text-[#94a3b8] hover:text-[#f8fafc]"
          )}
        >
          <span>Báo cáo Quản lý phòng &amp; Lưu trú</span>
          <span className="bg-rose-500/10 text-rose-400 text-[10px] px-1.5 py-0.5 rounded-full border border-rose-500/20 font-mono font-bold animate-pulse">
            ⚠️ Visa
          </span>
        </button>
      </div>

      {activeTab === 'reports' ? (
        <RoomReports />
      ) : (
        <>
          {editingRoomId && tempRoom ? (
        <Card className="border-2 border-[#38bdf8] mb-8">
          <CardContent className="p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-[#f8fafc]">Cấu hình Phòng {tempRoom.number}</h2>
              <button onClick={() => setEditingRoomId(null)} className="text-[#94a3b8] hover:text-[#f8fafc]">
                <X size={24} />
              </button>
            </div>
            
            <div className="grid grid-cols-1 gap-8">
              {/* Basic Info */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[#38bdf8] uppercase tracking-wider flex items-center gap-2">
                   <User size={16} /> Thông tin cơ bản
                </h3>
                <div className="grid grid-cols-1 gap-4">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Số phòng</label>
                      <input 
                        type="text" 
                        value={tempRoom.number || ''}
                        onChange={e => setTempRoom({...tempRoom, number: e.target.value})}
                        className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Trạng thái</label>
                      <select 
                        value={tempRoom.status || 'available'}
                        onChange={e => setTempRoom({...tempRoom, status: e.target.value as Room['status']})}
                        className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none"
                      >
                        <option value="occupied">Đang thuê</option>
                        <option value="available">Trống</option>
                        <option value="maintenance">Bảo trì</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Giá thuê (VNĐ)</label>
                    <input 
                      type="number" 
                      value={tempRoom.price || 0}
                      onChange={e => setTempRoom({...tempRoom, price: Number(e.target.value)})}
                      className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Số điện đầu</label>
                    <input 
                      type="number" 
                      value={tempRoom.initialElectricityMeter || ''}
                      onChange={e => setTempRoom({...tempRoom, initialElectricityMeter: Number(e.target.value)})}
                      className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none"
                    />
                  </div>
                  {tempRoom.status === 'occupied' && (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Người thuê 1</label>
                          <input 
                            type="text" 
                            name="tenantName"
                            value={tempTenantName}
                            onChange={e => setTempTenantName(e.target.value)}
                            className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Hộ chiếu 1</label>
                          <input 
                            type="text" 
                            value={tempPassportNumber}
                            onChange={e => setTempPassportNumber(e.target.value)}
                            className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none text-xs"
                            placeholder="Số hộ chiếu"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Hạn Visa 1</label>
                          <input 
                            type="date" 
                            value={tempPassportExpiry}
                            onChange={e => setTempPassportExpiry(e.target.value)}
                            className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Người thuê 2</label>
                          <input 
                            type="text" 
                            value={tempSecondaryName}
                            onChange={e => setTempSecondaryName(e.target.value)}
                            className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Hộ chiếu 2</label>
                          <input 
                            type="text" 
                            value={tempSecondaryPassportNumber}
                            onChange={e => setTempSecondaryPassportNumber(e.target.value)}
                            className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none text-xs"
                            placeholder="Số hộ chiếu"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Hạn Visa 2</label>
                          <input 
                            type="date" 
                            value={tempSecondaryPassportExpiry}
                            onChange={e => setTempSecondaryPassportExpiry(e.target.value)}
                            className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none text-xs"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Ngày bắt đầu thuê</label>
                          <input 
                            type="date" 
                            value={tempRoom.leaseStart || ''}
                            onChange={e => setTempRoom({...tempRoom, leaseStart: e.target.value})}
                            className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] text-xs focus:ring-2 focus:ring-[#38bdf8] outline-none"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8]">Ngày hết hạn</label>
                            {tempRoom.status === 'occupied' && (
                               <div className="flex gap-1">
                                 <button type="button" onClick={() => extendLease(1)} className="text-[9px] bg-[#38bdf8]/10 text-[#38bdf8] px-1.5 py-0.5 rounded font-bold hover:bg-[#38bdf8]/20">+1T</button>
                                 <button type="button" onClick={() => extendLease(2)} className="text-[9px] bg-[#38bdf8]/10 text-[#38bdf8] px-1.5 py-0.5 rounded font-bold hover:bg-[#38bdf8]/20">+2T</button>
                                 <button type="button" onClick={() => extendLease(6)} className="text-[9px] bg-[#10b981]/10 text-[#10b981] px-1.5 py-0.5 rounded font-bold hover:bg-[#10b981]/20">Gia hạn 6T</button>
                                 <button type="button" onClick={() => extendLease(12)} className="text-[9px] bg-[#38bdf8]/10 text-[#38bdf8] px-1.5 py-0.5 rounded font-bold hover:bg-[#38bdf8]/20">Gia hạn 1N</button>
                               </div>
                            )}
                          </div>
                          <input 
                            type="date" 
                            value={tempRoom.leaseEnd || ''}
                            onChange={e => setTempRoom({...tempRoom, leaseEnd: e.target.value})}
                            className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] text-xs focus:ring-2 focus:ring-[#38bdf8] outline-none"
                          />
                          {editingRoomId && tempRoom.leaseEnd && rooms.find(r => r.id === editingRoomId)?.leaseEnd && (new Date(tempRoom.leaseEnd) > new Date(rooms.find(r => r.id === editingRoomId)!.leaseEnd!)) && (
                             <p className="mt-2 text-[10px] text-[#f59e0b] bg-[#f59e0b]/10 p-1.5 rounded flex items-start">
                               <strong className="mr-1">⚠ Chú ý gia hạn:</strong> Hãy nhớ gia hạn tạm trú tạm vắng và thẻ từ cổng/phòng sau khi lưu!
                             </p>
                          )}
                        </div>
                      </div>
                      <div className="mt-4 flex flex-col gap-2">
                        <label className="flex w-fit items-center gap-2 text-[#f8fafc] text-sm font-bold cursor-pointer bg-[#f59e0b]/10 p-2 rounded-lg border border-[#f59e0b]/20 hover:bg-[#f59e0b]/20 transition-colors">
                          <input 
                            type="checkbox" 
                            checked={tempRoom.isExtended || false}
                            onChange={e => setTempRoom({...tempRoom, isExtended: e.target.checked})}
                            className="w-4 h-4 rounded border-[#f59e0b] bg-transparent text-[#f59e0b] focus:ring-[#f59e0b]"
                          />
                          Khách gia hạn lưu trú
                        </label>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[#38bdf8] uppercase tracking-wider flex items-center gap-2">
                   <FileText size={16} /> Ghi chú phòng
                </h3>
                <textarea
                  value={tempRoom.note || ''}
                  onChange={e => setTempRoom({...tempRoom, note: e.target.value})}
                  className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none text-xs min-h-[80px]"
                  placeholder="Thêm ghi chú đặc biệt cho phòng này..."
                ></textarea>
              </div>

              {/* Lịch dọn định kỳ */}
              <div className="bg-[#1e293b] p-4 rounded-xl border border-[#334155] space-y-4">
                <h3 className="text-sm font-bold text-[#10b981] uppercase tracking-wider flex items-center gap-2">
                   <Clock size={16} /> Lịch Dọn Định Kỳ
                </h3>
                <div className="flex gap-4 items-center">
                   <label className="flex items-center gap-2 text-sm text-[#f8fafc]">
                      <input 
                         type="checkbox" 
                         checked={!!tempRoom.recurringCleaning}
                         onChange={(e) => {
                            if (e.target.checked) {
                               setTempRoom({ ...tempRoom, recurringCleaning: { daysOfWeek: [1, 4], time: '09:00' } });
                            } else {
                               const newRoom = { ...tempRoom };
                               delete newRoom.recurringCleaning;
                               setTempRoom(newRoom);
                            }
                         }}
                         className="rounded bg-transparent border-[#334155] text-[#10b981] focus:ring-[#10b981]"
                      /> 
                      Bật lịch dọn định kỳ
                   </label>
                </div>
                {tempRoom.recurringCleaning && (
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                      <div>
                         <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Các ngày trong tuần</label>
                         <div className="flex flex-wrap gap-2">
                            {[
                               { label: 'T2', val: 1 }, { label: 'T3', val: 2 }, { label: 'T4', val: 3 }, 
                               { label: 'T5', val: 4 }, { label: 'T6', val: 5 }, { label: 'T7', val: 6 }, { label: 'CN', val: 0 }
                            ].map(day => (
                               <button 
                                 key={day.val}
                                 type="button"
                                 onClick={() => {
                                    const currentDays = tempRoom.recurringCleaning?.daysOfWeek || [];
                                    let newDays = [];
                                    if (currentDays.includes(day.val)) {
                                       newDays = currentDays.filter(d => d !== day.val);
                                    } else {
                                       newDays = [...currentDays, day.val].sort((a, b) => a - b);
                                    }
                                    setTempRoom({ ...tempRoom, recurringCleaning: { ...tempRoom.recurringCleaning!, daysOfWeek: newDays } });
                                 }}
                                 className={cn("w-8 h-8 rounded-full text-xs font-bold transition-colors", tempRoom.recurringCleaning?.daysOfWeek.includes(day.val) ? "bg-[#10b981] text-[#0f172a]" : "bg-[#0f172a] text-[#94a3b8] border border-[#334155] hover:bg-[#334155]")}
                               >
                                  {day.label}
                               </button>
                            ))}
                         </div>
                      </div>
                      <div>
                         <label className="block text-[10px] uppercase tracking-widest font-bold text-[#94a3b8] mb-1">Giờ dọn</label>
                         <input 
                            type="time" 
                            value={tempRoom.recurringCleaning.time}
                            onChange={(e) => setTempRoom({ ...tempRoom, recurringCleaning: { ...tempRoom.recurringCleaning!, time: e.target.value } })}
                            className="w-full bg-[#0f172a] border-[#334155] rounded-lg p-2 text-[#f8fafc] focus:ring-2 focus:ring-[#10b981] outline-none"
                         />
                      </div>
                   </div>
                )}
              </div>

            </div>
            
            <div className="mt-8 pt-6 border-t border-[#334155] flex flex-wrap gap-4 justify-between items-center">
              <div className="flex flex-wrap gap-4 items-center">
                {role === 'landlord' && (
                  <InlineDeleteControl
                    size="sm"
                    label="Xóa phòng"
                    title="Xóa phòng"
                    onConfirm={() => handleDeleteRoom(tempRoom.id)}
                  />
                )}
                {role === 'landlord' && tempRoom.status === 'occupied' && (
                  confirmCheckoutId === tempRoom.id ? (
                    <span className="inline-flex items-center gap-1.5 bg-amber-950/80 border border-amber-500/40 rounded-lg px-2 py-1 text-xs">
                      <span className="text-amber-200">Xác nhận trả phòng?</span>
                      <button
                        type="button"
                        onClick={() => handleConfirmCheckout(tempRoom.id)}
                        className="px-2 py-0.5 rounded bg-amber-500 text-[#0f172a] font-semibold"
                      >
                        Xác nhận
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCheckoutId(null)}
                        className="px-1.5 py-0.5 rounded bg-white/10 text-[#cbd5e1]"
                      >
                        Hủy
                      </button>
                    </span>
                  ) : (
                    <button 
                      type="button"
                      onClick={() => setConfirmCheckoutId(tempRoom.id)}
                      className="text-[#f59e0b] text-xs font-bold flex items-center gap-2 hover:underline border-l border-[#334155] pl-4"
                    >
                      <LogOut size={18} /> Trả phòng
                    </button>
                  )
                )}
                {role === 'landlord' && tempRoom.status === 'occupied' && (
                  <button 
                    type="button"
                    onClick={() => {
                        const now = new Date();
                        const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                        
                        let calculatedRent = calculateRentForMonth(tempRoom.price, tempRoom.leaseStart, tempRoom.leaseEnd, currentMonth);

                        handleSave();
                        addInvoice({
                          id: `inv-${tempRoom.id}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                          roomId: tempRoom.id,
                          tenantId: tenants.find(t => t.roomId === tempRoom.id)?.id || 'unknown',
                          month: currentMonth,
                          rent: calculatedRent,
                          electricity: 0,
                          initialElectricityMeter: tempRoom.initialElectricityMeter,
                          water: 0,
                          other: 0,
                          total: calculatedRent,
                          status: 'pending',
                          dueDate: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-05`,
                          issueDate: now.toISOString().split('T')[0],
                          type: 'other',
                          createdAt: now.toISOString()
                        });
                        setFeedbackBanner({ type: 'success', message: `Đã tạo hóa đơn cho Phòng ${tempRoom.number}!` });
                    }}
                    className="text-[#10b981] text-xs font-bold flex items-center gap-2 hover:underline border-l border-[#334155] pl-4"
                  >
                    <Receipt size={18} /> Tạo hóa đơn
                  </button>
                )}
              </div>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setEditingRoomId(null)} disabled={isSaving}>Hủy</Button>
                <Button onClick={handleSave} className="gap-2 px-8" disabled={isSaving}>
                  {isSaving ? (
                    <div className="flex items-center gap-2">
                       <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                       Đang lưu...
                    </div>
                  ) : (
                    <>
                      <Save size={18} /> Lưu
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : editingRoomId ? (
          <div className="p-4 text-center text-red-500">Lỗi: Không tìm thấy dữ liệu phòng {editingRoomId}</div>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {rooms.map(room => {
          const tenant = tenants.find(t => t.roomId === room.id);
          const roomIssues = issues.filter(i => i.roomId === room.id && i.status !== 'resolved');

          return (
            <Card key={room.id} className={cn("transition-all hover:bg-black/20 flex flex-col justify-between cursor-pointer", getStatusColor(room.status), editingRoomId === room.id && "ring-2 ring-[#38bdf8]")} onClick={() => handleEditClick(room)}>
              <CardContent className="p-4 flex flex-col h-full">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xl font-bold text-[#f8fafc] inline-flex items-center gap-1">
                      <span>P.</span>
                      <EditableText
                        value={room.number}
                        canEdit={role === 'landlord'}
                        onSave={val => updateRoom(room.id, { number: val })}
                      />
                    </h3>
                    {room.isExtended && (
                      <span className="relative flex h-5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded bg-[#ef4444] opacity-40"></span>
                        <span className="relative inline-flex rounded bg-gradient-to-r from-[#ef4444] to-[#f97316] px-1.5 py-0.5 text-[9px] font-bold text-white shadow-sm border border-[#ef4444]/50 flex items-center justify-center uppercase tracking-wider">
                          GIA HẠN
                        </span>
                      </span>
                    )}
                  </div>
                  {getStatusBadge(room.status)}
                </div>
                
                <div className="flex-1 mt-2 space-y-1">
                  <p className="font-bold text-sm text-[#f8fafc]">
                    {tenant ? tenant.name : <span className="text-[#94a3b8] font-normal italic">Trống</span>}
                  </p>
                  <p className="text-[10px] text-[#94a3b8] uppercase tracking-wider font-medium">{room.price.toLocaleString()}đ / tháng</p>
                  {room.leaseStart && room.leaseEnd && (
                    <div className="pt-2">
                      <p className="text-[10px] text-[#38bdf8] font-bold uppercase tracking-widest">Thời hạn thuê</p>
                      <p className="text-[11px] text-[#f8fafc] flex items-center gap-1 mt-0.5">
                        <Clock size={10} className="text-[#94a3b8]" />
                        {formatDate(room.leaseStart)} ➜ {formatDate(room.leaseEnd)}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex justify-between items-center">
                  <div className="flex gap-2">
                    {roomIssues.length > 0 && (
                      <div className="w-6 h-6 rounded bg-[#ef4444]/10 border border-[#ef4444]/30 flex items-center justify-center" title={`${roomIssues.length} sự cố`}>
                        <Clock size={12} className="text-[#ef4444]" />
                      </div>
                    )}
                  </div>
                  {role !== 'tenant' && <span className="text-[9px] text-[#38bdf8] font-bold tracking-widest">CHỈNH SỬA</span>}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  )}

      {showExtensionReminder && (
        <div className="fixed inset-0 bg-[#0f172a]/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#1e293b] border border-[#38bdf8] rounded-xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-[#38bdf8]/10 p-4 border-b border-[#38bdf8]/20 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#38bdf8] flex items-center justify-center shadow-lg shadow-[#38bdf8]/20">
                <Check size={24} className="text-[#0f172a]" />
              </div>
              <h3 className="text-lg font-bold text-[#f8fafc]">Lưu Hợp Đồng Thành Công</h3>
            </div>
            
            <div className="p-6">
              <p className="text-[#94a3b8] mb-4">
                Vì phòng đang cho thuê mới được gia hạn tháng lưu trú, hệ thống tự động nhắc nhở bạn thực hiện các công việc sau để đảm bảo quy trình vận hành:
              </p>
              
              <ul className="space-y-3 mb-6">
                <li className="flex items-start gap-3 bg-[#0f172a] p-3 rounded-lg border border-[#334155]">
                  <div className="mt-0.5"><Save size={16} className="text-[#38bdf8]" /></div>
                  <div className="flex-1">
                    <span className="text-[#f8fafc] font-medium text-sm block">1. Gia hạn tạm trú, tạm vắng</span>
                    <span className="text-xs text-[#94a3b8]">Xin gia hạn tạm trú cho người thuê trên cổng thông tin để đảm bảo đúng pháp luật.</span>
                  </div>
                </li>
                <li className="flex items-start gap-3 bg-[#0f172a] p-3 rounded-lg border border-[#334155]">
                  <div className="mt-0.5"><Clock size={16} className="text-[#10b981]" /></div>
                  <div className="flex-1">
                    <span className="text-[#f8fafc] font-medium text-sm block">2. Gia hạn thẻ từ cổng chung</span>
                    <span className="text-xs text-[#94a3b8]">Cập nhật thời hạn thẻ khóa từ để người thuê tiếp tục sử dụng bãi xe, thang máy.</span>
                  </div>
                </li>
                <li className="flex items-start gap-3 bg-[#0f172a] p-3 rounded-lg border border-[#334155]">
                  <div className="mt-0.5"><Badge variant="default" className="w-4 h-4 p-0 flex items-center justify-center rounded-full"><Plus size={10} /></Badge></div>
                  <div className="flex-1">
                    <span className="text-[#f8fafc] font-medium text-sm block">3. Gia hạn thẻ từ thẻ phòng</span>
                    <span className="text-xs text-[#94a3b8]">Ghi lại thời hạn mới cho thẻ mở cửa của phòng.</span>
                  </div>
                </li>
              </ul>
              
              <Button 
                onClick={() => setShowExtensionReminder(false)} 
                className="w-full bg-[#38bdf8] text-[#0f172a] hover:bg-[#0284c7] py-6 font-bold uppercase tracking-widest"
              >
                Đã ghi nhớ & Đóng thông báo
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
