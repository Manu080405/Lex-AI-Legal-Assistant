import { useNavigate } from "react-router-dom";
import Layout from "./Layout";
import "./VerifySuccess.css";

export default function VerifySuccess() {
  const navigate = useNavigate();

  return (
    <Layout>
      <div className="auth-page">
        <div className="auth-page-container verify-success-container">
          
          {/* Left Panel */}
          <div className="auth-left-panel verify-left-panel">
            <div className="legal-icon">
              <div className="scale-icon">⚖️</div>
              <div className="book-icon">📚</div>
              <div className="ai-icon">🤖</div>
            </div>
            <h2>Email Verified Successfully</h2>
            <p>
              Your Legal AI account has been verified. 
              You now have secure access to advanced legal intelligence.
            </p>
            
            <div className="auth-features verify-features">
              <div className="auth-feature">
                <span className="feature-icon">✓</span>
                <span>Account Activated</span>
              </div>
              <div className="auth-feature">
                <span className="feature-icon">🔒</span>
                <span>Full Access Granted</span>
              </div>
              <div className="auth-feature">
                <span className="feature-icon">⚡</span>
                <span>Ready for Analysis</span>
              </div>
            </div>
          </div>

          {/* Right Panel */}
          <div className="auth-right-panel verify-right-panel">
            <div className="verify-success-content">
              <div className="success-icon-wrapper">
                <div className="success-icon">✓</div>
              </div>
              
              <div className="auth-header verify-header">
                <h1 className="shimmer-text">Verification Complete</h1>
                <p>Your account is now active and ready to use.</p>
              </div>

              <div className="verify-message">
                <p>
                  Thank you for verifying your email address. You can now 
                  access all features of the Legal AI platform including:
                </p>
                <ul className="verify-feature-list">
                  <li>🔍 Semantic search across BNS sections</li>
                  <li>⚖️ IPC to BNS mapping</li>
                  <li>🤖 AI-powered legal analysis</li>
                  <li>📁 Document upload and analysis</li>
                </ul>
              </div>

              <div className="verify-actions">
                <button
                  className="submit-btn verify-btn"
                  onClick={() => navigate("/auth")}
                >
                  <span>→</span>
                  Proceed to Login
                </button>
                
                <button
                  className="btn-secondary verify-secondary-btn"
                  onClick={() => navigate("/")}
                >
                  ← Back to Home
                </button>
              </div>

              <div className="verify-footer-note">
                <p className="disclaimer-text">
                  You'll be redirected to the login page where you can access your account.
                </p>
              </div>
            </div>
          </div>

        </div>
      </div>
    </Layout>
  );
}