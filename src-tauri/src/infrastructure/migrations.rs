//! Nâng `app-data.json` từ bản cũ lên `SCHEMA_VERSION`, từng bước một.
//!
//! v0: bản dev trước khi có `schemaVersion` (`activeScene`, `settings`).
//! v1: `{ schemaVersion: 1, scenes, active, global }`.

use serde_json::Value;
use thiserror::Error;

use crate::domain::scene::scene_book::SCHEMA_VERSION;

#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum MigrationError {
    #[error("file của bản app mới hơn (schemaVersion {0})")]
    FutureVersion(u64),
    #[error("không phải object JSON, hoặc schemaVersion sai kiểu")]
    Malformed,
}

/// Bước nâng từ phiên bản `i` lên `i + 1` nằm ở `STEPS[i]`.
const STEPS: [fn(Value) -> Result<Value, MigrationError>; SCHEMA_VERSION as usize] = [v0_to_v1];

pub fn version_of(v: &Value) -> Result<u64, MigrationError> {
    let obj = v.as_object().ok_or(MigrationError::Malformed)?;
    match obj.get("schemaVersion") {
        None => Ok(0),
        Some(n) => n.as_u64().ok_or(MigrationError::Malformed),
    }
}

pub fn migrate(mut value: Value) -> Result<Value, MigrationError> {
    let from = version_of(&value)?;
    if from > u64::from(SCHEMA_VERSION) {
        return Err(MigrationError::FutureVersion(from));
    }
    for step in &STEPS[from as usize..] {
        value = step(value)?;
    }
    Ok(value)
}

fn v0_to_v1(mut v: Value) -> Result<Value, MigrationError> {
    let obj = v.as_object_mut().ok_or(MigrationError::Malformed)?;
    if let Some(a) = obj.remove("activeScene") {
        obj.insert("active".into(), a);
    }
    if let Some(g) = obj.remove("settings") {
        obj.insert("global".into(), g);
    }
    obj.insert("schemaVersion".into(), Value::from(1));
    Ok(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn current_version_unchanged() {
        let v = json!({ "schemaVersion": 1, "scenes": [], "active": "x" });
        assert_eq!(migrate(v.clone()).unwrap(), v);
    }

    #[test]
    fn future_version_rejected() {
        let v = json!({ "schemaVersion": 7 });
        assert_eq!(migrate(v), Err(MigrationError::FutureVersion(7)));
        assert_eq!(migrate(json!([1])), Err(MigrationError::Malformed));
        assert_eq!(
            migrate(json!({ "schemaVersion": "1" })),
            Err(MigrationError::Malformed)
        );
    }
}
