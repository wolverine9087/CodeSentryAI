const API = 'https://api.github.com';
const MAX_FILES = 100;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;

type GitFile = { path: string; source: string; mode?: string };
type CommitInput = {
  repository: string;
  branch: string;
  message: string;
  files: GitFile[];
};
type GitHubResponse = {
  private?: boolean;
  permissions?: { push?: boolean };
  object?: { sha?: string };
  tree?: { sha?: string };
  sha?: string;
  html_url?: string;
};

function fail(message: string, statusCode = 400): never {
  throw Object.assign(new Error(message), { statusCode, expose: true });
}

async function githubRequest(
  path: string,
  token: string,
  method = 'GET',
  body?: unknown
): Promise<GitHubResponse> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'CodeSentryAI',
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
  } catch {
    fail('Could not reach GitHub. Check the server network connection and try again.', 502);
  }
  const data = (await response.json().catch(() => ({}))) as GitHubResponse;
  if (!response.ok) {
    const message =
      response.status === 401
        ? 'GitHub authorization expired. Reconnect your GitHub account.'
        : response.status === 403
          ? 'GitHub denied this write. Confirm your account can push to this public repository.'
          : response.status === 404
            ? 'The GitHub repository or branch was not found.'
            : response.status === 422
              ? 'GitHub rejected this commit. The branch may have changed; refresh the repository and try again.'
              : 'GitHub could not complete the commit. Try again later.';
    fail(message, response.status === 401 ? 401 : response.status === 404 ? 404 : 502);
  }
  return data;
}

function normalizeFiles(files: GitFile[]) {
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_FILES)
    fail(`Choose between 1 and ${MAX_FILES} changed files to commit.`);
  let totalBytes = 0;
  const paths = new Set<string>();
  return files.map((file) => {
    if (!file || typeof file.path !== 'string' || typeof file.source !== 'string')
      fail('Invalid changed file data.');
    const path = file.path.replace(/\\/g, '/');
    const parts = path.split('/');
    if (
      path.startsWith('/') ||
      path.length > 500 ||
      parts.some((part) => !part || part === '.' || part === '..')
    )
      fail(`Invalid repository file path: ${file.path}`);
    if (paths.has(path)) fail(`Duplicate repository file path: ${path}`);
    paths.add(path);
    const bytes = Buffer.byteLength(file.source, 'utf8');
    if (bytes > MAX_FILE_BYTES) fail(`${path} exceeds the 1 MB per-file limit.`);
    totalBytes += bytes;
    if (totalBytes > MAX_TOTAL_BYTES)
      fail('A commit can contain no more than 20 MB of changed source.');
    return {
      path,
      mode: file.mode === '100755' ? '100755' : '100644',
      type: 'blob',
      content: file.source
    };
  });
}

export async function commitPublicRepositoryChanges(token: string, input: CommitInput) {
  const { repository, branch, message, files } = input;
  if (typeof repository !== 'string' || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository))
    fail('Invalid GitHub repository.');
  if (typeof branch !== 'string' || !branch.trim() || branch.length > 255 || branch.startsWith('-'))
    fail('Enter a valid branch name.');
  if (typeof message !== 'string' || message.trim().length < 1 || message.trim().length > 100)
    fail('Commit message must be between 1 and 100 characters.');
  const treeEntries = normalizeFiles(files);
  const [owner, repo] = repository.split('/');
  const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const metadata = await githubRequest(repoPath, token);
  if (metadata.private) fail('Only public GitHub repositories are supported.', 403);
  if (metadata.permissions?.push !== true)
    fail('Your GitHub account does not have push access to this repository.', 403);

  const encodedBranch = encodeURIComponent(branch).replaceAll('%2F', '/');
  const reference = await githubRequest(`${repoPath}/git/ref/heads/${encodedBranch}`, token);
  const parentSha = reference.object?.sha;
  if (!parentSha) fail('GitHub did not return the branch head.', 502);
  const parentCommit = await githubRequest(`${repoPath}/git/commits/${parentSha}`, token);
  const tree = await githubRequest(`${repoPath}/git/trees`, token, 'POST', {
    base_tree: parentCommit.tree?.sha,
    tree: treeEntries
  });
  if (!tree.sha) fail('GitHub did not create the source tree.', 502);
  const commit = await githubRequest(`${repoPath}/git/commits`, token, 'POST', {
    message: message.trim(),
    tree: tree.sha,
    parents: [parentSha]
  });
  if (!commit.sha) fail('GitHub did not create the commit.', 502);
  await githubRequest(`${repoPath}/git/refs/heads/${encodedBranch}`, token, 'PATCH', {
    sha: commit.sha,
    force: false
  });
  return {
    commitSha: commit.sha,
    commitUrl: commit.html_url,
    repository,
    branch
  };
}
