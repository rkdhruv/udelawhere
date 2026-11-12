import { Link } from 'react-router';
import { PHOTOGRAPHERS, TEAM } from '../credits';
import { LOCATIONS } from '../locations';
import { ROUTES } from '../routes';
import './Info.css';

/** Libraries the game is built on, credited with their licenses. */
const LIBRARIES = [
  { name: 'React', url: 'https://react.dev', license: 'MIT' },
  { name: 'React Router', url: 'https://reactrouter.com', license: 'MIT' },
  { name: 'Leaflet', url: 'https://leafletjs.com', license: 'BSD 2-Clause' },
  { name: 'React Leaflet', url: 'https://react-leaflet.js.org', license: 'Hippocratic 2.1' },
  {
    name: 'Photo Sphere Viewer',
    url: 'https://photo-sphere-viewer.js.org',
    license: 'MIT',
  },
  {
    name: 'Overpass typeface',
    url: 'https://overpassfont.org',
    license: 'SIL Open Font License 1.1',
  },
];

/** The team, the photographers, and credits for the map data and libraries. */
export default function About() {
  return (
    <main className="page info">
      <h1>About</h1>
      <p className="info-lead">
        UDelaWhere is a campus guessing game made by students at the University of Delaware as a
        senior design project. There are {LOCATIONS.length} spots to find so far, and more on the
        way.
      </p>

      <section aria-labelledby="about-team">
        <h2 id="about-team">The team</h2>
        <ul className="info-names">
          {TEAM.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="about-photos">
        <h2 id="about-photos">Photos</h2>
        {PHOTOGRAPHERS.length > 0 ? (
          <ul className="info-names">
            {PHOTOGRAPHERS.map(({ name, photos }) => (
              <li key={name}>
                {name}{' '}
                <span className="info-count">
                  {photos} {photos === 1 ? 'spot' : 'spots'}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>Every 360° photo was taken on campus by the team.</p>
        )}
      </section>

      <section aria-labelledby="about-credits">
        <h2 id="about-credits">Credits</h2>
        <p>
          Map data &copy;{' '}
          <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>,
          available under the Open Database License.
        </p>
        <p>Built with these open-source projects:</p>
        <ul className="info-credits">
          {LIBRARIES.map(({ name, url, license }) => (
            <li key={name}>
              <a href={url}>{name}</a> <span className="info-count">{license}</span>
            </li>
          ))}
        </ul>
      </section>

      <nav className="page-nav info-nav" aria-label="More">
        <Link to={ROUTES.settings} className="button">
          Play
        </Link>
        <Link to={ROUTES.howToPlay}>How to play</Link>
        <Link to={ROUTES.home}>Back to home</Link>
      </nav>
    </main>
  );
}
