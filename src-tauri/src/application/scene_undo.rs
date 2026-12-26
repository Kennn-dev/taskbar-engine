//! Việc vừa làm trên cảnh mà người dùng còn hoàn tác được.
//!
//! Chỉ giữ **một** việc, trong bộ nhớ: UI chỉ mời hoàn tác việc mới nhất. File của instance
//! (ảnh, storage) được giữ tới khi việc này hết hạn, rồi mới xóa. App bị tắt ngang thì thư
//! mục của instance vừa gỡ còn sót lại, không ai dùng.

use crate::domain::scene::instance::Instance;
use crate::domain::scene::setting_values::SettingValues;
use crate::domain::shared::ids::{InstanceId, SceneId};

#[derive(Debug, Clone, PartialEq)]
pub enum UndoStep {
    Removed {
        scene: SceneId,
        index: usize,
        instance: Instance,
    },
    /// Giá trị trước khi đặt lại mặc định.
    Reset {
        id: InstanceId,
        values: SettingValues,
    },
}

impl UndoStep {
    pub fn instance_id(&self) -> &InstanceId {
        match self {
            Self::Removed { instance, .. } => instance.id(),
            Self::Reset { id, .. } => id,
        }
    }
}
