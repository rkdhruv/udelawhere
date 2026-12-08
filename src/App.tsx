import { Route, Routes } from 'react-router';
import PlaytestBar from './components/PlaytestBar';
import { ROUTES } from './routes';
import Game from './pages/Game';
import Home from './pages/Home';
import Leaderboard from './pages/Leaderboard';
import NotFound from './pages/NotFound';
import Profile from './pages/Profile';
import RoundResult from './pages/RoundResult';
import Settings from './pages/Settings';
import Stats from './pages/Stats';
import Summary from './pages/Summary';

export default function App() {
  return (
    <>
      <PlaytestBar />
      <Routes>
        <Route path={ROUTES.home} element={<Home />} />
        <Route path={ROUTES.settings} element={<Settings />} />
        <Route path={ROUTES.game} element={<Game />} />
        <Route path={ROUTES.roundResult} element={<RoundResult />} />
        <Route path={ROUTES.summary} element={<Summary />} />
        <Route path={ROUTES.profile} element={<Profile />} />
        <Route path={ROUTES.stats} element={<Stats />} />
        <Route path={ROUTES.leaderboard} element={<Leaderboard />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
