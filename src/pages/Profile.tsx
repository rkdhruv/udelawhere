import { useId, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { saveDisplayName, signOut, useAccount } from '../account';
import { cleanDisplayName, DISPLAY_NAME_MAX, type Profile as PlayerProfile } from '../profile';
import { ROUTES } from '../routes';
import './Profile.css';

/** A signed-in player's profile: the name others see on the leaderboard. */
export default function Profile() {
  const account = useAccount();
  // Guests, and builds without sign-in, have no profile. Signing out here also lands on Home.
  if (account.status === 'unavailable' || account.status === 'guest') {
    return <Navigate to={ROUTES.home} replace />;
  }

  const profile = account.status === 'signed-in' ? account.profile : undefined;
  const problem = account.status === 'signed-in' ? account.problem : undefined;
  return (
    <main className="page profile">
      <h1>Profile</h1>
      {profile && account.status === 'signed-in' ? (
        // Keyed by player, so the form starts over if someone else signs in from another tab.
        <ProfileForm key={account.userId} email={account.email} profile={profile} />
      ) : (
        <p role="status">{problem ?? 'Loading your profile…'}</p>
      )}
      <nav className="page-nav profile-nav">
        <Link to={ROUTES.home}>Back to home</Link>
        <Link to={ROUTES.stats}>Your stats</Link>
        <button type="button" className="profile-sign-out" onClick={signOut}>
          Sign out
        </button>
      </nav>
    </main>
  );
}

type Status = { saved: boolean; message: string };

function ProfileForm({ email, profile }: { email?: string; profile: PlayerProfile }) {
  const [name, setName] = useState(profile.displayName);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>();
  const inputId = useId();
  const hintId = useId();

  return (
    <>
      {email && <p className="profile-email">Signed in with Google as {email}.</p>}
      <form
        className="profile-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          const problem = await saveDisplayName(name);
          setSaving(false);
          if (!problem) setName(cleanDisplayName(name));
          setStatus(
            problem ? { saved: false, message: problem } : { saved: true, message: 'Saved.' },
          );
        }}
      >
        <label htmlFor={inputId}>Display name</label>
        <p id={hintId} className="profile-hint">
          Shown on the leaderboard, up to {DISPLAY_NAME_MAX} characters. Your email never is.
        </p>
        <div className="profile-row">
          <input
            id={inputId}
            className="profile-input"
            value={name}
            autoComplete="nickname"
            spellCheck={false}
            aria-describedby={hintId}
            aria-invalid={status && !status.saved}
            onChange={(event) => {
              setName(event.target.value);
              setStatus(undefined);
            }}
          />
          <button type="submit" className="button" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
        <p
          className={status?.saved ? 'profile-status' : 'profile-status profile-problem'}
          role="status"
        >
          {status?.message}
        </p>
      </form>
    </>
  );
}
