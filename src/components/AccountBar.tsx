import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { signIn, useAccount } from '../account';
import { ROUTES } from '../routes';
import Avatar from './Avatar';
import './AccountBar.css';

/** Google's "G", in its own colors, as its sign-in branding guidelines ask. */
function GoogleLogo() {
  return (
    <svg className="account-google-logo" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/**
 * Sign in and out, at the top of Home. Builds without Supabase show nothing, so guests there see
 * Home exactly as before.
 */
export default function AccountBar() {
  const account = useAccount();
  // Between the click and the browser leaving for Google, which can take a moment.
  const [opening, setOpening] = useState(false);

  // Coming back with the browser's Back button can restore this page as it was left, mid-click.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => event.persisted && setOpening(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  if (account.status === 'unavailable') return null;

  const problem =
    account.status === 'guest' || account.status === 'signed-in' ? account.problem : '';

  return (
    <header className="account-bar">
      {account.status === 'guest' && (
        <button
          type="button"
          className="account-google"
          disabled={opening}
          onClick={async () => {
            setOpening(true);
            if (!(await signIn())) setOpening(false);
          }}
        >
          <GoogleLogo />
          {opening ? 'Opening Google…' : 'Sign in with Google'}
        </button>
      )}

      {/* Signing out is on the Profile screen, one tap away, rather than a button here. */}
      {account.status === 'signed-in' && (
        <Link to={ROUTES.profile} className="account-name">
          <Avatar url={account.avatarUrl} name={account.profile?.displayName} />
          <span className="account-name-text">
            <span className="visually-hidden">Profile: </span>
            {account.profile?.displayName ?? 'Profile'}
          </span>
        </Link>
      )}

      {/* Always in the page, so screen readers announce a problem when it appears. */}
      <p className="account-problem" role="status">
        {problem}
      </p>
    </header>
  );
}
