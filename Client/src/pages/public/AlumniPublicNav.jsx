import { ArrowRight, ArrowUpRight, Menu, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";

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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const navRef = useRef(null);
  const menuButtonRef = useRef(null);
  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event) {
      if (!navRef.current?.contains(event.target)) setMenuOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [menuOpen]);

  return (
    <nav
      className="home-tabs"
      aria-label="AlumniLink navigation"
      ref={navRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) closeMenu();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !menuOpen || !menuButtonRef.current?.getClientRects().length) return;
        event.preventDefault();
        closeMenu();
        menuButtonRef.current.focus();
      }}
    >
      <button
        className="home-tabs-toggle"
        type="button"
        ref={menuButtonRef}
        aria-label="Navigation menu"
        aria-expanded={menuOpen}
        aria-controls={menuId}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <Menu size={22} aria-hidden="true" />
      </button>
      <div className="home-tabs-links" id={menuId}>
        <a href={onHome ? "#home" : "/"} aria-current={onHome ? "page" : undefined} onClick={closeMenu}>
          Home
        </a>
        <NavLink to="/success-stories" end onClick={closeMenu}>
          Success stories
        </NavLink>
        <NavLink to="/events" end onClick={closeMenu}>Events</NavLink>
        <a href="https://alumni.clsu.edu.ph/" onClick={closeMenu}>
          Alumni association <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </nav>
  );
}
