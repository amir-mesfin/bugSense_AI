import { PageHeader } from '../components/PageHeader';
import { Button, EmptyState, Skeleton } from '../components/ui';

export function ModelPage({
  stats,
  health,
  loading,
  error,
  onRetry,
  queueCount,
  onGoToQueue,
  onGoToNewReport,
}) {
  const evalPriority = stats?.evaluation_metrics?.priority_classification;
  const evalDup = stats?.evaluation_metrics?.duplicate_retrieval;

  const rows = [];
  if (evalPriority) {
    rows.push(
      {
        metric: 'Priority accuracy',
        value: `${(evalPriority.accuracy * 100).toFixed(1)}%`,
        explanation: `Share of ${evalPriority.test_samples} held-out Firefox reports assigned the exact historical priority.`,
      },
      {
        metric: 'Priority macro F1',
        value: evalPriority.macro_f1.toFixed(3),
        explanation: 'Average F1 across P1 through P5, pulled down by P4 having only 12 test reports.',
      },
      {
        metric: 'Priority weighted F1',
        value: evalPriority.weighted_f1.toFixed(3),
        explanation: 'F1 weighted by how often each priority level appears in the test split.',
      }
    );
  }

  if (evalDup) {
    rows.push(
      {
        metric: 'Recall@10',
        value: `${(evalDup.recall_at_10 * 100).toFixed(1)}%`,
        explanation: `How often a known duplicate appears in the top 10 matches across ${evalDup.evaluated_queries} test queries.`,
      },
      {
        metric: 'Recall@5',
        value: `${(evalDup.recall_at_5 * 100).toFixed(1)}%`,
        explanation: 'How often a known duplicate appears in the default top 5 possible duplicates shown for a report.',
      },
      {
        metric: 'Mean reciprocal rank (MRR@10)',
        value: evalDup.mrr_at_10.toFixed(3),
        explanation: 'Higher when the first true duplicate ranks near the top of the list.',
      }
    );
  }

  rows.push({
    metric: 'Evaluation split',
    value: evalPriority
      ? `${evalPriority.test_samples} held-out reports`
      : 'Unavailable',
    explanation:
      'Evaluated offline on cluster-isolated Firefox splits so duplicate pairs never cross between train and test.',
  });

  const modelStatusText =
    health?.priority_model?.available && health?.duplicate_index?.available
      ? `Both ${evalPriority?.model_version || 'priority'} and ${
          evalDup?.model_version || 'duplicate'
        } models are loaded.`
      : 'Model status could not be confirmed.';

  return (
    <div>
      <PageHeader
        title="Model"
        summary={modelStatusText}
        primaryAction={
          <Button
            variant="primary"
            onClick={queueCount > 0 ? onGoToQueue : onGoToNewReport}
          >
            {queueCount > 0 ? 'Review queue' : 'New report'}
          </Button>
        }
      />

      {loading ? (
        <Skeleton rows={6} />
      ) : error ? (
        <EmptyState
          title="Could not load model metrics."
          description={`${error} Check that the API server is running, then retry.`}
          actionLabel="Retry"
          onAction={onRetry}
        />
      ) : !evalPriority && !evalDup ? (
        <EmptyState
          title="No evaluation metrics found."
          description="Run the offline evaluation script to generate evaluation_metrics.json, then reload."
          actionLabel="Retry"
          onAction={onRetry}
        />
      ) : (
        <table className="metrics-table">
          <thead>
            <tr>
              <th scope="col">Metric</th>
              <th scope="col">Value</th>
              <th scope="col">What it means</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.metric}>
                <td>{r.metric}</td>
                <td className="mono">{r.value}</td>
                <td>{r.explanation}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
