'use client';

import { useState } from 'react';
import type { CodeFile, ReviewIssue } from '../types';

export default function CodeDiffViewer({
  files,
  issues = [],
  editable = false,
  onEdit,
  onCommit,
  changedCount = 0,
  committing = false
}: {
  files: CodeFile[];
  issues?: ReviewIssue[];
  editable?: boolean;
  onEdit?: (name: string, source: string) => void;
  onCommit?: () => void;
  changedCount?: number;
  committing?: boolean;
}) {
  const [active, setActive] = useState(0);
  const [view, setView] = useState<'original' | 'corrected'>('original');
  const [editing, setEditing] = useState(false);
  if (!files.length) return null;
  const current = files[Math.min(active, files.length - 1)];
  const correctedSource = current.editedSource ?? (current.fixedSource || current.source);
  const displaySource = view === 'corrected' ? correctedSource : current.source;
  const flagged = new Map<number, ReviewIssue[]>();
  for (const issue of issues) {
    if (
      issue.file === current.name &&
      Number.isInteger(Number(issue.line)) &&
      Number(issue.line) > 0
    ) {
      const line = Number(issue.line);
      flagged.set(line, [...(flagged.get(line) || []), issue]);
    }
  }
  function downloadCorrected() {
    const blob = new Blob([correctedSource], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = current.name.replace(/(\.[^.]+)?$/, '-corrected$1');
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="panel code-diff">
      <div className="panel-head">
        <div>
          <h2>Code diff</h2>
          <p className="sub">Compare the original with the suggested or edited code.</p>
        </div>
        <div className="row">
          {correctedSource !== current.source && (
            <button className="btn" onClick={downloadCorrected}>
              Download corrected
            </button>
          )}
          {onCommit && (
            <button
              className="btn primary"
              disabled={committing || changedCount === 0}
              onClick={onCommit}
            >
              {committing
                ? 'Committing…'
                : `Commit ${changedCount} changed file${changedCount === 1 ? '' : 's'} to GitHub`}
            </button>
          )}
        </div>
      </div>
      {files.length > 1 && (
        <div className="code-tabs">
          {files.map((file, index) => (
            <button
              className={`code-tab ${index === active ? 'active' : ''}`}
              key={file.name}
              onClick={() => {
                setActive(index);
                setView('original');
                setEditing(false);
              }}
            >
              {file.name}
            </button>
          ))}
        </div>
      )}
      <div className="code-tabs">
        <button
          className={`code-tab ${view === 'original' ? 'active' : ''}`}
          onClick={() => {
            setView('original');
            setEditing(false);
          }}
        >
          Original
        </button>
        <button
          className={`code-tab ${view === 'corrected' ? 'active' : ''}`}
          onClick={() => {
            setView('corrected');
            setEditing(false);
          }}
        >
          Suggested / edited
        </button>
        {editable && view === 'corrected' && (
          <button className="code-tab" onClick={() => setEditing((value) => !value)}>
            {editing ? 'Done editing' : 'Edit code'}
          </button>
        )}
        {view === 'corrected' && !current.fixedSource && !current.editedSource && (
          <span className="sub">
            No AI correction was generated; you can edit this source directly.
          </span>
        )}
      </div>
      {editing ? (
        <textarea
          className="code-edit-input"
          aria-label={`Edit ${current.name}`}
          spellCheck={false}
          value={correctedSource}
          onChange={(event) => onEdit?.(current.name, event.target.value)}
        />
      ) : (
        <div className="code-viewer">
          {displaySource.split('\n').map((line, index) => {
            const number = index + 1;
            const findings = view === 'original' ? flagged.get(number) || [] : [];
            return (
              <div className={`code-line ${findings.length ? 'has-finding' : ''}`} key={number}>
                <span className="code-line-number">{number}</span>
                <code>{line || ' '}</code>
                {findings.length > 0 && (
                  <span className="code-line-note">
                    {findings.map((issue) => issue.title).join('; ')}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
