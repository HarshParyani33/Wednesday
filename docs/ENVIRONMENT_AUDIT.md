# ENVIRONMENT_AUDIT.md
# Wednesday Workspace — Environment Audit

**Audit Date:** 2026-12-15  
**Project Root:** `H:\StepWise`  
**Operating System:** Windows 10/11 (`win32`)  
**Remote Repository:** `https://github.com/HarshParyani33/Wednesday.git`

---

## 1. Summary

Node.js, npm, npx, Python (3.11 and 3.14), Git, and `winget` are installed and operational. However, **Rust (`rustc`, `cargo`, `rustup`)**, **Tauri CLI (`cargo-tauri`)**, **MSVC C++ Build Tools (`cl.exe`)**, **Ponytail**, **RTK**, and the **`agy` CLI** are **not installed** in the current environment.

Frontend TypeScript/React development, linting, formatting, and Vitest unit/component testing can run immediately. Full native Rust compilation and Tauri 2 Windows bundling require installing Rust and Microsoft Visual Studio C++ Build Tools.

---

## 2. Repositories & Existing Files

| Item | Status | Details |
|---|---|---|
| Local Project Root | Exists | `H:\StepWise` |
| Git Repository | Initialized during bootstrap | `git init -b main` executed in `H:\StepWise` |
| Remote `origin` | Configured | `https://github.com/HarshParyani33/Wednesday.git` (verified empty via `git ls-remote origin`) |
| `Readme.md` | Preserved | Pre-existing user source-of-truth document |
| `SystemRequirements.md` | Preserved | Pre-existing user source-of-truth document (499 lines) |

---

## 3. Development Tools & Runtimes

| Tool | Status | Version | Executable Path | Relevance | Notes |
|---|---|---|---|---|---|
| Node.js | Functional | `v24.11.1` | `C:\Program Files\nodejs\node.exe` | Required | Frontend build, tooling, ESLint, Vitest |
| npm | Functional | `11.6.2` | `C:\Program Files\nodejs\npm.ps1` | Required | Package management and scripts |
| npx | Functional | `11.6.2` | `C:\Program Files\nodejs\npx.ps1` | Required | Running `skills` and local CLI tools |
| Python (`python`) | Functional | `3.11.9` | `C:\Users\Harsh\AppData\Local\Programs\Python\Python311\python.exe` | Useful | Gravitas `doctor.py`, utility scripts |
| Python (`python3`) | Functional | `3.14.2` | `C:\Users\Harsh\AppData\Local\Python\bin\python3.exe` | Useful | Secondary Python launcher |
| Python Launcher (`py`) | Functional | `3.14.2` | `C:\Users\Harsh\AppData\Local\Programs\Python\Launcher\py.exe` | Useful | Windows Python launcher |
| pip | Functional | `24.0` | `C:\Users\Harsh\AppData\Local\Programs\Python\Python311\Scripts\pip.exe` | Optional | Python package installer |
| Git | Functional | `2.52.0.windows.1` | `C:\Program Files\Git\cmd\git.exe` | Required | Version control (`Harsh Paryani <harshparyani68@gmail.com>`) |
| winget | Functional | `v1.30.320` | `C:\Users\Harsh\AppData\Local\Microsoft\WindowsApps\winget.exe` | Useful | Installing missing Windows dependencies |
| `rustc` | **Missing** | — | Not found in PATH or `%USERPROFILE%\.rustup` | **Required for Tauri** | Needed to compile STEPWISE Rust backend |
| `cargo` | **Missing** | — | Not found in PATH or `%USERPROFILE%\.cargo` | **Required for Tauri** | Needed for `cargo fmt`, `cargo clippy`, `cargo test` |
| `rustup` | **Missing** | — | Not found | **Required for Tauri** | Needed to manage Rust toolchains |
| `cargo-tauri` / `tauri` | **Missing** | — | Not found | **Required for Tauri** | Tauri 2 CLI (`@tauri-apps/cli` can be added as npm devDependency) |
| MSVC (`cl.exe`) / VS Build Tools | **Missing** | — | Not found in standard VS paths | **Required for Tauri** | Windows linker and Windows SDK needed by Rust/Tauri |
| WebView2 Runtime | Present (bundled with Windows/apps) | — | System / app-local WebView2 DLLs detected | Required for Tauri | Standard on Windows 11/10 |
| pnpm / yarn / bun | Not installed | — | — | Not needed | `npm` is used |
| `gh` (GitHub CLI) | Not installed | — | — | Optional | Standard `git` HTTPS is available |
| `choco` / `scoop` | Not installed | — | — | Not needed | `winget` is available |

