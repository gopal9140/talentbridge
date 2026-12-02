import { useEffect } from 'react';
import { CheckCircleIcon, CloseIcon, SparkleIcon } from './Icons.jsx';

export function Chips({ skills, max }) {
  const list = String(skills || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!list.length) return null;
  const visible = max && list.length > max ? list.slice(0, max) : list;
  const extra = max && list.length > max ? list.slice(max) : [];
  return (
    <div className="chips">
      {visible.map((s, i) => (
        <span key={`${s}-${i}`} className="chip">
          {s}
        </span>
      ))}
      {extra.length > 0 && (
        <span className="chip chip-more" title={extra.join(', ')}>
          +{extra.length}
        </span>
      )}
    </div>
  );
}

export function Field({ label, required, error, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">
        {label}
        {required && <span className="req" aria-hidden="true"> *</span>}
      </span>
      {children}
      {error ? (
        <span className="field-err" role="alert">{error}</span>
      ) : (
        hint && <span className="field-hint">{hint}</span>
      )}
    </label>
  );
}

export function Modal({ title, subtitle, onClose, wide, children }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="mhead">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ToastStack({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone || 'info'}`}>
          <span className="toast-ico">
            {t.tone === 'live' ? <SparkleIcon size={16} /> : <CheckCircleIcon size={16} />}
          </span>
          <div className="toast-body">
            {t.title && <div className="toast-title">{t.title}</div>}
            <div className="toast-msg">{t.message}</div>
          </div>
          <button type="button" className="toast-x" onClick={() => onDismiss(t.id)} aria-label="Dismiss notification">
            <CloseIcon size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  limit,
  pageSizes = [10, 20, 50],
  onPage,
  onLimit,
  compact = false,
  noun = 'results',
}) {
  if (!total) return null;
  const start = (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  const pages = [];
  for (let p = 1; p <= totalPages; p += 1) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) {
      pages.push(p);
    } else if (pages[pages.length - 1] !== '...') {
      pages.push('...');
    }
  }

  return (
    <nav className={compact ? 'pagination-strip' : 'pagination-bar'} aria-label="Pagination">
      <div className="pag-info">
        Showing <strong>{start}–{end}</strong> of <strong>{total}</strong> {noun}
      </div>

      <div className="pag-right">
        <div className="pag-controls">
          <button
            type="button"
            className="pag-btn"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            Prev
          </button>

          {pages.map((p, idx) =>
            p === '...' ? (
              <span key={`gap-${idx}`} className="pag-gap">…</span>
            ) : (
              <button
                key={p}
                type="button"
                className={p === page ? 'pag-btn active' : 'pag-btn'}
                aria-current={p === page ? 'page' : undefined}
                onClick={() => onPage(p)}
              >
                {p}
              </button>
            ),
          )}

          <button
            type="button"
            className="pag-btn"
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
          >
            Next
          </button>
        </div>

        <label className="pag-size">
          <span>Show</span>
          <select aria-label="Items per page" value={limit} onChange={(e) => onLimit(Number(e.target.value))}>
            {pageSizes.map((sz) => (
              <option key={sz} value={sz}>{sz} / page</option>
            ))}
          </select>
        </label>
      </div>
    </nav>
  );
}
