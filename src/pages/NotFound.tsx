import { Link } from 'react-router';
import { ROUTES } from '../routes';

export default function NotFound() {
  return (
    <main className="page">
      <h1>Page not found</h1>
      <nav className="page-nav">
        <Link to={ROUTES.home}>Home</Link>
      </nav>
    </main>
  );
}