### Global npm packages
- `cloc@2.6.0-cloc` (`C:\Users\Harsh\AppData\Roaming\npm`)
- `vercel@58.1.0` (`C:\Users\Harsh\AppData\Roaming\npm`)

---

## 4. Explicitly Audited Utilities (Ponytail & RTK)

| Utility | Status | Investigation Findings |
|---|---|---|
| **Ponytail** | **Not Installed** | Searched PATH (`Get-Command ponytail`), `%LOCALAPPDATA%`, `%APPDATA%`, `%USERPROFILE%\.cargo\bin`, `%USERPROFILE%\.local\bin`, `npm -g`, and `C:\Program Files`. No executable or package found. |
| **RTK** | **Not Installed** | Searched PATH (`Get-Command rtk`), `%LOCALAPPDATA%`, `%APPDATA%`, `%USERPROFILE%\.cargo\bin`, `%USERPROFILE%\.local\bin`, `npm -g`, and `C:\Program Files`. No executable or package found. |

---

## 5. Antigravity Environment Inventory

- **IDE Installation:** `C:\Users\Harsh\AppData\Local\Programs\Antigravity IDE`
- **App Data Root:** `C:\Users\Harsh\.gemini\antigravity`
- **`agy` CLI:** Not found on `PATH` (Native plugin CLI `agy plugin install` is unavailable via shell).

### Available Subagents (Session)
- `self` (inherits parent configuration)
- `research` (read-only codebase/web research)
- `browser` (Chrome DevTools browser automation)
- `image-generator` (image generation/editing)

### MCP Servers (`%USERPROFILE%\.gemini\antigravity\mcp`)
- `chrome_devtools`
- `StitchMCP`

### Built-in Skills (`%USERPROFILE%\.gemini\antigravity\builtin\skills`)
`agy-customizations`, `antigravity_guide`, `automation`, `conversations`, `document_deliverables`, `generative_ui`, `mcp-app-development`, `migrate-agent-settings`, `migrate-workflows`, `native_swarm`, `native_swarm_coordination`, `native_swarm_sizing`, `permissioned-github`, `plugin`, `run-workflow`, `swarm_monitor`, `swarm_narrator`, `swarm_pane`, `theme`, `ui-plugin-navigation`.

### User-Level `.agents/skills` (`%USERPROFILE%\.agents\skills`)
`hyperframes`, `hyperframes-animation`, `hyperframes-audio`, `hyperframes-cli`, `hyperframes-core`, `hyperframes-creative`, `hyperframes-keyframes`, `hyperframes-registry`, `hyperframes-studio`, `media-use`.

### User-Level `.gemini/antigravity/skills` & `plugins`
- Empty prior to workspace bootstrap.

---

## 6. Recommended Actions for Missing Dependencies

To enable full Rust + Tauri 2 native compilation and Windows installer packaging:

1. **Install Visual Studio Build Tools (Desktop development with C++):**
   ```powershell
   winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
   ```
2. **Install Rust (`rustup`):**
   ```powershell
   winget install Rustlang.Rustup
   ```
   Then restart the terminal and verify `rustc --version` and `cargo --version`.
3. **Install Tauri CLI:**
   Already configured via `@tauri-apps/cli` in `package.json` (or `cargo install tauri-cli --version "^2.0.0"`).
