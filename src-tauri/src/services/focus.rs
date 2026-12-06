use crate::json_io::write_json_atomic;
use crate::services::notes::AppError;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};
use uuid::Uuid;

const MAX_SESSIONS: usize = 5000;

fn app_error(code: &str, message: impl Into<String>) -> AppError {
    AppError {
        code: code.to_string(),
        message: message.into(),
        details: Default::default(),
    }
}

/// 一段已完成的专注会话。
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FocusSession {
    pub id: String,
    /// 专注的标题（课程名 / 待办名 / 自定义）
    pub title: String,
    /// 实际专注时长（秒）
    pub seconds: i64,
    /// 开始时刻
    pub started_at: DateTime<Utc>,
    /// 结束时刻
    pub ended_at: DateTime<Utc>,
    /// 目标时长（分钟），0 表示自由计时
    #[serde(default)]
    pub target_minutes: i64,
    /// 关联对象类型：course / todo / free
    #[serde(default = "default_kind")]
    pub kind: String,
}

fn default_kind() -> String {
    "free".to_string()
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusSessionInput {
    pub title: String,
    pub seconds: i64,
    pub started_at: DateTime<Utc>,
    pub ended_at: DateTime<Utc>,
    #[serde(default)]
    pub target_minutes: i64,
    #[serde(default = "default_kind")]
    pub kind: String,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct FocusFile {
    #[serde(default)]
    sessions: Vec<FocusSession>,
}

struct FocusStore {
    root: PathBuf,
}

impl FocusStore {
    fn new(data_dir: &Path) -> Self {
        Self {
            root: data_dir.to_path_buf(),
        }
    }

    fn path(&self) -> PathBuf {
        self.root.join("focus.json")
    }

    fn load(&self) -> Result<FocusFile, AppError> {
        let path = self.path();
        if !path.exists() {
            return Ok(FocusFile::default());
        }
        let bytes = fs::read(&path)?;
        match serde_json::from_slice::<FocusFile>(&bytes) {
            Ok(file) => Ok(file),
            Err(error) => {
                eprintln!("focus.json is corrupt ({error}); starting with defaults");
                Ok(FocusFile::default())
            }
        }
    }

    fn save(&self, file: &FocusFile) -> Result<(), AppError> {
        fs::create_dir_all(&self.root)?;
        let path = self.path();
        if path.exists() {
            let _ = fs::copy(
                &path,
                PathBuf::from(format!("{}.bak", path.to_string_lossy())),
            );
        }
        write_json_atomic(&path, file)
    }
}

pub struct FocusState {
    inner: Mutex<FocusStore>,
}

impl FocusState {
    pub fn new(data_dir: PathBuf) -> Self {
        Self {
            inner: Mutex::new(FocusStore::new(&data_dir)),
        }
    }

    pub fn rebind(&self, data_dir: &Path) {
        if let Ok(mut guard) = self.inner.lock() {
            *guard = FocusStore::new(data_dir);
        }
    }

    pub fn list(&self) -> Result<Vec<FocusSession>, AppError> {
        let guard = self
            .inner
            .lock()
            .map_err(|_| app_error("focusLock", "专注数据被占用"))?;
        let mut sessions = guard.load()?.sessions;
        sessions.sort_by(|a, b| b.started_at.cmp(&a.started_at));
        Ok(sessions)
    }

    pub fn add(&self, input: FocusSessionInput) -> Result<FocusSession, AppError> {
        let title = input.title.trim();
        if title.is_empty() {
            return Err(app_error("focusTitleEmpty", "专注标题不能为空"));
        }
        if input.seconds <= 0 {
            return Err(app_error("focusSecondsInvalid", "专注时长必须大于 0"));
        }
        if input.ended_at < input.started_at {
            return Err(app_error("focusTimeInvalid", "结束时刻不能早于开始时刻"));
        }

        let guard = self
            .inner
            .lock()
            .map_err(|_| app_error("focusLock", "专注数据被占用"))?;
        let mut file = guard.load()?;
        let session = FocusSession {
            id: Uuid::new_v4().to_string(),
            title: title.chars().take(200).collect(),
            seconds: input.seconds,
            started_at: input.started_at,
            ended_at: input.ended_at,
            target_minutes: input.target_minutes.max(0),
            kind: if input.kind.is_empty() {
                "free".to_string()
            } else {
                input.kind
            },
        };
        file.sessions.push(session.clone());
        if file.sessions.len() > MAX_SESSIONS {
            let excess = file.sessions.len() - MAX_SESSIONS;
            file.sessions.drain(0..excess);
        }
        guard.save(&file)?;
        Ok(session)
    }

    pub fn remove(&self, id: &str) -> Result<(), AppError> {
        let guard = self
            .inner
            .lock()
            .map_err(|_| app_error("focusLock", "专注数据被占用"))?;
        let mut file = guard.load()?;
        let before = file.sessions.len();
        file.sessions.retain(|session| session.id != id);
        if file.sessions.len() == before {
            return Err(app_error("focusNotFound", format!("专注记录 {id} 不存在")));
        }
        guard.save(&file)
    }

    pub fn clear(&self) -> Result<(), AppError> {
        let guard = self
            .inner
            .lock()
            .map_err(|_| app_error("focusLock", "专注数据被占用"))?;
        guard.save(&FocusFile::default())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn temp_dir(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("deskmate-focus-test-{}-{}", name, Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn input(title: &str, seconds: i64) -> FocusSessionInput {
        FocusSessionInput {
            title: title.to_string(),
            seconds,
            started_at: Utc.with_ymd_and_hms(2026, 1, 5, 8, 0, 0).unwrap(),
            ended_at: Utc.with_ymd_and_hms(2026, 1, 5, 8, 25, 0).unwrap(),
            target_minutes: 25,
            kind: "course".to_string(),
        }
    }

    #[test]
    fn adds_and_lists_sessions() {
        let dir = temp_dir("list");
        let state = FocusState::new(dir.clone());
        assert!(state.list().unwrap().is_empty());

        let session = state.add(input("高数", 1500)).unwrap();
        assert_eq!(session.title, "高数");
        let sessions = state.list().unwrap();
        assert_eq!(sessions.len(), 1);
        assert_eq!(sessions[0].id, session.id);

        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn rejects_empty_title_and_nonpositive_seconds() {
        let dir = temp_dir("invalid");
        let state = FocusState::new(dir.clone());
        assert!(state.add(input("", 60)).is_err());
        assert!(state.add(input("x", 0)).is_err());
        assert!(state.add(input("x", -1)).is_err());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn removes_and_clears_sessions() {
        let dir = temp_dir("remove");
        let state = FocusState::new(dir.clone());
        let a = state.add(input("A", 60)).unwrap();
        let b = state.add(input("B", 120)).unwrap();
        assert_eq!(state.list().unwrap().len(), 2);

        state.remove(&a.id).unwrap();
        assert_eq!(state.list().unwrap().len(), 1);
        assert!(state.remove(&a.id).is_err());
        state.remove(&b.id).unwrap();
        assert!(state.list().unwrap().is_empty());

        state.add(input("C", 60)).unwrap();
        state.clear().unwrap();
        assert!(state.list().unwrap().is_empty());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn persists_across_rebind() {
        let dir = temp_dir("persist");
        let state = FocusState::new(dir.clone());
        state.add(input("持久", 600)).unwrap();

        let reopened = FocusState::new(dir.clone());
        assert_eq!(reopened.list().unwrap().len(), 1);
        fs::remove_dir_all(dir).unwrap();
    }
}
