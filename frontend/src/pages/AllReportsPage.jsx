import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { QueueRow } from '../components/QueueRow';
import { Button, EmptyState, Select, Skeleton } from '../components/ui';
import { api } from '../services/api';
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from '../constants/triage';

const PRIORITY_FILTERS = ['ALL', ...PRIORITY_OPTIONS, 'Unassigned'];
const STATUS_FILTERS = ['ALL', ...STATUS_OPTIONS];

export function AllReportsPage({
  onOpenReport,
  onOpenDuplicatesFor,
  onAcceptPriority,
  onSetPriority,
  onSetStatus,
  onGoToNewReport,
  busyBugId,
  refreshToken,
  initialStatusFilter = 'ALL',
  initialPriorityFilter = 'ALL',
}) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [priorityFilter, setPriorityFilter] = useState(initialPriorityFilter);

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
    setPriorityFilter(initialPriorityFilter);
    setOffset(0);
  }, [initialStatusFilter, initialPriorityFilter]);
  const [offset, setOffset] = useState(0);
  const limit = 25;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.listBugs({
        search: search.trim(),
        status: statusFilter,
        priority: priorityFilter,
        limit,
        offset,
      });
      setItems(data.items || []);
      setTotal(data.total || 0);
      setSelectedIdx(0);
    } catch (err) {
      setError(err.message || 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, priorityFilter, offset]);

  useEffect(() => {
    loadReports();
  }, [loadReports, refreshToken]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (items.length === 0) return;
      const key = e.key.toLowerCase();
      const current = items[selectedIdx] || items[0];
      if (!current) return;

      if (key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(items.length - 1, i + 1));
      } else if (key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (key === 'enter') {
        e.preventDefault();
        if (!current.priority && current.predicted_priority) {
          onAcceptPriority(current, current.predicted_priority);
        } else {
          onOpenReport(current.id);
        }
      } else if (['1', '2', '3', '4'].includes(key)) {
        e.preventDefault();
        onSetPriority(current, `P${key}`);
      } else if (key === 'd') {
        e.preventDefault();
        onOpenDuplicatesFor(current.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [items, selectedIdx, onAcceptPriority, onSetPriority, onOpenReport, onOpenDuplicatesFor]);

  const hasActiveFilters =
    search.trim() !== '' || statusFilter !== 'ALL' || priorityFilter !== 'ALL';

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
    setOffset(0);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const currentPage = Math.floor(offset / limit) + 1;

  return (
    <div>
      <PageHeader
        title="All reports"
        summary={
          loading
            ? 'Loading reports.'
            : `${total} matching reports across submitted and seeded records.`
        }
        primaryAction={
          <Button variant="primary" onClick={onGoToNewReport}>
            New report
          </Button>
        }
      />

      {/* Single filter line */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '8px',
          paddingBottom: '12px',
          borderBottom: '1px solid var(--line)',
        }}
      >
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setOffset(0);
          }}
        >
          {STATUS_FILTERS.map((st) => (
            <option key={st} value={st}>
              {st === 'ALL' ? 'All statuses' : st}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setOffset(0);
          }}
        >
          {PRIORITY_FILTERS.map((p) => (
            <option key={p} value={p}>
              {p === 'ALL' ? 'All priorities' : p}
            </option>
          ))}
        </Select>

        <input
          type="search"
          aria-label="Search reports"
          className="ui-input"
          style={{ flex: '1 1 220px', minWidth: '180px' }}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOffset(0);
          }}
          placeholder="Search title, description, or ID"
        />

        {hasActiveFilters && (
          <Button variant="ghost" onClick={resetFilters}>
            Clear
          </Button>
        )}
      </div>

      {loading ? (
        <Skeleton rows={7} />
      ) : error ? (
        <EmptyState
          title="Could not load reports."
          description={`${error} Check that the API server is running, then retry.`}
          actionLabel="Retry"
          onAction={loadReports}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching reports."
          description="Try clearing the active search or priority and status filters."
          actionLabel={hasActiveFilters ? 'Reset filters' : 'Add a report'}
          onAction={hasActiveFilters ? resetFilters : onGoToNewReport}
        />
      ) : (
        <div>
          <div className="shortcut-bar" aria-label="Keyboard shortcuts">
            J / K move · Enter open or accept · 1–4 set priority · D possible duplicates
          </div>
          <div className="queue-list" role="list" aria-label="All reports">
            {items.map((bug, idx) => (
              <QueueRow
                key={bug.id}
                bug={bug}
                selected={idx === selectedIdx}
                busy={busyBugId === bug.id}
                onOpen={() => {
                  setSelectedIdx(idx);
                  onOpenReport(bug.id);
                }}
                onSelectPriority={onSetPriority}
                onSelectStatus={onSetStatus}
                onAcceptSuggested={onAcceptPriority}
              />
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '16px',
              fontSize: '13px',
              color: 'var(--muted)',
            }}
          >
            <span className="mono">
              Page {currentPage} of {totalPages}
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button
                variant="secondary"
                size="sm"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - limit))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={offset + limit >= total}
                onClick={() => setOffset(offset + limit)}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
