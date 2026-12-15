import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";

const alumniWebsite = "https://alumni.clsu.edu.ph/";
const privacyUrl = "https://clsu.edu.ph/data-privacy";
const campusName = "Central Luzon State University";
const campusMapsUrl = "https://maps.google.com/?cid=1233741044435189846";

function CampusMap() {
  return (
    <div className="home-footer-map">
      <iframe
        title={`Google Maps location of ${campusName}`}
        src={`https://maps.google.com/maps?output=embed&q=${encodeURIComponent(campusName)}&z=16`}
        loading="lazy"
        referrerPolicy="no-referrer"
        allowFullScreen
      />
      <a
        className="home-footer-map-link"
        href={campusMapsUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        Open in Google Maps <ArrowUpRight size={14} aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </div>
  );
}

export default function AlumniHomeFooter() {
  return (
    <footer className="home-footer">
      <div className="home-width home-footer-grid">
        <div className="home-footer-intro">
          <div className="home-footer-brand">
            <img
              src="/clsu_favicon-transparent.png"
              width="62"
              height="62"
              alt=""
              loading="lazy"
            />
            <div>
              <strong>
                <b>CLSU</b> AlumniLink
              </strong>
              <small>Once a Mustang, always a Mustang</small>
            </div>
          </div>
          <p className="home-footer-description">
            Reconnect with classmates, find your next opportunity, and give back
            to the university that shaped you.
          </p>
          <a
            className="home-footer-social"
            href="https://www.facebook.com/clsuofficialpage"
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M14 9h3V6h-3a4 4 0 0 0-4 4v2H7v3h3v7h3v-7h3l1-3h-4v-2a1 1 0 0 1 1-1z" />
            </svg>
            CLSU on Facebook <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>

        <section
          className="home-footer-contact"
          aria-labelledby="home-footer-contact"
        >
          <h2 id="home-footer-contact">CLSU Alumni Link</h2>
          <ul>
            <li>
              <MapPin size={17} aria-hidden="true" />
              <address>
                <strong>Central Luzon State University</strong>
                <br />
                Science City of Muñoz, Nueva Ecija 3120
              </address>
            </li>
            <li>
              <Mail size={17} aria-hidden="true" />
              <dl className="home-footer-emails">
                <dt>Email:</dt>
                <dd>
                  <a href="mailto:clsualumni@clsu.edu.ph">
                    clsu_alumni@clsu.edu.ph
                  </a>
                </dd>
              </dl>
            </li>
            <li>
              <Phone size={17} aria-hidden="true" />
              <a href="tel:+639559910575">+63 955 991 0575</a>
            </li>
          </ul>
        </section>

        <section
          className="home-footer-location"
          aria-labelledby="home-footer-location"
        >
          <h2 id="home-footer-location">Find us</h2>
          <CampusMap />
        </section>
        <img
          className="home-footer-landmarks"
          src="/clsu-landmarks-footer.png"
          width="2156"
          height="400"
          alt=""
          loading="lazy"
        />
      </div>

      <div className="home-width home-footer-legal">
        <span>
          © {new Date().getFullYear()} Central Luzon State University. All
          rights reserved.
        </span>
        <nav aria-label="Footer navigation">
          <a href="/#home">Home</a>
          <a href="/#news">Alumni news</a>
          <a href="/success-stories">Success stories</a>
          <a href={alumniWebsite}>Alumni association</a>
          <a href={privacyUrl}>CLSU privacy notice</a>
        </nav>
      </div>
    </footer>
  );
}
