import { useNavigate } from 'react-router';
import GuessMap from '../components/GuessMap';
import PanoramaViewer from '../components/PanoramaViewer';
import { ROUTES } from '../routes';

// Placeholder photo until game state (#11) picks the round's location.
const PLACEHOLDER_PHOTO = `${import.meta.env.BASE_URL}photos/north-green-mid.jpg`;

// Placeholder: the game screen layout is #6.
export default function Game() {
  const navigate = useNavigate();

  return (
    <main className="page">
      <h1>Game</h1>
      <PanoramaViewer src={PLACEHOLDER_PHOTO} />
      {/* The guess is dropped for now; game state (#11) will carry it to the result screen. */}
      <GuessMap onGuess={() => navigate(ROUTES.roundResult)} />
    </main>
  );
}
