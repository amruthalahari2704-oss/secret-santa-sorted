import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <span className="brand-santa-badge" style={{ width: 34, height: 34, fontSize: '1.05rem' }}>
                🎅
              </span>
              <span
                className="font-display"
                style={{ fontWeight: 700, fontSize: '1.1rem', color: '#FFFFFF' }}
              >
                Secret Santa, Sorted
              </span>
            </div>
            <p style={{ fontSize: '0.9rem', maxWidth: 340, lineHeight: 1.65 }}>
              Effortless cross-city Christmas gift exchanges for friend groups, college squads,
              and remote teams—built with strict assignment privacy and smart matching.
            </p>
          </div>

          <div>
            <h4 style={{ color: '#FFFFFF', fontSize: '0.95rem', marginBottom: 12 }}>Product</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.88rem' }}>
              <Link to="/create">Create an Exchange</Link>
              <Link to="/join">Join an Exchange</Link>
              <Link to="/dashboard">Exchange Dashboard</Link>
              <Link to="/wishlist">Private Wishlists</Link>
              <Link to="/reveal">Secret Santa Reveal</Link>
            </div>
          </div>

          <div>
            <h4 style={{ color: '#FFFFFF', fontSize: '0.95rem', marginBottom: 12 }}>
              Privacy &amp; Cloud Ready
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.86rem' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <ShieldCheck size={16} style={{ color: '#E5B85C', flexShrink: 0, marginTop: 2 }} />
                <span>Participants only ever see their own Secret Santa match.</span>
              </div>
              <p style={{ color: 'rgba(255, 249, 239, 0.65)' }}>
                Architected for AWS Amplify, Cognito, API Gateway, Lambda &amp; DynamoDB.
              </p>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Secret Santa, Sorted.</span>
          <span style={{ letterSpacing: '0.1em', color: '#E5B85C', fontWeight: 600, fontSize: '0.76rem' }}>
            ✦ MADE FOR THE JOY OF GIVING ✦
          </span>
          <span>INR (₹) Budgeting • Zero Spoilers</span>
        </div>
      </div>
    </footer>
  );
}
