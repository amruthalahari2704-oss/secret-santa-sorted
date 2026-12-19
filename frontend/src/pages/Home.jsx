import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  EyeOff,
  Gift,
  Globe2,
  ShieldBan,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import SnowfallLayer from '../components/SnowfallLayer';
import HeroChristmasScene from '../components/HeroChristmasScene';
import {
  DiamondDivider,
  RoleMedallionIllustration,
  SnowCapDecor,
  StepMiniIllustration,
  WinterSnowglobe,
} from '../components/FestiveIllustrations';

const ROLE_LINEUP = [
  {
    key: 'organizer',
    title: 'The Organizer',
    ribbonClass: 'ribbon-green',
    tagline: 'Sets budget, exclusions & runs the draw',
  },
  {
    key: 'wishmaker',
    title: 'The Wishmaker',
    ribbonClass: 'ribbon-crimson',
    tagline: 'Curates private INR gift wishes',
  },
  {
    key: 'santa',
    title: 'The Secret Santa',
    ribbonClass: 'ribbon-plum',
    tagline: 'Unwraps one match in total secrecy',
  },
];

const FEATURES = [
  {
    icon: Wand2,
    kicker: 'EXCHANGE SETUP',
    title: 'Easy Exchange Creation',
    description:
      'Launch a Secret Santa group in under a minute with an INR gift budget, exchange date, and custom invite code.',
  },
  {
    icon: Globe2,
    kicker: 'CROSS-CITY READY',
    title: 'Invite Friends Anywhere',
    description:
      'Coordinate long-distance celebrations across Bengaluru, Mumbai, Delhi, or overseas with a single shareable code.',
  },
  {
    icon: Gift,
    kicker: 'CURATED WISHES',
    title: 'Private Wishlists',
    description:
      'Participants curate gift ideas, price estimates, and product links visible strictly to their assigned Santa.',
  },
  {
    icon: Sparkles,
    kicker: 'SMART ALGORITHM',
    title: 'Smart Secret Santa Matching',
    description:
      'Backtracking match engine guarantees one-to-one pairings with zero self-draws and instant dropout rematching.',
  },
  {
    icon: ShieldBan,
    kicker: 'HOUSEHOLD RULES',
    title: 'Restricted Pair Management',
    description:
      'Exclude partners, siblings, or roommates so nobody draws someone from their own household.',
  },
  {
    icon: EyeOff,
    kicker: 'ZERO SPOILERS',
    title: 'Private Gift Reveal',
    description:
      'Unwrap your match inside an animated reveal experience—without ever exposing the full pairing list.',
  },
];

const STEPS = [
  {
    num: 1,
    title: 'Step 1: Create Your Exchange',
    description:
      'Set your exchange title, comfortable INR gift budget, and celebration date to generate a unique code.',
  },
  {
    num: 2,
    title: 'Step 2: Invite Your Friends',
    description:
      'Share the code across your group chat. Friends join from any city and build their private wishlists.',
  },
  {
    num: 3,
    title: 'Step 3: Get Your Secret Match',
    description:
      'Add any restricted pairs and run the smart matching draw to generate fair, conflict-free pairings.',
  },
  {
    num: 4,
    title: 'Step 4: Reveal the Magic',
    description:
      'Every friend opens their personal Secret Santa reveal to unwrap who they are gifting and browse their wishes.',
  },
];

