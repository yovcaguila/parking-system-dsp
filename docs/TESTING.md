# Testing and evaluation
All cases below are proposed, not executed. Use a disposable database, synthetic plates and authorized test media. Record actual result, pass/fail, date, tester and evidence for each case.

| ID | Test | Expected result | Status |
|---|---|---|---|
| T01 | Valid and invalid login | Valid token; invalid rejected | Not run |
| T02 | Staff accesses admin endpoint | HTTP 403 | Not run |
| T03 | Open shift twice | Existing shift resumed | Not run |
| T04 | Manual entry twice for same active plate | No second active record | Not run |
| T05 | Exit without active entry | HTTP 404 | Not run |
| T06 | Exit at 0, 60, 61 recorded minutes at rate 50 | Fees 50, 50, 100 | Not run |
| T07 | Change rate after entry | Original entry rate retained | Not run |
| T08 | Enable/disable camera | Stream starts/stops | Not run |
| T09 | Known plate in authorized footage | Candidate matches label | Not run |
| T10 | Correct detection before confirmation | Corrected plate logged | Not run |
| T11 | Wait eight seconds | Auto-confirm behavior observed | Not run |
| T12 | Close shift with known cash | Expected and declared totals recorded | Not run |
| T13 | Concurrent staff shifts | No double counting (known risk) | Not run |
| T14 | Unauthenticated transaction | Reject (known current gap) | Not run |
| T15 | Missing model / disconnected camera | Clear recoverable error | Not run |

Report exact plate accuracy = correct reads / labeled plate events; report detection precision and recall, character error rate, median and p95 latency, and duplicate event rate. Include sample count, lighting, camera resolution and hardware. Do not report unmeasured values.
