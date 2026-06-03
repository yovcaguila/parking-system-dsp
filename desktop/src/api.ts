const BASE_URL = "http://localhost:8000";

let authToken: string | null = null;

export function setToken(token: string) {
  authToken = token;
}

function headers() {
  return {
    "Content-Type": "application/json",
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  };
}

export async function login(username: string, password: string) {
  const form = new URLSearchParams();
  form.append("username", username);
  form.append("password", password);
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  if (!res.ok) throw new Error("Invalid username or password");
  return res.json();
}

export async function openShift() {
  const res = await fetch(`${BASE_URL}/shifts/open`, {
    method: "POST",
    headers: headers(),
  });
  return res.json();
}

export async function closeShift(cashDeclared: number) {
  const res = await fetch(`${BASE_URL}/shifts/close`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ cash_declared: cashDeclared }),
  });
  return res.json();
}

export async function getVehicleLogs() {
  const res = await fetch(`${BASE_URL}/vehicles/logs`, { headers: headers() });
  return res.json();
}

export async function getCurrentRate() {
  const res = await fetch(`${BASE_URL}/admin/rates/current`, {
    headers: headers(),
  });
  return res.json();
}

export async function updateRate(ratePerHour: number) {
  const res = await fetch(`${BASE_URL}/admin/rates`, {
    method: "PUT",
    headers: headers(),
    body: JSON.stringify({ rate_per_hour: ratePerHour }),
  });
  return res.json();
}

export async function getReconciliation() {
  const res = await fetch(`${BASE_URL}/admin/reconciliation`, {
    headers: headers(),
  });
  return res.json();
}

export async function getUsers() {
  const res = await fetch(`${BASE_URL}/admin/users`, { headers: headers() });
  return res.json();
}

export async function createUser(
  username: string,
  password: string,
  fullName: string,
  role: string,
) {
  const res = await fetch(`${BASE_URL}/admin/users`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      username,
      password,
      full_name: fullName,
      role,
    }),
  });
  return res.json();
}

export async function getCameraStates() {
  const res = await fetch(`${BASE_URL}/cameras/state`, {
    headers: headers(),
  });
  return res.json();
}

export async function controlCamera(cameraId: string, running: boolean) {
  const res = await fetch(`${BASE_URL}/cameras/control`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ camera_id: cameraId, running }),
  });
  return res.json();
}

export async function confirmVehicle(vehicleId: number, plateNumber: string) {
  const res = await fetch(`${BASE_URL}/vehicles/confirm`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ vehicle_id: vehicleId, plate_number: plateNumber }),
  });
  return res.json();
}

export async function confirmVehicleExit(
  vehicleId: number,
  plateNumber: string,
) {
  const res = await fetch(`${BASE_URL}/vehicles/confirm-exit`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ vehicle_id: vehicleId, plate_number: plateNumber }),
  });
  return res.json();
}

export async function manualVehicle(
  plateNumber: string,
  vehicleType: string,
  event: "entry" | "exit",
) {
  const res = await fetch(`${BASE_URL}/vehicles/manual`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      plate_number: plateNumber,
      vehicle_type: vehicleType,
      event,
    }),
  });
  return res.json();
}
