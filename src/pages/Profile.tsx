import { useEffect, useId, useReducer, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { saveDisplayName, signOut, useAccount } from '../account';
import Avatar from '../components/Avatar';
import { CLOSED, DELETED_DATA, deleteAccount, deleteStep } from '../deleteAccount';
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
        <ProfileForm
          key={account.userId}
          email={account.email}
          avatarUrl={account.avatarUrl}
          profile={profile}
        />
      ) : (
        <p role="status">{problem ?? 'Loading your profile…'}</p>
      )}
      {account.status === 'signed-in' && <DeleteAccount key={account.userId} />}
      <nav className="page-nav profile-nav">
        <Link to={ROUTES.home}>Back to home</Link>
        <Link to={ROUTES.stats}>Your stats</Link>
        <button type="button" className="profile-sign-out" onClick={() => signOut()}>
          Sign out
        </button>
      </nav>
    </main>
  );
}

type Status = { saved: boolean; message: string };

function ProfileForm({
  email,
  avatarUrl,
  profile,
}: {
  email?: string;
  avatarUrl?: string;
  profile: PlayerProfile;
}) {
  const [name, setName] = useState(profile.displayName);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>();
  const inputId = useId();
  const hintId = useId();

  return (
    <>
      <div className="profile-account">
        <Avatar url={avatarUrl} name={profile.displayName} className="profile-avatar" />
        <p className="profile-email">
          {email ? `Signed in with Google as ${email}.` : 'Signed in with Google.'}
        </p>
      </div>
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

/**
 * Deletes the account (#68), behind a confirmation that lists what goes. Once it's gone the
 * player is signed out, and this screen sends them Home.
 */
function DeleteAccount() {
  const [state, dispatch] = useReducer(deleteStep, CLOSED);
  const titleId = useId();
  const confirmRef = useRef<HTMLDivElement>(null);
  const deleting = state.step === 'deleting';

  // Move to the confirmation when it opens, so a screen reader reads out what will be deleted.
  const open = state.step !== 'closed';
  useEffect(() => {
    if (open) confirmRef.current?.focus();
  }, [open]);

  if (state.step === 'closed') {
    return (
      <section className="profile-delete" aria-labelledby={titleId}>
        <h2 id={titleId}>Delete account</h2>
        <button
          type="button"
          className="profile-delete-open"
          onClick={() => dispatch({ type: 'open' })}
        >
          Delete account…
        </button>
      </section>
    );
  }

  const confirm = async () => {
    dispatch({ type: 'delete' });
    const problem = await deleteAccount(state.keepHistory);
    if (problem) dispatch({ type: 'failed', problem });
  };

  return (
    <section className="profile-delete" aria-labelledby={titleId}>
      <h2 id={titleId}>Delete account</h2>
      <div className="profile-delete-confirm" ref={confirmRef} tabIndex={-1}>
        <p>This can’t be undone. It permanently deletes:</p>
        <ul>
          {DELETED_DATA.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>You’ll be signed out and can keep playing as a guest.</p>
        <label className="profile-delete-keep">
          <input
            type="checkbox"
            checked={state.keepHistory}
            disabled={deleting}
            onChange={(event) => dispatch({ type: 'keep-history', keep: event.target.checked })}
          />
          Keep my personal bests and recent games in this browser
        </label>
        <div className="profile-row">
          <button
            type="button"
            className="button profile-delete-button"
            disabled={deleting}
            onClick={confirm}
          >
            {deleting ? 'Deleting…' : 'Delete my account'}
          </button>
          <button
            type="button"
            className="profile-sign-out"
            disabled={deleting}
            onClick={() => dispatch({ type: 'cancel' })}
          >
            Cancel
          </button>
        </div>
        <p className="profile-status profile-problem" role="status">
          {state.step === 'confirming' && state.problem}
        </p>
      </div>
    </section>
  );
}
