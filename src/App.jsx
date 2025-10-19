import React from "react";
import { Routes, Route, NavLink, useLocation } from "react-router-dom";
import TeamsPage from "./pages/TeamsPage.jsx";
import RoundsPage from "./pages/RoundsPage.jsx";
import AdminPage from "./pages/AdminPage.jsx";

export default function App() {
  const loc = useLocation();
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <nav className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-4">
          <div className="font-bold">Belot turnir</div>
          <Nav to="/" end label="Parovi" />
          <Nav to="/rounds" label="Runde" />

          <div className="ml-auto" />

          <Nav to="/admin" label="Admin" />
        </div>
      </nav>

      <Routes>
        <Route path="/" element={<TeamsPage />} />
        <Route path="/rounds" element={<RoundsPage />} />
        <Route path="/admin" element={<AdminPage />} />
      </Routes>
    </div>
  );
}

function Nav({ to, label, end }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => [
      "px-3 py-1.5 rounded-lg border",
      isActive ? "bg-gray-900 text-white border-gray-900" : "bg-white hover:bg-gray-50"
    ].join(" ")}>{label}</NavLink>
  )
}
