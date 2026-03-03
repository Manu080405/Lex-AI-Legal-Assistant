import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import Layout from "./Layout";
import "./Auth.css";

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({});
  const [message, setMessage] = useState("");
  const [showResend, setShowResend] = useState(false);
  const [messageType, setMessageType] = useState("error");

  const navigate = useNavigate();

  const loginFields = [
    { name: "email", type: "email", placeholder: "Professional Email Address" },
    { name: "password", type: "password", placeholder: "Password" }
  ];

  const signupFields = [
    { name: "fullName", type: "text", placeholder: "Full Legal Name" },
    { name: "email", type: "email", placeholder: "Professional Email Address" },
    { name: "organization", type: "text", placeholder: "Law Firm / University" },
    { name: "password", type: "password", placeholder: "Create Secure Password" },
    { name: "confirmPassword", type: "password", placeholder: "Confirm Password" }
  ];

  const fields = isLogin ? loginFields : signupFields;

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleTabSwitch = (loginMode) => {
    setIsLogin(loginMode);
    setMessage("");
    setShowResend(false);
    setMessageType("error");
  };

  // 🔐 UPDATED LOGIC HERE
  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setMessageType("error");
    setShowResend(false);

    if (!isLogin) {

      // Strong Password Validation
      const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

      if (!passwordRegex.test(formData.password)) {
        setMessage(
          "Password must be at least 8 characters and include uppercase, lowercase, number, and special character."
        );
        return;
      }

      if (formData.password !== formData.confirmPassword) {
        setMessage("Passwords do not match!");
        return;
      }
    }

    setIsLoading(true);
    const endpoint = isLogin ? "login" : "signup";

    try {
      const res = await fetch(`http://localhost:4000/auth/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.fullName,
          email: formData.email,
          password: formData.password
        })
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.msg === "Please verify your email first.") {
          setMessage("Your email is not verified. Please verify your account.");
          setShowResend(true);
          return;
        }
        throw new Error(data.msg || "Authentication failed");
      }

      if (isLogin) {
        sessionStorage.setItem("token", data.token);
        navigate("/chatbot");
      } else {
        setMessageType("success");
        setMessage("Signup successful! Please verify your email before logging in.");
        setIsLogin(true);
      }

    } catch (err) {
      setMessage(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      const res = await fetch("http://localhost:4000/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: formData.email })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.msg);

      setMessageType("success");
      setMessage("Verification email resent successfully.");
      setShowResend(false);
    } catch (err) {
      setMessage(err.message);
    }
  };

  const handleInputChange = (e) => {
    handleChange(e);
    if (message) {
      setMessage("");
      setShowResend(false);
    }
  };

  return (
    <Layout>
      <div className="auth-page">
        <div className="auth-page-container">

          {/* Left Panel */}
          <div className="auth-left-panel">
            <div className="legal-icon">
              <div className="scale-icon">⚖️</div>
              <div className="book-icon">📚</div>
              <div className="ai-icon">🤖</div>
            </div>
            <h2>{isLogin ? "Welcome Back" : "Join the Legal AI Revolution"}</h2>
            <p>
              {isLogin
                ? "Access advanced legal analytics and AI-powered research tools."
                : "Be part of the future of legal intelligence and AI-driven analysis."}
            </p>

            <div className="auth-features">
              <div className="auth-feature">
                <span className="feature-icon">🔒</span>
                <span>Secure & Encrypted</span>
              </div>
              <div className="auth-feature">
                <span className="feature-icon">⚡</span>
                <span>Real-time Analysis</span>
              </div>
              <div className="auth-feature">
                <span className="feature-icon">👥</span>
                <span>Collaborative Tools</span>
              </div>
            </div>
          </div>

          {/* Right Panel */}
          <div className="auth-right-panel">
            <div className="auth-header">
              <h1 className="shimmer-text">{isLogin ? "Login" : "Create Account"}</h1>
              <p>
                {isLogin
                  ? "Sign in to continue your legal research"
                  : "Start your journey with AI Legal Intelligence"}
              </p>
            </div>

            <div className="auth-toggle">
              <button
                className={`toggle-btn ${isLogin ? "active" : ""}`}
                onClick={() => handleTabSwitch(true)}
              >
                Login
              </button>
              <button
                className={`toggle-btn ${!isLogin ? "active" : ""}`}
                onClick={() => handleTabSwitch(false)}
              >
                Sign Up
              </button>
            </div>

            {message && (
              <div className={`auth-message ${messageType === "success" ? "success-message" : "error-message"}`}>
                <span className="message-icon">
                  {messageType === "success" ? "✓" : "⚠️"}
                </span>
                <span className="message-text">{message}</span>
                {showResend && (
                  <button
                    type="button"
                    className="resend-btn"
                    onClick={handleResendVerification}
                  >
                    Resend Verification Email
                  </button>
                )}
              </div>
            )}

            <form className="auth-form" onSubmit={handleSubmit}>
              {fields.map((field) => (
                <div key={field.name} className="form-group">
                  <input
                    name={field.name}
                    type={field.type}
                    placeholder={field.placeholder}
                    required
                    className="form-input"
                    onChange={handleInputChange}
                  />
                  <div className="input-border"></div>
                </div>
              ))}

              {isLogin && (
                <div className="form-options">
                  <label className="checkbox-label">
                    <input type="checkbox" />
                    <span className="checkmark"></span>
                    Remember me
                  </label>
                  <Link to="/forgot-password" className="forgot-link">
                    Forgot Password?
                  </Link>
                </div>
              )}

              <button
                type="submit"
                className={`submit-btn ${isLoading ? "loading" : ""}`}
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <span className="spinner"></span>
                    Processing...
                  </>
                ) : isLogin ? (
                  <>
                    <span>→</span>
                    Login to Dashboard
                  </>
                ) : (
                  <>
                    <span>🚀</span>
                    Create Professional Account
                  </>
                )}
              </button>
            </form>

            <div className="auth-footer">
              <p>
                {isLogin ? "Don't have an account?" : "Already have an account?"}
                <button
                  className="switch-auth"
                  onClick={() => handleTabSwitch(!isLogin)}
                >
                  {isLogin ? " Sign Up" : " Login"}
                </button>
              </p>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}