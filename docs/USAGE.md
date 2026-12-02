# User Guide

Vesper gives you three scheduling workflows (**Timer**, **Clock**, and **Smart** triggers), paired with six native Windows 11 power actions, a hover-expandable **Floating Pill**, a **60-Second Snooze Overlay**, and a persistent **System Tray** controller.

---

## 1. Power Actions & Force Close

Every tab shares the bottom **Target Action** dock:

| Action | Win32 Behavior |
| :--- | :--- |
| **Shut Down** | Initiates system power-off after acquiring `SE_SHUTDOWN_NAME`. |
| **Restart** | Initiates full system reboot. |
| **Sleep** | Transitions to ACPI suspend / Modern Standby (`SetSuspendState`). |
| **Lock** | Locks the active Windows workstation session immediately (`LockWorkStation`). |
| **Screen** | Powers off attached displays (`SC_MONITORPOWER` off) without ending the session. |
| **Hibernate** | Writes RAM state to disk and powers off (`SetSuspendState` hibernate). |

Toggle **Force Close** (`Terminate hung apps`) if you want **Shut Down** or **Restart** to force unresponsive applications closed rather than waiting on OS close prompts.

---

## 2. Scheduling Modes

### Timer Mode

1. Select a preset pill (`1m`, `15m`, `30m`, `1h`, `2h`) or scroll the mouse wheel directly over **Hours**, **Minutes**, or **Seconds** (hover chevrons also step each unit).
2. Click **Fine** to reveal a precision slider for fine-grained durations (`5s` up to `23h 59m 59s`).
3. Choose a **Target Action** and click **Start Timer**.

### Clock Mode

1. Switch to the **Clock** tab to pick a wall-clock target time (`HH:MM`).
2. Use the quick offset pills (`+1h`, `+2h`, `00:00`, `02:00`, `06:00`) or click **Now** to re-anchor.
3. Vesper displays whether the target falls **Today** or **Tomorrow** along with the exact relative wait time (`in Xh Ym`), then converts it into a synchronized backend countdown when you click **Schedule**.

### Smart Mode (Hardware & Process Watchdog)

Enable one or more autonomous triggers on the **Smart** tab and click **Start Monitor**:

| Trigger Card | Configuration Options | Behavior |
| :--- | :--- | :--- |
| **Network Idle** | **Direction:** `Total`, `Download`, `Upload`<br>**Threshold:** `50 KB/s` – `5 MB/s`<br>**Grace:** `30s` – `10m` | Resets its streak immediately whenever traffic meets or exceeds the threshold; fires once sustained idle time reaches the grace window. |
| **Hardware Load** | **Target:** `CPU`, `GPU`, `Both`<br>**Threshold:** `5%` – `30%`<br>**Grace:** `30s` – `10m` | Uses `sysinfo` CPU usage and Windows PDH `\GPU Engine(*)\Utilization Percentage` telemetry. |
| **App Exit Watchdog** | Searchable list of active `.exe` processes sorted by memory usage | Polls process liveness at `1 Hz` and triggers immediately when the selected executable exits. |

When multiple Smart rules are enabled simultaneously, Vesper displays the closest progress streak and triggers as soon as **any enabled rule** completes its condition.

---

## 3. Floating Pill & 60s Snooze Warning

### Floating Pill (`Ctrl`/Tray/Header Toggle)

- Click the picture-in-picture button in the main header (or **Show Floating Pill** in the tray menu) to open the always-on-top glass capsule (`172 x 42 px`).
- **Drag** anywhere on the pill body to move it around your desktop.
- **Hover** over the capsule to expand quick actions (`+15m`, `Pause`/`Resume`, `Cancel`, and `Expand` back to the main window).

### 60s Shutdown Reminder

When **60s Shutdown Reminder** is enabled in Settings, Vesper surfaces a compact bottom-center overlay above the taskbar when `60` seconds remain (or immediately when a Smart Trigger fires):

- **`Space`** or **`+15m Snooze`**: Delays execution by 15 minutes (`+900s`) and dismisses the overlay.
- **`Escape`** or **`Cancel`**: Aborts the active countdown or monitor and returns to **Idle**.

---

## 4. Preferences & System Tray

Open the gear icon in the main window to configure persistent preferences (saved to `%APPDATA%\com.vesper.powertimer\settings.json`):

- **60s Shutdown Reminder:** Toggle the pre-action snooze dialog on or off. Disabling this executes the selected power action immediately at timer expiration or Smart Trigger completion.
- **Low GPU Mode:** Switches Windows compositing from native Acrylic blur to lightweight DWM chrome-only mode and tones down backdrop effects, helpful on laptops, remote desktop sessions, or GPU-bound workloads.

Clicking the **Minimize** button hides Vesper cleanly into the Windows 11 System Tray, where right-clicking lets you check live countdown status, start `15m` / `30m` / `1h` quick timers, toggle the Floating Pill, cancel an active schedule, or quit the app.
