import { Navigate, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import DetectPage from "./pages/DetectPage.jsx";
import HistoryPage from "./pages/HistoryPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <p className="status">Checking session...</p>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <p className="status">Checking session...</p>;
  }
  if (user) {
    return <Navigate to="/detect" replace />;
  }
  return children;
}

export default function App() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="navbar-inner">
          <span className="brand">Object Detector</span>

          {user ? (
            <div className="nav-right">
              <nav className="nav-links">
                <NavLink
                  to="/detect"
                  className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
                >
                  Detect
                </NavLink>
                <NavLink
                  to="/history"
                  className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
                >
                  History
                </NavLink>
              </nav>
              <div className="user-controls">
                <span className="user-email">{user.email}</span>
                <button type="button" className="logout-btn" onClick={handleLogout}>
                  Logout
                </button>
              </div>
            </div>
          ) : (
            <nav className="nav-links">
              <NavLink
                to="/login"
                className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
              >
                Login
              </NavLink>
              <NavLink
                to="/register"
                className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
              >
                Register
              </NavLink>
            </nav>
          )}
        </div>
      </header>

      <main className="page">
        <Routes>
          <Route path="/" element={<Navigate to="/detect" replace />} />
          <Route
            path="/detect"
            element={
              <ProtectedRoute>
                <DetectPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/history"
            element={
              <ProtectedRoute>
                <HistoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />
        </Routes>
      </main>
    </div>
  );
}
