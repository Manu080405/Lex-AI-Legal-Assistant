import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import "./Layout.css";

export default function Layout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    setIsLoggedIn(!!sessionStorage.getItem("token"));
    
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const logout = () => {
    sessionStorage.removeItem("token");
    setIsLoggedIn(false);
    navigate("/auth");
  };

  const toggleMobileMenu = () => {
    setIsMobileMenuOpen(!isMobileMenuOpen);
  };

  return (
    <>
      <nav className={`navbar ${isScrolled ? 'navbar-scrolled' : ''}`}>
        <div className="navbar-container container">
          <Link to="/" className="navbar-brand">
            <span className="brand-text shimmer-text">LexAI</span>
            <span className="brand-subtitle">Legal Intelligence</span>
          </Link>

          {/* Mobile Menu Button */}
          <button className="mobile-menu-btn" onClick={toggleMobileMenu} aria-label="Toggle menu">
            <span className={`hamburger ${isMobileMenuOpen ? 'active' : ''}`}></span>
          </button>

          <div className={`nav-links ${isMobileMenuOpen ? 'active' : ''}`}>
            <Link
              to="/"
              className={`nav-link ${location.pathname === "/" ? "active" : ""}`}
              onClick={() => setIsMobileMenuOpen(false)}
            >
              <span className="nav-icon">⚖️</span>
              <span className="nav-text">Home</span>
            </Link>

            {isLoggedIn && (
              <Link
                to="/chatbot"
                className={`nav-link ${location.pathname === "/chatbot" ? "active" : ""}`}
                onClick={() => setIsMobileMenuOpen(false)}
              >
                <span className="nav-icon">🤖</span>
                <span className="nav-text">AI Assistant</span>
              </Link>
            )}

            {!isLoggedIn ? (
              <Link
                to="/auth"
                className={`nav-link ${location.pathname === "/auth" ? "active" : ""}`}
                onClick={() => setIsMobileMenuOpen(false)}
              >
                <span className="nav-icon">🔐</span>
                <span className="nav-text">Login</span>
              </Link>
            ) : (
              <button className="logout-btn" onClick={() => {
                logout();
                setIsMobileMenuOpen(false);
              }}>
                <span className="nav-icon">🚪</span>
                <span className="nav-text">Logout</span>
              </button>
            )}
          </div>
        </div>
      </nav>

      <main className="main-content">{children}</main>
    </>
  );
}