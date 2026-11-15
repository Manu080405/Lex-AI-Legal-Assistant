
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import Layout from "./Layout";
import "./Auth.css";

// Use VITE_API_URL in production.
// Local development falls back to localhost.
const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:4000"
).replace(/\/$/, "");

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    organization: "",
    password: "",
    confirmPassword: ""
  });

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");

  const navigate = useNavigate();

  const loginFields = [
    {
      name: "email",
      type: "email",
      placeholder: "Professional Email Address"
    },
    {
      name: "password",
      type: "password",
      placeholder: "Password"
    }
  ];

  const signupFields = [
    {
      name: "fullName",
      type: "text",
      placeholder: "Full Legal Name"
    },
    {
      name: "email",
      type: "email",
      placeholder: "Professional Email Address"
    },
    {
      name: "organization",
      type: "text",
      placeholder: "Law Firm / University"
    },
    {
      name: "password",
      type: "password",
      placeholder: "Create Secure Password"
    },
    {
      name: "confirmPassword",
      type: "password",
      placeholder: "Confirm Password"
    }
  ];

  const fields = isLogin ? loginFields : signupFields;

  // ============================================================
  // INPUT HANDLING
  // ============================================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));

    if (message) {
      setMessage("");
    }
  };

  // ============================================================
  // LOGIN / SIGNUP TAB SWITCHING
  // ============================================================

  const handleTabSwitch = (loginMode) => {
    setIsLogin(loginMode);
    setMessage("");
    setMessageType("error");
  };

  // ============================================================
  // FORM SUBMISSION
  // ============================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    setMessage("");
    setMessageType("error");

    if (isLoading) return;

    // Password validation for signup
    if (!isLogin) {
      const passwordRegex =
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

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
      const payload = isLogin
        ? {
            email: formData.email.trim(),
            password: formData.password
          }
        : {
            name: formData.fullName.trim(),
            email: formData.email.trim(),
            organization: formData.organization.trim(),
            password: formData.password
          };

      const res = await fetch(
        `${API_URL}/auth/${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.msg || "Authentication failed. Please try again."
        );
      }

      // ========================================================
      // LOGIN SUCCESS
      // ========================================================

      if (isLogin) {
        if (!data.token) {
          throw new Error("Authentication token was not received.");
        }

        sessionStorage.setItem("token", data.token);

        if (data.user) {
          sessionStorage.setItem(
            "user",
            JSON.stringify(data.user)
          );
        }

        navigate("/chatbot");

      } else {
        // ======================================================
        // SIGNUP SUCCESS
        // ======================================================

        setMessageType("success");
        setMessage(
          "Account created successfully! You can now log in."
        );

        setFormData((prev) => ({
          ...prev,
          fullName: "",
          organization: "",
          password: "",
          confirmPassword: ""
        }));

        setIsLogin(true);
      }

    } catch (err) {
      console.error("Authentication Error:", err);

      setMessage(
        err.message || "Something went wrong. Please try again."
      );

      setMessageType("error");

    } finally {
      setIsLoading(false);
    }
  };

  // ============================================================
  // UI
  // ============================================================

  return (
    <Layout>
      <div className="auth-page">
        <div className="auth-page-container">

          {/* LEFT PANEL */}

          <div className="auth-left-panel">

            <div className="legal-icon">
              <div className="scale-icon">⚖️</div>
              <div className="book-icon">📚</div>
              <div className="ai-icon">🤖</div>
            </div>

            <h2>
              {isLogin
                ? "Welcome Back"
                : "Join the Legal AI Revolution"}
            </h2>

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

          {/* RIGHT PANEL */}

          <div className="auth-right-panel">

            <div className="auth-header">

              <h1 className="shimmer-text">
                {isLogin ? "Login" : "Create Account"}
              </h1>

              <p>
                {isLogin
                  ? "Sign in to continue your legal research"
                  : "Start your journey with AI Legal Intelligence"}
              </p>

            </div>

            {/* AUTH TOGGLE */}

            <div className="auth-toggle">

              <button
                type="button"
                className={`toggle-btn ${
                  isLogin ? "active" : ""
                }`}
                onClick={() => handleTabSwitch(true)}
                disabled={isLoading}
              >
                Login
              </button>

              <button
                type="button"
                className={`toggle-btn ${
                  !isLogin ? "active" : ""
                }`}
                onClick={() => handleTabSwitch(false)}
                disabled={isLoading}
              >
                Sign Up
              </button>

            </div>

            {/* STATUS MESSAGE */}

            {message && (
              <div
                className={`auth-message ${
                  messageType === "success"
                    ? "success-message"
                    : "error-message"
                }`}
                role="alert"
              >
                <span className="message-icon">
                  {messageType === "success" ? "✓" : "⚠️"}
                </span>

                <span className="message-text">
                  {message}
                </span>
              </div>
            )}

            {/* AUTH FORM */}

            <form
              className="auth-form"
              onSubmit={handleSubmit}
            >

              {fields.map((field) => (
                <div
                  key={field.name}
                  className="form-group"
                >

                  <input
                    name={field.name}
                    type={field.type}
                    placeholder={field.placeholder}
                    required={
                      field.name !== "organization"
                    }
                    className="form-input"
                    value={formData[field.name]}
                    onChange={handleChange}
                    autoComplete={
                      field.name === "password"
                        ? isLogin
                          ? "current-password"
                          : "new-password"
                        : field.name === "email"
                          ? "email"
                          : "off"
                    }
                    disabled={isLoading}
                  />

                  <div className="input-border"></div>

                </div>
              ))}

              {/* LOGIN OPTIONS */}

              {isLogin && (
                <div className="form-options">

                  <label className="checkbox-label">
                    <input type="checkbox" />
                    <span className="checkmark"></span>
                    Remember me
                  </label>

                  <Link
                    to="/forgot-password"
                    className="forgot-link"
                  >
                    Forgot Password?
                  </Link>

                </div>
              )}

              {/* SUBMIT BUTTON */}

              <button
                type="submit"
                className={`submit-btn ${
                  isLoading ? "loading" : ""
                }`}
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

            {/* FOOTER */}

            <div className="auth-footer">

              <p>
                {isLogin
                  ? "Don't have an account?"
                  : "Already have an account?"}

                <button
                  type="button"
                  className="switch-auth"
                  onClick={() => handleTabSwitch(!isLogin)}
                  disabled={isLoading}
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
