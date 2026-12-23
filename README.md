<div align="center">
  <img src="docs/banner.png?v=2" width="878" alt="ZoodAI">
  <h1>ZoodAI</h1>
  <p><strong>Work with Codex on Windows. Switch accounts, review project changes and coordinate a team from one workspace.</strong></p>
  <p>Windows 10 / 11 · x64 · Node.js 22.12+ · WebView2</p>
  <p>
    <a href="https://github.com/Amirhosseini-prg/ZoodAI/raw/refs/heads/main/build/ZoodAI.exe"><img src="docs/desktop.svg?v=20" width="224" alt="Download Desktop for Windows"></a>
    &nbsp;
    <a href="https://github.com/Amirhosseini-prg/ZoodAI/raw/refs/heads/main/build/ZoodAI-CLI.exe"><img src="docs/cli.svg" width="224" alt="Download CLI for Windows"></a>
  </p>
  <p><a href="https://github.com/Amirhosseini-prg/ZoodAI/commits/main/">Commit history</a> &nbsp; · &nbsp; <a href="https://github.com/Amirhosseini-prg/ZoodAI/raw/refs/heads/main/build/SHA256SUMS.txt">SHA-256 checksums</a> &nbsp; · &nbsp; <a href="#quick-start">Quick start</a> &nbsp; · &nbsp; <a href="#inside-the-workspace">Workspace</a> &nbsp; · &nbsp; <a href="#team-mode">Team mode</a> &nbsp; · &nbsp; <a href="#build-from-source">Build from source</a></p>
</div>

[![ZoodAI chat in dark mode with grouped actions, a file summary and the optional Workspace panel](docs/screenshots/chat.png?v=2)](docs/screenshots/chat.png?v=2)

<sub>All screenshots use the desktop UI with sample accounts, projects, messages and tool results. Select any image to enlarge it.</sub>

> [!IMPORTANT]
> ZoodAI is an independent client for the Codex app-server. The Windows executables are unsigned and require local installations of Node.js and Codex.

## Requirements

