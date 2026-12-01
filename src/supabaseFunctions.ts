/**
 * Calls the database functions in supabase/migrations/ through Supabase's REST API, with plain
 * fetch rather than supabase-js, so guests never download it. Only for builds with a Supabase
 * project.
 */

/** Calls a database function through Supabase's REST API and returns its result. */
export async function callFunction(
  name: string,
  args: Record<string, unknown>,
  token: string | null,
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  const url = import.meta.env.VITE_SUPABASE_URL!.replace(/\/$/, '');
  const response = await fetcher(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY!,
      'Content-Type': 'application/json',
      // Without a player's token, the publishable key alone makes the call a guest's.
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error(`${name} failed with ${response.status}`);
  return response.json();
}