export default function Home() {
  const { isAuthenticated } = useAuth();

  return (
    <>
      {/* FULL-SCREEN MAGICAL HERO */}
      <section className="hero-section hero-section-fullscreen">
        <SnowfallLayer variant="hero" />

        <div className="container hero-grid">
          <div className="hero-copy-col">
            <div className="hero-pill">
              <Sparkles size={14} />
              <span>A LITTLE WONDER GOES A LONG WAY</span>
            </div>

            <h1 className="hero-title">
              Make Christmas a Little More{' '}
              <em className="editorial-italic-gold">Magical.</em>
            </h1>

            <p className="hero-subtitle">
              Bring your friends together, wherever they are. Create your Secret Santa exchange,
              share wishlists, and let the magic of gifting begin.
            </p>

            <div className="hero-cta-group">
              <Link to="/create" className="btn btn-primary btn-lg btn-hero-glow">
                Create an Exchange
                <ArrowRight size={18} />
              </Link>
              <Link to="/join" className="btn btn-outline-light btn-lg">
                Join an Exchange
              </Link>
            </div>

            {/* 3 Illustrated Role Medallions (Editorial Storybook Lineup) */}
            <div className="role-lineup-grid">
              {ROLE_LINEUP.map((role) => (
                <div key={role.key} className="role-medallion-card">
                  <RoleMedallionIllustration role={role.key} />
                  <span className={`role-ribbon-banner ${role.ribbonClass}`}>
                    {role.title}
                  </span>
                  <p className="role-tagline">{role.tagline}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="hero-visual">
            <div className="hero-showcase-frame">
              <SnowCapDecor />
              <HeroChristmasScene />
              <div className="hero-frame-footer">
                <span className="hero-trust-item">
                  <CheckCircle2 size={15} style={{ color: '#E5B85C' }} />
                  Zero-spoiler reveals
                </span>
                <span className="hero-trust-item">
                  <CheckCircle2 size={15} style={{ color: '#E5B85C' }} />
                  Restricted-pair matching
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES SECTION */}
      <section id="features" className="page-section features-section">
        <div className="container">
          <div className="section-header">
            <div className="section-eyebrow">
              <span>✦ CRAFTED FOR THOUGHTFUL GIFTING</span>
            </div>
            <h2 className="section-title">
              Everything needed for an{' '}
              <em className="editorial-italic-crimson">unforgettable exchange</em>
            </h2>
            <p className="section-subtitle">
              Modern SaaS precision wrapped in holiday warmth—built so organizers relax and friends
              enjoy every surprise.
            </p>
            <DiamondDivider />
          </div>

          <div className="grid-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article key={feature.title} className="card feature-editorial-card">
                  <div className="feature-card-header-row">
                    <span className="editorial-micro-kicker">{feature.kicker}</span>
                    <div className="feature-icon-medallion">
                      <Icon size={20} />
                    </div>
                  </div>
                  <h3 style={{ fontSize: '1.14rem', color: 'var(--deep-green)', marginBottom: 8 }}>
                    {feature.title}
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.93rem' }}>
                    {feature.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS CONNECTED TIMELINE */}
      <section id="how-it-works" className="page-section timeline-section">
        <div className="container">
          <div className="section-header">
            <div className="section-eyebrow">
              <span>✦ FROM GROUP CHAT TO UNWRAP</span>
            </div>
            <h2 className="section-title">
              Four simple steps to{' '}
              <em className="editorial-italic-crimson">holiday magic</em>
            </h2>
            <p className="section-subtitle">
              Clean, spoiler-free coordination from the moment you create your circle to Christmas
              morning.
            </p>
            <DiamondDivider />
          </div>

          <div className="timeline-track">
            <div className="timeline-connector-line" aria-hidden="true" />
            {STEPS.map((item) => (
              <article key={item.num} className="card timeline-card">
                <div className="timeline-card-top">
                  <span className="step-number">{`0${item.num}`}</span>
                  <StepMiniIllustration step={item.num} />
                </div>
                <h3 style={{ fontSize: '1.06rem', color: 'var(--deep-green)', marginBottom: 8 }}>
                  {item.title}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.91rem' }}>
                  {item.description}
                </p>
              </article>
            ))}
          </div>

          {/* Snowglobe Showcase Bottom CTA */}
          <div className="verdict-cta-banner">
            <SnowCapDecor />
            <DiamondDivider light />
            <div className="verdict-cta-grid">
              <div className="verdict-cta-globe">
                <WinterSnowglobe />
              </div>

              <div>
                <div className="editorial-micro-kicker-gold" style={{ marginBottom: 8 }}>
                  ✦ READY IN 60 SECONDS
                </div>
                <h3 className="font-display" style={{ fontSize: 'clamp(1.45rem, 2.5vw, 1.95rem)', color: '#FFFFFF', marginBottom: 10 }}>
                  Bring your friends together across any city
                </h3>
                <p className="editorial-blessing" style={{ marginBottom: 20 }}>
                  &ldquo;The best gifts are wrapped in thoughtfulness.&rdquo;
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                  <Link to="/create" className="btn btn-primary btn-lg btn-hero-glow">
                    Create an Exchange
                  </Link>
                  <Link
                    to={isAuthenticated ? '/dashboard' : '/login'}
                    className="btn btn-gold btn-lg"
                  >
                    {isAuthenticated ? 'Open Dashboard' : 'Try Live Demo'}
                  </Link>
                </div>
              </div>
            </div>
            <DiamondDivider light />
          </div>
        </div>
      </section>
    </>
  );
}
