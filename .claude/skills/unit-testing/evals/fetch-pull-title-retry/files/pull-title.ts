export class PullNotFoundError extends Error {
  constructor(
    readonly repo: string,
    readonly number: number,
  ) {
    super(`Pull request ${repo}#${number} not found`);
    this.name = 'PullNotFoundError';
  }
}

export async function fetchPullTitle(repo: string, number: number, retries = 2): Promise<string> {
  const url = `https://api.github.com/repos/${repo}/pulls/${number}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { accept: 'application/vnd.github+json' } });
    if (res.status === 404) throw new PullNotFoundError(repo, number);
    if (res.ok) {
      const body = (await res.json()) as { title: string };
      return body.title;
    }
    if (res.status < 500 || attempt >= retries) {
      throw new Error(`GitHub responded ${res.status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
  }
}
