import { useId, useRef, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { Button, PriorityTag, StatusText } from '../components/ui';
import { api } from '../services/api';

const QUICK_TESTS = [
  {
    label: 'Address bar origin elision',
    title: "Address bar doesn't elide long subdomain origins correctly",
    description:
      'Steps to reproduce: Visit a page with a very long subdomain URL. Actual results: The address bar fails to elide the origin properly and hides the registrable domain.',
  },
  {
    label: 'PDF header TypeError',
    title: 'TypeError: info.PDFFormatVersion is undefined when PDF header is invalid',
    description:
      'When opening a malformed PDF file whose version cannot be extracted from the header, the viewer logs TypeError: info.PDFFormatVersion is undefined in the console.',
  },
  {
    label: 'DevTools console crash',
    title: 'Browser crashes when opening Web Console in DevTools on Linux',
    description:
      'Opening the DevTools Web Console tab on a heavy single-page application triggers a tab crash and high memory usage.',
  },
];

export function NewReportPage({
  onCreated,
  onReviewReport,
  onGoToQueue,
}) {
  const titleId = useId();
  const descId = useId();
  const titleRef = useRef(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (cleanedTitle.length < 3) {
      setError('Enter a title with at least 3 characters.');
      titleRef.current?.focus();
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const created = await api.createBug({
        title: cleanedTitle,
        description: description.trim(),
        run_ai: true,
      });
      setResult(created);
      onCreated?.();
    } catch (err) {
      setError(
        `${err.message || 'Could not save report.'} Check that the API server is running and try again.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setTitle('');
    setDescription('');
    setError('');
    setResult(null);
    setTimeout(() => titleRef.current?.focus(), 0);
  };

  const applySample = (sample) => {
    setTitle(sample.title);
    setDescription(sample.description);
    setError('');
    setResult(null);
  };

  return (
    <div>
      <PageHeader
        title="New report"
        summary="Enter a title and description to save a report, estimate priority, and find possible duplicates."
        primaryAction={
          result ? (
            <Button variant="primary" onClick={() => onReviewReport(result.id)}>
              Review it now
            </Button>
          ) : null
        }
        secondaryAction={
          result ? (
            <Button variant="secondary" onClick={handleReset}>
              Add another
            </Button>
          ) : (
            <Button variant="secondary" onClick={onGoToQueue}>
              Review queue
            </Button>
          )
        }
      />

      <div style={{ maxWidth: '560px' }}>
        <div
          style={{
            marginBottom: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <span style={{ fontSize: '13px', color: 'var(--muted)' }}>
            Quick test reports
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {QUICK_TESTS.map((sample) => (
              <Button
                key={sample.label}
                variant="secondary"
                size="sm"
                onClick={() => applySample(sample)}
              >
                {sample.label}
              </Button>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label htmlFor={titleId} style={{ fontSize: '13px', fontWeight: 500 }}>
              Title
            </label>
            <input
              ref={titleRef}
              id={titleId}
              type="text"
              required
              minLength={3}
              maxLength={500}
              className="ui-input"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="Short summary of the problem"
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label htmlFor={descId} style={{ fontSize: '13px', fontWeight: 500 }}>
              Description
            </label>
            <textarea
              id={descId}
              maxLength={20000}
              className="ui-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Steps to reproduce, expected behavior, and actual behavior"
            />
          </div>

          {error && (
            <p role="alert" style={{ fontSize: '13px', color: 'var(--danger)' }}>
              {error}
            </p>
          )}

          {!result && (
            <div>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? 'Getting suggestion…' : 'Get suggestion'}
              </Button>
            </div>
          )}
        </form>

        {result && (
          <section
            aria-label="Suggestion result"
            style={{
              marginTop: '24px',
              paddingTop: '20px',
              borderTop: '1px solid var(--line)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span className="mono" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                #{result.id}
              </span>
              <StatusText tone="success">Saved to Review queue</StatusText>
              {result.predicted_priority ? (
                <PriorityTag
                  priority={result.predicted_priority}
                  prefix="Suggested "
                />
              ) : (
                <PriorityTag priority={null} />
              )}
            </div>

            <p style={{ fontSize: '13px', color: 'var(--muted)' }}>
              {result.predicted_priority
                ? `Suggested priority ${result.predicted_priority}${
                    result.prediction_confidence
                      ? ` (${Math.round(result.prediction_confidence * 100)}% confidence)`
                      : ''
                  }. Found ${(result.duplicate_candidates || []).length} possible duplicate${
                    (result.duplicate_candidates || []).length === 1 ? '' : 's'
                  }.`
                : result.ai_priority_message || 'Priority suggestion is unavailable.'}
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Button variant="secondary" onClick={() => onReviewReport(result.id)}>
                Review it now
              </Button>
              <Button variant="ghost" onClick={handleReset}>
                Add another
              </Button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
