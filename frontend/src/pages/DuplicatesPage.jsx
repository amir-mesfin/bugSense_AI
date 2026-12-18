import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { DuplicatePair } from '../components/DuplicatePair';
import { Button, EmptyState, Skeleton } from '../components/ui';
import { api } from '../services/api';

export function DuplicatesPage({
  queueCount,
  onGoToQueue,
  onGoToNewReport,
  onShowToast,
  onStatsChanged,
}) {
  const [pairs, setPairs] = useState([]);
  const [totalInitial, setTotalInitial] = useState(0);
  const [reviewedInSession, setReviewedInSession] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadPendingPairs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const submitted = await api.listBugs({ source: 'submitted', limit: 200, offset: 0 });
      const details = await Promise.all(
        (submitted.items || []).map((item) => api.getBug(item.id).catch(() => null))
      );

      const pendingList = [];
      for (const detail of details) {
        if (!detail) continue;
        for (const cand of detail.duplicate_candidates || []) {
          if (cand.review_decision === 'pending') {
            pendingList.push({
              candidateId: cand.id,
              similarityScore: cand.similarity_score,
              source: {
                id: detail.id,
                externalId: detail.external_issue_id,
                title: detail.title,
                description: detail.description,
                priority: detail.priority || detail.predicted_priority,
                status: detail.status,
              },
              candidate: {
                id: cand.candidate_bug_id,
                externalId: cand.candidate_external_issue_id,
                title: cand.candidate_title,
                description: cand.candidate_description,
                priority: cand.candidate_priority,
                status: cand.candidate_status,
              },
            });
          }
        }
      }

      pendingList.sort((a, b) => b.similarityScore - a.similarityScore);
      setPairs(pendingList);
      setTotalInitial((prev) => (prev === 0 ? pendingList.length : prev));
    } catch (err) {
      setError(err.message || 'Failed to load possible duplicates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPendingPairs();
  }, [loadPendingPairs]);

  const currentPair = pairs[0] || null;
  const totalCount = Math.max(totalInitial, pairs.length + reviewedInSession);
  const currentPosition = currentPair ? reviewedInSession + 1 : totalCount;

  const handleDecision = async (decision) => {
    if (!currentPair || busy) return;
    const item = currentPair;
    setBusy(true);
    try {
      await api.reviewDuplicate(item.candidateId, { decision });
      if (decision === 'confirmed') {
        await api.updateBug(item.source.id, { status: 'Confirmed Duplicate' });
      }

      setPairs((prev) => prev.filter((p) => p.candidateId !== item.candidateId));
      setReviewedInSession((c) => c + 1);
      onStatsChanged?.();

      const srcLabel = item.source.externalId || `#${item.source.id}`;
      const tgtLabel = item.candidate.externalId || `#${item.candidate.id}`;
      const msg =
        decision === 'confirmed'
          ? `Merged ${srcLabel} into ${tgtLabel}.`
          : `Marked ${srcLabel} and ${tgtLabel} as not a duplicate.`;

      onShowToast?.(msg, async () => {
        await api.reviewDuplicate(item.candidateId, { decision: 'pending' });
        if (decision === 'confirmed') {
          await api.updateBug(item.source.id, { status: item.source.status });
        }
        setPairs((prev) => [item, ...prev]);
        setReviewedInSession((c) => Math.max(0, c - 1));
        onStatsChanged?.();
      });
    } catch (err) {
      onShowToast?.(`Could not save decision: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const summaryText = loading
    ? 'Loading possible duplicate pairs.'
    : error
    ? 'Could not load possible duplicates.'
    : pairs.length === 0
    ? 'No possible duplicates left to review.'
    : `${currentPosition} of ${totalCount}. Compare both reports and decide whether to merge.`;

  return (
    <div>
      <PageHeader
        title="Duplicates"
        summary={summaryText}
        progress={
          !loading && !error && totalCount > 0
            ? {
                current: reviewedInSession,
                total: totalCount,
                label: `${reviewedInSession} of ${totalCount} reviewed`,
              }
            : null
        }
        secondaryAction={
          currentPair ? (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => handleDecision('rejected')}
            >
              Not a duplicate
            </Button>
          ) : null
        }
        primaryAction={
          currentPair ? (
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => handleDecision('confirmed')}
            >
              Merge
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={queueCount > 0 ? onGoToQueue : onGoToNewReport}
            >
              {queueCount > 0 ? 'Review queue' : 'New report'}
            </Button>
          )
        }
      />

      {loading ? (
        <Skeleton rows={4} />
      ) : error ? (
        <EmptyState
          title="Could not load possible duplicates."
          description={`${error} Check that the API server is running, then retry.`}
          actionLabel="Retry"
          onAction={loadPendingPairs}
        />
      ) : !currentPair ? (
        queueCount > 0 ? (
          <EmptyState
            title="No possible duplicates left."
            description={`${queueCount} reports are still waiting in the review queue.`}
            actionLabel="Go to Review queue"
            onAction={onGoToQueue}
          />
        ) : (
          <EmptyState
            title="Nothing to review."
            description="All priority and duplicate reviews are complete."
            actionLabel="Add a report"
            onAction={onGoToNewReport}
          />
        )
      ) : (
        <DuplicatePair
          source={currentPair.source}
          candidate={currentPair.candidate}
          similarityScore={currentPair.similarityScore}
        />
      )}
    </div>
  );
}
