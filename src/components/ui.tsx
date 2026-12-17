import React, { useState, useEffect, useRef } from 'react';
import { Pencil, Check, X, Trash2, CheckSquare } from 'lucide-react';
import { cn } from '../lib/utils';

export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("bg-[#1e293b]/80 backdrop-blur-md rounded-xl border border-white/5 shadow-md shadow-black/20 overflow-hidden", className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }: { title: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="px-6 py-4 border-b border-white/5 flex flex-wrap gap-3 justify-between items-center bg-[#0f172a]/50">
      <div className="min-w-0">
        <div className="text-lg font-semibold text-[#f8fafc]">{title}</div>
        {subtitle && <div className="text-sm text-[#94a3b8] mt-1">{subtitle}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardContent({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("p-6", className)}>{children}</div>;
}

export function Badge({ children, variant = 'default', className }: { children: React.ReactNode, variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'ghost', className?: string }) {
  const variants = {
    default: "bg-[#334155]/70 backdrop-blur-sm border border-white/5 text-[#f8fafc]",
    success: "bg-emerald-500/20 backdrop-blur-sm text-emerald-400 border border-emerald-500/20",
    warning: "bg-amber-500/20 backdrop-blur-sm text-amber-400 border border-amber-500/20",
    danger: "bg-rose-500/20 backdrop-blur-sm text-rose-400 border border-rose-500/20",
    info: "bg-sky-400/20 backdrop-blur-sm text-sky-400 border border-sky-400/20",
    ghost: "bg-slate-500/10 backdrop-blur-sm text-[#94a3b8]",
  };
  return (
    <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-medium", variants[variant], className)}>
      {children}
    </span>
  );
}

export function Button({ className, variant = 'primary', size = 'md', children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger', size?: 'sm' | 'md' | 'lg' }) {
  const variants = {
    primary: "bg-[#38bdf8] text-[#0f172a] hover:opacity-90 shadow-sm",
    secondary: "bg-[#334155] text-[#f8fafc] hover:bg-[#1e293b]",
    outline: "border border-[#334155] text-[#94a3b8] hover:bg-[#334155]",
    ghost: "text-[#94a3b8] hover:bg-[#334155]",
    danger: "bg-[#ef4444] text-[#f8fafc] hover:opacity-90 shadow-sm",
  };
  const sizes = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-4 py-2",
    lg: "px-6 py-3 text-lg",
  };
  return (
    <button className={cn("inline-flex items-center justify-center font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#38bdf8] focus:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none", variants[variant], sizes[size], className)} {...props}>
      {children}
    </button>
  );
}

export function EditableText({
  value,
  onSave,
  canEdit = true,
  className,
  inputClassName,
  placeholder = 'Nhập tiêu đề...',
  stopPropagation = true,
  editTooltip = 'Chỉnh sửa tiêu đề',
  alwaysShowIcon = false,
}: {
  value: string;
  onSave: (newValue: string) => void | Promise<void>;
  canEdit?: boolean;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
  stopPropagation?: boolean;
  editTooltip?: string;
  alwaysShowIcon?: boolean;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [isSaving, setIsSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraft(value);
    }
  }, [value, isEditing]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleSave = async (e?: React.SyntheticEvent) => {
    if (e && stopPropagation) e.stopPropagation();
    const trimmed = draft.trim();
    if (!trimmed) {
      setDraft(value);
      setIsEditing(false);
      return;
    }
    if (trimmed === value) {
      setIsEditing(false);
      return;
    }
    try {
      setIsSaving(true);
      await onSave(trimmed);
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = (e?: React.SyntheticEvent) => {
    if (e && stopPropagation) e.stopPropagation();
    setDraft(value);
    setIsEditing(false);
  };

  if (isEditing && canEdit) {
    return (
      <span
        className="inline-flex items-center gap-1.5 max-w-full"
        onClick={e => { if (stopPropagation) e.stopPropagation(); }}
      >
        <input
          ref={inputRef}
          type="text"
          value={draft}
          disabled={isSaving}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSave();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              handleCancel();
            }
          }}
          placeholder={placeholder}
          className={cn(
            "px-2.5 py-1 rounded-lg bg-[#0f172a] border border-[#38bdf8] text-[#f8fafc] text-sm font-medium focus:outline-none min-w-[140px] max-w-full",
            inputClassName
          )}
        />
        <button
          type="button"
          disabled={isSaving}
          onClick={handleSave}
          title="Lưu"
          className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30 transition-colors cursor-pointer shrink-0"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={handleCancel}
          title="Hủy"
          className="p-1.5 rounded-lg bg-white/5 text-[#94a3b8] border border-white/10 hover:text-[#f8fafc] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </span>
    );
  }

  return (
    <span
      className={cn("group/editable inline-flex items-center gap-1.5 max-w-full", className)}
      onDoubleClick={e => {
        if (!canEdit) return;
        if (stopPropagation) e.stopPropagation();
        setIsEditing(true);
      }}
      title={canEdit ? 'Nhấp đúp hoặc bấm biểu tượng bút để chỉnh sửa' : undefined}
    >
      <span className="truncate">{value}</span>
      {canEdit && (
        <button
          type="button"
          onClick={e => {
            if (stopPropagation) e.stopPropagation();
            setIsEditing(true);
          }}
          title={editTooltip}
          aria-label={editTooltip}
          className={cn(
            "p-1 rounded-md text-[#94a3b8] hover:text-[#38bdf8] hover:bg-[#38bdf8]/10 transition-all cursor-pointer shrink-0",
            alwaysShowIcon
              ? "opacity-75 hover:opacity-100"
              : "opacity-45 sm:opacity-0 sm:group-hover/editable:opacity-100 focus:opacity-100"
          )}
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      )}
    </span>
  );
}

export function InlineDeleteControl({
  onConfirm,
  label,
  title = 'Xóa',
  size = 'sm',
  className,
  stopPropagation = true,
  disabled = false,
}: {
  onConfirm: () => void | Promise<void>;
  label?: string;
  title?: string;
  size?: 'xs' | 'sm';
  className?: string;
  stopPropagation?: boolean;
  disabled?: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (confirming) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 bg-rose-950/90 border border-rose-500/40 rounded-lg px-1.5 py-1 shrink-0",
          className
        )}
        onClick={e => { if (stopPropagation) e.stopPropagation(); }}
      >
        <span className="text-[11px] font-medium text-rose-200 px-1 whitespace-nowrap">Xóa?</span>
        <button
          type="button"
          disabled={busy}
          onClick={async e => {
            if (stopPropagation) e.stopPropagation();
            try {
              setBusy(true);
              await onConfirm();
              setConfirming(false);
            } finally {
              setBusy(false);
            }
          }}
          className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          {busy ? '...' : 'Xác nhận'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={e => {
            if (stopPropagation) e.stopPropagation();
            setConfirming(false);
          }}
          className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#cbd5e1] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
        >
          Hủy
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      aria-label={title}
      onClick={e => {
        if (stopPropagation) e.stopPropagation();
        setConfirming(true);
      }}
      className={cn(
        "inline-flex items-center gap-1 rounded-lg text-rose-400 hover:bg-rose-500/15 hover:text-rose-300 border border-transparent hover:border-rose-500/20 transition-colors cursor-pointer shrink-0 disabled:opacity-40",
        size === 'xs' ? "p-1 text-xs" : "p-1.5 text-xs",
        className
      )}
    >
      <Trash2 className={size === 'xs' ? "w-3.5 h-3.5" : "w-4 h-4"} />
      {label && <span className="whitespace-nowrap font-medium">{label}</span>}
    </button>
  );
}

