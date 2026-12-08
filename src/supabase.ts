import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  historyRow,
  parseHistoryRows,
  type GameHistoryRow,
  type GameHistoryStore,
} from './history';
import type { ProfileRow, ProfileStore } from './profile';

/**
 * Only src/account.ts imports this, and only with import(), so supabase-js stays out of the main
 * bundle and guests who never sign in never download it.
 */

export function createSupabase(url: string, publishableKey: string, storageKey: string) {
  return createClient(url, publishableKey, {
    auth: {
      // PKCE: Google sends the player back with a one-time code in the URL, which supabase-js
      // trades for a session and then removes, rather than putting the tokens in the URL.
      flowType: 'pkce',
      // Fixed, so src/account.ts can tell from localStorage alone whether to load this module.
      storageKey,
    },
  });
}

export function profileStore(supabase: SupabaseClient): ProfileStore {
  const profiles = () => supabase.from('profiles');
  return {
    async get(userId) {
      const { data, error } = await profiles()
        .select('display_name, settings')
        .eq('id', userId)
        .maybeSingle<ProfileRow>();
      if (error) throw error;
      return data;
    },
    async create(userId, row) {
      const { error } = await profiles().upsert(
        { id: userId, ...row },
        { onConflict: 'id', ignoreDuplicates: true },
      );
      if (error) throw error;
    },
    async update(userId, row) {
      const { error } = await profiles().update(row).eq('id', userId);
      if (error) throw error;
    },
  };
}

export function gameHistoryStore(supabase: SupabaseClient): GameHistoryStore {
  const games = () => supabase.from('game_history');
  return {
    async list(userId) {
      const { data, error } = await games()
        .select('played_at, rounds, points, difficulty')
        .eq('player', userId)
        .order('played_at')
        .returns<GameHistoryRow[]>();
      if (error) throw error;
      return parseHistoryRows(data ?? []);
    },
    async add(userId, history) {
      if (history.length === 0) return;
      const { error } = await games().upsert(
        history.map((game) => ({ player: userId, ...historyRow(game) })),
        { onConflict: 'player,played_at', ignoreDuplicates: true },
      );
      if (error) throw error;
    },
    async clear(userId) {
      const { error } = await games().delete().eq('player', userId);
      if (error) throw error;
    },
  };
}
