import type { GitHubFile } from '../types.ts';

const SOURCE_EXTENSIONS =
  /\.(js|jsx|ts|tsx|py|java|go|rb|php|cs|cpp|c|h|html|css|json|md|txt|sql|sh)$/i;
const MAX_FILES = 100;
const MAX_FILE_BYTES = 1024 * 1024;

async function githubJson(url: string): Promise<Record<string, any>> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'CodeSentryAI'
      }
    });
  } catch {
    throw Object.assign(
      new Error('Could not reach GitHub. Check the server network connection and try again.'),
      { statusCode: 502, expose: true }
    );
  }
  if (!response.ok) {
    throw Object.assign(
      new Error(
        response.status === 404
          ? 'GitHub repository or branch not found. Check that the repository is public.'
          : `GitHub request failed (${response.status}). Try again later.`
      ),
      {
        statusCode: response.status === 404 ? 404 : 502,
        expose: true
      }
    );
  }
  return (await response.json()) as Record<string, any>;
}

export async function getPublicRepositoryFiles(repositoryUrl: unknown): Promise<{
  files: GitHubFile[];
  repository: string;
  branch: string;
  skippedFiles: number;
}> {
  let parsed: URL;
  try {
    parsed = new URL(typeof repositoryUrl === 'string' ? repositoryUrl : '');
  } catch {
    throw Object.assign(new Error('Enter a valid public GitHub repository URL.'), {
      statusCode: 400,
      expose: true
    });
  }
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parsed.hostname.toLowerCase() !== 'github.com' || parts.length !== 2) {
    throw Object.assign(
      new Error('Use a repository URL like https://github.com/owner/repository.'),
      { statusCode: 400, expose: true }
    );
  }

  const [owner, rawRepo] = parts;
  const repo = rawRepo.replace(/\.git$/i, '');
  const metadata = await githubJson(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
  );
  const branch = String(metadata.default_branch || '');
  if (!branch)
    throw Object.assign(new Error('Could not determine the repository default branch.'), {
      statusCode: 502,
      expose: true
    });
  const tree = await githubJson(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`
  );
  if (tree.truncated)
    throw Object.assign(
      new Error(
        'This repository is too large for a complete file listing. Upload a smaller folder instead.'
      ),
      { statusCode: 413, expose: true }
    );

  const candidates = (
    tree.tree as { type: string; mode: string; path: string; size: number }[]
  ).filter(
    (item) =>
      item.type === 'blob' &&
      ['100644', '100755'].includes(item.mode) &&
      SOURCE_EXTENSIONS.test(item.path)
  );
  if (candidates.length > MAX_FILES)
    throw Object.assign(
      new Error(
        `This repository has ${candidates.length} supported files. Select a folder with no more than ${MAX_FILES} files.`
      ),
      { statusCode: 413, expose: true }
    );
  if (!candidates.length)
    throw Object.assign(new Error('No supported source files were found in the repository.'), {
      statusCode: 400,
      expose: true
    });

  const files: GitHubFile[] = [];
  let skippedFiles = 0;
  for (const item of candidates) {
    if (item.size > MAX_FILE_BYTES) {
      skippedFiles += 1;
      continue;
    }
    const encodedPath = item.path.split('/').map(encodeURIComponent).join('/');
    const encodedBranch = encodeURIComponent(branch).replaceAll('%2F', '/');
    let response: Response;
    try {
      response = await fetch(
        `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodedBranch}/${encodedPath}`,
        { headers: { 'User-Agent': 'CodeSentryAI' } }
      );
    } catch {
      skippedFiles += 1;
      continue;
    }
    if (!response.ok) {
      skippedFiles += 1;
      continue;
    }
    const source = await response.text();
    if (Buffer.byteLength(source, 'utf8') <= MAX_FILE_BYTES)
      files.push({
        source,
        filename: item.path,
        mode: item.mode as '100644' | '100755'
      });
    else skippedFiles += 1;
  }
  if (!files.length)
    throw Object.assign(
      new Error('No supported files under 1 MB could be loaded from the repository.'),
      { statusCode: 400, expose: true }
    );
  return { files, repository: `${owner}/${repo}`, branch, skippedFiles };
}