- Windows 10 or 11, x64. .NET Framework 4.8 is recommended.
- [Node.js](https://nodejs.org/) 22.12 or later with `node:sqlite`. Both launchers look for `%ProgramFiles%\nodejs\node.exe`.
- Codex Desktop or a compatible native `codex.exe` on `PATH`. ZoodAI checks version folders under `%LOCALAPPDATA%\OpenAI\Codex\bin` first. A shell wrapper alone will not work.
- [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) for the desktop app.
- Internet access and a supported ChatGPT account for live requests.

## Quick start

1. Download [ZoodAI.exe](https://github.com/Amirhosseini-prg/ZoodAI/raw/refs/heads/main/build/ZoodAI.exe). In the download folder, run `Get-FileHash .\ZoodAI.exe -Algorithm SHA256` in PowerShell and compare the result with the same release’s `SHA256SUMS.txt`.
2. Launch **ZoodAI.exe**. Select the gear at the bottom of the sidebar, choose **Sign in** beside an account, and finish in the browser.
3. Select **Open Workspace** and choose a project folder. Use **New Task** or <kbd>Ctrl</kbd> + <kbd>K</kbd> to start a chat.
4. Check the account in the header and the model and access mode below the message box. Try a first request in **Read only**.

> Find where this project handles keyboard shortcuts. List the relevant files and suggest one test for a missing edge case.

## Accounts and appearance

| Switch accounts from the header | Manage profiles and appearance in Settings |
| :---: | :---: |
| [![Account menu with four profiles and Codex Local](docs/screenshots/accounts.png?v=2)](docs/screenshots/accounts.png?v=2) | [![Settings with System, Light and Dark options and the Add account button](docs/screenshots/settings.png?v=2)](docs/screenshots/settings.png?v=2) |

- **Add account** creates another profile. Select **Sign in** on its row. Each profile has its own sign-in, conversation history and usage limits. You can add more than three profiles.
- **Manage** opens account details and sign-out controls. Select the small ring next to the model to check the active account’s usage, or run `/usage` for all profiles.
- **Retry** restarts an unfinished browser sign-in. **Cancel** clears it without restarting ZoodAI. Pending sign-ins expire after three minutes.
- **Appearance** defaults to **System** and follows Windows theme changes. Choose **Light** or **Dark** to override it. ZoodAI remembers that choice and whether **Chats** and **Tasks** are expanded.

## Inside the workspace

| Project files | Command palette |
| :---: | :---: |
| [![Light theme file browser with search, file filters and attachment buttons](docs/screenshots/files.png?v=2)](docs/screenshots/files.png?v=2) | [![Command palette filtered to project-related commands](docs/screenshots/commands.png?v=2)](docs/screenshots/commands.png?v=2) |

| To do this | Use |
| --- | --- |
| Resume a conversation | **Chats** lists conversations for the selected profile. Use the magnifier to search. |
| Browse local Codex sessions by project | Expand a folder under **Tasks**. Select a session to preview it. |
| Open commands | Press <kbd>Ctrl</kbd> + <kbd>/</kbd> or type `/` in an empty message box. |
| Browse or attach project files | Open **Files** in the header or use `/files`. Select **+** beside a text file to include it in chat. |
| Review tool output | Expand an **actions** row, then a command. The collapsed row still shows how many actions failed. |
| Review progress and edits | Select **Task details** at the right of the chat header. The optional **Workspace** panel shows the goal, recent actions and changes recorded in this chat. Select an entry to jump to its log. |
| Run a local command | Open **Terminal** or use `/terminal`, then choose PowerShell or CMD. Each command runs in a separate process and requires **Full access**. |

### Attachments and languages

Select **+**, drop files onto the message box, or paste images. You can attach multiple images in one message, up to **20 MiB combined** across all attachments. Select a thumbnail to preview it, click the image to zoom, or use **×** to remove one attachment before sending. You can send images without a text prompt.

ZoodAI includes the contents of text attachments in the prompt. It does not automatically extract text from arbitrary binary files. Persian messages use the bundled Vazirmatn font and support right-to-left text alongside English and code.

### Skills and plugins

Open **Skills** in the sidebar, use the sparkle button beside the message box, or run `/skills` or `/plugins`. Search for entries and select the ones to include in your request. Select a tag to remove it before sending.

On startup, ZoodAI discovers installed Codex plugins, copies enabled local package versions into each profile cache and updates a managed section of each profile’s `config.toml`. User skill directories can be linked through Windows junctions. Changes inside linked directories affect the original skills. Restart after changing local packages, then refresh the project catalog.

Cloud integrations require installation, permission and authentication for the selected account. **Unavailable** means Codex has the integration but the current profile lacks it.

### History and access

New chats start in **Read only**. To allow edits, select the access control below the message box and choose **Enable full access**. ZoodAI remembers the choice for that chat, account and project folder across restarts. To revoke it, reopen the chat and select **Read only**.

> [!WARNING]
> **Full access** permits commands, network access and edits outside the project folder with your Windows user’s permissions. The agent can act without asking before each command. Enable it only for trusted work.

**Codex Local** uses the original Codex account. Open a local session and select **Continue in ZoodAI** to resume a supported thread. Avoid running the same thread in both clients at once.

**MCP** opens shared notes and connection status. All profiles can access the same note. Keep credentials and sensitive information out of it.

## Team mode

Give one prompt to a leader and follow each member’s work in its own chat. The leader assigns a task and an available model to each member, then summarizes the results.

| Set up a team | Follow the work |
| :---: | :---: |
| [![New team dialog with one leader, two members and a single prompt](docs/screenshots/team.png?v=2)](docs/screenshots/team.png?v=2) | [![Team activity showing the leader and each member’s assignment, model and status](docs/screenshots/activity.png?v=2)](docs/screenshots/activity.png?v=2) |

1. Open a project and sign in to at least two distinct ZoodAI accounts. Each needs an available model and remaining usage. **Codex Local** is separate from the team profiles.
2. Select **Team** in the sidebar or type `/team`. Choose **Leader** and **Leader model**. Set **Count** to the number of members *in addition to* the leader, then check the accounts you want.
3. Enter **Prompt for the leader** and choose **Start team**. For a leader and two members, try the example below.
4. Reopen **Team** to see assignments, select a participant to open their chat, or use **Stop team**. The leader’s chat contains the final summary.

> Review project search. Have one member check keyboard accessibility and another look for missing tests. Summarize the highest-priority fixes.

The leader stays read-only. Members start read-only unless you select **Allow full access for member chats**. Members work concurrently in the same folder, so give them separate files to edit. Only one team can run at a time. Team activity lasts for the current app session, and each chat remains in its account’s history.

## Terminal

The standalone CLI has its own history, separate from desktop chats. From the repository root, run either command in PowerShell. If you downloaded the CLI separately, use `.\ZoodAI-CLI.exe` in the download folder.

```powershell
.\build\ZoodAI-CLI.exe --help
.\build\ZoodAI-CLI.exe --account 1
```

| Command | Action |
| --- | --- |
| `/login 1`, `/cancel 1`, `/switch 2` | Sign in, cancel a pending login or select a profile |
| `/usage`, `/refresh` | Check usage and refresh account status |
| `/projects`, `/project 1` | List projects and select one by number |
| `/new`, `/history`, `/open 1` | Start, list or resume CLI chats |
| `/access read`, `/access full` | Change the current chat’s permissions |
| `/stop`, `/help` | Interrupt a response or list commands |

## Build from source

Use Windows PowerShell with Node on PATH and the .NET Framework x64 compiler at `%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`. The UI assets and WebView2 libraries are included. A normal build needs no npm install.

```powershell
git clone https://github.com/Amirhosseini-prg/ZoodAI.git
Set-Location ZoodAI
powershell -NoProfile -ExecutionPolicy Bypass -File .\build.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\tests\verify-build.ps1
```

The build stages files in a temporary directory, compiles the desktop host, bundles the app, and writes both launchers and fresh checksums to **build/**. Rebuilds can have different hashes because the compiler and ZIP archive include build metadata.

To regenerate the prepackaged icons, fonts and Markdown dependencies, run `npm ci --ignore-scripts` followed by `npm run assets` before building.

### Tests

```powershell
npm test
node .\tests\agent-test.cjs
```

`npm test` uses simulated accounts to check profile isolation, login recovery, multi-image messages, saved permissions, streaming and team coordination. `agent-test.cjs` runs the installed Codex app-server against a local mock model. It enables full access for a temporary project and writes a small proof file there. Neither command needs a paid model call. The build verification script checks executable hashes and compares the embedded files with the source tree.

## Repository layout

| Path | Contents |
| --- | --- |
| `build/` | Locally built Windows executables and SHA-256 manifest |
| [src/Launcher.cs](src/Launcher.cs) | Extracts the embedded bundle and starts the desktop host or CLI |
| [src/Host.cs](src/Host.cs) | Windows Forms and WebView2 host |
| [src/app/](src/app/) | Node service, Codex bridge, profiles, team coordination, workspace, history, extensions, MCP notes and CLI |
| [src/app/ui/](src/app/ui/) | Desktop interface, styles, icons, fonts and Markdown rendering |
| [src/vendor/](src/vendor/) | WebView2 assemblies, loader and notices |
| [docs/screenshots/](docs/screenshots/) | Desktop UI examples with sample data |
| [tests/](tests/) | Local checks and bundle verification |

## Data and troubleshooting

The desktop host starts a loopback HTTP service with a per-launch token. Prompts, attached content and tool results may be transmitted to Codex or requested integrations. Local files can include unencrypted conversation history, attachments and login credentials. Never publish your runtime data.

| Location | Purpose |
| --- | --- |
| `%LOCALAPPDATA%\TrioDesk\data` | Profile homes, authentication, history, per-chat permissions, appearance and shared notes |
| `%LOCALAPPDATA%\ZoodAI` | Extracted client versions and WebView2 data |
| `%USERPROFILE%\.codex` | Original Codex installation data, plugins, skills and sessions |
| `%TEMP%\zoodai-images` | Temporary image files, normally removed after a completed turn |

If startup fails, check `node --version`, the Node installation path, WebView2 and the location of codex.exe. If history is missing, verify the original project path and local Codex profile. If a tool is unavailable, check the selected profile's sign-in and integration permissions. Usage limits are enforced by the service.

When reporting a problem, include Windows, Node and Codex versions and redacted steps to reproduce it. Do not attach profile directories, session files or authentication details.

## Third-party notices

See [UI dependency licenses](src/app/Third-party.txt), the [WebView2 license](src/vendor/LICENSE.txt) and [WebView2 notices](src/vendor/NOTICE.txt). No separate open-source license has been specified for ZoodAI itself.
