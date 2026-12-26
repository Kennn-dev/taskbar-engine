//! Đọc thời gian CPU cộng dồn và bộ nhớ đang dùng của cả máy.

use windows::Win32::Foundation::FILETIME;
use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
use windows::Win32::System::Threading::GetSystemTimes;

use crate::infrastructure::signals::sys_load::CpuTimes;

fn ticks(t: FILETIME) -> u64 {
    u64::from(t.dwHighDateTime) << 32 | u64::from(t.dwLowDateTime)
}

pub fn cpu_times() -> Option<CpuTimes> {
    let (mut idle, mut kernel, mut user) = Default::default();
    // SAFETY: ba con trỏ trỏ tới biến cục bộ còn sống suốt lời gọi.
    unsafe { GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)) }.ok()?;
    Some(CpuTimes {
        idle: ticks(idle),
        // Windows tính cả thời gian rảnh vào `kernel`.
        total: ticks(kernel).saturating_add(ticks(user)),
    })
}

/// Phần bộ nhớ vật lý đang dùng, 0–1.
pub fn memory_used() -> Option<f64> {
    let mut m = MEMORYSTATUSEX {
        dwLength: size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    // SAFETY: `m` còn sống suốt lời gọi và `dwLength` đúng kích thước của nó.
    unsafe { GlobalMemoryStatusEx(&mut m) }.ok()?;
    Some(f64::from(m.dwMemoryLoad) / 100.0)
}
