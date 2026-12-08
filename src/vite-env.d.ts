/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project URL, such as https://abcdefgh.supabase.co. Unset: no sign-in. */
  readonly VITE_SUPABASE_URL?: string;
  /** The project's publishable key (sb_publishable_...). Public by design; see docs/backend.md. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

/** Every location's photo path, such as `photos/1f86e5b3627f5b11.jpg`; set in vite.config.ts. */
declare const __PHOTO_IMAGES__: readonly string[];

/** How many spots each difficulty picks from (`poolSizes` in difficulty.ts); set in vite.config.ts. */
declare const __DIFFICULTY_SPOTS__: Readonly<Record<import('./difficulty').Difficulty, number>>;
