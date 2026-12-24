import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <section className="not-found" aria-labelledby="not-found-heading">
      <span className="eyebrow">404</span>
      <h1 id="not-found-heading">Page not found</h1>
      <p>The page you requested does not exist in this application.</p>
      <Link to="/" className="button button-primary">
        Return to home
      </Link>
    </section>
  );
}
