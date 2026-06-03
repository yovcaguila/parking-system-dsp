export interface User {
  user_id: number;
  full_name: string;
  role: "admin" | "staff";
  access_token: string;
}

export interface Vehicle {
  id: number;
  plate_number: string;
  vehicle_type: string;
  entry_time: string | null;
  exit_time: string | null;
  duration_minutes: number | null;
  fee_calculated: number | null;
  is_paid: boolean;
}

export interface Shift {
  shift_id: number;
  staff_name: string;
  start_time: string | null;
  end_time: string | null;
  cash_expected: number;
  cash_declared: number | null;
  variance: number;
  is_open: boolean;
}

export interface Rate {
  rate_per_hour: number;
}
