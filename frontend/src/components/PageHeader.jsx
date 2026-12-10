import { Breadcrumb, ProgressLine } from './ui';

export function PageHeader({
  title,
  summary,
  breadcrumb,
  progress,
  primaryAction,
  secondaryAction,
}) {
  return (
    <header className="page-header">
      <div className="page-header-left">
        {breadcrumb && <Breadcrumb items={breadcrumb} />}
        <h1 className="page-title">{title}</h1>
        {summary && <p className="page-summary">{summary}</p>}
        {progress && (
          <ProgressLine
            current={progress.current}
            total={progress.total}
            label={progress.label}
          />
        )}
      </div>

      {(primaryAction || secondaryAction) && (
        <div className="page-header-actions">
          {secondaryAction}
          {primaryAction}
        </div>
      )}
    </header>
  );
}
