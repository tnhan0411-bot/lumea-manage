import React from 'react';
import { useAppContext } from '../lib/context';
import { Card, CardContent, Button, Badge, EditableText, InlineDeleteControl } from './ui';
import { User, Mail, Phone, MapPin, Shield, Settings, LogOut, Key, Building2, Users, X, Plus, Trash2 } from 'lucide-react';
import { cn } from '../lib/utils';

export function Profile() {
  const { user, role, managerPin, updateManagerPin, logout, contracts, rooms, usersList, addUser, updateUser, deleteUser, tenants, deleteTenant, getUiTitle, updateUiTitle } = useAppContext();
  const [feedbackBanner, setFeedbackBanner] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [pinDraft, setPinDraft] = React.useState(managerPin || '042011');
  const [isSavingPin, setIsSavingPin] = React.useState(false);

  React.useEffect(() => {
    setPinDraft(managerPin || '042011');
  }, [managerPin]);
  
  // Building settings
  const [apartmentName, setApartmentName] = React.useState('Căn Hộ Nam Cầu Trần Thị Lý');
  const [isEditingName, setIsEditingName] = React.useState(false);

  // Profile editing state
  const [isEditingProfile, setIsEditingProfile] = React.useState(false);
  const [editName, setEditName] = React.useState(user?.name || '');
  const [editEmail, setEditEmail] = React.useState(user?.email || '');
  const [editPhone, setEditPhone] = React.useState(user?.phone || '');

  const handleUpdateProfile = () => {
    if (!user) return;
    updateUser(user.id, {
      name: editName,
      email: editEmail,
      phone: editPhone
    });
    setIsEditingProfile(false);
  };

  const [showAddStaff, setShowAddStaff] = React.useState(false);
  const [newStaffName, setNewStaffName] = React.useState('');
  const [newStaffEmail, setNewStaffEmail] = React.useState('');
  const [newStaffPhone, setNewStaffPhone] = React.useState('');
  const [newStaffRole, setNewStaffRole] = React.useState<'landlord' | 'technician'>('technician');

  const staff = usersList.filter(u => u.role === 'landlord' || u.role === 'technician');
  
  const [showTenants, setShowTenants] = React.useState(false);
  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    addUser({
      id: `u-${Date.now()}`,
      name: newStaffName,
      email: newStaffEmail,
      phone: newStaffPhone,
      role: newStaffRole,
      password: 'password123'
    });
    setShowAddStaff(false);
    setNewStaffName('');
    setNewStaffEmail('');
    setNewStaffPhone('');
  };

  const [isChangingPassword, setIsChangingPassword] = React.useState(false);
  const [newPassword, setNewPassword] = React.useState('');

  const handlePasswordChange = () => {
    if (!user) return;
    if (newPassword.length < 6) {
        setFeedbackBanner({ type: 'error', message: "Mật khẩu phải lớn hơn 6 ký tự" });
        return;
    }
    updateUser(user.id, {
        password: newPassword
    });
    setFeedbackBanner({ type: 'success', message: "Đổi mật khẩu thành công!" });
    setIsChangingPassword(false);
    setNewPassword('');
  };

  const currentTenant = role === 'tenant' ? tenants.find(t => t.email === user?.email) : null;
  const currentRoom = currentTenant ? rooms.find(r => r.id === currentTenant.roomId) : null;
  const currentContract = currentTenant ? contracts.find(c => c.tenantId === currentTenant.id) : null;

  if (!user) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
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

      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-[#f8fafc]">
          <EditableText
            value={getUiTitle('profile.title', 'Hồ sơ & Cấu hình')}
            canEdit={role === 'landlord'}
            onSave={val => updateUiTitle('profile.title', val)}
          />
        </h1>
        <Button 
          variant="outline" 
          onClick={logout}
          className="text-[#ef4444] border-[#ef4444]/30 hover:bg-[#ef4444]/10 gap-2"
        >
          <LogOut size={18} /> Đăng xuất
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Profile Card */}
        <div className="md:col-span-1 space-y-6">
          <Card>
            <CardContent className="p-6 text-center">
              <div className="relative inline-block mb-4">
                <div className="w-24 h-24 rounded-2xl bg-[#38bdf8]/10 border-2 border-[#38bdf8] flex items-center justify-center text-4xl font-bold text-[#38bdf8] shadow-xl shadow-[#38bdf8]/10">
                  {(user.name || 'U').charAt(0)}
                </div>
                <button 
                  onClick={() => setIsEditingProfile(!isEditingProfile)}
                  className="absolute -bottom-1 -right-1 p-2 bg-[#1e293b] border border-[#334155] rounded-xl text-[#38bdf8] cursor-pointer shadow-lg hover:bg-[#334155] transition-colors"
                >
                  <Settings size={14} />
                </button>
              </div>
              
              {isEditingProfile ? (
                <div className="space-y-4 text-left">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-[#64748b]">Tên hiển thị</label>
                    <input 
                      type="text" 
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      className="w-full bg-[#0f172a] border border-[#334155] rounded-lg p-2 text-sm text-[#f8fafc] outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-[#64748b]">Email</label>
                    <input 
                      type="email" 
                      value={editEmail}
                      onChange={e => setEditEmail(e.target.value)}
                      className="w-full bg-[#0f172a] border border-[#334155] rounded-lg p-2 text-sm text-[#f8fafc] outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-[#64748b]">Số điện thoại</label>
                    <input 
                      type="text" 
                      value={editPhone}
                      onChange={e => setEditPhone(e.target.value)}
                      className="w-full bg-[#0f172a] border border-[#334155] rounded-lg p-2 text-sm text-[#f8fafc] outline-none"
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button onClick={handleUpdateProfile} size="sm" className="flex-1">Lưu</Button>
                    <Button onClick={() => setIsEditingProfile(false)} variant="ghost" size="sm" className="flex-1">Hủy</Button>
                  </div>
                </div>
              ) : (
                <>
                  <h2 className="text-xl font-bold text-[#f8fafc]">{user.name}</h2>
                  <div className="mt-2 flex justify-center">
                    <Badge variant={role === 'landlord' ? 'info' : role === 'technician' ? 'warning' : 'success'} className="uppercase text-[9px] tracking-widest">
                      {role === 'landlord' ? 'Chủ nhà' : role === 'technician' ? 'Kỹ thuật' : 'Người thuê'}
                    </Badge>
                  </div>
                  
                  <div className="mt-6 pt-6 border-t border-[#334155] space-y-4 text-left">
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase font-bold text-[#64748b] tracking-widest">Email</p>
                      <p className="text-sm text-[#f8fafc] flex items-center gap-2">
                        <Mail size={14} className="text-[#38bdf8]" /> {user.email}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase font-bold text-[#64748b] tracking-widest">Số điện thoại</p>
                      <p className="text-sm text-[#f8fafc] flex items-center gap-2">
                        <Phone size={14} className="text-[#38bdf8]" /> {user.phone}
                      </p>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="bg-[#f59e0b]/5 border-[#f59e0b]/20">
            <CardContent className="p-4">
              {isChangingPassword ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#f59e0b] font-bold uppercase tracking-wider">Đổi mật khẩu</p>
                  <input 
                    type="password" 
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="Mật khẩu mới..."
                    className="w-full bg-[#0f172a] border border-[#f59e0b]/30 rounded-lg p-2 text-sm text-[#f8fafc] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                  <div className="flex gap-2">
                    <Button onClick={handlePasswordChange} size="sm" className="flex-1 bg-[#f59e0b] hover:bg-[#d97706] text-white">Lưu</Button>
                    <Button onClick={() => setIsChangingPassword(false)} variant="ghost" size="sm" className="flex-1 text-[#f59e0b]">Hủy</Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-[#f59e0b]/10 text-[#f59e0b] rounded-xl"><Key size={20} /></div>
                  <div className="flex-1">
                    <p className="text-xs text-[#94a3b8] font-bold uppercase tracking-wider">Bảo mật</p>
                    <button onClick={() => setIsChangingPassword(true)} className="text-sm text-[#f59e0b] font-medium hover:underline">Đổi mật khẩu</button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Content Area */}
        <div className="md:col-span-2 space-y-6">
          {role === 'landlord' && (
            <Card>
              <div className="px-6 py-4 border-b border-[#334155] flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-[#f8fafc]">
                  <Building2 size={18} className="text-[#38bdf8]" /> Thông tin Căn hộ
                </div>
                <button onClick={() => setIsEditingName(!isEditingName)} className="text-xs text-[#38bdf8] font-bold hover:underline">
                  {isEditingName ? 'Xong' : 'Chỉnh sửa'}
                </button>
              </div>
              <CardContent className="p-6 space-y-6">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#94a3b8] tracking-widest mb-2">Tên khu căn hộ</label>
                  {isEditingName ? (
                    <input 
                      type="text" 
                      value={apartmentName}
                      onChange={e => setApartmentName(e.target.value)}
                      className="w-full bg-[#0f172a] border-[#334155] rounded-xl p-3 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none"
                    />
                  ) : (
                    <p className="text-2xl font-bold text-[#f8fafc] tracking-tight">{apartmentName}</p>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="p-3 bg-[#1e293b] rounded-xl border border-[#334155]">
                    <p className="text-[9px] uppercase font-bold text-[#64748b]">Tổng phòng</p>
                    <p className="text-xl font-bold text-[#f8fafc] mt-1">{rooms.length}</p>
                  </div>
                  <div className="p-3 bg-[#1e293b] rounded-xl border border-[#334155]">
                    <p className="text-[9px] uppercase font-bold text-[#64748b]">Hợp đồng</p>
                    <p className="text-xl font-bold text-[#10b981] mt-1">{contracts.length}</p>
                  </div>
                  <div className="p-3 bg-[#1e293b] rounded-xl border border-[#334155]">
                    <p className="text-[9px] uppercase font-bold text-[#64748b]">Nhân sự</p>
                    <p className="text-xl font-bold text-[#38bdf8] mt-1">{staff.length}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {role === 'landlord' && (
            <Card>
              <div className="px-6 py-4 border-b border-[#334155] flex items-center gap-2 font-bold text-[#f8fafc]">
                <Shield size={18} className="text-[#38bdf8]" /> Mã PIN mở khóa quyền Quản lý
              </div>
              <CardContent className="p-6 space-y-3">
                <p className="text-xs text-[#94a3b8]">
                  Khi đang ở chế độ Kỹ thuật viên, hệ thống yêu cầu mã PIN này để chuyển lại về chế độ Quản lý.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={pinDraft}
                    onChange={e => setPinDraft(e.target.value)}
                    placeholder="Tối thiểu 4 ký tự (VD: 042011)"
                    className="flex-1 bg-[#0f172a] border border-[#334155] rounded-xl px-3.5 py-2 text-sm text-[#f8fafc] font-mono tracking-wider focus:outline-none focus:border-[#38bdf8]"
                  />
                  <Button
                    type="button"
                    disabled={isSavingPin || pinDraft.trim().length < 4}
                    onClick={async () => {
                      if (pinDraft.trim().length < 4) {
                        setFeedbackBanner({ type: 'error', message: 'Mã PIN phải có ít nhất 4 ký tự.' });
                        return;
                      }
                      setIsSavingPin(true);
                      try {
                        await updateManagerPin(pinDraft);
                        setFeedbackBanner({ type: 'success', message: 'Đã cập nhật mã PIN Quản lý mới.' });
                      } finally {
                        setIsSavingPin(false);
                      }
                    }}
                  >
                    {isSavingPin ? 'Đang lưu...' : 'Lưu mã PIN'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {role === 'landlord' ? (
            <div className="space-y-6">
              {showAddStaff && (
                <Card className="border-[#38bdf8] border-2">
                  <div className="px-6 py-4 border-b border-[#334155] flex justify-between items-center bg-[#38bdf8]/5">
                    <h3 className="font-bold text-[#f8fafc]">Thêm nhân sự mới</h3>
                    <button onClick={() => setShowAddStaff(false)} className="text-[#94a3b8] hover:text-[#f8fafc]">
                      <X size={20} />
                    </button>
                  </div>
                  <CardContent className="p-6">
                    <form onSubmit={handleAddStaff} className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold text-[#94a3b8] tracking-widest">Họ và tên</label>
                          <input 
                            required
                            type="text" 
                            value={newStaffName} 
                            onChange={e => setNewStaffName(e.target.value)}
                            className="w-full bg-[#0f172a] border border-[#334155] rounded-xl p-2.5 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none"
                            placeholder="Nguyễn Văn A"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold text-[#94a3b8] tracking-widest">Vai trò</label>
                          <select 
                            value={newStaffRole}
                            onChange={e => setNewStaffRole(e.target.value as any)}
                            className="w-full bg-[#0f172a] border border-[#334155] rounded-xl p-2.5 text-[#f8fafc] outline-none"
                          >
                            <option value="technician">Kỹ thuật viên</option>
                            <option value="landlord">Quản lý / Chủ nhà</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold text-[#94a3b8] tracking-widest">Email</label>
                          <input 
                            required
                            type="email" 
                            value={newStaffEmail} 
                            onChange={e => setNewStaffEmail(e.target.value)}
                            className="w-full bg-[#0f172a] border border-[#334155] rounded-xl p-2.5 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none"
                            placeholder="email@example.com"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold text-[#94a3b8] tracking-widest">Số điện thoại</label>
                          <input 
                            required
                            type="tel" 
                            value={newStaffPhone} 
                            onChange={e => setNewStaffPhone(e.target.value)}
                            className="w-full bg-[#0f172a] border border-[#334155] rounded-xl p-2.5 text-[#f8fafc] focus:ring-2 focus:ring-[#38bdf8] outline-none"
                            placeholder="09xx..."
                          />
                        </div>
                      </div>
                      <div className="flex justify-end pt-2">
                        <Button type="submit" className="gap-2">Xác nhận thêm</Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              )}

              <Card>
                <div className="px-6 py-4 border-b border-[#334155] flex justify-between items-center">
                   <div className="flex items-center gap-2 font-bold text-[#f8fafc]">
                    <Users size={18} className="text-[#38bdf8]" /> Quản lý Nhân sự / Kỹ thuật
                  </div>
                  {!showAddStaff && (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => setShowAddStaff(true)}
                      className="text-[#38bdf8] font-bold"
                    >
                      + Thêm thành viên
                    </Button>
                  )}
                </div>
                <CardContent className="p-0">
                  <div className="divide-y divide-[#334155]">
                    {staff.map((s) => (
                      <div key={s.id} className="px-6 py-4 flex justify-between items-center hover:bg-[#334155]/10 transition-colors">
                        <div className="flex items-center gap-4">
                          <div className={cn(
                            "w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white uppercase",
                            s.role === 'landlord' ? "bg-gradient-to-br from-[#38bdf8] to-[#0ea5e9]" : "bg-gradient-to-br from-[#f59e0b] to-[#d97706]"
                          )}>
                            {(s.name || 'U').charAt(0)}
                          </div>
                          <div>
                            <p className="font-bold text-[#f8fafc]">{s.name}</p>
                            <Badge variant={s.role === 'technician' ? 'warning' : 'info'} className="text-[8px] tracking-widest h-auto py-0">{s.role}</Badge>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right hidden sm:block">
                            <p className="text-xs text-[#f8fafc]">{s.phone}</p>
                            <p className="text-[10px] text-[#64748b]">{s.email}</p>
                          </div>
                          {s.id !== user.id && (
                            <InlineDeleteControl
                              size="xs"
                              title="Xóa nhân viên"
                              onConfirm={() => {
                                deleteUser(s.id);
                                setFeedbackBanner({ type: 'success', message: `Đã xóa nhân viên ${s.name}.` });
                              }}
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Tenant Management Section */}
              <Card>
                <div className="px-6 py-4 border-b border-[#334155] flex justify-between items-center">
                   <div className="flex items-center gap-2 font-bold text-[#f8fafc]">
                    <Users size={18} className="text-[#10b981]" /> Quản lý Hồ sơ Người thuê
                  </div>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setShowTenants(!showTenants)}
                    className="text-[#10b981] font-bold"
                  >
                    {showTenants ? 'Thu gọn' : 'Xem danh sách'}
                  </Button>
                </div>
                {showTenants && (
                  <CardContent className="p-0">
                    <div className="divide-y divide-[#334155]">
                       {tenants.map((t) => (
                         <div key={t.id} className="px-6 py-4 flex justify-between items-center hover:bg-[#334155]/10 transition-colors">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-[#10b981]/10 flex items-center justify-center font-bold text-[#10b981]">
                                {(t.name || 'U').charAt(0)}
                              </div>
                              <div>
                                <p className="font-bold text-[#f8fafc]">{t.name}</p>
                                <p className="text-[10px] text-[#94a3b8]">Phòng {rooms.find(r => r.id === t.roomId)?.number || 'Trống'}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-4">
                              <div className="text-right hidden sm:block">
                                <p className="text-xs text-[#f8fafc]">{t.phone}</p>
                              </div>
                              <InlineDeleteControl
                                size="xs"
                                title="Xóa hồ sơ người thuê"
                                onConfirm={() => {
                                  deleteTenant(t.id);
                                  setFeedbackBanner({ type: 'success', message: `Đã xóa hồ sơ ${t.name}.` });
                                }}
                              />
                            </div>
                         </div>
                       ))}
                       {tenants.length === 0 && (
                        <div className="p-8 text-center text-[#94a3b8]">
                          Chưa có hồ sơ người thuê nào.
                        </div>
                       )}
                    </div>
                  </CardContent>
                )}
              </Card>
            </div>
          ) : (
            <>
              {/* Tenant Contract Summary */}
              <Card>
                <div className="px-6 py-4 border-b border-[#334155] flex items-center gap-2 font-bold text-[#f8fafc]">
                  <FileText size={18} className="text-[#38bdf8]" /> Tóm tắt Hợp đồng thuê
                </div>
                <CardContent className="p-6 grid grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-[10px] text-[#94a3b8] font-bold uppercase tracking-widest">Phòng đang thuê</p>
                    <p className="text-[#f8fafc] font-bold text-lg">P.{currentRoom?.number || '—'}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] text-[#94a3b8] font-bold uppercase tracking-widest">Ngày dời vào</p>
                    <p className="text-[#f8fafc] font-bold text-lg">{currentContract?.startDate || '—'}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] text-[#94a3b8] font-bold uppercase tracking-widest">Tiền cọc giữ chỗ</p>
                    <p className="text-[#10b981] font-bold text-lg">{currentContract?.deposit.toLocaleString() || 0}đ</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] text-[#94a3b8] font-bold uppercase tracking-widest">Trạng thái</p>
                    <Badge variant={currentContract?.status === 'active' ? 'success' : 'warning'}>
                      {currentContract?.status === 'active' ? 'Hợp lệ' : 'Hết hạn'}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <div className="px-6 py-4 border-b border-[#334155] flex items-center gap-2 font-bold text-[#f8fafc]">
                  <Shield size={18} className="text-[#10b981]" /> Chính sách & Nội quy
                </div>
                <CardContent className="p-6 text-sm text-[#94a3b8] space-y-4">
                  <div className="p-4 bg-[#0f172a] rounded-xl border border-[#334155] space-y-3">
                    <div className="flex gap-3">
                      <div className="shrink-0 w-5 h-5 rounded-full bg-[#38bdf8]/10 text-[#38bdf8] flex items-center justify-center text-[10px] font-bold">1</div>
                      <p>Đóng tiền phòng đúng hạn trước ngày 05 hàng tháng.</p>
                    </div>
                    <div className="flex gap-3">
                      <div className="shrink-0 w-5 h-5 rounded-full bg-[#38bdf8]/10 text-[#38bdf8] flex items-center justify-center text-[10px] font-bold">2</div>
                      <p>Giữ gìn vệ sinh chung và trật tự sau 23h.</p>
                    </div>
                    <div className="flex gap-3">
                      <div className="shrink-0 w-5 h-5 rounded-full bg-[#38bdf8]/10 text-[#38bdf8] flex items-center justify-center text-[10px] font-bold">3</div>
                      <p>Báo cáo ngay khi có sự cố kỹ thuật thông qua mục "Hỗ trợ".</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Local helpers for icon consistency
function FileText(props: any) { return <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14.5 2 14.5 7.5 20 7.5"/></svg>; }
