import { z } from "zod";

const profile = z.object({ login: z.string(), public_repos: z.number().int(), followers: z.number().int() });
export async function githubProfile(address: string) {
  const url = URL.parse(address);
  if (!url || url.protocol !== "https:" || url.hostname !== "github.com" || url.username || url.password) return null;
  const login = url.pathname.split("/")[1];
  if (!/^[a-z0-9][a-z0-9-]{0,38}$/i.test(login)) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await fetch("https://api.github.com/users/" + login, {
        redirect: "error", signal: AbortSignal.timeout(1800), next: { revalidate: 1800 },
        headers: { Accept: "application/vnd.github+json", "User-Agent": "BAUN-GameJam" },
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
