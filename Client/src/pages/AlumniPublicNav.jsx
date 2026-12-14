import { ArrowRight, ArrowUpRight, Search } from "lucide-react";
import { Link } from "react-router-dom";

export function AlumniSignIn() {
  return <Link className="home-login" to="/login">Sign in <ArrowRight size={16} aria-hidden="true" /></Link>;
}

export function AlumniPublicSearch({ label, query, onQueryChange, onSearch }) {
  return (
    <form
      className="home-news-search"
      role="search"
      aria-label={label}
      onSubmit={(event) => {
        event.preventDefault();
        onSearch();
      }}
    >
      <Search size={17} aria-hidden="true" />
      <input
        aria-label={label}
        type="search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder={label}
      />
      <button type="submit">Search</button>
    </form>
  );
}

export default function AlumniPublicNav({ onHome = false }) {
  return (
    <nav className="home-tabs" aria-label="AlumniLink navigation">
      <a href={onHome ? "#home" : "/"} aria-current={onHome ? "page" : undefined}>
        Home
      </a>
      <a
        href="/success-stories"
        aria-current={onHome ? undefined : "page"}
        target={onHome ? "_blank" : undefined}
        rel={onHome ? "noopener noreferrer" : undefined}
      >
        Success stories{onHome && <span className="sr-only"> (opens in a new tab)</span>}
      </a>
      <a href="https://alumni.clsu.edu.ph/">
        Alumni association <ArrowUpRight size={14} aria-hidden="true" />
      </a>
    </nav>
  );
}
