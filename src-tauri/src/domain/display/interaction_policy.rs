//! Ai được nhận chuột (spec phần tương tác, plan Task 14). Toạ độ là CSS px tính từ góc
//! trên-trái overlay.

use crate::domain::shared::ids::InstanceId;

/// Số vùng nhận click tối đa của một instance (spec phần tương tác).
pub const MAX_HIT_RECTS: usize = 32;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}

/// Một vùng nhận click, luôn có kích thước dương và hữu hạn.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct HitRect {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

impl HitRect {
    /// `None` khi có số không hữu hạn, hoặc `w`/`h` ≤ 0.
    pub fn new(x: f64, y: f64, w: f64, h: f64) -> Option<Self> {
        let finite = [x, y, w, h].iter().all(|v| v.is_finite());
        (finite && w > 0.0 && h > 0.0).then_some(Self { x, y, w, h })
    }

    /// Mép phải và mép dưới là ngoài.
    pub fn contains(&self, p: Point) -> bool {
        p.x >= self.x && p.y >= self.y && p.x < self.x + self.w && p.y < self.y + self.h
    }
}

/// Vùng của một instance đang nhận tương tác. Instance bị tắt tương tác, đang dừng hay
/// đã gỡ thì **không có mặt** trong danh sách; có mặt mà không có rect nghĩa là plugin
/// tạm thời không nhận click.
#[derive(Debug, Clone, PartialEq)]
pub struct InstanceRegions {
    pub id: InstanceId,
    pub rects: Vec<HitRect>,
}

pub struct InteractionPolicy;

impl InteractionPolicy {
    /// `regions` theo thứ tự lớp, phần tử cuối nằm trên cùng.
    ///
    /// Đang giữ nút chuột thì giữ nguyên `current` tới khi nhả (kể cả khi `current` là
    /// `None`: kéo cửa sổ khác ngang qua decor không bị chặn), trừ khi instance đó không
    /// còn nhận tương tác.
    pub fn pick_target(
        p: Point,
        regions: &[InstanceRegions],
        button_down: bool,
        current: Option<&InstanceId>,
    ) -> Option<InstanceId> {
        if button_down {
            return current
                .filter(|id| regions.iter().any(|r| r.id == **id))
                .copied();
        }
        regions
            .iter()
            .rev()
            .find(|r| r.rects.iter().any(|rect| rect.contains(p)))
            .map(|r| r.id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn id(n: u8) -> InstanceId {
        InstanceId::parse(&format!("00000000-0000-4000-8000-0000000000{n:02}")).unwrap()
    }

    fn regions(n: u8, rects: &[(f64, f64, f64, f64)]) -> InstanceRegions {
        InstanceRegions {
            id: id(n),
            rects: rects
                .iter()
                .map(|r| HitRect::new(r.0, r.1, r.2, r.3).unwrap())
                .collect(),
        }
    }

    fn pick(
        p: (f64, f64),
        rs: &[InstanceRegions],
        down: bool,
        current: Option<InstanceId>,
    ) -> Option<InstanceId> {
        InteractionPolicy::pick_target(Point { x: p.0, y: p.1 }, rs, down, current.as_ref())
    }

    #[test]
    fn no_regions_no_target() {
        assert_eq!(pick((5.0, 5.0), &[], false, None), None);
        assert_eq!(pick((5.0, 5.0), &[regions(1, &[])], false, None), None);
    }

    #[test]
    fn inside_targets() {
        let rs = [regions(
            1,
            &[(0.0, 0.0, 4.0, 4.0), (10.0, 10.0, 20.0, 20.0)],
        )];
        assert_eq!(pick((15.0, 15.0), &rs, false, None), Some(id(1)));
        assert_eq!(pick((6.0, 6.0), &rs, false, None), None);
    }

    #[test]
    fn topmost_wins() {
        let rs = [
            regions(1, &[(0.0, 0.0, 10.0, 10.0)]),
            regions(2, &[(5.0, 0.0, 10.0, 10.0)]),
        ];
        assert_eq!(pick((7.0, 5.0), &rs, false, None), Some(id(2)));
        assert_eq!(pick((2.0, 5.0), &rs, false, None), Some(id(1)));
        // Không giữ nút thì `current` không được ưu tiên.
        assert_eq!(pick((7.0, 5.0), &rs, false, Some(id(1))), Some(id(2)));
    }

    #[test]
    fn right_bottom_edges_exclusive() {
        let rs = [regions(1, &[(10.0, 10.0, 20.0, 20.0)])];
        assert_eq!(pick((10.0, 10.0), &rs, false, None), Some(id(1)));
        assert_eq!(pick((29.9, 29.9), &rs, false, None), Some(id(1)));
        assert_eq!(pick((30.0, 15.0), &rs, false, None), None);
        assert_eq!(pick((15.0, 30.0), &rs, false, None), None);
    }

    #[test]
    fn drag_keeps_target_outside() {
        let rs = [
            regions(1, &[(0.0, 0.0, 10.0, 10.0)]),
            regions(2, &[(50.0, 0.0, 10.0, 10.0)]),
        ];
        assert_eq!(pick((500.0, -80.0), &rs, true, Some(id(1))), Some(id(1)));
        assert_eq!(pick((55.0, 5.0), &rs, true, Some(id(1))), Some(id(1)));
        // Plugin gửi `[]` giữa lúc kéo: vẫn giữ tới khi nhả (spec).
        let empty = [regions(1, &[])];
        assert_eq!(pick((5.0, 5.0), &empty, true, Some(id(1))), Some(id(1)));
    }

    #[test]
    fn release_outside_clears() {
        let rs = [regions(1, &[(0.0, 0.0, 10.0, 10.0)])];
        assert_eq!(pick((500.0, 5.0), &rs, false, Some(id(1))), None);
    }

    #[test]
    fn press_started_outside_never_captures() {
        let rs = [regions(1, &[(0.0, 0.0, 10.0, 10.0)])];
        assert_eq!(pick((5.0, 5.0), &rs, true, None), None);
    }

    #[test]
    fn drag_released_when_instance_gone() {
        let rs = [regions(2, &[(0.0, 0.0, 10.0, 10.0)])];
        assert_eq!(pick((5.0, 5.0), &rs, true, Some(id(1))), None);
        assert_eq!(pick((5.0, 5.0), &[], true, Some(id(1))), None);
    }

    #[test]
    fn invalid_rects_rejected() {
        assert!(HitRect::new(0.0, 0.0, 0.0, 5.0).is_none());
        assert!(HitRect::new(0.0, 0.0, 5.0, -1.0).is_none());
        assert!(HitRect::new(f64::NAN, 0.0, 5.0, 5.0).is_none());
        assert!(HitRect::new(0.0, 0.0, f64::INFINITY, 5.0).is_none());
    }
}
