import { z } from "zod";

const profile = z.object({ login: z.string(), public_repos: z.number().int(), followers: z.number().int() });

// GITHUB_TOKEN is optional and needs no scopes. It only raises the hourly request limit.
function headers() {
  const token = process.env.GITHUB_TOKEN;
  return { Accept: "application/vnd.github+json", "User-Agent": "BAUN-GameJam", ...(token ? { Authorization: "Bearer " + token } : {}) };
}

export function githubLogin(address: string) {
  const url = URL.parse(address);
  if (!url || url.protocol !== "https:" || url.hostname !== "github.com" || url.username || url.password) return null;
  const login = url.pathname.split("/")[1];
  return /^[a-z0-9][a-z0-9-]{0,38}$/i.test(login) ? login : null;
}

const repositories = z.array(z.object({
  name: z.string(), description: z.string().nullable(), language: z.string().nullable(),
  fork: z.boolean(), stargazers_count: z.number().int(), pushed_at: z.string().nullable(),
}));

/** Public repositories the applicant owns, newest first. Null means GitHub could not be read. */
export async function githubRepositories(address: string) {
  const login = githubLogin(address);
  if (!login) return null;
  try {
    const result = await fetch(`https://api.github.com/users/${login}/repos?type=owner&sort=pushed&per_page=30`, {
      redirect: "error", signal: AbortSignal.timeout(5000), cache: "no-store", headers: headers(),
    });
    if (!result.ok) return null;
    return repositories.parse(await result.json()).filter(row => !row.fork).slice(0, 10);
  } catch {
    return null;
  }
}

export async function githubProfile(address: string) {
  const login = githubLogin(address);
  if (!login) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await fetch("https://api.github.com/users/" + login, {
        redirect: "error", signal: AbortSignal.timeout(1800), next: { revalidate: 1800 },
        headers: headers(),
      });
      if (result.status >= 500) continue;
      if (!result.ok) return null;
      return profile.safeParse(await result.json()).data ?? null;
    } catch {
      if (attempt === 1) return null;
    }
  }
  return null;
}
