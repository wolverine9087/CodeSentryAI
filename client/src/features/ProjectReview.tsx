'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { reviewService } from '../services/review.service';
import { API_BASE } from '../services/api';
import type { CodeFile, Project, Review } from '../types';
import CodeEditor from '../components/CodeEditor';
import FileUploader from '../components/FileUploader';
import ReviewPanel from '../components/ReviewPanel';
import ReviewSummary from '../components/ReviewSummary';
import CodeDiffViewer from '../components/CodeDiffViewer';

const supportedExtensions =
  /\.(js|jsx|ts|tsx|py|java|go|rb|php|cs|cpp|c|h|html|css|json|md|txt|sql|sh)$/i;

export default function ProjectReview({
  projectId,
  reviewId,
  githubResult
}: {
  projectId: string;
  reviewId?: string;
  githubResult?: string;
}) {
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [source, setSource] = useState('');
  const [filename, setFilename] = useState('snippet.js');
  const [files, setFiles] = useState<File[]>([]);
  const [codeFiles, setCodeFiles] = useState<CodeFile[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [resultView, setResultView] = useState<'review' | 'corrected'>('review');
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [githubAccount, setGithubAccount] = useState<{
    connected: boolean;
    login: string | null;
    configured: boolean;
    missingSettings: string[];
  } | null>(null);
  const [githubRepository, setGithubRepository] = useState<{
    repository: string;
    branch: string;
  } | null>(null);
  const [commitDialog, setCommitDialog] = useState(false);
  const [commitMessage, setCommitMessage] = useState('Apply reviewed code updates');
  const [commitBranch, setCommitBranch] = useState('');
  const [commitUrl, setCommitUrl] = useState('');
  const [committing, setCommitting] = useState(false);
  const [addFileDialog, setAddFileDialog] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [newFileSource, setNewFileSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => {
    if (githubResult === 'connected')
      return 'GitHub account connected. You can now commit changes to public repositories where you have push access.';
    if (githubResult === 'error')
      return 'GitHub connection failed or was cancelled. Please try connecting again.';
    return '';
  });

  useEffect(() => {
    reviewService
      .getProject(projectId)
      .then(async (data) => {
        setProject(data.project);
        const review = reviewId ? (await reviewService.get(reviewId)).review : data.latestReview;
        if (review && String(review.project?.id || review.projectId) === projectId) {
          setReviews([review]);
          setFilename(review.filename);
          setCodeFiles([
            {
              name: review.filename,
              source: review.source || '',
              fixedSource: review.fixedSource || ''
            }
          ]);
        } else if (reviewId) setError('This review does not belong to the selected project.');
      })
      .catch((cause) => setError(cause.message));
  }, [projectId, reviewId]);

  useEffect(() => {
    reviewService
      .githubStatus()
      .then(setGithubAccount)
      .catch(() =>
        setGithubAccount({ connected: false, login: null, configured: false, missingSettings: [] })
      );
    if (githubResult) window.history.replaceState({}, '', window.location.pathname);
  }, [githubResult]);

  async function chooseFiles(selected: File[]) {
    setError('');
    setReviews([]);
    setResultView('review');
    const supported = selected.filter((file) => supportedExtensions.test(file.name));
    if (supported.length > 100) {
      setFiles([]);
      setCodeFiles([]);
      setError('Choose a folder with no more than 100 supported source files.');
      return;
    }
    if (!supported.length) {
      setFiles([]);
      setCodeFiles([]);
      setError('The selected folder has no supported source files.');
      return;
    }
    setFiles(supported);
    setFilename(supported[0].webkitRelativePath || supported[0].name);
    setCodeFiles(
      await Promise.all(
        supported.map(async (file) => ({
          name: file.webkitRelativePath || file.name,
          source: await file.text()
        }))
      )
    );
    setSource('');
    setGithubRepository(null);
  }

  async function runReview() {
    setError('');
    if (!files.length && !source.trim()) {
      setError('Paste code or choose files before starting the review.');
      return;
    }
    setBusy(true);
    try {
      let payload: FormData | { source: string; filename: string } = { source, filename };
      if (files.length) {
        const form = new FormData();
        form.append(
          'filePaths',
          JSON.stringify(files.map((file) => file.webkitRelativePath || file.name))
        );
        files.forEach((file) => form.append('files', file, file.name));
        payload = form;
      }
      const result = await reviewService.run(projectId, payload);
      setReviews(result.reviews);
      if (!files.length) {
        setCodeFiles(
          result.reviews.map((review) => ({
            name: review.filename,
            source: review.source || source,
            fixedSource: review.fixedSource || ''
          }))
        );
      }
      setResultView('review');
      if (result.failedFiles?.length)
        setError(
          `${result.failedFiles.length} file(s) could not be reviewed. Successful reviews were saved.`
        );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not run the review.');
    } finally {
      setBusy(false);
    }
  }

  async function runGithub() {
    setError('');
    setReviews([]);
    setBusy(true);
    try {
      const result = await reviewService.runGithub(projectId, repositoryUrl.trim());
      setCodeFiles(
        result.files.map((file) => ({ name: file.filename, source: file.source, mode: file.mode }))
      );
      setGithubRepository({ repository: result.repository, branch: result.branch });
      setCommitBranch(result.branch);
      setCommitUrl('');
      setFiles([]);
      setFilename(result.files[0]?.filename || 'GitHub repository');
      setReviews(result.reviews);
      setResultView('review');
      const notices: string[] = [];
      if (result.skippedFiles)
        notices.push(
          `${result.skippedFiles} files were skipped because they exceeded the 1 MB limit or could not be fetched`
        );
      if (result.failedFiles?.length)
        notices.push(`${result.failedFiles.length} files could not be reviewed`);
      if (notices.length) setError(`${notices.join('; ')}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not review that repository.');
    } finally {
      setBusy(false);
    }
  }

  function connectGithub() {
    if (!githubAccount?.configured) {
      const missing = githubAccount?.missingSettings.length
        ? githubAccount.missingSettings.join(', ')
        : 'the GitHub settings';
      setError(
        `GitHub Connect requires ${missing} in server/.env. Restart the API after setting them.`
      );
      return;
    }
    // This leaves the app for the API OAuth redirect, so a full browser navigation is required.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(
      `${API_BASE}/github/connect?returnTo=${encodeURIComponent(`/review/${projectId}`)}`
    );
  }

  async function disconnectGithub() {
    try {
      await reviewService.disconnectGithub();
      setGithubAccount((current) =>
        current ? { ...current, connected: false, login: null } : current
      );
      setError('GitHub account disconnected.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not disconnect GitHub.');
    }
  }

  function editGithubFile(name: string, editedSource: string) {
    setCodeFiles((current) =>
      current.map((file) => (file.name === name ? { ...file, editedSource } : file))
    );
  }

  function addNewFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const path = newFilePath.trim().replace(/\\/g, '/');
    if (
      !path ||
      path.startsWith('/') ||
      path.split('/').some((part) => !part || part === '.' || part === '..')
    ) {
      setError('Enter a valid relative file path.');
      return;
    }
    if (codeFiles.some((file) => file.name === path)) {
      setError('A file with that path already exists in this repository.');
      return;
    }
    setCodeFiles((current) => [
      ...current,
      { name: path, source: '', editedSource: newFileSource, mode: '100644' }
    ]);
    setNewFilePath('');
    setNewFileSource('');
    setAddFileDialog(false);
    setError('');
  }

  const visibleCodeFiles = useMemo(
    () =>
      codeFiles.map((file) => ({
        ...file,
        fixedSource:
          reviews.find((review) => review.filename === file.name)?.fixedSource ||
          file.fixedSource ||
          ''
      })),
    [codeFiles, reviews]
  );
  const changedFiles = visibleCodeFiles
    .map((file) => ({
      path: file.name,
      source: file.editedSource ?? (file.fixedSource || file.source),
      mode: file.mode
    }))
    .filter(
      (file) => file.source !== visibleCodeFiles.find((item) => item.name === file.path)?.source
    );
  const overallReview = reviews.length
    ? {
        score: Math.round(reviews.reduce((sum, review) => sum + review.score, 0) / reviews.length),
        issues: reviews.flatMap((review) =>
          review.issues.map((issue) => ({
            ...issue,
            file: issue.file && issue.file !== 'source' ? issue.file : review.filename
          }))
        ),
        durationMs: reviews.reduce((sum, review) => sum + review.durationMs, 0),
        summary:
          reviews.length === 1
            ? reviews[0].summary
            : `Reviewed ${reviews.length} files. Scores are averaged across the selected files.`
      }
    : null;

  async function commitChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!githubRepository || !changedFiles.length) {
      setError('There are no changed files to commit.');
      return;
    }
    setCommitting(true);
    setError('');
    try {
      const result = await reviewService.commitGithub({
        repository: githubRepository.repository,
        branch: commitBranch,
        message: commitMessage,
        files: changedFiles
      });
      setCommitUrl(result.commitUrl);
      const committed = new Map(changedFiles.map((file) => [file.path, file.source]));
      setCodeFiles((current) =>
        current.map((file) =>
          committed.has(file.name)
            ? { ...file, source: committed.get(file.name) || '', editedSource: undefined }
            : file
        )
      );
      setReviews((current) => current.map((review) => ({ ...review, fixedSource: '' })));
      setCommitDialog(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not commit changes.');
    } finally {
      setCommitting(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">PROJECT REVIEW</div>
          <h1>{project?.name || 'Loading project…'}</h1>
          <p className="sub">
            Paste code, upload up to 100 files, or review a public GitHub repository.
          </p>
        </div>
        <button className="btn" onClick={() => router.push('/')}>
          ← Projects
        </button>
      </div>
      {error && (
        <div className="toast bg-[#351f26] text-red" role="status">
          {error}
        </div>
      )}
      {overallReview && <ReviewSummary review={overallReview} />}
      <div className="review-layout">
        <section className="panel">
          <div className="panel-head">
            <h2>Source code</h2>
            <span className="sub mono">
              {files.length ? `${files.length} files selected` : filename}
            </span>
          </div>
          <FileUploader onFiles={chooseFiles} files={files} />
          <CodeEditor
            value={source}
            onChange={(value) => {
              setSource(value);
              setReviews([]);
              setResultView('review');
              if (value) {
                setFiles([]);
                setCodeFiles([]);
                setGithubRepository(null);
              }
            }}
          />
          <div className="row mt-3 justify-between">
            <span className="sub">
              {files.length
                ? `${files.length} files selected`
                : `${source.split('\n').length} lines · ${source.length} characters`}
            </span>
            <button className="btn primary" disabled={busy} onClick={runReview}>
              {busy ? 'Reviewing…' : '✦ Run AI review'}
            </button>
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <h3 className="mb-3 font-semibold">GitHub</h3>
            <div className="row mb-3">
              {githubAccount?.connected ? (
                <>
                  <span className="sub">Connected as @{githubAccount.login}</span>
                  <button className="btn" onClick={disconnectGithub}>
                    Disconnect
                  </button>
                </>
              ) : (
                <>
                  <span className="sub">
                    {githubAccount?.configured === false
                      ? `Setup required: ${githubAccount.missingSettings.join(', ')}`
                      : 'Connect GitHub to commit changes.'}
                  </span>
                  <button className="btn" onClick={connectGithub}>
                    Connect GitHub
                  </button>
                </>
              )}
            </div>
            <div className="row">
              <input
                className="min-w-0 flex-1 rounded-lg border border-line bg-[#0c1119] px-3 py-2.5"
                aria-label="Public GitHub repository URL"
                placeholder="https://github.com/owner/repository"
                value={repositoryUrl}
                onChange={(event) => setRepositoryUrl(event.target.value)}
              />
              <button className="btn" disabled={busy || !repositoryUrl.trim()} onClick={runGithub}>
                {busy ? 'Reviewing…' : 'Review repository'}
              </button>
            </div>
            <p className="sub mt-2">
              Public repositories, up to 100 files and 1 MB each. Connect GitHub before reviewing if
              you plan to commit.
            </p>
            {githubRepository && (
              <button
                className="btn mt-3"
                onClick={() => {
                  setNewFilePath('');
                  setNewFileSource('');
                  setAddFileDialog(true);
                }}
              >
                + Add a new file to this repository
              </button>
            )}
            {commitUrl && (
              <p className="sub mt-3">
                Committed successfully:{' '}
                <a
                  className="text-green underline"
                  href={commitUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  View commit on GitHub
                </a>
              </p>
            )}
          </div>
        </section>
        <div>
          <div className="code-tabs" role="group" aria-label="Review result view">
            <button
              type="button"
              className={`code-tab ${resultView === 'review' ? 'active' : ''}`}
              aria-pressed={resultView === 'review'}
              onClick={() => setResultView('review')}
            >
              Code Review
            </button>
            <button
              type="button"
              className={`code-tab ${resultView === 'corrected' ? 'active' : ''}`}
              aria-pressed={resultView === 'corrected'}
              onClick={() => setResultView('corrected')}
            >
              Corrected Code
            </button>
          </div>
          {resultView === 'review' ? (
            <ReviewPanel review={overallReview} loading={busy} />
          ) : visibleCodeFiles.length ? (
            <CodeDiffViewer
              files={visibleCodeFiles}
              issues={overallReview?.issues || []}
              editable={Boolean(githubRepository)}
              onEdit={editGithubFile}
              onCommit={
                githubRepository && githubAccount?.connected && githubAccount.configured
                  ? () => {
                      setCommitBranch(githubRepository.branch);
                      setCommitDialog(true);
                    }
                  : undefined
              }
              changedCount={changedFiles.length}
              committing={committing}
            />
          ) : (
            <section className="panel empty">
              Corrected code will appear here after you run a review.
            </section>
          )}
        </div>
      </div>
      {commitDialog && (
        <div className="auth-page fixed inset-0 z-30 bg-black/80">
          <form className="auth-card" onSubmit={commitChanges}>
            <div className="row justify-between">
              <h2>Commit to GitHub</h2>
              <button
                type="button"
                className="quiet-btn"
                onClick={() => setCommitDialog(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <p className="sub">
              Commit {changedFiles.length} changed file(s) to {githubRepository?.repository}.
            </p>
            <div className="form-field">
              <label htmlFor="commit-branch">Branch</label>
              <input
                id="commit-branch"
                required
                value={commitBranch}
                onChange={(event) => setCommitBranch(event.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="commit-message">Commit message</label>
              <input
                id="commit-message"
                required
                maxLength={100}
                value={commitMessage}
                onChange={(event) => setCommitMessage(event.target.value)}
              />
            </div>
            <button className="btn primary w-full" disabled={committing}>
              {committing ? 'Committing…' : 'Create GitHub commit'}
            </button>
          </form>
        </div>
      )}
      {addFileDialog && (
        <div className="auth-page fixed inset-0 z-30 bg-black/80">
          <form className="auth-card max-w-3xl" onSubmit={addNewFile}>
            <div className="row justify-between">
              <h2>Add a new repository file</h2>
              <button
                type="button"
                className="quiet-btn"
                onClick={() => setAddFileDialog(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <p className="sub">The new file will be included in your next GitHub commit.</p>
            <div className="form-field">
              <label htmlFor="new-file-path">File path</label>
              <input
                id="new-file-path"
                required
                placeholder="src/new-feature.ts"
                value={newFilePath}
                onChange={(event) => setNewFilePath(event.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="new-file-source">Code</label>
              <textarea
                id="new-file-source"
                className="code-edit-input"
                required
                value={newFileSource}
                onChange={(event) => setNewFileSource(event.target.value)}
              />
            </div>
            <button className="btn primary w-full">Add file</button>
          </form>
        </div>
      )}
    </>
  );
}
