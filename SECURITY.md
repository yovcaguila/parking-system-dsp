# Security policy
ParkSys is a local development prototype. Do not expose it to untrusted networks. Several vehicle mutation endpoints lack authentication; CORS and Socket.IO origins are unrestricted, the desktop CSP is disabled, and the CV startup code uses hardcoded development credentials. These are unresolved issues, not fixed by this documentation.

Keep credentials, database files, camera URLs and identifiable footage private. Use synthetic data for demos. Report suspected vulnerabilities privately to the project maintainers through a channel they designate; do not post credentials or personal data in public issues. No supported release or security response SLA has been established.
