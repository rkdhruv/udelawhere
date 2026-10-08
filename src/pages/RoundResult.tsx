import { Link } from 'react-router';
import { ROUTES } from '../routes';

// Placeholder: the real round result screen is issue #7.
export default function RoundResult() {
  return (
    <main className="page">
      <h1>Round result</h1>
      <p>The guess, the true location, the distance, and the points will go here.</p>
      <nav className="page-nav">
        <Link to={ROUTES.game}>Next round</Link>
        <Link to={ROUTES.summary}>See results</Link>
      </nav>
    </main>
  );
}
