import { Link } from 'react-router';
import { ROUTES } from '../routes';

// Placeholder: the real start screen is issue #3.
export default function Home() {
  return (
    <main className="page">
      <h1>UDelaWhere</h1>
      <p>Guess where on the University of Delaware campus a 360 photo was taken.</p>
      <nav className="page-nav">
        <Link to={ROUTES.game}>Play</Link>
      </nav>
    </main>
  );
}
