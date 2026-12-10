import { useEffect, useRef } from 'react';
import { Moon, Sun } from 'lucide-react';

const PRIMARY_NAV = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'queue', label: 'Review queue' },
  { id: 'duplicates', label: 'Duplicates' },
  { id: 'all', label: 'All reports' },
  { id: 'new', label: 'New report' },
  { id: 'model', label: 'Model' },
];

export function AppShell({
  activeRoute,
  onNavigate,
  queueCount,
  duplicateCount,
  theme,
  onToggleTheme,
  health,
  children,
}) {
  const navRef = useRef(null);

  useEffect(() => {
    const activeBtn = navRef.current?.querySelector('[aria-current="page"]');
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeRoute]);

  const isOnline = health?.status === 'ok';
  const modelsReady =
    isOnline && health?.priority_model?.available && health?.duplicate_index?.available;

  const statusLabel = !health
    ? 'Checking status'
    : !isOnline
    ? 'Offline'
    : modelsReady
    ? 'Online, model ready'
    : 'Online, model missing';

  const statusTone = !health
    ? 'degraded'
    : !isOnline
    ? 'offline'
    : modelsReady
    ? 'online'
    : 'degraded';

  const getCount = (id) => {
    if (id === 'queue' && typeof queueCount === 'number') return queueCount;
    if (id === 'duplicates' && typeof duplicateCount === 'number') return duplicateCount;
    return null;
  };

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link sr-only">
        Skip to content
      </a>

      <aside className="sidebar" aria-label="Primary navigation">
        <div className="sidebar-main">
          <div className="sidebar-top-row">
            <div className="sidebar-brand">
              <span>BugSense</span>
            </div>
            <div className="mobile-utils">
              <span className="status-indicator">
                <span className={`status-dot ${statusTone}`} aria-hidden="true" />
                <span>{statusLabel}</span>
              </span>
              <button
                type="button"
                className="theme-toggle mobile-theme-btn"
                onClick={onToggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              >
                {theme === 'dark' ? (
                  <Moon size={15} aria-hidden="true" />
                ) : (
                  <Sun size={15} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <nav ref={navRef} className="sidebar-nav" aria-label="Main">
            {PRIMARY_NAV.map((item) => {
              const isCurrent =
                activeRoute === item.id ||
                (activeRoute === 'detail' && item.id === 'queue');
              const count = getCount(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className="nav-item"
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => onNavigate(item.id)}
                >
                  <span>{item.label}</span>
                  {count !== null && <span className="nav-count">{count}</span>}
                </button>
              );
            })}
            <button
              type="button"
              className="nav-item mobile-how-btn"
              aria-current={activeRoute === 'how' ? 'page' : undefined}
              onClick={() => onNavigate('how')}
            >
              <span>How it works</span>
            </button>
          </nav>
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className="nav-item"
            aria-current={activeRoute === 'how' ? 'page' : undefined}
            onClick={() => onNavigate('how')}
          >
            <span>How it works</span>
          </button>

          <button
            type="button"
            className="theme-toggle"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            <span>{theme === 'dark' ? 'Dark theme' : 'Light theme'}</span>
            {theme === 'dark' ? (
              <Moon size={14} aria-hidden="true" />
            ) : (
              <Sun size={14} aria-hidden="true" />
            )}
          </button>

          <div className="footer-row" aria-live="polite">
            <span className="status-indicator">
              <span className={`status-dot ${statusTone}`} aria-hidden="true" />
              <span>{statusLabel}</span>
            </span>
          </div>
        </div>
      </aside>

      <div className="main-wrap">
        <main id="main-content" tabIndex={-1} className="main-container">
          {children}
        </main>
      </div>
    </div>
  );
}
