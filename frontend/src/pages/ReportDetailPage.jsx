import { useEffect, useRef, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import {
  Button,
  EmptyState,
  PriorityTag,
  Select,
  Skeleton,
  StatusText,
} from '../components/ui';
import { api } from '../services/api';
import { PRIORITY_OPTIONS, buildStatusOptions } from '../constants/triage';

export function ReportDetailPage({
  bugId,
  originLabel = 'Review queue',
  onBack,
  positionIndex,
  queueLength,
  totalBugs,
  reviewedCount,
  onAcceptPriority,
  onSetPriority,
  onSetStatus,
  onNextReport,
  onOpenReport,
  onDecisionToast,
  onStatsChanged,
  scrollToDuplicates = false,
}) {
  const [bug, setBug] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [adHocMatches, setAdHocMatches] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dupBusyId, setDupBusyId] = useState(null);
  const [checkingDups, setCheckingDups] = useState(false);

  const dupSectionRef = useRef(null);

  const loadDetail = async (id) => {
    setLoading(true);
    setError('');
    setAdHocMatches(null);
    try {
      const data = await api.getBug(id);
      setBug(data);

      const pred = await api
        .predictPriority({
          title: data.title,
          description: data.description || '',
        })
        .catch(() => null);
      setPrediction(pred);

      if ((data.duplicate_candidates || []).length === 0) {
        const searchRes = await api
          .searchDuplicates({
            title: data.title,
            description: data.description || '',
            top_k: 5,
            exclude_bug_id: data.id,
          })
          .catch(() => null);
        setAdHocMatches(searchRes?.matches || []);
      }
    } catch (err) {
      setError(err.message || 'Could not load report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (bugId) {
      loadDetail(bugId);
    }
  }, [bugId]);

  useEffect(() => {
    if (!loading && scrollToDuplicates && dupSectionRef.current) {
      dupSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading, scrollToDuplicates]);

  if (loading) {
    return (
      <div>
        <PageHeader
          breadcrumb={[{ label: originLabel, onClick: onBack }, { label: `#${bugId}`, mono: true }]}
          title="Loading report"
          summary="Fetching report details and priority suggestion."
        />
        <Skeleton rows={5} />
      </div>
    );
  }

  if (error || !bug) {
    return (
      <div>
        <PageHeader
          breadcrumb={[{ label: originLabel, onClick: onBack }, { label: `#${bugId}`, mono: true }]}
          title="Report unavailable"
          summary="This report could not be loaded."
          primaryAction={
            <Button variant="primary" onClick={onBack}>
              Back to {originLabel}
            </Button>
          }
        />
        <EmptyState
          title="Could not open report."
          description={`${error || 'Report not found.'} Return to the list or try again.`}
          actionLabel="Retry"
          onAction={() => loadDetail(bugId)}
        />
      </div>
    );
  }

  const displayId = bug.external_issue_id || `#${bug.id}`;
  const suggested = bug.predicted_priority || prediction?.predicted_priority;
  const confidence =
    bug.prediction_confidence ??
    (prediction?.available ? prediction.confidence : null);

  const shortReason = suggested
    ? confidence !== null && confidence !== undefined
      ? `Suggested ${suggested} (${Math.round(confidence * 100)}% confidence from title and description terms).`
      : `Suggested ${suggested} from report text.`
    : 'No priority suggestion available from the model.';

  const handlePrimaryAccept = async () => {
    if (!suggested) {
      onNextReport?.();
      return;
    }
    setBusy(true);
    try {
      await onAcceptPriority(bug, suggested);
    } finally {
      setBusy(false);
    }
  };

  const handleManualPriority = async (value) => {
    setBusy(true);
    try {
      await onSetPriority(bug, value);
    } finally {
      setBusy(false);
    }
  };

  const handleManualStatus = async (value) => {
    if (!onSetStatus || value === bug.status) return;
    setBusy(true);
    try {
      const updated = await onSetStatus(bug, value);
      if (updated) {
        setBug((prev) => (prev ? { ...prev, status: updated.status } : prev));
      } else {
        setBug((prev) => (prev ? { ...prev, status: value } : prev));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCandidateDecision = async (cand, decision) => {
    setDupBusyId(cand.id);
    const prevDecision = cand.review_decision;
    try {
      const updated = await api.reviewDuplicate(cand.id, { decision });
      if (decision === 'confirmed') {
        await api.updateBug(bug.id, { status: 'Confirmed Duplicate' });
      }
      setBug((prev) =>
        prev
          ? {
              ...prev,
              status: decision === 'confirmed' ? 'Confirmed Duplicate' : prev.status,
              duplicate_candidates: prev.duplicate_candidates.map((c) =>
                c.id === cand.id
                  ? {
                      ...c,
                      review_decision: updated.review_decision,
                      reviewed_at: updated.reviewed_at,
                    }
                  : c
              ),
            }
          : prev
      );
      onStatsChanged?.();
      onDecisionToast?.(
        decision === 'confirmed'
          ? `Merged ${displayId} with ${cand.candidate_external_issue_id || `#${cand.candidate_bug_id}`}.`
          : `Marked ${cand.candidate_external_issue_id || `#${cand.candidate_bug_id}`} as not a duplicate.`,
        async () => {
          await api.reviewDuplicate(cand.id, { decision: prevDecision || 'pending' });
          loadDetail(bug.id);
          onStatsChanged?.();
        }
      );
    } catch (err) {
      onDecisionToast?.(`Could not save duplicate decision: ${err.message}`);
    } finally {
      setDupBusyId(null);
    }
  };

  const handleRefreshSimilarity = async () => {
    setCheckingDups(true);
    try {
      const res = await api.searchDuplicates({
        title: bug.title,
        description: bug.description || '',
        top_k: 5,
        exclude_bug_id: bug.id,
      });
      setAdHocMatches(res.matches || []);
    } finally {
      setCheckingDups(false);
    }
  };

  const positionLine =
    typeof positionIndex === 'number' && typeof queueLength === 'number' && queueLength > 0
      ? `Report ${positionIndex + 1} of ${queueLength}`
      : `${bug.is_seeded ? 'Seeded Firefox' : 'Submitted report'} · ${bug.status}`;

  const primaryLabel = suggested ? `Accept ${suggested}` : 'Next report';

  return (
    <div>
      <PageHeader
        breadcrumb={[
          { label: originLabel, onClick: onBack },
          { label: displayId, mono: true },
        ]}
        title={bug.title}
        summary={positionLine}
        progress={
          totalBugs > 0
            ? { current: reviewedCount, total: totalBugs }
            : null
        }
        secondaryAction={
          onNextReport ? (
            <Button variant="secondary" disabled={busy} onClick={onNextReport}>
              Next report
            </Button>
          ) : null
        }
        primaryAction={
          <Button variant="primary" disabled={busy} onClick={handlePrimaryAccept}>
            {primaryLabel}
          </Button>
        }
      />

      {/* Priority decision strip */}
      <section
        aria-label="Priority assignment"
        style={{
          padding: '16px 0',
          borderBottom: '1px solid var(--line)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {bug.priority ? (
              <PriorityTag priority={bug.priority} />
            ) : suggested ? (
              <PriorityTag priority={suggested} prefix="Suggested " />
            ) : (
              <PriorityTag priority={null} />
            )}
            <StatusText>{bug.status}</StatusText>
          </div>
          <p style={{ fontSize: '13px', color: 'var(--muted)' }}>{shortReason}</p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label htmlFor="detail-status-select" style={{ fontSize: '13px', color: 'var(--muted)' }}>
              State
            </label>
            <Select
              id="detail-status-select"
              value={bug.status || 'Open'}
              disabled={busy}
              onChange={(e) => {
                if (e.target.value) handleManualStatus(e.target.value);
              }}
            >
              {buildStatusOptions(bug.status).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label htmlFor="detail-priority-select" style={{ fontSize: '13px', color: 'var(--muted)' }}>
              Priority
            </label>
            <Select
              id="detail-priority-select"
              value={bug.priority || ''}
              disabled={busy}
              onChange={(e) => {
                if (e.target.value) handleManualPriority(e.target.value);
              }}
            >
              <option value="" disabled>
                Choose level
              </option>
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </section>

      {/* Full Description */}
      <section
        aria-label="Report description"
        style={{
          padding: '24px 0',
          borderBottom: '1px solid var(--line)',
        }}
      >
        <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>
          Description
        </h2>
        <p
          style={{
            fontSize: '14px',
            lineHeight: 1.6,
            color: 'var(--text)',
            whiteSpace: 'pre-wrap',
            maxWidth: '72ch',
          }}
        >
          {bug.description || 'No description provided.'}
        </p>
      </section>

      {/* Similar Reports / Possible Duplicates */}
      <section
        ref={dupSectionRef}
        aria-label="Possible duplicates"
        style={{ padding: '24px 0' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '12px',
          }}
        >
          <h2 style={{ fontSize: '16px', fontWeight: 600 }}>
            Possible duplicates
          </h2>
          {bug.duplicate_candidates.length === 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={checkingDups}
              onClick={handleRefreshSimilarity}
            >
              {checkingDups ? 'Checking' : 'Check again'}
            </Button>
          )}
        </div>

        {bug.duplicate_candidates.length > 0 ? (
          <div className="queue-list">
            {bug.duplicate_candidates.map((cand) => {
              const candId = cand.candidate_external_issue_id || `#${cand.candidate_bug_id}`;
              const pct = Math.round(cand.similarity_score * 100);
              const decided = cand.review_decision !== 'pending';
              return (
                <div key={cand.id} className="queue-row" style={{ opacity: decided ? 0.72 : 1 }}>
                  <button
                    type="button"
                    className="queue-row-main"
                    onClick={() => onOpenReport(cand.candidate_bug_id)}
                  >
                    <div className="queue-row-top">
                      <span className="queue-row-id">{candId}</span>
                      <span className="queue-row-title">{cand.candidate_title}</span>
                    </div>
                    <div className="queue-row-meta">
                      <span className="mono" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                        {pct}% match
                      </span>
                      <PriorityTag priority={cand.candidate_priority} />
                      <StatusText
                        tone={
                          cand.review_decision === 'confirmed'
                            ? 'success'
                            : cand.review_decision === 'rejected'
                            ? 'danger'
                            : 'default'
                        }
                      >
                        {cand.review_decision === 'confirmed'
                          ? 'Merged'
                          : cand.review_decision === 'rejected'
                          ? 'Not a duplicate'
                          : 'Needs review'}
                      </StatusText>
                    </div>
                  </button>

                  <div className="queue-row-actions" style={{ opacity: 1, pointerEvents: 'auto' }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={dupBusyId === cand.id}
                      onClick={() => handleCandidateDecision(cand, 'confirmed')}
                    >
                      Merge
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={dupBusyId === cand.id}
                      onClick={() => handleCandidateDecision(cand, 'rejected')}
                    >
                      Not a duplicate
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : adHocMatches && adHocMatches.length > 0 ? (
          <div className="queue-list">
            {adHocMatches.map((m) => (
              <div key={m.bug_id} className="queue-row">
                <button
                  type="button"
                  className="queue-row-main"
                  onClick={() => onOpenReport(m.bug_id)}
                >
                  <div className="queue-row-top">
                    <span className="queue-row-id">
                      {m.external_issue_id || `#${m.bug_id}`}
                    </span>
                    <span className="queue-row-title">{m.title}</span>
                  </div>
                  <div className="queue-row-meta">
                    <span className="mono" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      {Math.round(m.similarity_score * 100)}% match
                    </span>
                    <PriorityTag priority={m.priority} />
                    <StatusText>{m.status}</StatusText>
                  </div>
                </button>
                <div className="queue-row-actions">
                  <Button variant="ghost" size="sm" onClick={() => onOpenReport(m.bug_id)}>
                    Open
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: '13px', color: 'var(--muted)' }}>
            No similar reports found above the similarity cutoff.
          </p>
        )}
      </section>
    </div>
  );
}
