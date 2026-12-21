//! Liệt kê font family có trên máy bằng `EnumFontFamiliesExW`.

use std::collections::BTreeSet;

use windows::Win32::Foundation::LPARAM;
use windows::Win32::Graphics::Gdi::{
    EnumFontFamiliesExW, GetDC, ReleaseDC, DEFAULT_CHARSET, LOGFONTW, TEXTMETRICW,
};

use crate::application::ports::FontCatalog;

pub struct Win32Fonts;

unsafe extern "system" fn collect(
    lf: *const LOGFONTW,
    _tm: *const TEXTMETRICW,
    _font_type: u32,
    lparam: LPARAM,
) -> i32 {
    // SAFETY: Windows truyền `lf` hợp lệ trong suốt callback; `lparam` là con trỏ tới
    // `BTreeSet` trên stack của `families`, sống lâu hơn lời gọi `EnumFontFamiliesExW`.
    unsafe {
        let names = &mut *(lparam.0 as *mut BTreeSet<String>);
        let face = &(*lf).lfFaceName;
        let len = face.iter().position(|&c| c == 0).unwrap_or(face.len());
        let name = String::from_utf16_lossy(&face[..len]);
        // `@Tên` là bản xoay dọc của cùng font: bỏ.
        if !name.is_empty() && !name.starts_with('@') {
            names.insert(name);
        }
    }
    1
}

impl FontCatalog for Win32Fonts {
    fn families(&self) -> Vec<String> {
        let mut names = BTreeSet::new();
        let lf = LOGFONTW {
            lfCharSet: DEFAULT_CHARSET,
            ..Default::default()
        };
        // SAFETY: DC màn hình lấy và trả trong cùng khối; `lf` và `names` sống suốt lời
        // gọi; callback chỉ ghi vào `names`.
        unsafe {
            let dc = GetDC(None);
            EnumFontFamiliesExW(
                dc,
                &lf,
                Some(collect),
                LPARAM(&mut names as *mut BTreeSet<String> as isize),
                0,
            );
            ReleaseDC(None, dc);
        }
        if names.is_empty() {
            tracing::warn!("không liệt kê được font nào");
        }
        names.into_iter().collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_some_fonts_without_duplicates_or_vertical() {
        let f = Win32Fonts.families();
        assert!(!f.is_empty());
        assert!(f.iter().all(|n| !n.starts_with('@')));
        let mut d = f.clone();
        d.dedup();
        assert_eq!(d.len(), f.len());
    }
}
