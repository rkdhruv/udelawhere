import { Link } from 'react-router';
import { ROUTES } from '../routes';

// Placeholder: the 360 viewer (#4), guess map (#5), and layout (#6) go here.
export default function Game() {
  return (
    <main className="page">
      <h1>Game</h1>
      <p>The 360 photo and the guess map will go here.</p>
      <nav className="page-nav">
        <Link to={ROUTES.roundResult}>Guess</Link>
      </nav>
    </main>
  );
}
