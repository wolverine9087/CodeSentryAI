'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { reviewService } from '../services/review.service';
import type { Project } from '../types';

type TechStack = { name: string; count: number };

export default function Dashboard() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [techStacks, setTechStacks] = useState<TechStack[]>([]);
  const [error, setError] = useState('');
  const [show, setShow] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [deletingProjectId, setDeletingProjectId] = useState('');

  useEffect(() => {
    let mounted = true;
    reviewService
      .projects()
      .then((data) => {
        if (mounted) setProjects(data.projects);
      })
      .catch((cause) => {
        if (mounted) setError(cause.message);
      });
    reviewService
      .techStacks()
      .then((data) => {
        if (mounted) setTechStacks(data.stacks);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await reviewService.createProject({ name });
      setProjects((current) => [data.project, ...current]);
      setShow(false);
      router.push(`/review/${data.project.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create project.');
    } finally {
      setBusy(false);
    }
  }

  async function removeProject(project: Project) {
    if (
      !window.confirm(
        `Delete "${project.name}" and all of its review history? This cannot be undone.`
      )
    )
      return;
    setDeletingProjectId(project.id);
    setError('');
    try {
      await reviewService.deleteProject(project.id);
      setProjects((current) => current.filter((item) => item.id !== project.id));
      const stackData = await reviewService.techStacks();
      setTechStacks(stackData.stacks);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete project.');
    } finally {
      setDeletingProjectId('');
    }
  }

  const reviewCount = projects.reduce((total, project) => total + project.reviewCount, 0);
  const issueCount = projects.reduce((total, project) => total + project.issueCount, 0);
  const totalStackFiles = techStacks.reduce((total, stack) => total + stack.count, 0);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">YOUR WORKSPACE</div>
          <h1>Code review, at a glance.</h1>
          <p className="sub">Catch bugs early. Ship better code.</p>
        </div>
        <button className="btn primary" onClick={() => setShow(true)}>
          + New project
        </button>
      </div>
      {error && <div className="toast bg-[#351f26] text-red">{error}</div>}
      <div className="stats">
        <div className="stat">
          <div className="stat-label">PROJECTS</div>
          <div className="stat-value">{projects.length}</div>
          <div className="stat-foot">In your workspace</div>
        </div>
        <div className="stat">
          <div className="stat-label">FILES REVIEWED</div>
          <div className="stat-value">{reviewCount}</div>
          <div className="stat-foot">Across all projects</div>
        </div>
        <div className="stat">
          <div className="stat-label">ISSUES FOUND</div>
          <div className="stat-value">{issueCount}</div>
          <div className="stat-foot">Ready to fix</div>
        </div>
        <div className="stat">
          <div className="stat-label">REVIEW ENGINE</div>
          <div className="stat-value text-xl text-green">Ready</div>
          <div className="stat-foot">AI or local scan</div>
        </div>
      </div>
      <section className="panel tech-stack-panel">
        <div className="panel-head">
          <div>
            <h2>Most-used tech stacks</h2>
            <p className="sub">Language breakdown from {totalStackFiles} reviewed files.</p>
          </div>
        </div>
        {!techStacks.length ? (
          <p className="sub">Run a review to see the languages used across your projects.</p>
        ) : (
          <div className="tech-stack-list">
            {techStacks.map((stack) => {
              const percent = Math.round((stack.count / totalStackFiles) * 100);
              return (
                <div className="tech-stack-row" key={stack.name}>
                  <div className="tech-stack-label">
                    <span>{stack.name}</span>
                    <span className="sub">
                      {stack.count} files · {percent}%
                    </span>
                  </div>
                  <div className="tech-stack-track">
                    <span style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <p className="tech-stack-note">
          Counts are based on reviewed file extensions; they measure review volume, not lines of
          code or package dependencies.
        </p>
      </section>
      <section className="section">
        <div className="panel-head">
          <h2>Your projects</h2>
          <span className="sub">{projects.length} total</span>
        </div>
        {!projects.length ? (
          <div className="panel empty">
            <div className="empty-icon">⌘</div>
            <h2>No projects yet</h2>
            <p className="my-2">Create a project to start your first code review.</p>
            <button className="btn primary mt-3" onClick={() => setShow(true)}>
              Create project
            </button>
          </div>
        ) : (
          <div className="project-grid">
            {projects.map((project) => (
              <article key={project.id} className="project-card">
                <button
                  type="button"
                  className="project-card-open"
                  onClick={() => router.push(`/review/${project.id}`)}
                  aria-label={`Open project ${project.name}`}
                >
                  <div className="project-top">
                    <div>
                      <div className="project-name">{project.name}</div>
                      <div className="project-meta">
                        {project.description || 'Code review project'}
                      </div>
                    </div>
                    <span className="pill">ACTIVE</span>
                  </div>
                  <div className="project-bottom">
                    <span>{project.reviewCount} files reviewed</span>
                    <span>{new Date(project.updatedAt).toLocaleDateString()}</span>
                  </div>
                </button>
                <div className="project-card-actions">
                  <button
                    type="button"
                    className="btn danger"
                    disabled={deletingProjectId === project.id}
                    onClick={() => removeProject(project)}
                  >
                    {deletingProjectId === project.id ? 'Deleting…' : 'Delete project'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      {show && (
        <div className="auth-page fixed inset-0 z-30 bg-black/80">
          <form className="auth-card" onSubmit={create}>
            <div className="row justify-between">
              <h2>New project</h2>
              <button
                type="button"
                className="quiet-btn"
                onClick={() => setShow(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="form-field">
              <label htmlFor="project-name">Project name</label>
              <input
                id="project-name"
                autoFocus
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Payments API"
              />
            </div>
            <button className="btn primary w-full" disabled={busy}>
              {busy ? 'Creating…' : 'Create project'}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
