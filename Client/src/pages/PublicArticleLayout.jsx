import { ArrowLeft, ArrowUpRight } from "lucide-react";
import AlumniHomeFooter from "./AlumniHomeFooter";
import { AlumniSignIn } from "./AlumniPublicNav";
import "./AlumniHome.css";

export default function PublicArticleLayout({ backHref, backLabel, navigation, children }) {
  return (
    <div className="alumni-home home-article-page">
      <header className="home-header">
        <div className="home-utility">
          <div className="home-width home-row">
            <span>Central Luzon State University</span>
            <a href="https://alumni.clsu.edu.ph/">Alumni website <ArrowUpRight size={14} aria-hidden="true" /></a>
          </div>
        </div>
        <div className="home-width home-masthead">
          <a href="/" className="home-brand" aria-label="CLSU AlumniLink home">
            <img src="/clsu_favicon-transparent.png" alt="" width="52" height="52" />
            <span>CLSU <b>AlumniLink</b></span>
          </a>
          {navigation && <AlumniSignIn />}
        </div>
        {navigation && (
          <div className="home-navigation">
            <div className="home-width home-navigation-bar">{navigation}</div>
          </div>
        )}
      </header>

      <main className="home-article-shell">
        {backHref && <a className="home-article-back" href={backHref}><ArrowLeft size={17} aria-hidden="true" /> {backLabel}</a>}
        {children}
      </main>
      <AlumniHomeFooter />
    </div>
  );
}
