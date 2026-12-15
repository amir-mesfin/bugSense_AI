import { useEffect } from 'react';
import { PageHeader } from '../components/PageHeader';
import { QueueRow } from '../components/QueueRow';
import { Button, EmptyState, Skeleton } from '../components/ui';

export function ReviewQueuePage({
  items,
  loading,
  error,
  onRetry,
  selectedIndex,
  onSelectIndex,
  onOpenReport,
  onAcceptPriority,
  onSetPriority,
  onSetStatus,
  busyBugId,
  predictionCache,
  ensurePredictions,
  totalBugs,
  reviewedCount,
  pendingDupCount,
  onGoToDuplicates,
  onGoToNewReport,
  onOpenDuplicatesFor,
}) {
  const visibleSlice = items.slice(0, 40);

  useEffect(() => {
    const missing = visibleSlice
      .filter((b) => !b.predicted_priority && !predictionCache[b.id])
      .slice(0, 12);
    if (missing.length > 0) {
      ensurePredictions(missing);
    }
  }, [visibleSlice, predictionCache, ensurePredictions]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (items.length === 0) return;

      const key = e.key.toLowerCase();
      const current = items[selectedIndex] || items[0];
      if (!current) return;

      if (key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        onSelectIndex(Math.min(items.length - 1, selectedIndex + 1));
      } else if (key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        onSelectIndex(Math.max(0, selectedIndex - 1));
      } else if (key === 'enter') {
        e.preventDefault();
        const suggested = current.predicted_priority || predictionCache[current.id]?.predicted_priority;
        if (suggested) {
          onAcceptPriority(current, suggested);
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
  }, [
    items,
    selectedIndex,
    onSelectIndex,
    predictionCache,
    onAcceptPriority,
    onSetPriority,
    onOpenReport,
    onOpenDuplicatesFor,
  ]);

  const remaining = items.length;
  const summaryText = loading
    ? 'Loading reports without a human priority.'
    : error
    ? 'Could not load the review queue.'
    : remaining === 0
    ? 'No reports waiting for priority.'
    : `${remaining} reports waiting for priority. Select one to inspect or assign a level.`;

  return (
    <div>
      <PageHeader
        title="Review queue"
        summary={summaryText}
        progress={
          !loading && !error && totalBugs > 0
            ? { current: reviewedCount, total: totalBugs }
            : null
        }
        primaryAction={
          <Button variant="primary" onClick={onGoToNewReport}>
            New report
          </Button>
        }
      />

      {loading ? (
        <Skeleton rows={7} />
      ) : error ? (
        <EmptyState
          title="Could not load review queue."
          description={`${error} Check that the API server is running on port 8000, then retry.`}
          actionLabel="Retry"
          onAction={onRetry}
        />
      ) : items.length === 0 ? (
        pendingDupCount > 0 ? (
          <EmptyState
            title="Queue clear."
            description="Every report has a priority."
            actionLabel={`Review ${pendingDupCount} possible duplicates`}
            onAction={onGoToDuplicates}
          />
        ) : (
          <EmptyState
            title="Nothing to review."
            description="All reports have a priority and no possible duplicates remain."
            actionLabel="Add a report"
            onAction={onGoToNewReport}
          />
        )
      ) : (
        <div>
          <div className="shortcut-bar" aria-label="Keyboard shortcuts">
            J / K move · Enter accept · 1–4 set priority · D possible duplicates
          </div>
          <div className="queue-list" role="list" aria-label="Unprioritized reports">
            {visibleSlice.map((bug, idx) => (
              <QueueRow
                key={bug.id}
                bug={bug}
                selected={idx === selectedIndex}
                suggestedPriority={predictionCache[bug.id]?.predicted_priority}
                busy={busyBugId === bug.id}
                onOpen={() => {
                  onSelectIndex(idx);
                  onOpenReport(bug.id);
                }}
                onSelectPriority={onSetPriority}
                onSelectStatus={onSetStatus}
                onAcceptSuggested={onAcceptPriority}
              />
            ))}
          </div>
          {items.length > visibleSlice.length && (
            <p style={{ marginTop: '16px', fontSize: '13px', color: 'var(--muted)' }}>
              Showing first {visibleSlice.length} of {items.length} reports in queue.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
