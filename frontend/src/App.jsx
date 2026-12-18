import { NavLink, Route, Routes } from "react-router-dom";
import DetectPage from "./pages/DetectPage.jsx";
import HistoryPage from "./pages/HistoryPage.jsx";

export default function App() {
  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="navbar-inner">
          <span className="brand">Object Detector</span>
          <nav className="nav-links">
            <NavLink
              to="/"
              end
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
        </div>
      </header>

      <main className="page">
        <Routes>
          <Route path="/" element={<DetectPage />} />
          <Route path="/history" element={<HistoryPage />} />
        </Routes>
      </main>
    </div>
  );
}
