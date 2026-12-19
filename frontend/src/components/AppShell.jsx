import { Link, NavLink } from 'react-router-dom';
import {
  Crown,
  Gift,
  LayoutDashboard,
  RefreshCw,
  Settings,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AppShell({ children, darkStage = false }) {
  const { session, isOrganizer } = useAuth();

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/wishlist', label: 'My Wishlist', icon: Gift },
    { to: '/reveal', label: 'Secret Reveal', icon: Sparkles },
    ...(isOrganizer ? [{ to: '/organizer', label: 'Organizer Panel', icon: Settings }] : []),
  ];

  return (
    <div className={`workspace-shell ${darkStage ? 'workspace-dark-stage' : ''}`}>
      <div className="container workspace-grid">
        {/* Desktop Sidebar */}
        <aside className="workspace-sidebar" aria-label="Exchange Navigation">
          <div className="sidebar-panel">
            <div className="sidebar-exchange-box">
              <div className="sidebar-eyebrow">ACTIVE EXCHANGE</div>
              <div className="sidebar-code">{session?.exchangeCode}</div>
              <div className="sidebar-role-pill">
                {isOrganizer ? <Crown size={13} /> : <User size={13} />}
                <span>{isOrganizer ? 'Organizer' : 'Participant'}</span>
              </div>
            </div>

            <nav className="sidebar-nav">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="sidebar-footer-card">
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                Signed in as <strong>{session?.name}</strong>
              </div>
              <Link to="/login" className="sidebar-switch-link">
                <RefreshCw size={13} />
                Switch exchange or account
              </Link>
            </div>
          </div>
        </aside>

        {/* Mobile/Tablet Quick Navigation Tabs */}
        <div className="workspace-mobile-tabs" aria-label="Workspace Tabs">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `mobile-tab-pill ${isActive ? 'active' : ''}`}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>

        {/* Main Workspace Content */}
        <div className="workspace-content">{children}</div>
      </div>
    </div>
  );
}
