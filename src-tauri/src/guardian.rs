use crate::models::GuardianState;

#[derive(Debug, Clone)]
pub struct GuardianThresholds {
    pub low_memory_enter_mb: u64,
    pub low_memory_exit_mb: u64,
    pub critical_enter_mb: u64,
    pub critical_sustained_samples: u8,
}

impl Default for GuardianThresholds {
    fn default() -> Self {
        Self {
            low_memory_enter_mb: 4096,
            low_memory_exit_mb: 4352, // 256 MB hysteresis
            critical_enter_mb: 2048,
            critical_sustained_samples: 3,
        }
    }
}

/// Evaluates Resource Guardian state transitions with hysteresis and sustained-pressure checks.
pub struct ResourceGuardian {
    thresholds: GuardianThresholds,
    current_state: GuardianState,
    critical_streak: u8,
}

impl ResourceGuardian {
    pub fn new(thresholds: GuardianThresholds) -> Self {
        Self {
            thresholds,
            current_state: GuardianState::Normal,
            critical_streak: 0,
        }
    }

    #[allow(dead_code)]
    pub fn state(&self) -> GuardianState {
        self.current_state.clone()
    }

    pub fn update(&mut self, available_ram_mb: u64) -> GuardianState {
        if available_ram_mb < self.thresholds.critical_enter_mb {
            self.critical_streak = self.critical_streak.saturating_add(1);
            if self.critical_streak >= self.thresholds.critical_sustained_samples {
                self.current_state = GuardianState::Critical;
                return self.current_state.clone();
            }
            self.current_state = GuardianState::LowMemory;
            return self.current_state.clone();
        }

        self.critical_streak = 0;

        match self.current_state {
            GuardianState::Normal => {
                if available_ram_mb <= self.thresholds.low_memory_enter_mb {
                    self.current_state = GuardianState::LowMemory;
                }
            }
            GuardianState::LowMemory | GuardianState::Critical => {
                if available_ram_mb >= self.thresholds.low_memory_exit_mb {
                    self.current_state = GuardianState::Normal;
                }
            }
        }

        self.current_state.clone()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guardian_requires_sustained_critical_samples() {
        let mut g = ResourceGuardian::new(GuardianThresholds::default());
        assert_eq!(g.update(5000), GuardianState::Normal);
        assert_eq!(g.update(1500), GuardianState::LowMemory);
        assert_eq!(g.update(1500), GuardianState::LowMemory);
        assert_eq!(g.update(1500), GuardianState::Critical);
    }

    #[test]
    fn guardian_applies_hysteresis_before_returning_to_normal() {
        let mut g = ResourceGuardian::new(GuardianThresholds::default());
        assert_eq!(g.update(3500), GuardianState::LowMemory);
        assert_eq!(g.update(4150), GuardianState::LowMemory);
        assert_eq!(g.update(4400), GuardianState::Normal);
    }
}
