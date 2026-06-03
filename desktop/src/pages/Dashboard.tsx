import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { getVehicleLogs, closeShift, openShift } from "../api";
import { User, Vehicle } from "../types";
import { format } from "date-fns";
import { getCameraStates, controlCamera } from "../api";
import Toast, { ToastMessage } from "../components/Toast";
import { manualVehicle } from "../api";

interface Props {
  user: User;
  onLogout: () => void;
}

export default function Dashboard({ user, onLogout }: Props) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [shiftId, setShiftId] = useState<number | null>(null);
  const [showClose, setShowClose] = useState(false);
  const [cashInput, setCashInput] = useState("");
  const [closeMsg, setCloseMsg] = useState("");
  const [camStates, setCamStates] = useState<Record<string, boolean>>({
    entry: false,
    exit: false,
  });
  const entryRef = useRef<HTMLCanvasElement>(null);
  const exitRef = useRef<HTMLCanvasElement>(null);
  const entryWs = useRef<WebSocket | null>(null);
  const exitWs = useRef<WebSocket | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastCounter = useRef(0);
  const [showManual, setShowManual] = useState(false);
  const [manualPlate, setManualPlate] = useState("");
  const [manualType, setManualType] = useState("car");
  const [manualEvent, setManualEvent] = useState<"entry" | "exit">("entry");
  const [manualError, setManualError] = useState("");
  const [manualLoading, setManualLoading] = useState(false);
  const [search, setSearch] = useState("");
  const detectionWs = useRef<WebSocket | null>(null);

  function playBeep(type: "entry" | "exit") {
    try {
      const ctx = new window.AudioContext();
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      oscillator.frequency.value = type === "entry" ? 880 : 440;
      oscillator.type = "sine";
      gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      oscillator.start(ctx.currentTime);
      oscillator.stop(ctx.currentTime + 0.3);
    } catch (e) {
      console.log("Audio not available:", e);
    }
  }

  function addToast(
    vehicleId: number,
    plate: string,
    type: "entry" | "exit",
    vehicleType: string,
    cameraId: string = "entry",
    fee?: number,
  ) {
    // Don't add if same plate + type already has a pending toast
    setToasts((prev) => {
      const alreadyPending = prev.some(
        (t) => t.plate === plate && t.type === type,
      );
      if (alreadyPending) {
        console.log(`[Toast] Skipping duplicate: ${plate} (${type})`);
        return prev;
      }
      toastCounter.current += 1;
      const id = toastCounter.current;
      playBeep(type);
      return [
        ...prev,
        {
          id,
          vehicle_id: vehicleId,
          plate,
          type,
          vehicleType,
          camera_id: cameraId,
          fee,
        },
      ];
    });
  }

  function removeToast(id: number) {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  function handleToastConfirm(id: number) {
    getVehicleLogs().then(setVehicles);
    removeToast(id);
  }

  // Open shift on mount
  useEffect(() => {
    // Store token for toast confirmation use
    localStorage.setItem("token", user.access_token);

    openShift().then((data) => {
      setShiftId(data.shift_id);
      console.log("[Shift] Opened/resumed shift:", data.shift_id);
    });
    getCameraStates().then((states) => {
      console.log("Camera states on load:", states);
      setCamStates(states);
    });
  }, []);

  // Load vehicle logs
  useEffect(() => {
    getVehicleLogs().then(setVehicles);
  }, []);

  // Socket.io — real-time vehicle updates
  useEffect(() => {
    const socket = io("http://localhost:8000");
    socket.on("vehicle_update", (data: any) => {
      // Just refresh logs — toasts come from detection websocket now
      getVehicleLogs().then(setVehicles);
    });
    socket.on("camera_state", (data: any) => {
      setCamStates((prev) => ({ ...prev, [data.camera_id]: data.running }));
    });
    return () => {
      socket.disconnect();
    };
  }, []);

  // WebSocket — plate detection events
  useEffect(() => {
    function connectDetectionWS() {
      if (detectionWs.current) {
        detectionWs.current.close();
        detectionWs.current = null;
      }

      const ws = new WebSocket("ws://localhost:8765/detections");
      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          console.log("[Detection] Received:", data);
          // Show toast for staff to confirm — don't log yet
          addToast(
            0, // vehicle_id is 0 until confirmed
            data.plate,
            data.event as "entry" | "exit",
            data.vehicle_type || "vehicle",
            data.camera_id,
            undefined,
          );
        } catch (err) {
          console.error("Detection parse error:", err);
        }
      };
      ws.onclose = () => {
        detectionWs.current = null;
        setTimeout(connectDetectionWS, 2000);
      };
      ws.onerror = () => ws.close();
      detectionWs.current = ws;
    }

    connectDetectionWS();

    return () => {
      detectionWs.current?.close();
    };
  }, []);

  // WebSocket — live camera feeds
  const camStatesRef = useRef(camStates);

  useEffect(() => {
    camStatesRef.current = camStates;
  }, [camStates]);

  useEffect(() => {
    let entryInterval: ReturnType<typeof setInterval>;
    let exitInterval: ReturnType<typeof setInterval>;

    function connectWS(
      url: string,
      canvasRef: React.RefObject<HTMLCanvasElement>,
      wsRef: React.MutableRefObject<WebSocket | null>,
    ) {
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }

      console.log(`[WS] Connecting to ${url}`);
      const ws = new WebSocket(url);
      ws.binaryType = "arraybuffer";

      ws.onopen = () => console.log(`[WS] Connected to ${url}`);

      ws.onmessage = (e) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const blob = new Blob([e.data], { type: "image/jpeg" });
        const objUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          if (canvas.width !== img.width) canvas.width = img.width;
          if (canvas.height !== img.height) canvas.height = img.height;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(objUrl);
        };
        img.src = objUrl;
      };

      ws.onerror = () => ws.close();
      ws.onclose = () => {
        wsRef.current = null;
      };
      wsRef.current = ws;
    }

    function disconnectWS(
      canvasRef: React.RefObject<HTMLCanvasElement>,
      wsRef: React.MutableRefObject<WebSocket | null>,
    ) {
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, canvas.width || 640, canvas.height || 360);
        }
      }
    }

    function tick(
      cameraId: string,
      url: string,
      canvasRef: React.RefObject<HTMLCanvasElement>,
      wsRef: React.MutableRefObject<WebSocket | null>,
    ) {
      const shouldRun = camStatesRef.current[cameraId];
      const ws = wsRef.current;
      const isActive =
        ws !== null &&
        (ws.readyState === WebSocket.OPEN ||
          ws.readyState === WebSocket.CONNECTING);

      if (shouldRun && !isActive) {
        connectWS(url, canvasRef, wsRef);
      } else if (!shouldRun && ws) {
        disconnectWS(canvasRef, wsRef);
      }
    }

    tick("entry", "ws://localhost:8765/entry", entryRef, entryWs);
    tick("exit", "ws://localhost:8765/exit", exitRef, exitWs);

    entryInterval = setInterval(
      () => tick("entry", "ws://localhost:8765/entry", entryRef, entryWs),
      3000,
    );
    exitInterval = setInterval(
      () => tick("exit", "ws://localhost:8765/exit", exitRef, exitWs),
      3000,
    );

    return () => {
      clearInterval(entryInterval);
      clearInterval(exitInterval);
      disconnectWS(entryRef, entryWs);
      disconnectWS(exitRef, exitWs);
    };
  }, []);

  useEffect(() => {
    return () => {
      entryWs.current?.close();
      exitWs.current?.close();
    };
  }, []);

  async function toggleCamera(cameraId: string) {
    const newState = !camStates[cameraId];
    await controlCamera(cameraId, newState);
    setCamStates((prev) => ({ ...prev, [cameraId]: newState }));

    if (newState) {
      const url =
        cameraId === "entry"
          ? "ws://localhost:8765/entry"
          : "ws://localhost:8765/exit";
      const canvasRef = cameraId === "entry" ? entryRef : exitRef;
      const wsRef = cameraId === "entry" ? entryWs : exitWs;

      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }

      const ws = new WebSocket(url);
      ws.binaryType = "arraybuffer";
      ws.onopen = () => console.log(`[WS] Connected to ${url}`);
      ws.onmessage = (e) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const blob = new Blob([e.data], { type: "image/jpeg" });
        const objUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          if (canvas.width !== img.width) canvas.width = img.width;
          if (canvas.height !== img.height) canvas.height = img.height;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(objUrl);
        };
        img.src = objUrl;
      };
      ws.onerror = () => ws.close();
      ws.onclose = () => {
        wsRef.current = null;
      };
      wsRef.current = ws;
    } else {
      const wsRef = cameraId === "entry" ? entryWs : exitWs;
      const canvasRef = cameraId === "entry" ? entryRef : exitRef;
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, canvas.width || 640, canvas.height || 360);
        }
      }
    }
  }

  async function handleManualSubmit() {
    if (!manualPlate.trim()) {
      setManualError("Please enter a plate number.");
      return;
    }
    setManualLoading(true);
    setManualError("");
    try {
      const res = await manualVehicle(
        manualPlate.trim(),
        manualType,
        manualEvent,
      );
      if (res.message?.includes("already inside")) {
        setManualError("This vehicle is already parked inside.");
        return;
      }
      if (res.detail) {
        setManualError(res.detail);
        return;
      }
      getVehicleLogs().then(setVehicles);
      setShowManual(false);
      setManualPlate("");
      setManualType("car");
      setManualEvent("entry");
    } catch (e) {
      setManualError("Failed to log vehicle. Try again.");
    } finally {
      setManualLoading(false);
    }
  }

  async function handleCloseShift() {
    const cash = parseFloat(cashInput);
    if (isNaN(cash) || cash < 0) {
      setCloseMsg("Please enter a valid amount.");
      return;
    }
    await closeShift(cash);
    setShowClose(false);
    setCashInput("");
    setCloseMsg("");
    onLogout();
  }

  function formatTime(iso: string | null) {
    if (!iso) return "—";
    return format(new Date(iso), "hh:mm a");
  }

  function formatFee(fee: number | null) {
    if (fee === null) return "—";
    return `₱${fee.toFixed(2)}`;
  }

  const parked = vehicles.filter((v) => !v.exit_time).length;

  const filteredVehicles = vehicles.filter((v) =>
    v.plate_number.toLowerCase().includes(search.toLowerCase()),
  );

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
              background: "#0f172a",
              borderRadius: 6,
              padding: "2px 10px",
              fontSize: 13,
              color: "#94a3b8",
            }}
          >
            Staff
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ color: "#94a3b8", fontSize: 14 }}>
            👤 {user.full_name}
          </span>
          <span
            style={{
              background: "#166534",
              color: "#86efac",
              borderRadius: 20,
              padding: "2px 12px",
              fontSize: 13,
            }}
          >
            🟢 {parked} Parked
          </span>
          <button
            onClick={() => setShowManual(true)}
            style={{
              background: "#0f172a",
              color: "#94a3b8",
              border: "1px solid #334155",
              borderRadius: 6,
              padding: "7px 18px",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            ✏️ Manual
          </button>
          <button
            onClick={() => setShowClose(true)}
            style={{
              background: "#dc2626",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              padding: "7px 18px",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            Close Shift
          </button>
        </div>
      </div>

      {/* Camera Feeds */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
          padding: 16,
          flex: "0 0 auto",
        }}
      >
        {[
          { label: "ENTRY CAMERA", ref: entryRef, id: "entry" },
          { label: "EXIT CAMERA", ref: exitRef, id: "exit" },
        ].map(({ label, ref, id }) => (
          <div
            key={id}
            style={{
              background: "#1e293b",
              borderRadius: 10,
              overflow: "hidden",
              border: "1px solid #334155",
            }}
          >
            <div
              style={{
                padding: "8px 14px",
                background: "#0f172a",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span style={{ fontSize: 13, color: "#94a3b8", fontWeight: 600 }}>
                {label}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    display: "inline-block",
                    background: camStates[id] ? "#4ade80" : "#ef4444",
                  }}
                />
                <span
                  style={{
                    fontSize: 12,
                    color: camStates[id] ? "#4ade80" : "#ef4444",
                  }}
                >
                  {camStates[id] ? "Live" : "Stopped"}
                </span>
                <button
                  onClick={() => toggleCamera(id)}
                  style={{
                    padding: "3px 12px",
                    borderRadius: 5,
                    border: "none",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                    background: camStates[id] ? "#7f1d1d" : "#14532d",
                    color: camStates[id] ? "#fca5a5" : "#86efac",
                  }}
                >
                  {camStates[id] ? "⏹ Stop" : "▶ Start"}
                </button>
              </div>
            </div>
            <div
              style={{
                position: "relative",
                background: "#000",
                minHeight: 360,
              }}
            >
              <canvas
                ref={ref}
                width={640}
                height={360}
                style={{
                  width: "100%",
                  display: "block",
                  background: "#000",
                  opacity: camStates[id] ? 1 : 0,
                }}
              />
              {!camStates[id] && (
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#475569",
                    fontSize: 14,
                  }}
                >
                  Camera stopped
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Vehicle Log Table */}
      <div style={{ flex: 1, overflow: "auto", padding: "0 16px 16px" }}>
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
              padding: "12px 16px",
              borderBottom: "1px solid #334155",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span style={{ fontWeight: 600, fontSize: 15 }}>Vehicle Log</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="🔍 Search plate..."
              style={{
                padding: "6px 12px",
                borderRadius: 6,
                border: "1px solid #334155",
                background: "#0f172a",
                color: "#f1f5f9",
                fontSize: 13,
                width: 200,
              }}
            />
          </div>
          <table
            style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}
          >
            <thead>
              <tr style={{ background: "#0f172a", color: "#64748b" }}>
                {[
                  "Plate",
                  "Type",
                  "Time In",
                  "Time Out",
                  "Duration",
                  "Fee",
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
              {filteredVehicles.map((v, i) => (
                <tr
                  key={v.id}
                  style={{
                    borderTop: "1px solid #1e293b",
                    background: i % 2 === 0 ? "#1e293b" : "#162032",
                  }}
                >
                  <td
                    style={{
                      padding: "10px 14px",
                      fontWeight: 700,
                      color: "#38bdf8",
                    }}
                  >
                    {v.plate_number}
                  </td>
                  <td
                    style={{
                      padding: "10px 14px",
                      textTransform: "capitalize",
                    }}
                  >
                    {v.vehicle_type}
                  </td>
                  <td style={{ padding: "10px 14px" }}>
                    {formatTime(v.entry_time)}
                  </td>
                  <td style={{ padding: "10px 14px" }}>
                    {formatTime(v.exit_time)}
                  </td>
                  <td style={{ padding: "10px 14px" }}>
                    {v.duration_minutes ? `${v.duration_minutes}m` : "—"}
                  </td>
                  <td style={{ padding: "10px 14px", color: "#4ade80" }}>
                    {formatFee(v.fee_calculated)}
                  </td>
                  <td style={{ padding: "10px 14px" }}>
                    {v.exit_time ? (
                      <span
                        style={{
                          background: "#166534",
                          color: "#86efac",
                          borderRadius: 20,
                          padding: "2px 10px",
                          fontSize: 12,
                        }}
                      >
                        Paid
                      </span>
                    ) : (
                      <span
                        style={{
                          background: "#1e3a5f",
                          color: "#93c5fd",
                          borderRadius: 20,
                          padding: "2px 10px",
                          fontSize: 12,
                        }}
                      >
                        Parked
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {filteredVehicles.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    style={{
                      padding: 32,
                      textAlign: "center",
                      color: "#475569",
                    }}
                  >
                    {search
                      ? `No results for "${search}"`
                      : "No vehicles logged yet"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Entry/Exit Modal */}
      {showManual && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
          }}
        >
          <div
            style={{
              background: "#1e293b",
              borderRadius: 12,
              padding: 36,
              width: 400,
              boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
            }}
          >
            <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>
              Manual Vehicle Log
            </h2>
            <p style={{ color: "#94a3b8", fontSize: 14, margin: "0 0 24px" }}>
              Manually log a vehicle entry or exit.
            </p>

            {manualError && (
              <div
                style={{
                  color: "#fca5a5",
                  fontSize: 13,
                  marginBottom: 12,
                  background: "#450a0a",
                  padding: "8px 12px",
                  borderRadius: 6,
                }}
              >
                {manualError}
              </div>
            )}

            {/* Entry / Exit Toggle */}
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              {(["entry", "exit"] as const).map((e) => (
                <button
                  key={e}
                  onClick={() => setManualEvent(e)}
                  style={{
                    flex: 1,
                    padding: "8px",
                    borderRadius: 6,
                    border: "none",
                    background:
                      manualEvent === e
                        ? e === "entry"
                          ? "#166534"
                          : "#1e3a5f"
                        : "#0f172a",
                    color:
                      manualEvent === e
                        ? e === "entry"
                          ? "#86efac"
                          : "#93c5fd"
                        : "#64748b",
                    fontWeight: 700,
                    cursor: "pointer",
                    fontSize: 14,
                  }}
                >
                  {e === "entry" ? "🟢 Entry" : "🔴 Exit"}
                </button>
              ))}
            </div>

            {/* Plate Number */}
            <label
              style={{
                color: "#94a3b8",
                fontSize: 13,
                display: "block",
                marginBottom: 6,
              }}
            >
              Plate Number
            </label>
            <input
              value={manualPlate}
              onChange={(e) => setManualPlate(e.target.value.toUpperCase())}
              placeholder="e.g. ABC 1234"
              maxLength={10}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: 6,
                border: "1px solid #334155",
                background: "#0f172a",
                color: "#f1f5f9",
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: 2,
                boxSizing: "border-box",
                marginBottom: 16,
                textAlign: "center",
              }}
            />

            {/* Vehicle Type — only show for entry */}
            {manualEvent === "entry" && (
              <>
                <label
                  style={{
                    color: "#94a3b8",
                    fontSize: 13,
                    display: "block",
                    marginBottom: 6,
                  }}
                >
                  Vehicle Type
                </label>
                <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
                  {["car", "motorcycle", "truck", "bus"].map((t) => (
                    <button
                      key={t}
                      onClick={() => setManualType(t)}
                      style={{
                        flex: 1,
                        padding: "7px 4px",
                        borderRadius: 6,
                        border: "1px solid #334155",
                        fontSize: 12,
                        background: manualType === t ? "#2563eb" : "#0f172a",
                        color: manualType === t ? "#fff" : "#64748b",
                        cursor: "pointer",
                        fontWeight: 600,
                      }}
                    >
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Buttons */}
            <div style={{ display: "flex", gap: 12 }}>
              <button
                onClick={() => {
                  setShowManual(false);
                  setManualPlate("");
                  setManualError("");
                }}
                style={{
                  flex: 1,
                  padding: 10,
                  borderRadius: 6,
                  border: "1px solid #334155",
                  background: "transparent",
                  color: "#94a3b8",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleManualSubmit}
                disabled={manualLoading}
                style={{
                  flex: 2,
                  padding: 10,
                  borderRadius: 6,
                  border: "none",
                  background: manualLoading ? "#334155" : "#2563eb",
                  color: manualLoading ? "#64748b" : "#fff",
                  fontWeight: 700,
                  cursor: manualLoading ? "not-allowed" : "pointer",
                  fontSize: 14,
                }}
              >
                {manualLoading
                  ? "Logging..."
                  : `Log ${manualEvent === "entry" ? "Entry" : "Exit"}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close Shift Modal */}
      {showClose && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
          }}
        >
          <div
            style={{
              background: "#1e293b",
              borderRadius: 12,
              padding: 36,
              width: 380,
              boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
            }}
          >
            <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>Close Shift</h2>
            <p style={{ color: "#94a3b8", fontSize: 14, margin: "0 0 24px" }}>
              Count your cash and enter the total amount on hand.
            </p>
            {closeMsg && (
              <div style={{ color: "#fca5a5", fontSize: 13, marginBottom: 12 }}>
                {closeMsg}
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
              Cash on Hand (₱)
            </label>
            <input
              type="number"
              value={cashInput}
              onChange={(e) => setCashInput(e.target.value)}
              placeholder="0.00"
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: 6,
                border: "1px solid #334155",
                background: "#0f172a",
                color: "#f1f5f9",
                fontSize: 16,
                boxSizing: "border-box",
                marginBottom: 20,
              }}
            />
            <div style={{ display: "flex", gap: 12 }}>
              <button
                onClick={() => {
                  setShowClose(false);
                  setCloseMsg("");
                }}
                style={{
                  flex: 1,
                  padding: 10,
                  borderRadius: 6,
                  border: "1px solid #334155",
                  background: "transparent",
                  color: "#94a3b8",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleCloseShift}
                style={{
                  flex: 1,
                  padding: 10,
                  borderRadius: 6,
                  border: "none",
                  background: "#dc2626",
                  color: "#fff",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Confirm & Close
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast
        messages={toasts}
        onRemove={removeToast}
        onConfirm={handleToastConfirm}
      />
    </div>
  );
}
