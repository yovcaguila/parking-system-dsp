import { useState } from "react";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import AdminPanel from "./pages/AdminPanel";
import { User } from "./types";

export default function App() {
  const [user, setUser] = useState<User | null>(null);

  function handleLogin(data: User) {
    setUser(data);
  }

  function handleLogout() {
    setUser(null);
  }

  if (!user) return <Login onLogin={handleLogin} />;
  if (user.role === "admin")
    return <AdminPanel user={user} onLogout={handleLogout} />;
  return <Dashboard user={user} onLogout={handleLogout} />;
}
