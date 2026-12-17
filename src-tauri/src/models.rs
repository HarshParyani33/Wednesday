use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum Priority {
    Low,
    Medium,
    High,
    Urgent,
}

impl Priority {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Low => "Low",
            Self::Medium => "Medium",
            Self::High => "High",
            Self::Urgent => "Urgent",
        }
    }

    pub fn from_str_checked(value: &str) -> Option<Self> {
        match value {
            "Low" => Some(Self::Low),
            "Medium" => Some(Self::Medium),
            "High" => Some(Self::High),
            "Urgent" => Some(Self::Urgent),
            _ => None,
        }
    }

    pub fn weight(&self) -> u8 {
        match self {
            Self::Low => 1,
            Self::Medium => 2,
            Self::High => 3,
            Self::Urgent => 4,
        }
    }
}

#[allow(dead_code)]
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum TaskStatus {
    Inbox,
    Planned,
    InProgress,
    Completed,
    Archived,
    Blocked,
}

#[allow(dead_code)]
impl TaskStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Inbox => "Inbox",
            Self::Planned => "Planned",
            Self::InProgress => "InProgress",
            Self::Completed => "Completed",
            Self::Archived => "Archived",
            Self::Blocked => "Blocked",
        }
    }
}

#[allow(dead_code)]
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum ScheduleBucket {
    MustDo,
    WouldLikeToDo,
    IfIHaveEnergy,
}

#[allow(dead_code)]
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum EnergyLevel {
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Subtask {
    pub id: String,
    pub task_id: String,
    pub title: String,
    pub completed: bool,
    pub sort_order: i32,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub description: String,
    pub instructions: String,
    pub category_id: Option<String>,
    pub priority: String,
    pub status: String,
    pub schedule_bucket: Option<String>,
    pub deadline: Option<String>,
    pub planned_date: Option<String>,
    pub estimated_minutes: Option<i32>,
    pub energy_requirement: String,
    pub notes: String,
    pub postponement_count: i32,
    pub depends_on_task_id: Option<String>,
    pub time_spent_minutes: i32,
    pub created_at: String,
    pub updated_at: String,
    pub completed_at: Option<String>,
    pub subtasks: Vec<Subtask>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskInput {
    pub title: String,
    pub description: Option<String>,
    pub instructions: Option<String>,
    pub priority: Option<String>,
    pub status: Option<String>,
    pub schedule_bucket: Option<String>,
    pub deadline: Option<String>,
    pub planned_date: Option<String>,
    pub estimated_minutes: Option<i32>,
    pub energy_requirement: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTaskInput {
    pub title: String,
    pub instructions: String,
    pub notes: String,
    pub priority: String,
    pub energy_requirement: String,
    pub estimated_minutes: Option<i32>,
    pub planned_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrioritySuggestion {
    pub id: String,
    pub task_id: String,
    pub task_title: String,
    pub current_priority: String,
    pub suggested_priority: String,
    pub explanation: String,
    pub supporting_conditions: Vec<String>,
    pub status: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Goal {
    pub id: String,
    pub title: String,
    pub description: String,
    pub duration_type: String,
    pub target_value: i32,
    pub unit: String,
    pub start_date: Option<String>,
    pub target_date: Option<String>,
    pub completed: bool,
    pub archived: bool,
    pub task_ids: Vec<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateGoalInput {
    pub title: String,
    pub description: String,
    pub duration_type: String,
    pub target_value: i32,
    pub unit: String,
    pub start_date: Option<String>,
    pub target_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Reward {
    pub id: String,
    pub goal_id: Option<String>,
    pub title: String,
    pub description: String,
    pub budget: String,
    pub criteria: String,
    pub claimed: bool,
    pub claimed_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateRewardInput {
    pub goal_id: Option<String>,
    pub title: String,
    pub description: String,
    pub budget: String,
    pub criteria: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPreferences {
    pub theme: String,
    pub onboarding_completed: bool,
    pub widget_always_on_top: bool,
    pub widget_x: Option<i32>,
    pub widget_y: Option<i32>,
    pub launch_on_startup: bool,
}

impl Default for AppPreferences {
    fn default() -> Self {
        Self {
            theme: "dark".into(),
            onboarding_completed: false,
            widget_always_on_top: true,
            widget_x: None,
            widget_y: None,
            launch_on_startup: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Reminder {
    pub id: String,
    pub task_id: Option<String>,
    pub title: String,
    pub kind: String,
    pub trigger_at: String,
    pub recurrence_rule: Option<String>,
    pub snoozed_until: Option<String>,
    pub status: String,
    pub last_fired_at: Option<String>,
    pub created_at: String,
    pub sync_state: String,
    pub last_sync_error: Option<String>,
    pub delivery_state: String,
    pub last_delivery_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ReconcileReport {
    pub synced: usize,
    pub cancelled: usize,
    pub failures: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Reflection {
    pub id: String,
    pub week_start: String,
    pub accomplished: String,
    pub difficult: String,
    pub postponed: String,
    pub worked: String,
    pub improve: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum GuardianState {
    Normal,
    LowMemory,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateReminderInput {
    pub task_id: Option<String>,
    pub title: String,
    pub kind: String,
    pub trigger_at: String,
    pub recurrence_rule: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateReminderInput {
    pub task_id: Option<String>,
    pub title: String,
    pub kind: String,
    pub trigger_at: String,
    pub recurrence_rule: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GuardianSettings {
    pub low_memory_enter_mb: u64,
    pub low_memory_exit_mb: u64,
    pub critical_enter_mb: u64,
    pub critical_sustained_samples: u8,
    pub sample_interval_secs: u64,
}

impl Default for GuardianSettings {
    fn default() -> Self {
        Self {
            low_memory_enter_mb: 1024,
            low_memory_exit_mb: 1280,
            critical_enter_mb: 384,
            critical_sustained_samples: 3,
            sample_interval_secs: 10,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemTelemetry {
    pub available_ram_mb: u64,
    pub total_ram_mb: u64,
    pub memory_load_percent: u32,
    pub process_working_set_mb: f64,
    pub process_private_mb: f64,
    pub guardian_state: GuardianState,
    pub gaming_mode_active: bool,
    pub detected_game_process: Option<String>,
}
