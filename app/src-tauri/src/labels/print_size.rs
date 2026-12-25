// Windows.Data.Pdf liefert geräteunabhängige Pixel (96 pro Zoll).
// Die Papiermaße dienen nur zur Kontrolle, niemals als Skalierungsfaktor.
#[derive(Clone, Copy)]
pub(super) struct PageSize {
    pub width: f64,
    pub height: f64,
}

impl PageSize {
    pub fn tenths_mm(self) -> (i32, i32) {
        let tenths = |dip: f64| (dip * 254.0 / 96.0).round() as i32;
        (tenths(self.width), tenths(self.height))
    }

    pub fn pixels(self, dpi: (i32, i32), paper: (i32, i32)) -> Option<(i32, i32)> {
        fn axis(dip: f64, dpi: i32, paper: i32) -> Option<i32> {
            if dpi <= 0 || paper <= 0 || !dip.is_finite() || !(0.0..=19_200.0).contains(&dip) {
                return None;
            }
            let pixels = (dip * dpi as f64 / 96.0).round() as i32;
            // Kleine Differenzen durch gerundete Papiermaße sind üblich.
            (pixels > 0 && pixels.abs_diff(paper) as f64 * 25.4 <= 1.5 * dpi as f64)
                .then_some(pixels)
        }
        Some((
            axis(self.width, dpi.0, paper.0)?,
            axis(self.height, dpi.1, paper.1)?,
        ))
    }
}

// Auch bei hoher Druckerauflösung und großen Bögen höchstens 24 Megapixel
// pro Seite rendern. Die Zielgröße auf Papier bleibt unverändert.
pub(super) fn raster_size(width: i32, height: i32) -> (u32, u32) {
    let (w, h) = (width as f64, height as f64);
    let scale = (24_000_000.0 / (w * h))
        .sqrt()
        .min(1.0)
        .min(16_384.0 / w.max(h));
    (
        (w * scale).floor().max(1.0) as u32,
        (h * scale).floor().max(1.0) as u32,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    const A4: PageSize = PageSize {
        width: 210.0 * 96.0 / 25.4,
        height: 297.0 * 96.0 / 25.4,
    };

    #[test]
    fn keeps_true_size_even_with_rounded_paper_and_different_resolutions() {
        assert_eq!(A4.tenths_mm(), (2100, 2970));
        assert_eq!(A4.pixels((600, 300), (4960, 3509)), Some((4961, 3508)));
        let landscape = PageSize {
            width: A4.height,
            height: A4.width,
        };
        assert_eq!(
            landscape.pixels((300, 300), (3508, 2480)),
            Some((3508, 2480))
        );
        assert_eq!(A4.pixels((300, 300), (3508, 2480)), None);
        assert_eq!(A4.pixels((300, 300), (2550, 3300)), None);
        assert_eq!(A4.pixels((0, 300), (0, 3508)), None);
    }

    #[test]
    fn limits_render_memory_for_large_sheets() {
        assert_eq!(raster_size(2480, 3508), (2480, 3508));
        let (w, h) = raster_size(14032, 9922);
        assert!(w * h <= 24_000_000);
        assert!((w as f64 / h as f64 - 14032.0 / 9922.0).abs() < 0.001);
        assert!(raster_size(8, 200_000).1 <= 16_384);
    }
}
