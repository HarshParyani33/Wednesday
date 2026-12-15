use chrono::{DateTime, Utc};

use crate::models::{Priority, PrioritySuggestion, Task};

/// Evaluates tasks and produces user-reviewable priority suggestions.
/// Never mutates task priority directly.
/// Old tasks without deadlines are never promoted to Urgent solely due to age.
pub fn evaluate_backlog_suggestions(tasks: &[Task], now: DateTime<Utc>) -> Vec<PrioritySuggestion> {
    let mut suggestions = Vec::new();

    for task in tasks {
        if matches!(task.status.as_str(), "Completed" | "Archived" | "Blocked") {
            continue;
        }

        let current = Priority::from_str_checked(&task.priority).unwrap_or(Priority::Medium);
        let mut conditions = Vec::new();
        let mut target: Option<Priority> = None;

        // 1. Deadline proximity check
        if let Some(deadline_str) = &task.deadline {
            if let Ok(deadline) = DateTime::parse_from_rfc3339(deadline_str) {
                let hours_left = (deadline.with_timezone(&Utc) - now).num_hours();
                if hours_left <= 24 && current != Priority::Urgent {
                    conditions.push(format!("Deadline is within {hours_left}h"));
                    target = Some(Priority::Urgent);
                } else if hours_left <= 72 && current.weight() < Priority::High.weight() {
                    conditions.push("Deadline is within 3 days".to_string());
                    target = Some(Priority::High);
                }
            }
        }

        // 2. Postponement history check (never escalates to Urgent without deadline)
        if task.postponement_count >= 3 && current == Priority::Low {
            conditions.push(format!(
                "Postponed {} times without progress",
                task.postponement_count
            ));
            if target.is_none() {
                target = Some(Priority::Medium);
            }
        }

        // 3. Inactivity check for Planned/InProgress tasks with no deadline -> max High, never Urgent
        if task.deadline.is_none() && current == Priority::Low {
            if let Ok(updated) = DateTime::parse_from_rfc3339(&task.updated_at) {
                let inactive_days = (now - updated.with_timezone(&Utc)).num_days();
                if inactive_days >= 14 {
                    conditions.push(format!("Inactive for {inactive_days} days"));
                    if target.is_none() {
                        target = Some(Priority::Medium);
                    }
                }
            }
        }

        if let Some(suggested) = target {
            if suggested != current {
                suggestions.push(PrioritySuggestion {
                    id: uuid::Uuid::new_v4().to_string(),
                    task_id: task.id.clone(),
                    task_title: task.title.clone(),
                    current_priority: current.as_str().to_string(),
                    suggested_priority: suggested.as_str().to_string(),
                    explanation: format!(
                        "Suggested raising priority from {} to {} based on: {}.",
                        current.as_str(),
                        suggested.as_str(),
                        conditions.join("; ")
                    ),
                    supporting_conditions: conditions,
                    status: "Pending".to_string(),
                    created_at: now.to_rfc3339(),
                });
            }
        }
    }

    suggestions
}

/// Recommends the single best next task given available time and current energy.
pub fn recommend_next_task<'a>(
    tasks: &'a [Task],
    available_minutes: i32,
    energy: &str,
    now: DateTime<Utc>,
) -> Option<&'a Task> {
    let completed_ids: std::collections::HashSet<&str> = tasks
        .iter()
        .filter(|t| t.status == "Completed")
        .map(|t| t.id.as_str())
        .collect();

    tasks
        .iter()
        .filter(|t| !matches!(t.status.as_str(), "Completed" | "Archived" | "Blocked"))
        .filter(|t| {
            t.depends_on_task_id
                .as_deref()
                .map_or(true, |dep| completed_ids.contains(dep))
        })
        .max_by_key(|t| score_task(t, available_minutes, energy, now))
}

fn score_task(task: &Task, available_minutes: i32, energy: &str, now: DateTime<Utc>) -> i32 {
    let mut score: i32 = match task.priority.as_str() {
        "Urgent" => 40,
        "High" => 30,
        "Medium" => 20,
        _ => 10,
    };

    if task.schedule_bucket.as_deref() == Some("MustDo") {
        score += 25;
    } else if task.schedule_bucket.as_deref() == Some("WouldLikeToDo") {
        score += 10;
    }

    if let Some(est) = task.estimated_minutes {
        if est <= available_minutes {
            score += 15;
        } else {
            score -= 15;
        }
    }

    if task.energy_requirement == energy {
        score += 12;
    } else if energy == "Low" && task.energy_requirement == "High" {
        score -= 20;
    }

    if let Some(deadline_str) = &task.deadline {
        if let Ok(deadline) = DateTime::parse_from_rfc3339(deadline_str) {
            let hours_left = (deadline.with_timezone(&Utc) - now).num_hours();
            if hours_left <= 24 {
                score += 35;
            } else if hours_left <= 72 {
                score += 15;
            }
        }
    }

    if task.postponement_count > 0 {
        score += (task.postponement_count * 3).min(15);
    }

    score
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_task(id: &str, priority: &str, deadline: Option<String>) -> Task {
        Task {
            id: id.to_string(),
            title: format!("Task {id}"),
            description: String::new(),
            instructions: "Open editor and run check".to_string(),
            category_id: None,
            priority: priority.to_string(),
            status: "Planned".to_string(),
            schedule_bucket: Some("MustDo".to_string()),
            deadline,
            planned_date: None,
            estimated_minutes: Some(25),
            energy_requirement: "Medium".to_string(),
            notes: String::new(),
            postponement_count: 0,
            depends_on_task_id: None,
            time_spent_minutes: 0,
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-01T00:00:00Z".to_string(),
            completed_at: None,
            subtasks: Vec::new(),
        }
    }

    #[test]
    fn old_tasks_without_deadlines_never_become_urgent() {
        let now = Utc::now();
        let t = sample_task("1", "Low", None);
        let suggestions = evaluate_backlog_suggestions(&[t], now);
        assert!(suggestions.iter().all(|s| s.suggested_priority != "Urgent"));
    }

    #[test]
    fn imminent_deadline_suggests_urgent() {
        let now = Utc::now();
        let soon = (now + chrono::Duration::hours(6)).to_rfc3339();
        let t = sample_task("2", "Medium", Some(soon));
        let suggestions = evaluate_backlog_suggestions(&[t], now);
        assert_eq!(suggestions.len(), 1);
        assert_eq!(suggestions[0].suggested_priority, "Urgent");
    }
}
