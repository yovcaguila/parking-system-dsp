import { useEffect, useRef, useState } from "react";
import { confirmVehicle, confirmVehicleExit } from "../api";

export interface ToastMessage {
  id: number;
  vehicle_id: number;
  plate: string;
  type: "entry" | "exit";
  vehicleType: string;
  camera_id: string;
  fee?: number;
}

interface Props {
  messages: ToastMessage[];
  onRemove: (id: number) => void;
  onConfirm: (id: number) => void;
}

export default function Toast({ messages, onRemove, onConfirm }: Props) {
  return (
    <div
      style={{
        position: "fixed",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        zIndex: 999,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        alignItems: "center",
      }}
    >
      {messages.map((msg) => (
        <ToastItem
          key={msg.id}
          msg={msg}
          onRemove={onRemove}
          onConfirm={onConfirm}
        />
      ))}
    </div>
  );
}

function ToastItem({
  msg,
  onRemove,
  onConfirm,
}: {
  msg: ToastMessage;
  onRemove: (id: number) => void;
  onConfirm: (id: number) => void;
}) {
  const [visible, setVisible] = useState(false);
  const [plate, setPlate] = useState(msg.plate);
  const [confirming, setConfirming] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  if (!msg) return null; // ← ADD THIS LINE

  const isEntry = msg.type === "entry";
  const bgColor = isEntry ? "#14532d" : "#1e3a5f";
  const border = isEntry ? "#4ade80" : "#93c5fd";
  const icon = isEntry ? "🟢" : "🔴";
  const label = isEntry ? "ENTRY DETECTED" : "EXIT DETECTED";

  useEffect(() => {
    setTimeout(() => setVisible(true), 10);
    // Auto-confirm after 8 seconds if staff doesn't interact
    timerRef.current = setTimeout(() => {
      handleConfirm();
    }, 8000);
    return () => clearTimeout(timerRef.current);
  }, []);

  async function handleConfirm() {
    clearTimeout(timerRef.current);
    if (!plate.trim()) return;
    setConfirming(true);
    try {
      // NOW log to backend after staff confirms
      const { login: _, ...api } = await import("../api");
      if (msg.type === "entry") {
        const res = await fetch("http://localhost:8000/vehicles/entry", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
          },
          body: JSON.stringify({
            plate_number: plate,
            vehicle_type: msg.vehicleType,
            camera_id: msg.camera_id,
          }),
        });
        const data = await res.json();
        console.log("[Toast] Entry logged:", data);
      } else {
        const res = await fetch("http://localhost:8000/vehicles/exit", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
          },
          body: JSON.stringify({
            plate_number: plate,
            camera_id: msg.camera_id,
          }),
        });
        const data = await res.json();
        console.log("[Toast] Exit logged:", data);
      }
      onConfirm(msg.id);
    } catch (e) {
      console.error("Confirm error:", e);
    } finally {
      setConfirming(false);
      setVisible(false);
      setTimeout(() => onRemove(msg.id), 300);
    }
  }

  function handleCancel() {
    clearTimeout(timerRef.current);
    setVisible(false);
    setTimeout(() => onRemove(msg.id), 300);
  }

  return (
    <div
      style={{
        background: bgColor,
        border: `1px solid ${border}`,
        borderRadius: 10,
        padding: "16px 18px",
        minWidth: 300,
        boxShadow: "0 4px 20px rgba(0,0,0,0.4)",
        transform: visible ? "translateX(0)" : "translateX(120%)",
        opacity: visible ? 1 : 0,
        transition: "all 0.3s ease",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 12,
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: border,
            letterSpacing: 1,
          }}
        >
          {icon} {label}
        </span>
        <span
          style={{ color: "#64748b", fontSize: 12, cursor: "pointer" }}
          onClick={handleCancel}
        >
          ✕
        </span>
      </div>

      {/* Vehicle Type */}
      <div style={{ color: "#94a3b8", fontSize: 13, marginBottom: 8 }}>
        {String(msg.vehicleType || "vehicle")
          .charAt(0)
          .toUpperCase() + String(msg.vehicleType || "vehicle").slice(1)}
        {msg.fee ? ` — ₱${msg.fee.toFixed(2)}` : ""}
      </div>

      {/* Editable Plate Field */}
      <div style={{ marginBottom: 14 }}>
        <label
          style={{
            color: "#94a3b8",
            fontSize: 11,
            display: "block",
            marginBottom: 4,
          }}
        >
          PLATE NUMBER — edit if incorrect
        </label>
        <input
          value={plate}
          onChange={(e) => setPlate(e.target.value.toUpperCase())}
          style={{
            width: "100%",
            padding: "8px 12px",
            borderRadius: 6,
            border: `1px solid ${border}`,
            background: "#0f172a",
            color: "#f1f5f9",
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: 3,
            boxSizing: "border-box",
            textAlign: "center",
          }}
          maxLength={10}
        />
      </div>

      {/* Buttons */}
      <div style={{ display: "flex", gap: 8 }}>
        <button
          onClick={handleCancel}
          style={{
            flex: 1,
            padding: "8px",
            borderRadius: 6,
            border: "1px solid #334155",
            background: "transparent",
            color: "#94a3b8",
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          Cancel
        </button>
        <button
          onClick={handleConfirm}
          disabled={confirming || !plate.trim()}
          style={{
            flex: 2,
            padding: "8px",
            borderRadius: 6,
            border: "none",
            background: confirming ? "#334155" : border,
            color: confirming ? "#64748b" : "#0f172a",
            cursor: confirming ? "not-allowed" : "pointer",
            fontWeight: 700,
            fontSize: 13,
          }}
        >
          {confirming ? "Confirming..." : "✓ Confirm"}
        </button>
      </div>

      {/* Auto-confirm countdown hint */}
      <div
        style={{
          color: "#475569",
          fontSize: 11,
          textAlign: "center",
          marginTop: 8,
        }}
      >
        Auto-confirms in 8 seconds
      </div>
    </div>
  );
}
