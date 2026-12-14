import React, { useState } from 'react';
import { useAppContext } from '../lib/context';
import { Card, CardContent } from './ui';
import {
  Building2,
  Mail,
  Lock,
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  X,
  Copy,
  Check,
  ShieldCheck,
  RotateCcw,
  LogIn
} from 'lucide-react';

interface RecoveredUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  password: string;
}

const ROLE_LABELS: Record<string, string> = {
  landlord: 'Chủ nhà / Quản lý',
  technician: 'Kỹ thuật viên',
  tenant: 'Người thuê'
};

export function Login() {
  const { login } = useAppContext();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Forgot password recovery state
  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const [recoveredUsers, setRecoveredUsers] = useState<RecoveredUser[] | null>(null);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Inline password reset per recovered user
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [newUserPassword, setNewUserPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    setTimeout(() => {
      const success = login(email.trim(), password);
      if (!success) {
        setError('Email hoặc mật khẩu không chính xác');
        setLoading(false);
      }
    }, 300);
  };

  const openForgotModal = () => {
    setIsForgotOpen(true);
    setRecoveryError('');
    setResetFeedback(null);
  };

  const closeForgotModal = () => {
    setIsForgotOpen(false);
    setRecoveryError('');
    setResetFeedback(null);
    setEditingUserId(null);
    setNewUserPassword('');
  };

  const lockRecoveryModal = () => {
    setRecoveredUsers(null);
    setRecoveryPassword('');
    setRecoveryError('');
    setResetFeedback(null);
    setEditingUserId(null);
    setNewUserPassword('');
    setVisiblePasswords({});
  };

  const handleVerifyRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    setResetFeedback(null);

    if (!recoveryPassword.trim()) {
      setRecoveryError('Vui lòng nhập mật khẩu quản trị để xác minh.');
      return;
    }

    setRecoveryLoading(true);
    try {
      const res = await fetch('/api/auth/recover-users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recoveryPassword })
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Phản hồi từ máy chủ không hợp lệ. Vui lòng thử lại.');
      }

      const data = await res.json();
      if (!res.ok) {
        setRecoveryError(data.error || 'Mật khẩu xác minh quản trị không chính xác.');
        return;
      }

      const users: RecoveredUser[] = Array.isArray(data.users) ? data.users : [];
      setRecoveredUsers(users);
      const initialVisibility: Record<string, boolean> = {};
      users.forEach(u => {
        initialVisibility[u.id] = true;
      });
      setVisiblePasswords(initialVisibility);
    } catch (err: any) {
      setRecoveryError(err?.message || 'Không thể kết nối máy chủ để xác minh.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey(prev => (prev === key ? null : prev));
      }, 1500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleFillLogin = (targetUser: RecoveredUser) => {
    setEmail(targetUser.email);
    setPassword(targetUser.password);
    setError('');
    closeForgotModal();
  };

  const handleSaveNewPassword = async (userId: string) => {
    setResetFeedback(null);
    if (newUserPassword.trim().length < 6) {
      setResetFeedback({ type: 'error', text: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }

    setResetLoading(true);
    try {
      const res = await fetch('/api/auth/reset-user-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recoveryPassword,
          userId,
          newPassword: newUserPassword.trim()
        })
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Phản hồi từ máy chủ không hợp lệ.');
      }

      const data = await res.json();
      if (!res.ok) {
        setResetFeedback({ type: 'error', text: data.error || 'Không thể cập nhật mật khẩu.' });
        return;
      }

      if (Array.isArray(data.users)) {
        setRecoveredUsers(data.users);
      }
      setEditingUserId(null);
      setNewUserPassword('');
      setResetFeedback({ type: 'success', text: 'Đã cập nhật mật khẩu mới thành công.' });
    } catch (err: any) {
      setResetFeedback({ type: 'error', text: err?.message || 'Lỗi kết nối khi cập nhật mật khẩu.' });
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0f172a] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-4 bg-[#38bdf8] text-[#0f172a] rounded-2xl mb-4 shadow-xl shadow-[#38bdf8]/10">
            <Building2 size={32} />
          </div>
          <h1 className="text-3xl font-bold text-[#f8fafc] tracking-tight">Căn Hộ Nam Cầu Trần Thị Lý</h1>
          <p className="text-[#94a3b8] mt-2">Hệ thống quản lý căn hộ dịch vụ cao cấp</p>
        </div>

        <Card className="border-[#334155] bg-[#1e293b]/50 backdrop-blur-xl">
          <CardContent className="p-8">
            <form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <div className="p-3 bg-[#ef4444]/10 border border-[#ef4444]/20 rounded-lg flex items-center gap-3 text-[#ef4444] text-sm animate-shake">
                  <AlertCircle size={18} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-sm font-medium text-[#94a3b8] ml-1">Email đăng nhập</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" size={18} />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full bg-[#0f172a] border border-[#334155] rounded-xl pl-10 pr-4 py-3 text-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#38bdf8] focus:border-transparent transition-all"
                    placeholder="admin1@lumea.vn"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-[#94a3b8] ml-1">Mật khẩu</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" size={18} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-[#0f172a] border border-[#334155] rounded-xl pl-10 pr-12 py-3 text-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#38bdf8] focus:border-transparent transition-all"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#f8fafc] transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                <div className="flex justify-end mt-1">
                  <button
                    type="button"
                    onClick={openForgotModal}
                    className="text-xs text-[#94a3b8] hover:text-[#38bdf8] transition-colors font-medium"
                  >
                    Quên mật khẩu?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#0f172a] font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed group"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-[#0f172a]/20 border-t-[#0f172a] rounded-full animate-spin"></div>
                ) : (
                  <>
                    Đăng nhập hệ thống <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
          </CardContent>
        </Card>
      </div>

      {isForgotOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closeForgotModal}
        >
          <div
            className="w-full max-w-xl bg-[#1e293b] border border-[#334155] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#334155] flex items-center justify-between bg-[#0f172a]/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-[#38bdf8]/15 text-[#38bdf8]">
                  <KeyRound size={18} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#f8fafc]">Khôi phục mật khẩu tài khoản</h2>
                  <p className="text-xs text-[#94a3b8]">
                    {recoveredUsers
                      ? `Đã xác minh · ${recoveredUsers.length} tài khoản trong hệ thống`
                      : 'Xác minh bằng mật khẩu quản trị để xem hoặc đặt lại mật khẩu'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeForgotModal}
                aria-label="Đóng"
                className="p-1.5 rounded-lg text-[#94a3b8] hover:text-[#f8fafc] hover:bg-[#334155] transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {!recoveredUsers ? (
                <form onSubmit={handleVerifyRecovery} className="space-y-4">
                  {recoveryError && (
                    <div className="p-3 bg-[#ef4444]/10 border border-[#ef4444]/25 rounded-xl flex items-center gap-2.5 text-[#ef4444] text-sm">
                      <AlertCircle size={17} className="shrink-0" />
                      <span>{recoveryError}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-[#cbd5e1] block">
                      Mật khẩu quản trị xác minh
                    </label>
                    <div className="relative">
                      <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" size={18} />
                      <input
                        type={showRecoveryPassword ? 'text' : 'password'}
                        autoFocus
                        required
                        value={recoveryPassword}
                        onChange={e => setRecoveryPassword(e.target.value)}
                        placeholder="Nhập mật khẩu quản trị..."
                        className="w-full bg-[#0f172a] border border-[#334155] rounded-xl pl-10 pr-12 py-3 text-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#38bdf8] focus:border-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRecoveryPassword(!showRecoveryPassword)}
                        aria-label={showRecoveryPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#f8fafc]"
                      >
                        {showRecoveryPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    <p className="text-xs text-[#64748b]">
                      Sau khi xác minh đúng, hệ thống sẽ hiển thị email và mật khẩu hiện tại của các tài khoản.
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={closeForgotModal}
                      className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#94a3b8] hover:text-[#f8fafc] hover:bg-[#334155]/60 transition-colors"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={recoveryLoading}
                      className="px-5 py-2.5 rounded-xl bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#0f172a] font-bold text-sm flex items-center gap-2 transition-colors disabled:opacity-50"
                    >
                      {recoveryLoading ? 'Đang xác minh...' : 'Lấy lại mật khẩu'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  {resetFeedback && (
                    <div
                      className={`p-3 rounded-xl text-sm flex items-center gap-2.5 border ${
                        resetFeedback.type === 'success'
                          ? 'bg-[#10b981]/10 border-[#10b981]/25 text-[#34d399]'
                          : 'bg-[#ef4444]/10 border-[#ef4444]/25 text-[#ef4444]'
                      }`}
                    >
                      {resetFeedback.type === 'success' ? (
                        <Check size={17} className="shrink-0" />
                      ) : (
                        <AlertCircle size={17} className="shrink-0" />
                      )}
                      <span>{resetFeedback.text}</span>
                    </div>
                  )}

                  <div className="space-y-3">
                    {recoveredUsers.map(u => {
                      const isPassVisible = visiblePasswords[u.id] ?? true;
                      const isEditing = editingUserId === u.id;
                      const roleLabel = ROLE_LABELS[u.role] || u.role;

                      return (
                        <div
                          key={u.id}
                          className="p-4 rounded-xl bg-[#0f172a] border border-[#334155] space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h3 className="font-bold text-[#f8fafc] text-sm">{u.name || 'Người dùng'}</h3>
                              <p className="text-xs text-[#94a3b8] mt-0.5">
                                {roleLabel}
                                {u.phone ? ` · ${u.phone}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUserId(isEditing ? null : u.id);
                                  setNewUserPassword('');
                                  setResetFeedback(null);
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-[#334155] text-xs font-medium text-[#cbd5e1] hover:bg-[#1e293b] transition-colors flex items-center gap-1.5"
                              >
                                <RotateCcw size={13} />
                                {isEditing ? 'Đóng' : 'Đổi mật khẩu'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleFillLogin(u)}
                                className="px-3 py-1.5 rounded-lg bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#0f172a] text-xs font-bold transition-colors flex items-center gap-1.5"
                              >
                                <LogIn size={13} />
                                Điền đăng nhập
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#1e293b] border border-[#334155]/70">
                              <div className="min-w-0">
                                <span className="text-[#64748b] block text-[11px]">Email</span>
                                <span className="text-[#f8fafc] font-mono truncate block">{u.email}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopy(u.email, `email-${u.id}`)}
                                aria-label="Sao chép email"
                                className="p-1.5 rounded text-[#94a3b8] hover:text-[#38bdf8] shrink-0"
                              >
                                {copiedKey === `email-${u.id}` ? <Check size={14} className="text-[#10b981]" /> : <Copy size={14} />}
                              </button>
                            </div>

                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#1e293b] border border-[#334155]/70">
                              <div className="min-w-0">
                                <span className="text-[#64748b] block text-[11px]">Mật khẩu hiện tại</span>
                                <span className="text-[#38bdf8] font-mono font-semibold truncate block">
                                  {isPassVisible ? u.password : '••••••••'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVisiblePasswords(prev => ({ ...prev, [u.id]: !isPassVisible }))
                                  }
                                  aria-label={isPassVisible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                  className="p-1.5 rounded text-[#94a3b8] hover:text-[#f8fafc]"
                                >
                                  {isPassVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(u.password, `pass-${u.id}`)}
                                  aria-label="Sao chép mật khẩu"
                                  className="p-1.5 rounded text-[#94a3b8] hover:text-[#38bdf8]"
                                >
                                  {copiedKey === `pass-${u.id}` ? <Check size={14} className="text-[#10b981]" /> : <Copy size={14} />}
                                </button>
                              </div>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="pt-2 border-t border-[#334155] flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={newUserPassword}
                                onChange={e => setNewUserPassword(e.target.value)}
                                placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)..."
                                className="flex-1 bg-[#1e293b] border border-[#334155] rounded-lg px-3 py-2 text-xs text-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#38bdf8]"
                              />
                              <button
                                type="button"
                                disabled={resetLoading}
                                onClick={() => handleSaveNewPassword(u.id)}
                                className="px-4 py-2 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#0f172a] font-bold text-xs transition-colors disabled:opacity-50"
                              >
                                {resetLoading ? 'Đang lưu...' : 'Lưu mật khẩu'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#334155]">
                    <button
                      type="button"
                      onClick={lockRecoveryModal}
                      className="text-xs text-[#94a3b8] hover:text-[#f8fafc] font-medium"
                    >
                      Khóa lại & nhập mã khác
                    </button>
                    <button
                      type="button"
                      onClick={closeForgotModal}
                      className="px-4 py-2 rounded-xl bg-[#334155] hover:bg-[#475569] text-[#f8fafc] text-xs font-semibold transition-colors"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
