import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Sparkles, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { isAuthenticated, isCognitoSignedIn, isOrganizer, session, logout } = useAuth();
  const isSignedIn = isAuthenticated || isCognitoSignedIn;
  const navigate = useNavigate();
  const location = useLocation();

  const isHomePage = location.pathname === '/';

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSectionNav = (sectionId) => {
    setMobileOpen(false);
    if (location.pathname !== '/') {
      navigate(`/#${sectionId}`);
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 140);
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const closeMobile = () => setMobileOpen(false);

  const navbarModeClass =
    isHomePage && !scrolled && !mobileOpen ? 'navbar-transparent' : 'navbar-scrolled';

  return (
    <header className={`navbar ${navbarModeClass}`}>
      <div className="container navbar-inner">
        <Link to="/" className="brand-link" onClick={closeMobile}>
          <span className="brand-santa-badge" aria-hidden="true">
            🎅
          </span>
          <span>Secret Santa, Sorted</span>
        </Link>

        <nav className="nav-links" aria-label="Primary Navigation">
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Home
          </NavLink>

          {!isAuthenticated ? (
            <>
              <button
                type="button"
                className="nav-link nav-link-btn"
                onClick={() => handleSectionNav('how-it-works')}
              >
                How It Works
              </button>

              <button
                type="button"
                className="nav-link nav-link-btn"
                onClick={() => handleSectionNav('features')}
              >
                Features
              </button>
            </>
          ) : (
            <>
              <NavLink
                to="/dashboard"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                Dashboard
              </NavLink>
              <NavLink
                to="/wishlist"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                Wishlist
              </NavLink>
              <NavLink
                to="/reveal"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                Reveal
              </NavLink>
              {isOrganizer && (
                <NavLink
                  to="/organizer"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  Organizer
                </NavLink>
              )}
            </>
          )}
        </nav>

        <div className="nav-actions">
          {!isSignedIn ? (
            <>
              <Link to="/login" className="btn btn-nav-login btn-sm">
                Login
              </Link>
              <Link to="/create" className="btn btn-gradient-festive btn-sm">
                <Sparkles size={15} />
                Get Started
              </Link>
            </>
          ) : (
            <>
              <span
                className="nav-user-pill"
                title={
                  session?.exchangeCode
                    ? `${session.name} (${session.exchangeCode})`
                    : session?.email || session?.name || 'Signed in'
                }
              >
                <User size={14} />
                <span>{(session?.name || session?.email || 'User').split(' ')[0]}</span>
                {session?.exchangeCode && <span className="nav-code-tag">{session.exchangeCode}</span>}
              </span>
              <button type="button" className="btn btn-nav-login btn-sm" onClick={handleLogout}>
                <LogOut size={14} />
                Logout
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      <div className={`mobile-drawer ${mobileOpen ? 'open' : ''}`}>
        <NavLink to="/" end className="mobile-nav-item" onClick={closeMobile}>
          Home
        </NavLink>
        <button
          type="button"
          className="mobile-nav-item mobile-nav-btn"
          onClick={() => handleSectionNav('how-it-works')}
        >
          How It Works
        </button>
        <button
          type="button"
          className="mobile-nav-item mobile-nav-btn"
          onClick={() => handleSectionNav('features')}
        >
          Features
        </button>

        {!isSignedIn ? (
          <div className="mobile-drawer-actions">
            <Link to="/join" className="btn btn-outline-light" onClick={closeMobile}>
              Join an Exchange
            </Link>
            <Link to="/login" className="btn btn-outline-light" onClick={closeMobile}>
              Login
            </Link>
            <Link to="/create" className="btn btn-gradient-festive" onClick={closeMobile}>
              <Sparkles size={15} />
              Get Started
            </Link>
          </div>
        ) : (
          <>
            {isAuthenticated ? (
              <>
                <NavLink to="/dashboard" className="mobile-nav-item" onClick={closeMobile}>
                  Dashboard ({session.exchangeCode})
                </NavLink>
                <NavLink to="/wishlist" className="mobile-nav-item" onClick={closeMobile}>
                  My Wishlist
                </NavLink>
                <NavLink to="/reveal" className="mobile-nav-item" onClick={closeMobile}>
                  Secret Santa Reveal
                </NavLink>
                {isOrganizer && (
                  <NavLink to="/organizer" className="mobile-nav-item" onClick={closeMobile}>
                    Organizer Management
                  </NavLink>
                )}
              </>
            ) : (
              <>
                <NavLink to="/create" className="mobile-nav-item" onClick={closeMobile}>
                  Create Exchange
                </NavLink>
                <NavLink to="/join" className="mobile-nav-item" onClick={closeMobile}>
                  Join Exchange
                </NavLink>
              </>
            )}
            <button type="button" className="btn btn-outline-light" onClick={handleLogout}>
              <LogOut size={15} />
              Logout ({session?.name || session?.email || 'Account'})
            </button>
          </>
        )}
      </div>
    </header>
  );
}