export function BatchActionBar({
  selectedCount,
  totalCount,
  onSelectAll,
  onClearSelection,
  onDeleteSelected,
  itemLabel = 'mục',
  className,
}: {
  selectedCount: number;
  totalCount: number;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onDeleteSelected: () => void | Promise<void>;
  itemLabel?: string;
  className?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (selectedCount === 0) setConfirming(false);
  }, [selectedCount]);

  if (selectedCount === 0) return null;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#0f172a] border border-[#38bdf8]/40 shadow-lg shadow-black/30",
        className
      )}
    >
      <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[#f8fafc]">
        <CheckSquare className="w-4 h-4 text-[#38bdf8] shrink-0" />
        <span>
          Đã chọn <strong className="text-[#38bdf8] tabular-nums">{selectedCount}</strong> {itemLabel}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {selectedCount < totalCount && (
          <button
            type="button"
            onClick={onSelectAll}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-[#cbd5e1] border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            Chọn tất cả ({totalCount})
          </button>
        )}
        <button
          type="button"
          onClick={onClearSelection}
          className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-[#94a3b8] border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
        >
          Bỏ chọn
        </button>

        {confirming ? (
          <div className="inline-flex items-center gap-1.5 bg-rose-950/90 border border-rose-500/40 rounded-lg px-2 py-1">
            <span className="text-xs font-medium text-rose-200 whitespace-nowrap">
              Xóa {selectedCount} {itemLabel}?
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                try {
                  setBusy(true);
                  await onDeleteSelected();
                  setConfirming(false);
                } finally {
                  setBusy(false);
                }
              }}
              className="px-2.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {busy ? 'Đang xóa...' : 'Xác nhận xóa'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#cbd5e1] text-xs cursor-pointer whitespace-nowrap"
            >
              Hủy
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Xóa đã chọn ({selectedCount})
          </button>
        )}
      </div>
    </div>
  );
}

export function ResponsiveTableContainer({
  children,
  className,
  hint = 'Vuốt ngang để xem thêm cột',
}: {
  children: React.ReactNode;
  className?: string;
  hint?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const updateScrollState = () => {
      const { scrollLeft, scrollWidth, clientWidth } = el;
      setCanScrollLeft(scrollLeft > 4);
      setCanScrollRight(scrollWidth - clientWidth - scrollLeft > 4);
    };

    updateScrollState();
    el.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateScrollState);
      observer.observe(el);
      if (el.firstElementChild) {
        observer.observe(el.firstElementChild);
      }
    }

    return () => {
      el.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
      observer?.disconnect();
    };
  }, [children]);

  const hasHorizontalOverflow = canScrollLeft || canScrollRight;

  return (
    <div className={cn("relative", className)}>
      {hasHorizontalOverflow && (
        <div className="md:hidden flex items-center justify-between px-3 py-1.5 bg-[#0f172a]/90 border-b border-white/10 text-[11px] font-medium text-[#38bdf8]">
          <span>{canScrollLeft ? '← Vuốt lại' : 'Cột đầu đã cố định'}</span>
          <span>{canScrollRight ? `${hint} →` : 'Đã xem hết cột'}</span>
        </div>
      )}
      <div className="relative">
        <div
          ref={scrollRef}
          className="overflow-x-auto touch-scroll-x w-full"
        >
          {children}
        </div>
        {canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-7 bg-gradient-to-l from-[#0f172a]/90 via-[#0f172a]/45 to-transparent z-30"
          />
        )}
      </div>
    </div>
  );
}


