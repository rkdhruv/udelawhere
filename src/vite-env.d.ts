/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project URL, such as https://abcdefgh.supabase.co. Unset: no sign-in. */
  readonly VITE_SUPABASE_URL?: string;
  /** The project's publishable key (sb_publishable_...). Public by design; see docs/backend.md. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}
