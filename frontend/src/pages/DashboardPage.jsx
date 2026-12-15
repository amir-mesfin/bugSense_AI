import { useEffect } from 'react';
import { PageHeader } from '../components/PageHeader';
import { QueueRow } from '../components/QueueRow';
import { Button, EmptyState, PriorityTag, Skeleton } from '../components/ui';

const PRIORITY_TIERS = ['P1', 'P2', 'P3', 'P4', 'P5', 'Unassigned'];

export function DashboardPage({
  stats,
  statsLoading,
  statsError,
  onRetryStats,
  queueItems,
  queueLoading,
  predictionCache,
  ensurePredictions,
  busyBugId,
  onOpenReport,
  onAcceptPriority,
  onSetPriority,
  onSetStatus,
  onNavigate,
  onOpenFilteredAll,
}) {
  const topQueue = queueItems.slice(0, 5);

  useEffect(() => {
    const missing = topQueue.filter((b) => !b.predicted_priority && !predictionCache[b.id]);
    if (missing.length > 0) {
      ensurePredictions(missing);
    }
  }, [topQueue, predictionCache, ensurePredictions]);

  const totalBugs = stats?.total_bugs || 0;
  const unassignedCount = stats?.priority_breakdown?.Unassigned ?? queueItems.length;
  const reviewedCount = Math.max(0, totalBugs - unassignedCount);
  const dupPending = stats?.duplicate_reviews?.pending ?? 0;
  const dupConfirmed = stats?.duplicate_reviews?.confirmed ?? 0;
  const submittedCount = stats?.user_submitted_bugs ?? 0;

  const evalPriority = stats?.evaluation_metrics?.priority_classification;
  const evalDup = stats?.evaluation_metrics?.duplicate_retrieval;

  const primaryAction =
    queueItems.length > 0 ? (
      <Button variant="primary" onClick={() => onNavigate('queue')}>
        Review queue
      </Button>
    ) : dupPending > 0 ? (
      <Button variant="primary" onClick={() => onNavigate('duplicates')}>
        Review duplicates
      </Button>
    ) : (
      <Button variant="primary" onClick={() => onNavigate('new')}>
        New report
      </Button>
    );

  const secondaryAction =
    queueItems.length > 0 || dupPending > 0 ? (
      <Button variant="secondary" onClick={() => onNavigate('new')}>
        New report
      </Button>
    ) : null;

  const summaryText = statsLoading
    ? 'Loading queue and report summary.'
    : statsError
    ? 'Could not load dashboard summary.'
    : `${queueItems.length} waiting for priority, ${dupPending} possible duplicates, ${reviewedCount} of ${totalBugs} reviewed.`;

  const statusEntries = Object.entries(stats?.status_breakdown || {}).sort(
    (a, b) => b[1] - a[1]
  );

  const maxPriorityCount = Math.max(
    1,
    ...PRIORITY_TIERS.map((tier) => stats?.priority_breakdown?.[tier] || 0)
  );
  const maxStatusCount = Math.max(
    1,
    ...statusEntries.map(([, count]) => count)
  );

  return (
    <div>
      <PageHeader
        title="Dashboard"
        summary={summaryText}
        progress={
          !statsLoading && !statsError && totalBugs > 0
            ? { current: reviewedCount, total: totalBugs }
            : null
        }
        secondaryAction={secondaryAction}
        primaryAction={primaryAction}
      />

      {statsLoading && !stats ? (
        <Skeleton rows={6} />
      ) : statsError && !stats ? (
        <EmptyState
          title="Could not load dashboard."
          description={`${statsError} Check that the API server is running, then retry.`}
          actionLabel="Retry"
          onAction={onRetryStats}
        />
      ) : (
        <div>
          {/* 4-column hairline overview strip */}
          <section className="summary-strip" aria-label="Overview counts">
            <button
              type="button"
              className="summary-cell"
              onClick={() => onNavigate('queue')}
            >
              <span className="summary-label">Review queue</span>
              <span className="summary-value">{queueItems.length}</span>
              <span className="summary-sub">Waiting for priority</span>
            </button>

            <button
              type="button"
              className="summary-cell"
              onClick={() => onNavigate('duplicates')}
            >
              <span className="summary-label">Duplicates</span>
              <span className="summary-value">{dupPending}</span>
              <span className="summary-sub">{dupConfirmed} merged</span>
            </button>

            <button
              type="button"
              className="summary-cell"
              onClick={() => onOpenFilteredAll('ALL', 'ALL')}
            >
              <span className="summary-label">All reports</span>
              <span className="summary-value">{totalBugs}</span>
              <span className="summary-sub">{submittedCount} submitted</span>
            </button>

            <button
              type="button"
              className="summary-cell"
              onClick={() => onNavigate('model')}
            >
              <span className="summary-label">Model accuracy</span>
              <span className="summary-value">
                {evalPriority ? `${(evalPriority.accuracy * 100).toFixed(1)}%` : 'N/A'}
              </span>
              <span className="summary-sub">
                {evalDup ? `Recall@10 ${(evalDup.recall_at_10 * 100).toFixed(1)}%` : 'No metrics'}
              </span>
            </button>
          </section>

          {/* Breakdowns by Priority and State (click any bar to filter All reports) */}
          <section className="dash-two-col" aria-label="Priority and state breakdown">
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '10px' }}>
                Reports by priority
              </h2>
              <div>
                {PRIORITY_TIERS.map((tier) => {
                  const count = stats?.priority_breakdown?.[tier] || 0;
                  const pct = Math.round((count / maxPriorityCount) * 100);
                  return (
                    <button
                      key={tier}
                      type="button"
                      className="breakdown-row"
                      onClick={() => onOpenFilteredAll('ALL', tier)}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        {tier === 'Unassigned' ? (
                          <PriorityTag priority={null} labelOverride="Unassigned" />
                        ) : (
                          <PriorityTag priority={tier} />
                        )}
                      </span>
                      <span className="breakdown-track">
                        <span
                          className="breakdown-fill"
                          style={{ width: `${count > 0 ? Math.max(pct, 3) : 0}%`, display: 'block' }}
                        />
                      </span>
                      <span className="mono" style={{ fontSize: '12px', color: 'var(--muted)', textAlign: 'right' }}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '10px' }}>
                Reports by state
              </h2>
              <div>
                {statusEntries.map(([st, count]) => {
                  const pct = Math.round((count / maxStatusCount) * 100);
                  return (
                    <button
                      key={st}
                      type="button"
                      className="breakdown-row"
                      onClick={() => onOpenFilteredAll(st, 'ALL')}
                    >
                      <span
                        style={{
                          fontSize: '13px',
                          color: 'var(--text)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {st}
                      </span>
                      <span className="breakdown-track">
                        <span
                          className="breakdown-fill"
                          style={{ width: `${count > 0 ? Math.max(pct, 3) : 0}%`, display: 'block' }}
                        />
                      </span>
                      <span className="mono" style={{ fontSize: '12px', color: 'var(--muted)', textAlign: 'right' }}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Next up to review — change priority or state right here */}
          <section aria-label="Next up to review" style={{ paddingTop: '24px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: '8px',
              }}
            >
              <div>
                <h2 style={{ fontSize: '16px', fontWeight: 600 }}>Next up to review</h2>
                <p style={{ fontSize: '13px', color: 'var(--muted)' }}>
                  Change state, set priority, or accept the suggestion directly on any row.
                </p>
              </div>
              {queueItems.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => onNavigate('queue')}>
                  View all {queueItems.length}
                </Button>
              )}
            </div>

            {queueLoading ? (
              <Skeleton rows={4} />
            ) : topQueue.length === 0 ? (
              dupPending > 0 ? (
                <EmptyState
                  title="Queue clear."
                  description="Every report has a priority."
                  actionLabel={`Review ${dupPending} possible duplicates`}
                  onAction={() => onNavigate('duplicates')}
                />
              ) : (
                <EmptyState
                  title="Nothing to review."
                  description="All reports have a priority and no possible duplicates remain."
                  actionLabel="Add a report"
                  onAction={() => onNavigate('new')}
                />
              )
            ) : (
              <div className="queue-list" role="list" aria-label="Next reports to review">
                {topQueue.map((bug) => (
                  <QueueRow
                    key={bug.id}
                    bug={bug}
                    suggestedPriority={predictionCache[bug.id]?.predicted_priority}
                    busy={busyBugId === bug.id}
                    onOpen={(id) => onOpenReport(id, 'queue')}
                    onSelectPriority={onSetPriority}
                    onSelectStatus={onSetStatus}
                    onAcceptSuggested={onAcceptPriority}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
