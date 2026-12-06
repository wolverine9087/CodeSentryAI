# CodeSentryAI

CodeSentryAI is a full-stack code review workspace. The web application uses **Next.js App Router, TypeScript, and Tailwind CSS**. Its Express API is also TypeScript, and PostgreSQL stores users, projects, and reviews through parameterized SQL queries.

## Requirements

- Node.js 20.19 or newer
- PostgreSQL 13 or newer
- Optional Groq API key for AI-generated reviews; heuristic checks run without it

## Configuration and start up

Create `server/.env`:

```env
PORT=5000
DATABASE_URL=postgresql://postgres:password@localhost:5432/codesentry
DATABASE_SSL=false
JWT_SECRET=replace-with-a-long-random-secret
CLIENT_ORIGIN=http://localhost:3000
GROQ_API_KEY=
GROQ_MODEL=llama-3.3-70b-versatile
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_CALLBACK_URL=http://localhost:5000/api/github/callback
GITHUB_TOKEN_ENCRYPTION_KEY=generate-a-random-secret-for-token-encryption
```

Optionally create `client/.env.local` to override the API URL:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

Install packages and create the SQL tables. The API also checks and applies the idempotent schema migration at startup, so a fresh database is ready before it accepts requests.

```sh
npm install --prefix server
npm install --prefix client
npm run db:migrate --prefix server
```

Start the API and web app in separate terminals:

```sh
npm run dev --prefix server
npm run dev --prefix client
```

Open `http://localhost:3000`. The migration creates the PostgreSQL tables and indexes. Existing MongoDB records are not automatically copied; export and migrate those separately before retiring the old database.

To enable GitHub account connection and write-back, create a GitHub OAuth App with the callback URL above. The app requests `public_repo` access, encrypts each user's token in PostgreSQL, and commits to public repositories where that account can push. Keep the OAuth secret, database URL, JWT secret, and token encryption key private. In production behind the included Vercel `/api` proxy, set `GITHUB_CALLBACK_URL` to `https://your-app.vercel.app/api/github/callback` and register that exact URL in the OAuth App. The same-origin proxy keeps session cookies available during the OAuth callback.

## Complete user workflow

1. A visitor registers or signs in. The API validates credentials, stores the account in PostgreSQL, and uses an HTTP-only session cookie.
2. The dashboard loads that user's projects, review totals, recent activity, and language counts. Users can create, open, or delete their projects.
3. In a project, the user can paste a snippet, select source files or a folder, or provide a public GitHub repository URL.
4. The API verifies the session and project ownership. It accepts up to 100 supported files per review and limits each upload to 1 MB.
5. The API analyzes each file independently, stores the source, corrected source, findings, score, and duration in SQL, and updates project counters.
6. The page displays the aggregate score and findings. Users can scroll through findings while keeping the code editor available, inspect suggested changes, and edit code.
7. For GitHub write-back, the user connects their own GitHub account through OAuth, imports a public repository, edits corrected files or adds a new file, selects a branch and commit message, and commits the changed files. The server checks write access, creates one Git commit, and returns its URL.
8. Review history can reopen saved file reviews. Project deletion removes its review records through SQL cascade behavior.

## Folder review workflow

The browser's folder picker retains each file's relative path and filters by supported extensions: `.js`, `.jsx`, `.ts`, `.tsx`, `.py`, `.java`, `.go`, `.rb`, `.php`, `.cs`, `.cpp`, `.c`, `.h`, `.html`, `.css`, `.json`, `.md`, `.txt`, `.sql`, and `.sh`.

The browser sends the selected files and path metadata as multipart form data. The API checks the 100-file and 1 MB-per-file limits, validates each source, then analyzes and saves files sequentially. Each file becomes its own review row linked to the project and account. If individual files fail, successful reviews remain saved and the response reports which files failed. The UI combines their scores and findings for a folder summary while preserving each file's own results.

Folder reviews analyze files independently; the analyzer does not build a shared project dependency graph or infer cross-file behavior. GitHub imports use the repository's default branch and support up to 100 supported public files; oversized or inaccessible files are skipped.

## Project layout

```text
client/                         Next.js web app (TypeScript, Tailwind CSS)
  src/app/                      App Router routes and global Tailwind entry
  src/components/               Shared navigation, editor, uploader, findings, diff UI
  src/context/                  Authentication state and hooks
  src/pages/                    Typed dashboard, auth, history, and review screens
  src/services/                 Browser API clients
  src/types.ts                  Shared client-side data shapes
server/                         Express API (TypeScript)
  sql/                          PostgreSQL schema migration
  scripts/migrate.ts            SQL migration runner
  src/config/                   PostgreSQL pool and analysis configuration
  src/controllers/              Auth, project, review, and GitHub handlers
  src/middleware/               Authentication, upload, and error handling
  src/routes/                   API route definitions
  src/services/                 Analysis, review, file, and GitHub logic
  src/types.ts                  API data types
```

## Code workflow graph

```mermaid
flowchart LR
  User([User]) --> Next[Next.js pages and components]
  Next --> BrowserAPI[Typed browser API services]
  BrowserAPI -->|HTTP and session cookie| Express[Express API and middleware]
  Express --> Routes[Auth, project, review, and GitHub routes]
  Routes --> Controllers[Typed controllers]
  Controllers --> Services[Review and analysis services]
  Services -->|GROQ_API_KEY configured| Groq[Groq API]
  Services -->|No key| Heuristics[Local heuristic checks]
  Services -->|Parameterized SQL| PostgreSQL[(PostgreSQL)]
  Controllers --> BrowserAPI
  Folder[Folder and source files] --> Next
  GitHub[Public GitHub repository] --> Next
  Controllers --> GitImport[GitHub import service]
  GitImport --> GitHubAPI[GitHub API]
  Next -->|OAuth connect and commit request| GitWrite[GitHub write service]
  GitWrite --> PostgreSQL
  GitWrite --> GitData[GitHub Git Data API]
  GitData --> Next
```

## Folder request graph

```mermaid
sequenceDiagram
  actor User
  participant UI as Next.js ProjectReview
  participant API as Express upload route
  participant Review as Review controller and service
  participant Analysis as Analysis service
  participant SQL as PostgreSQL
  User->>UI: Select a folder
  UI->>UI: Filter files, retain relative paths, enforce 100-file cap
  User->>UI: Start review
  UI->>API: Multipart files and path metadata
  API->>API: Authenticate, check ownership and 1 MB-per-file limit
  loop Each supported file
    API->>Review: Source and relative path
    Review->>Analysis: Analyze file
    Analysis-->>Review: Findings, score, corrected source
    Review->>SQL: Insert review and update project counts
    SQL-->>Review: Saved result
  end
  Review-->>UI: Successful reviews and failed-file details
  UI-->>User: Folder summary and per-file findings
```

## Main API routes

- `/api/health` reports API status.
- `/api/auth` registers, signs in, signs out, and reports the current session.
- `/api/projects` lists, creates, and deletes the signed-in user's projects; `/api/projects/tech-stacks` reports language usage.
- `/api/reviews` lists history, reviews snippets/uploads, and imports public GitHub repositories.
- `/api/github` connects and disconnects GitHub accounts, reports OAuth status, and commits changed files.
