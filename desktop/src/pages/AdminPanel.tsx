import { useEffect, useState } from "react";
import {
  getReconciliation,
  getCurrentRate,
  updateRate,
  getUsers,
  createUser,
} from "../api";
import { User, Shift, Rate } from "../types";
import { format } from "date-fns";

interface Props {
  user: User;
  onLogout: () => void;
}

export default function AdminPanel({ user, onLogout }: Props) {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [rate, setRate] = useState<number>(50);
  const [newRate, setNewRate] = useState("");
  const [rateMsg, setRateMsg] = useState("");
  const [users, setUsers] = useState<any[]>([]);
  const [tab, setTab] = useState<"reconciliation" | "users" | "rates">(
    "reconciliation",
  );
  const [newUser, setNewUser] = useState({
    username: "",
    password: "",
    full_name: "",
    role: "staff",
  });
  const [userMsg, setUserMsg] = useState("");

  useEffect(() => {
    getReconciliation().then(setShifts);
    getCurrentRate().then((r) => setRate(r.rate_per_hour));
    getUsers().then(setUsers);
  }, []);

  async function handleUpdateRate() {
    const val = parseFloat(newRate);
    if (isNaN(val) || val <= 0) {
      setRateMsg("Enter a valid rate.");
      return;
    }
    await updateRate(val);
    setRate(val);
    setNewRate("");
    setRateMsg("✅ Rate updated successfully.");
    setTimeout(() => setRateMsg(""), 3000);
  }

  async function handleCreateUser() {
    if (!newUser.username || !newUser.password || !newUser.full_name) {
      setUserMsg("All fields are required.");
      return;
    }
    const res = await createUser(
      newUser.username,
      newUser.password,
      newUser.full_name,
      newUser.role,
    );
    if (res.message === "User created") {
      setUserMsg("✅ User created successfully.");
      setNewUser({ username: "", password: "", full_name: "", role: "staff" });
      getUsers().then(setUsers);
      setTimeout(() => setUserMsg(""), 3000);
    } else {
      setUserMsg(res.detail || "Failed to create user.");
    }
  }

  function formatTime(iso: string | null) {
    if (!iso) return "—";
    return format(new Date(iso), "MMM d, hh:mm a");
  }

  const tabStyle = (t: string) => ({
    padding: "8px 20px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 14,
    fontWeight: 600,
    border: "none",
    background: tab === t ? "#2563eb" : "transparent",
    color: tab === t ? "#fff" : "#94a3b8",
  });

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "9px 12px",
    borderRadius: 6,
    border: "1px solid #334155",
    background: "#0f172a",
    color: "#f1f5f9",
    fontSize: 14,
    boxSizing: "border-box",
    marginBottom: 12,
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        background: "#0f172a",
        color: "#f1f5f9",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 24px",
          background: "#1e293b",
          borderBottom: "1px solid #334155",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 24 }}>🅿</span>
          <span style={{ fontWeight: 700, fontSize: 18 }}>ParkSys</span>
          <span
            style={{
              background: "#450a0a",
              color: "#fca5a5",
              borderRadius: 6,
              padding: "2px 10px",
              fontSize: 13,
            }}
          >
            Admin
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ color: "#94a3b8", fontSize: 14 }}>
            👤 {user.full_name}
          </span>
          <span style={{ color: "#94a3b8", fontSize: 14 }}>
            Current Rate:{" "}
            <strong style={{ color: "#4ade80" }}>₱{rate}/hr</strong>
          </span>
          <button
            onClick={onLogout}
            style={{
              background: "#334155",
              color: "#f1f5f9",
              border: "none",
              borderRadius: 6,
              padding: "7px 18px",
              cursor: "pointer",
              fontSize: 14,
            }}
          >
            Logout
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: "flex",
          gap: 8,
          padding: "16px 24px 0",
          borderBottom: "1px solid #1e293b",
        }}
      >
        <button
          style={tabStyle("reconciliation")}
          onClick={() => setTab("reconciliation")}
        >
          💰 Shift Reconciliation
        </button>
        <button style={tabStyle("rates")} onClick={() => setTab("rates")}>
          🏷 Rates
        </button>
        <button style={tabStyle("users")} onClick={() => setTab("users")}>
          👥 Users
        </button>
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: 24 }}>
        {/* Reconciliation Tab */}
        {tab === "reconciliation" && (
          <div
            style={{
              background: "#1e293b",
              borderRadius: 10,
              border: "1px solid #334155",
              overflow: "hidden",
            }}
          >
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 14,
              }}
            >
              <thead>
                <tr style={{ background: "#0f172a", color: "#64748b" }}>
                  {[
                    "Staff",
                    "Shift Start",
                    "Shift End",
                    "Expected",
                    "Declared",
                    "Variance",
                    "Status",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "10px 14px",
                        textAlign: "left",
                        fontWeight: 600,
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shifts.map((s, i) => {
                  const variance = s.variance;
                  const varColor =
                    variance === 0
                      ? "#4ade80"
                      : variance < 0
                        ? "#f87171"
                        : "#facc15";
                  return (
                    <tr
                      key={s.shift_id}
                      style={{
                        borderTop: "1px solid #334155",
                        background: i % 2 === 0 ? "#1e293b" : "#162032",
                      }}
                    >
                      <td style={{ padding: "10px 14px", fontWeight: 600 }}>
                        {s.staff_name}
                      </td>
                      <td style={{ padding: "10px 14px", color: "#94a3b8" }}>
                        {formatTime(s.start_time)}
                      </td>
                      <td style={{ padding: "10px 14px", color: "#94a3b8" }}>
                        {formatTime(s.end_time)}
                      </td>
                      <td style={{ padding: "10px 14px", color: "#4ade80" }}>
                        ₱{s.cash_expected.toFixed(2)}
                      </td>
                      <td style={{ padding: "10px 14px" }}>
                        {s.cash_declared !== null
                          ? `₱${s.cash_declared.toFixed(2)}`
                          : "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 14px",
                          color: varColor,
                          fontWeight: 600,
                        }}
                      >
                        {s.cash_declared !== null
                          ? `${variance >= 0 ? "+" : ""}₱${variance.toFixed(2)}`
                          : "—"}
                      </td>
                      <td style={{ padding: "10px 14px" }}>
                        {s.is_open ? (
                          <span
                            style={{
                              background: "#1e3a5f",
                              color: "#93c5fd",
                              borderRadius: 20,
                              padding: "2px 10px",
                              fontSize: 12,
                            }}
                          >
                            Open
                          </span>
                        ) : (
                          <span
                            style={{
                              background: "#166534",
                              color: "#86efac",
                              borderRadius: 20,
                              padding: "2px 10px",
                              fontSize: 12,
                            }}
                          >
                            Closed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {shifts.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        padding: 32,
                        textAlign: "center",
                        color: "#475569",
                      }}
                    >
                      No shifts recorded yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Rates Tab */}
        {tab === "rates" && (
          <div style={{ maxWidth: 420 }}>
            <div
              style={{
                background: "#1e293b",
                borderRadius: 10,
                border: "1px solid #334155",
                padding: 28,
              }}
            >
              <h3 style={{ margin: "0 0 6px", fontSize: 17 }}>Parking Rate</h3>
              <p style={{ color: "#94a3b8", fontSize: 14, margin: "0 0 24px" }}>
                Current rate:{" "}
                <strong style={{ color: "#4ade80" }}>₱{rate}/hr</strong>
              </p>
              <label
                style={{
                  color: "#94a3b8",
                  fontSize: 13,
                  display: "block",
                  marginBottom: 6,
                }}
              >
                New Rate (₱ per hour)
              </label>
              <input
                type="number"
                value={newRate}
                onChange={(e) => setNewRate(e.target.value)}
                placeholder="e.g. 60"
                style={inputStyle}
              />
              {rateMsg && (
                <div
                  style={{
                    color: rateMsg.startsWith("✅") ? "#4ade80" : "#fca5a5",
                    fontSize: 13,
                    marginBottom: 12,
                  }}
                >
                  {rateMsg}
                </div>
              )}
              <button
                onClick={handleUpdateRate}
                style={{
                  background: "#2563eb",
                  color: "#fff",
                  border: "none",
                  borderRadius: 6,
                  padding: "10px 24px",
                  fontWeight: 600,
                  cursor: "pointer",
                  fontSize: 14,
                }}
              >
                Update Rate
              </button>
            </div>
          </div>
        )}

        {/* Users Tab */}
        {tab === "users" && (
          <div
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}
          >
            <div
              style={{
                background: "#1e293b",
                borderRadius: 10,
                border: "1px solid #334155",
                padding: 28,
              }}
            >
              <h3 style={{ margin: "0 0 20px", fontSize: 17 }}>Create User</h3>
              {userMsg && (
                <div
                  style={{
                    color: userMsg.startsWith("✅") ? "#4ade80" : "#fca5a5",
                    fontSize: 13,
                    marginBottom: 12,
                  }}
                >
                  {userMsg}
                </div>
              )}
              <label
                style={{
                  color: "#94a3b8",
                  fontSize: 13,
                  display: "block",
                  marginBottom: 6,
                }}
              >
                Full Name
              </label>
              <input
                value={newUser.full_name}
                placeholder="e.g. Maria Santos"
                onChange={(e) =>
                  setNewUser({ ...newUser, full_name: e.target.value })
                }
                style={inputStyle}
              />
              <label
                style={{
                  color: "#94a3b8",
                  fontSize: 13,
                  display: "block",
                  marginBottom: 6,
                }}
              >
                Username
              </label>
              <input
                value={newUser.username}
                placeholder="e.g. maria"
                onChange={(e) =>
                  setNewUser({ ...newUser, username: e.target.value })
                }
                style={inputStyle}
              />
              <label
                style={{
                  color: "#94a3b8",
                  fontSize: 13,
                  display: "block",
                  marginBottom: 6,
                }}
              >
                Password
              </label>
              <input
                type="password"
                value={newUser.password}
                placeholder="Password"
                onChange={(e) =>
                  setNewUser({ ...newUser, password: e.target.value })
                }
                style={inputStyle}
              />
              <label
                style={{
                  color: "#94a3b8",
                  fontSize: 13,
                  display: "block",
                  marginBottom: 6,
                }}
              >
                Role
              </label>
              <select
                value={newUser.role}
                onChange={(e) =>
                  setNewUser({ ...newUser, role: e.target.value })
                }
                style={{ ...inputStyle, marginBottom: 20 }}
              >
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>
              <button
                onClick={handleCreateUser}
                style={{
                  background: "#2563eb",
                  color: "#fff",
                  border: "none",
                  borderRadius: 6,
                  padding: "10px 24px",
                  fontWeight: 600,
                  cursor: "pointer",
                  fontSize: 14,
                }}
              >
                Create User
              </button>
            </div>

            <div
              style={{
                background: "#1e293b",
                borderRadius: 10,
                border: "1px solid #334155",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  padding: "14px 18px",
                  borderBottom: "1px solid #334155",
                  fontWeight: 600,
                }}
              >
                All Users
              </div>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 14,
                }}
              >
                <thead>
                  <tr style={{ background: "#0f172a", color: "#64748b" }}>
                    {["Name", "Username", "Role"].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: "10px 14px",
                          textAlign: "left",
                          fontWeight: 600,
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {users.map((u, i) => (
                    <tr
                      key={u.id}
                      style={{
                        borderTop: "1px solid #334155",
                        background: i % 2 === 0 ? "#1e293b" : "#162032",
                      }}
                    >
                      <td style={{ padding: "10px 14px" }}>{u.full_name}</td>
                      <td style={{ padding: "10px 14px", color: "#94a3b8" }}>
                        {u.username}
                      </td>
                      <td style={{ padding: "10px 14px" }}>
                        <span
                          style={{
                            background:
                              u.role === "admin" ? "#450a0a" : "#1e3a5f",
                            color: u.role === "admin" ? "#fca5a5" : "#93c5fd",
                            borderRadius: 20,
                            padding: "2px 10px",
                            fontSize: 12,
                          }}
                        >
                          {u.role}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
