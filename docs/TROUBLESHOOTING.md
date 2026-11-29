# Troubleshooting
| Symptom | Check |
|---|---|
| Backend fails on import | `.env`, database URL, secret, token expiry and dependencies |
| Cannot sign in | Initial user exists and password is correct |
| Model not found | Supply dedicated plate weights in cv-engine |
| CUDA error | Compatible GPU, driver and PyTorch build; current code assumes GPU |
| Camera blank | Camera enabled, valid source, permissions, port 8765 |
| Desktop cannot connect | Backend on 8000, CV on 8765, local URLs |
| Incorrect plate | Lighting, focus, crop, supported pattern; correct manually |
| Exit not found | Exact active plate and spacing; inspect log |
| Incorrect cash total | Check overlapping shifts and automatic paid flag |
| Tauri build fails | Rust, C++ tools, WebView2 and Node prerequisites |
