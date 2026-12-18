import { useEffect, useState } from "react";
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Menu, Moon, ScanSearch, Sun, X } from "lucide-react";
import { useAuth } from "./context/AuthContext.jsx";
import { useTheme } from "./context/ThemeContext.jsx";
import { Button, Spinner } from "./components/ui";
import DetectPage from "./pages/DetectPage.jsx";
import HistoryPage from "./pages/HistoryPage.jsx";
import LivePage from "./pages/LivePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";

const PAGE_TITLES = {
  "/detect": "Detect — Object Detector",
  "/live": "Live — Object Detector",
  "/history": "History — Object Detector",
  "/login": "Log in — Object Detector",
  "/register": "Create account — Object Detector",
};

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-[var(--text-muted)]">
        <Spinner size={22} />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-[var(--text-muted)]">
        <Spinner size={22} />
      </div>
    );
  }
  if (user) {
    return <Navigate to="/detect" replace />;
  }
  return children;
}

export default function App() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    document.title = PAGE_TITLES[location.pathname] || "Object Detector";
    setMobileOpen(false);
  }, [location.pathname]);

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  const navLinkClass = ({ isActive }) =>
    `rounded-[8px] px-3 py-1.5 text-[14px] font-medium transition-colors duration-150 ${
      isActive
        ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
        : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <NavLink to={user ? "/detect" : "/login"} className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--accent)] text-white shadow-xs">
                <ScanSearch size={18} />
              </span>
              <span className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">
                Object Detector
              </span>
            </NavLink>

            {user && (
              <nav className="hidden items-center gap-1 md:flex">
                <NavLink to="/detect" className={navLinkClass}>
                  Detect
                </NavLink>
                <NavLink to="/live" className={navLinkClass}>
                  Live
                </NavLink>
                <NavLink to="/history" className={navLinkClass}>
                  History
                </NavLink>
              </nav>
            )}
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
              className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {user ? (
              <>
                <span className="max-w-[200px] truncate text-[13px] text-[var(--text-secondary)]">
                  {user.email}
                </span>
                <Button variant="secondary" size="sm" onClick={handleLogout}>
                  <LogOut size={15} />
                  Logout
                </Button>
              </>
            ) : (
              <nav className="flex items-center gap-2">
                <NavLink to="/login" className={navLinkClass}>
                  Login
                </NavLink>
                <NavLink to="/register" className={navLinkClass}>
                  Register
                </NavLink>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="rounded-[8px] border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] cursor-pointer"
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle menu"
              className="rounded-[8px] border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] cursor-pointer"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 md:hidden">
            {user ? (
              <div className="grid gap-2">
                <NavLink to="/detect" className={navLinkClass}>
                  Detect
                </NavLink>
                <NavLink to="/live" className={navLinkClass}>
                  Live
                </NavLink>
                <NavLink to="/history" className={navLinkClass}>
                  History
                </NavLink>
                <div className="mt-2 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                  <span className="truncate text-[13px] text-[var(--text-secondary)]">
                    {user.email}
                  </span>
                  <Button variant="secondary" size="sm" onClick={handleLogout}>
                    <LogOut size={15} />
                    Logout
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-2">
                <NavLink to="/login" className={navLinkClass}>
                  Login
                </NavLink>
                <NavLink to="/register" className={navLinkClass}>
                  Register
                </NavLink>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 sm:py-10">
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
            path="/live"
            element={
              <ProtectedRoute>
                <LivePage />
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

      <footer className="border-t border-[var(--border-subtle)] py-5 text-center text-[13px] text-[var(--text-muted)]">
        Built with YOLOv8, FastAPI and React
      </footer>
    </div>
  );
}
