import { useNavigate } from 'react-router';
import GuessMap from '../components/GuessMap';
import { ROUTES } from '../routes';

// Placeholder: the 360 viewer (#4) and layout (#6) go here.
export default function Game() {
  const navigate = useNavigate();

  return (
    <main className="page">
      <h1>Game</h1>
      <p>The 360 photo will go here.</p>
      {/* The guess is dropped for now; game state (#11) will carry it to the result screen. */}
      <GuessMap onGuess={() => navigate(ROUTES.roundResult)} />
    </main>
  );
}
