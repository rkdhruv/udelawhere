import { Link } from 'react-router';
import { ROUTES } from '../routes';

// Placeholder: the real final summary screen is issue #8.
export default function Summary() {
  return (
    <main className="page">
      <h1>Final summary</h1>
      <p>The total score and the per-round breakdown will go here.</p>
      <nav className="page-nav">
        <Link to={ROUTES.game}>Play again</Link>
        <Link to={ROUTES.home}>Home</Link>
      </nav>
    </main>
  );
}
