import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { Toast } from './components/ui';
import { DashboardPage } from './pages/DashboardPage';
import { ReviewQueuePage } from './pages/ReviewQueuePage';
import { ReportDetailPage } from './pages/ReportDetailPage';
import { DuplicatesPage } from './pages/DuplicatesPage';
import { AllReportsPage } from './pages/AllReportsPage';
import { NewReportPage } from './pages/NewReportPage';
import { ModelPage } from './pages/ModelPage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { api } from './services/api';

async function fetchAllUnassignedBugs() {
  const first = await api.listBugs({ priority: 'Unassigned', limit: 200, offset: 0 });
  const items = [...(first.items || [])];
  if (first.total > items.length) {
    const second = await api.listBugs({
      priority: 'Unassigned',
      limit: 200,
      offset: items.length,
    });
    items.push(...(second.items || []));
  }
  return items;
}

export default function App() {
  const [route, setRoute] = useState('dashboard');
  const [detailBugId, setDetailBugId] = useState(null);
  const [detailOrigin, setDetailOrigin] = useState('queue');
  const [scrollToDups, setScrollToDups] = useState(false);
  const [allFilterInit, setAllFilterInit] = useState({ status: 'ALL', priority: 'ALL' });
  const [theme, setTheme] = useState('dark');
  const [health, setHealth] = useState(null);
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');

  const [queueItems, setQueueItems] = useState([]);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState('');
  const [selectedQueueIdx, setSelectedQueueIdx] = useState(0);
  const [busyBugId, setBusyBugId] = useState(null);
  const [predictionCache, setPredictionCache] = useState({});
  const [allRefreshToken, setAllRefreshToken] = useState(0);

  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const showToast = useCallback((message, onUndo) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, onUndo });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 6000);
  }, []);

  const refreshStatsAndHealth = useCallback(async () => {
    setStatsError('');
    try {
      const [h, s] = await Promise.all([api.health(), api.getDashboardStats()]);
      setHealth(h);
      setStats(s);
    } catch (err) {
      setHealth({ status: 'offline' });
      setStatsError(err.message || 'Failed to load model metrics.');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const loadQueue = useCallback(async () => {
    setQueueLoading(true);
    setQueueError('');
    try {
      const items = await fetchAllUnassignedBugs();
      setQueueItems(items);
      setSelectedQueueIdx((idx) => Math.min(idx, Math.max(0, items.length - 1)));
    } catch (err) {
      setQueueError(err.message || 'Failed to load review queue.');
    } finally {
      setQueueLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStatsAndHealth();
    loadQueue();
  }, [refreshStatsAndHealth, loadQueue]);

  const ensurePredictions = useCallback(async (bugs) => {
    const results = await Promise.all(
      bugs.map(async (b) => {
        try {
          const pred = await api.predictPriority({
            title: b.title,
            description: b.description || '',
          });
          return [b.id, pred];
        } catch {
          return null;
        }
      })
    );
    setPredictionCache((prev) => {
      const next = { ...prev };
      for (const entry of results) {
        if (entry) next[entry[0]] = entry[1];
      }
      return next;
    });
  }, []);

  const handleAssignPriority = useCallback(
    async (bug, priority) => {
      const prevPriority = bug.priority;
      const prevStatus = bug.status;
      const prevReviewed = bug.priority_reviewed;
      const nextStatus = bug.status === 'Open' ? 'Triaged' : bug.status;

      setBusyBugId(bug.id);
      try {
        await api.updateBug(bug.id, {
          priority,
          status: nextStatus,
          priority_reviewed: true,
        });

        setQueueItems((prev) => {
          const idx = prev.findIndex((item) => item.id === bug.id);
          const filtered = prev.filter((item) => item.id !== bug.id);
          const nextIdx = idx >= 0 ? Math.min(idx, Math.max(0, filtered.length - 1)) : 0;
          if (idx >= 0) {
            setSelectedQueueIdx(nextIdx);
          }
          if (route === 'detail' && detailBugId === bug.id) {
            if (filtered.length > 0 && filtered[nextIdx]) {
              setDetailBugId(filtered[nextIdx].id);
            } else {
              setRoute(detailOrigin);
              setDetailBugId(null);
            }
          }
          return filtered;
        });

        refreshStatsAndHealth();
        setAllRefreshToken((n) => n + 1);

        const displayId = bug.external_issue_id || `#${bug.id}`;
        showToast(`Set ${displayId} to ${priority}.`, async () => {
          await api.updateBug(bug.id, {
            ...(prevPriority ? { priority: prevPriority } : {}),
            status: prevStatus,
            priority_reviewed: prevReviewed,
          });
          setQueueItems((prev) => [bug, ...prev.filter((i) => i.id !== bug.id)]);
          setSelectedQueueIdx(0);
          setToast(null);
          refreshStatsAndHealth();
        setAllRefreshToken((n) => n + 1);
        });
      } catch (err) {
        showToast(`Could not update ${bug.external_issue_id || `#${bug.id}`}: ${err.message}`);
      } finally {
        setBusyBugId(null);
      }
    },
    [refreshStatsAndHealth, showToast, route, detailBugId, detailOrigin]
  );

  const handleChangeStatus = useCallback(
    async (bug, nextStatus) => {
      const prevStatus = bug.status;
      if (!nextStatus || nextStatus === prevStatus) return null;

      setBusyBugId(bug.id);
      try {
        const updated = await api.updateBug(bug.id, { status: nextStatus });

        setQueueItems((prev) =>
          prev.map((item) => (item.id === bug.id ? { ...item, status: updated.status } : item))
        );
        refreshStatsAndHealth();
        setAllRefreshToken((n) => n + 1);

        const displayId = bug.external_issue_id || `#${bug.id}`;
        showToast(`Changed ${displayId} state to ${updated.status}.`, async () => {
          await api.updateBug(bug.id, { status: prevStatus });
          setQueueItems((prev) =>
            prev.map((item) => (item.id === bug.id ? { ...item, status: prevStatus } : item))
          );
          setToast(null);
          refreshStatsAndHealth();
          setAllRefreshToken((n) => n + 1);
        });
        return updated;
      } catch (err) {
        showToast(`Could not update ${bug.external_issue_id || `#${bug.id}`}: ${err.message}`);
        return null;
      } finally {
        setBusyBugId(null);
      }
    },
    [refreshStatsAndHealth, showToast]
  );

  const openReportDetail = useCallback((id, origin = 'queue', focusDups = false) => {
    setDetailOrigin(origin);
    setDetailBugId(id);
    setScrollToDups(focusDups);
    setRoute('detail');
  }, []);

  const handleNextInDetail = useCallback(() => {
    if (queueItems.length === 0) {
      setRoute('queue');
      return;
    }
    const curIdx = queueItems.findIndex((item) => item.id === detailBugId);
    const nextIdx = curIdx >= 0 ? (curIdx + 1) % queueItems.length : 0;
    setSelectedQueueIdx(nextIdx);
    setScrollToDups(false);
    setDetailBugId(queueItems[nextIdx].id);
  }, [queueItems, detailBugId]);

  const openFilteredAll = useCallback((status = 'ALL', priority = 'ALL') => {
    setAllFilterInit({ status, priority });
    setRoute('all');
  }, []);

  const totalBugs = stats?.total_bugs || 0;
  const unassignedCount = stats?.priority_breakdown?.Unassigned ?? queueItems.length;
  const reviewedCount = Math.max(0, totalBugs - unassignedCount);
  const dupCount = stats?.duplicate_reviews?.pending ?? 0;

  const detailPosIdx = queueItems.findIndex((item) => item.id === detailBugId);

  return (
    <AppShell
      activeRoute={route === 'detail' ? detailOrigin : route}
      onNavigate={(r) => {
        if (r === 'all') setAllFilterInit({ status: 'ALL', priority: 'ALL' });
        setRoute(r);
        if (r !== 'detail') setScrollToDups(false);
      }}
      queueCount={queueItems.length}
      duplicateCount={dupCount}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      health={health}
    >
      {route === 'dashboard' && (
        <DashboardPage
          stats={stats}
          statsLoading={statsLoading}
          statsError={statsError}
          onRetryStats={refreshStatsAndHealth}
          queueItems={queueItems}
          queueLoading={queueLoading}
          predictionCache={predictionCache}
          ensurePredictions={ensurePredictions}
          busyBugId={busyBugId}
          onOpenReport={(id, origin = 'dashboard') => openReportDetail(id, origin, false)}
          onAcceptPriority={handleAssignPriority}
          onSetPriority={handleAssignPriority}
          onSetStatus={handleChangeStatus}
          onNavigate={setRoute}
          onOpenFilteredAll={openFilteredAll}
        />
      )}

      {route === 'queue' && (
        <ReviewQueuePage
          items={queueItems}
          loading={queueLoading}
          error={queueError}
          onRetry={loadQueue}
          selectedIndex={selectedQueueIdx}
          onSelectIndex={setSelectedQueueIdx}
          onOpenReport={(id) => openReportDetail(id, 'queue', false)}
          onAcceptPriority={handleAssignPriority}
          onSetPriority={handleAssignPriority}
          onSetStatus={handleChangeStatus}
          busyBugId={busyBugId}
          predictionCache={predictionCache}
          ensurePredictions={ensurePredictions}
          totalBugs={totalBugs}
          reviewedCount={reviewedCount}
          pendingDupCount={dupCount}
          onGoToDuplicates={() => setRoute('duplicates')}
          onGoToNewReport={() => setRoute('new')}
          onOpenDuplicatesFor={(id) => openReportDetail(id, 'queue', true)}
        />
      )}

      {route === 'all' && (
        <AllReportsPage
          onOpenReport={(id) => openReportDetail(id, 'all', false)}
          onOpenDuplicatesFor={(id) => openReportDetail(id, 'all', true)}
          onAcceptPriority={handleAssignPriority}
          onSetPriority={handleAssignPriority}
          onSetStatus={handleChangeStatus}
          onGoToNewReport={() => setRoute('new')}
          busyBugId={busyBugId}
          refreshToken={allRefreshToken}
          initialStatusFilter={allFilterInit.status}
          initialPriorityFilter={allFilterInit.priority}
        />
      )}

      {route === 'new' && (
        <NewReportPage
          onCreated={() => {
            refreshStatsAndHealth();
            loadQueue();
            setAllRefreshToken((n) => n + 1);
          }}
          onReviewReport={(id) => openReportDetail(id, 'queue', false)}
          onGoToQueue={() => setRoute('queue')}
        />
      )}

      {route === 'model' && (
        <ModelPage
          stats={stats}
          health={health}
          loading={statsLoading}
          error={statsError}
          onRetry={refreshStatsAndHealth}
          queueCount={queueItems.length}
          onGoToQueue={() => setRoute('queue')}
          onGoToNewReport={() => setRoute('new')}
        />
      )}

      {route === 'how' && (
        <HowItWorksPage
          queueCount={queueItems.length}
          onGoToQueue={() => setRoute('queue')}
          onGoToNewReport={() => setRoute('new')}
        />
      )}

      {route === 'detail' && detailBugId && (
        <ReportDetailPage
          bugId={detailBugId}
          originLabel={
            detailOrigin === 'all'
              ? 'All reports'
              : detailOrigin === 'dashboard'
              ? 'Dashboard'
              : 'Review queue'
          }
          onBack={() => setRoute(detailOrigin)}
          positionIndex={detailPosIdx >= 0 ? detailPosIdx : null}
          queueLength={detailPosIdx >= 0 ? queueItems.length : null}
          totalBugs={totalBugs}
          reviewedCount={reviewedCount}
          onAcceptPriority={handleAssignPriority}
          onSetPriority={handleAssignPriority}
          onSetStatus={handleChangeStatus}
          onNextReport={queueItems.length > 0 ? handleNextInDetail : null}
          onOpenReport={(id) => openReportDetail(id, detailOrigin, false)}
          onDecisionToast={showToast}
          onStatsChanged={refreshStatsAndHealth}
          scrollToDuplicates={scrollToDups}
        />
      )}

      {route === 'duplicates' && (
        <DuplicatesPage
          queueCount={queueItems.length}
          onGoToQueue={() => setRoute('queue')}
          onGoToNewReport={() => setRoute('new')}
          onShowToast={showToast}
          onStatsChanged={refreshStatsAndHealth}
        />
      )}

      {toast && (
        <Toast
          message={toast.message}
          onUndo={toast.onUndo}
          onDismiss={() => setToast(null)}
        />
      )}
    </AppShell>
  );
}
