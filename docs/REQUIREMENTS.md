# Requirements specification

| ID | Functional requirement |
|---|---|
| FR01 | Authenticate staff and administrators using credentials. |
| FR02 | Display and control entry/exit camera streams. |
| FR03 | Detect vehicles and recognize candidate plates. |
| FR04 | Allow staff to correct a candidate before recording. |
| FR05 | Record entry and match exit to an active plate. |
| FR06 | Calculate fees using the rate captured at entry. |
| FR07 | Support manual entry and exit. |
| FR08 | Open/resume and close staff shifts with declared cash. |
| FR09 | Allow administrators to manage rates and create/list users. |
| FR10 | Display logs and reconciliation variance. |

Proposed nonfunctional acceptance criteria: protect transaction endpoints; avoid duplicate active records under concurrent requests; provide recoverable errors; measure recognition accuracy and latency on representative authorized test footage. Numeric performance targets must be agreed by the team, not invented.

Hardware: development computer, compatible GPU for current code, optional two cameras or local videos, adequate storage for models and snapshots. Software: see installation guide.
