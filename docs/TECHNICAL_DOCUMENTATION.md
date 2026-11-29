# Technical documentation

## API inventory
| Method | Route | Access in current code |
|---|---|---|
| POST | /auth/login | Public, form credentials |
| POST | /shifts/open, /shifts/close | Bearer token |
| POST | /vehicles/entry, /vehicles/exit | No authentication dependency |
| POST | /vehicles/confirm, /vehicles/confirm-exit | No authentication dependency |
| POST | /vehicles/manual | Bearer token |
| GET | /vehicles/logs | Bearer token; latest 100 |
| GET | /admin/reconciliation | Admin |
| PUT | /admin/rates | Admin |
| GET | /admin/rates/current | Bearer token |
| POST, GET | /admin/users | Admin |
| POST | /cameras/control | Bearer token |
| GET | /cameras/state | Bearer token |

See FastAPI `/docs` for schemas. The login response includes access token, role, full name and user ID. Socket.IO emits `vehicle_update` and `camera_state`.

## Billing
Duration is truncated to integer minutes. Billed hours = max(1, ceil(max(duration_minutes, 1)/60)). Fee = billed hours multiplied by the stored entry rate, rounded to two decimal places. Default rate is 50 if no rate exists. Example: 61 recorded minutes at 50 gives 100. Fractional minutes near boundaries are truncated; confirm intended policy.

## Reconciliation
Expected cash sums completed exit fees within the shift time window, not exclusively the staff member's transactions. Variance = declared minus expected. Concurrent shifts may double-count revenue. The code marks exits paid automatically.
