import { Route, Routes } from 'react-router';
import { ROUTES } from './routes';
import About from './pages/About';
import Game from './pages/Game';
import Home from './pages/Home';
import HowToPlay from './pages/HowToPlay';
import NotFound from './pages/NotFound';
import Profile from './pages/Profile';
import RoundResult from './pages/RoundResult';
import Settings from './pages/Settings';
import Summary from './pages/Summary';

export default function App() {
  return (
    <Routes>
      <Route path={ROUTES.home} element={<Home />} />
      <Route path={ROUTES.settings} element={<Settings />} />
      <Route path={ROUTES.game} element={<Game />} />
      <Route path={ROUTES.roundResult} element={<RoundResult />} />
      <Route path={ROUTES.summary} element={<Summary />} />
      <Route path={ROUTES.howToPlay} element={<HowToPlay />} />
      <Route path={ROUTES.about} element={<About />} />
      <Route path={ROUTES.profile} element={<Profile />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
