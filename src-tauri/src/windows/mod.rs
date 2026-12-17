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

pub trait ReminderScheduler: Send + Sync {
    fn register(
        &self,
        reminder_id: &str,
        exe_path: &str,
        local_date: &str,
        local_time: &str,
    ) -> AppResult<()>;
    fn cancel(&self, reminder_id: &str) -> AppResult<()>;
}

pub struct WindowsReminderScheduler;

impl ReminderScheduler for WindowsReminderScheduler {
    fn register(
        &self,
        reminder_id: &str,
        exe_path: &str,
        local_date: &str,
        local_time: &str,
    ) -> AppResult<()> {
        register_scheduled_reminder(reminder_id, exe_path, local_date, local_time)
    }

    fn cancel(&self, reminder_id: &str) -> AppResult<()> {
        cancel_scheduled_reminder(reminder_id)
    }
}

/// Registers a Windows Task Scheduler one-time reminder using `/XML` (locale-independent ISO-8601 `StartBoundary`).
pub fn register_scheduled_reminder(
    reminder_id: &str,
    exe_path: &str,
    local_iso_boundary: &str,
    _unused_time: &str,
) -> AppResult<()> {
    // Clean up any legacy task names to avoid duplicates across upgrades.
    for legacy_prefix in ["Wednesday_Reminder_", "STEPWISE_Reminder_"] {
        let legacy_name = format!("{legacy_prefix}{reminder_id}");
        let _ = std::process::Command::new("schtasks")
            .args(["/Delete", "/F", "/TN", &legacy_name])
            .output();
    }

    let task_name = format!("PACE_Reminder_{reminder_id}");
    let escaped_exe = xml_escape(exe_path);
    let escaped_id = xml_escape(reminder_id);
    let escaped_boundary = xml_escape(local_iso_boundary);

    let xml_content = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-16\"?>\r\n\
         <Task version=\"1.2\" xmlns=\"http://schemas.microsoft.com/windows/2004/02/mit/task\">\r\n\
           <Triggers>\r\n\
             <TimeTrigger>\r\n\
               <StartBoundary>{escaped_boundary}</StartBoundary>\r\n\
               <Enabled>true</Enabled>\r\n\
             </TimeTrigger>\r\n\
           </Triggers>\r\n\
           <Settings>\r\n\
             <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>\r\n\
             <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>\r\n\
             <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>\r\n\
             <StartWhenAvailable>true</StartWhenAvailable>\r\n\
             <WakeToRun>false</WakeToRun>\r\n\
             <ExecutionTimeLimit>PT5M</ExecutionTimeLimit>\r\n\
             <Enabled>true</Enabled>\r\n\
           </Settings>\r\n\
           <Actions Context=\"Author\">\r\n\
             <Exec>\r\n\
               <Command>{escaped_exe}</Command>\r\n\
               <Arguments>--notify {escaped_id}</Arguments>\r\n\
             </Exec>\r\n\
           </Actions>\r\n\
         </Task>\r\n"
    );

    let xml_path = std::env::temp_dir().join(format!("wednesday_task_{reminder_id}.xml"));
    let mut utf16_bytes = Vec::with_capacity(2 + xml_content.len() * 2);
    utf16_bytes.extend_from_slice(&[0xFF, 0xFE]);
    for unit in xml_content.encode_utf16() {
        utf16_bytes.extend_from_slice(&unit.to_le_bytes());
    }
    std::fs::write(&xml_path, utf16_bytes)?;

    let output = std::process::Command::new("schtasks")
        .args([
            "/Create",
            "/F",
            "/TN",
            &task_name,
            "/XML",
            &xml_path.to_string_lossy(),
        ])
        .output();

    let _ = std::fs::remove_file(&xml_path);
    let output = output?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let stdout = String::from_utf8_lossy(&output.stdout);
        return Err(AppError::Windows(format!(
            "schtasks failed: {} {}",
            stderr.trim(),
            stdout.trim()
        )));
    }
    Ok(())
}

fn xml_escape(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

pub fn cancel_scheduled_reminder(reminder_id: &str) -> AppResult<()> {
    for prefix in [
        "PACE_Reminder_",
        "Wednesday_Reminder_",
        "STEPWISE_Reminder_",
    ] {
        let task_name = format!("{prefix}{reminder_id}");
        let output = std::process::Command::new("schtasks")
            .args(["/Delete", "/F", "/TN", &task_name])
            .output()?;
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).to_lowercase();
            let not_found = stderr.contains("cannot find")
                || stderr.contains("does not exist")
                || stderr.contains("not found");
            if !not_found {
                return Err(AppError::Windows(format!(
                    "Failed to cancel scheduled task {task_name}: {}",
                    String::from_utf8_lossy(&output.stderr).trim()
                )));
            }
        }
    }
    Ok(())
}

/// Converts a UTC RFC3339 timestamp to `(YYYY-MM-DDTHH:MM:SS, HH:MM)` in local time for `schtasks /XML`.
pub fn format_trigger_for_schtasks(trigger_at_utc: &str) -> Option<(String, String)> {
    let dt = chrono::DateTime::parse_from_rfc3339(trigger_at_utc).ok()?;
    let local = dt.with_timezone(&chrono::Local);
    Some((
        local.format("%Y-%m-%dT%H:%M:%S").to_string(),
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
         [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('PACE').Show($toast)"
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

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn windows_task_scheduler_registers_and_cancels_xml_task() {
        let id = format!("test_{}", uuid::Uuid::new_v4());
        let (boundary, hm) =
            format_trigger_for_schtasks("2099-12-31T23:59:00Z").expect("valid trigger");
        let exe = std::env::current_exe()
            .expect("current exe")
            .to_string_lossy()
            .to_string();
        register_scheduled_reminder(&id, &exe, &boundary, &hm).expect("register schtasks");
        cancel_scheduled_reminder(&id).expect("cancel schtasks");
    }
}
