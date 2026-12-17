use crate::error::{AppError, AppResult};

pub struct MemorySnapshot {
    pub available_ram_mb: u64,
    pub total_ram_mb: u64,
    pub memory_load_percent: u32,
    pub process_working_set_mb: f64,
    pub process_private_mb: f64,
}

#[cfg(windows)]
pub fn read_memory_snapshot() -> MemorySnapshot {
    use windows::Win32::System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS_EX};
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    use windows::Win32::System::Threading::GetCurrentProcess;

    let mut mem_status = MEMORYSTATUSEX {
        dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };

    let (avail_mb, total_mb, load) = unsafe {
        if GlobalMemoryStatusEx(&mut mem_status).is_ok() {
            (
                mem_status.ullAvailPhys / (1024 * 1024),
                mem_status.ullTotalPhys / (1024 * 1024),
                mem_status.dwMemoryLoad,
            )
        } else {
            (8192, 16384, 50)
        }
    };

    let mut counters = PROCESS_MEMORY_COUNTERS_EX::default();
    let (ws_mb, priv_mb) = unsafe {
        let handle = GetCurrentProcess();
        let cb = std::mem::size_of::<PROCESS_MEMORY_COUNTERS_EX>() as u32;
        if GetProcessMemoryInfo(handle, &mut counters as *mut _ as *mut _, cb).is_ok() {
            (
                counters.WorkingSetSize as f64 / (1024.0 * 1024.0),
                counters.PrivateUsage as f64 / (1024.0 * 1024.0),
            )
        } else {
            (0.0, 0.0)
        }
    };

    MemorySnapshot {
        available_ram_mb: avail_mb,
        total_ram_mb: total_mb,
        memory_load_percent: load,
        process_working_set_mb: ws_mb,
        process_private_mb: priv_mb,
    }
}

#[cfg(not(windows))]
pub fn read_memory_snapshot() -> MemorySnapshot {
    MemorySnapshot {
        available_ram_mb: 8192,
        total_ram_mb: 16384,
        memory_load_percent: 50,
        process_working_set_mb: 35.0,
        process_private_mb: 28.0,
    }
}

/// Detects known high-demand game executables if running on Windows.
#[cfg(windows)]
pub fn detect_running_game(known_processes: &[&str]) -> Option<String> {
    use std::ffi::CStr;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32First, Process32Next, PROCESSENTRY32, TH32CS_SNAPPROCESS,
    };

    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).ok()?;
        let mut entry = PROCESSENTRY32 {
            dwSize: std::mem::size_of::<PROCESSENTRY32>() as u32,
            ..Default::default()
        };

        let mut detected = None;
        if Process32First(snapshot, &mut entry).is_ok() {
            loop {
                let raw_name = CStr::from_ptr(entry.szExeFile.as_ptr())
                    .to_string_lossy()
                    .to_lowercase();
                if known_processes
                    .iter()
                    .any(|target| raw_name == target.to_lowercase())
                {
                    detected = Some(raw_name);
                    break;
                }
                if Process32Next(snapshot, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snapshot);
        detected
    }
}

#[cfg(not(windows))]
pub fn detect_running_game(_known_processes: &[&str]) -> Option<String> {
    None
}

/// Registers a Windows Task Scheduler one-time reminder that runs `stepwise.exe --notify <id>`.
pub fn register_scheduled_reminder(
    reminder_id: &str,
    exe_path: &str,
    local_date: &str,
    local_time: &str,
) -> AppResult<()> {
    let task_name = format!("STEPWISE_Reminder_{reminder_id}");
    let command = format!("\"{exe_path}\" --notify {reminder_id}");
    let output = std::process::Command::new("schtasks")
        .args([
            "/Create", "/F", "/SC", "ONCE", "/TN", &task_name, "/TR", &command, "/SD", local_date,
            "/ST", local_time,
        ])
        .output()?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(AppError::Windows(format!("schtasks failed: {stderr}")));
    }
    Ok(())
}

pub fn cancel_scheduled_reminder(reminder_id: &str) -> AppResult<()> {
    let task_name = format!("STEPWISE_Reminder_{reminder_id}");
    let _ = std::process::Command::new("schtasks")
        .args(["/Delete", "/F", "/TN", &task_name])
        .output()?;
    Ok(())
}

/// Converts a UTC RFC3339 timestamp to local `(MM/DD/YYYY, HH:MM)` for `schtasks.exe`.
pub fn format_trigger_for_schtasks(trigger_at_utc: &str) -> Option<(String, String)> {
    let dt = chrono::DateTime::parse_from_rfc3339(trigger_at_utc).ok()?;
    let local = dt.with_timezone(&chrono::Local);
    Some((
        local.format("%m/%d/%Y").to_string(),
        local.format("%H:%M").to_string(),
    ))
}

/// Displays a native Windows toast notification via PowerShell WinRT toast API.
pub fn show_native_notification(title: &str, body: &str) -> AppResult<()> {
    let safe_title = title.replace('\'', "''");
    let safe_body = body.replace('\'', "''");
    let script = format!(
        "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null; \
         $xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02); \
         $texts = $xml.GetElementsByTagName('text'); \
         $texts.Item(0).AppendChild($xml.CreateTextNode('{safe_title}')) | Out-Null; \
         $texts.Item(1).AppendChild($xml.CreateTextNode('{safe_body}')) | Out-Null; \
         $toast = [Windows.UI.Notifications.ToastNotification]::new($xml); \
         [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('STEPWISE').Show($toast)"
    );

    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(AppError::Windows(format!(
            "Toast notification failed: {stderr}"
        )));
    }
    Ok(())
}
