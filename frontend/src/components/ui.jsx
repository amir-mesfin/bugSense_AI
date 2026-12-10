import { X } from 'lucide-react';

export function Button({
  variant = 'secondary',
  size = 'md',
  type = 'button',
  className = '',
  children,
  ...props
}) {
  const variantClass =
    variant === 'primary'
      ? 'btn-primary'
      : variant === 'ghost'
      ? 'btn-ghost'
      : 'btn-secondary';
  const sizeClass = size === 'sm' ? 'btn-sm' : '';
  return (
    <button
      type={type}
      className={`btn ${variantClass} ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export function Select({ size = 'md', className = '', children, ...props }) {
  const sizeClass = size === 'sm' ? 'ui-select-sm' : '';
  return (
    <select className={`ui-select ${sizeClass} ${className}`.trim()} {...props}>
      {children}
    </select>
  );
}

export function PriorityTag({ priority, prefix = '', labelOverride }) {
  const normalized = priority ? String(priority).toUpperCase() : '';
  const dotClass =
    normalized === 'P1'
      ? 'p1'
      : normalized === 'P2'
      ? 'p2'
      : normalized === 'P3'
      ? 'p3'
      : normalized === 'P4'
      ? 'p4'
      : normalized === 'P5'
      ? 'p5'
      : 'none';

  const text = labelOverride || (normalized ? `${prefix}${normalized}` : 'No priority');

  return (
    <span className="priority-tag">
      <span className={`priority-dot ${dotClass}`} aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}

export function StatusText({ children, tone = 'default' }) {
  const toneClass =
    tone === 'success' ? 'success' : tone === 'danger' ? 'danger' : '';
  return <span className={`status-text ${toneClass}`.trim()}>{children}</span>;
}

export function Breadcrumb({ items }) {
  return (
    <nav className="breadcrumb" aria-label="Breadcrumb">
      {items.map((item, idx) => (
        <span key={`${item.label}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          {idx > 0 && <span aria-hidden="true">/</span>}
          {item.onClick ? (
            <button type="button" className="breadcrumb-link" onClick={item.onClick}>
              {item.label}
            </button>
          ) : (
            <span className={item.mono ? 'mono' : ''}>{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function ProgressLine({ current, total, label }) {
  const safeTotal = Math.max(1, total || 0);
  const pct = total > 0 ? Math.min(100, Math.round((current / safeTotal) * 100)) : 0;
  return (
    <div className="progress-line-wrap">
      <div className="progress-line-label">
        {label || `${current} of ${total} reviewed`}
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={current}
        aria-valuemin={0}
        aria-valuemax={total}
      >
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function EmptyState({ title, description, actionLabel, onAction }) {
  return (
    <div className="empty-state">
      <h2 className="empty-state-title">{title}</h2>
      {description && <p className="empty-state-body">{description}</p>}
      {actionLabel && onAction && (
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ rows = 6 }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-row">
          <div
            className="skeleton-line"
            style={{ height: '14px', width: `${55 + ((i * 13) % 30)}%` }}
          />
          <div className="skeleton-line" style={{ height: '12px', width: '28%' }} />
        </div>
      ))}
    </div>
  );
}

export function Toast({ message, onUndo, onDismiss }) {
  if (!message) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <span className="toast-msg">{message}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        {onUndo && (
          <Button variant="secondary" size="sm" onClick={onUndo}>
            Undo
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          style={{ padding: '0 8px' }}
        >
          <X size={14} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
