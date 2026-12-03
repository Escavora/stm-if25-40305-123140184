# Changelog

All notable changes to Tugas 3 (Respiratory Tracking) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `2026-12-03 10:43 WIB` — The chart marks each counted breath, and the page shows the peak count, the median breath interval, the seconds of data collected and a rate computed without preprocessing (9a89ff4, @Escavora)
- `2026-12-02 18:24 WIB` — The breathing rate is now computed from the time between breaths and shown as the median of the last five readings; no number is shown when too few breaths are found, their spacing is uneven, or the rate falls outside 6–30 per minute (f0ce6af, @Escavora)
- `2026-12-02 18:14 WIB` — Both methods now clean the breathing signal before the rate is computed: it is smoothed onto an even time grid, the slow drift is removed, and only breathing-speed movement is kept (fc3cb05, @Escavora)
- `2026-11-28 23:07 WIB` — Method A blurs and equalizes each frame before tracking, with on-screen switches to turn each step off for comparison (#4, @Escavora)
- `2026-11-28 22:27 WIB` — "Ulangi pengukuran" button that clears the signal and rate and starts a fresh measurement without turning the camera off (#3, @Escavora)
- `2026-11-28 20:50 WIB` — Live webcam app that tracks the rise and fall of the shoulders, with a switch between a classical method (A) and a pose method (B), a scrolling breathing-signal chart, and a breathing-rate readout (#1, @Escavora)
- `2026-11-28 20:50 WIB` — Self-hosted interface fonts, so the page loads no third-party font server (#1, @Escavora)

### Changed

- `2026-12-03 10:43 WIB` — The raw and processed signals are drawn in separate lanes instead of on top of each other (b7f8938, @Escavora)
- `2026-12-03 09:04 WIB` — The breathing rate is rejected less often: smaller breaths still count when one movement spike is in the window, and normal variation in breath spacing is accepted (3658122, @Escavora)
- `2026-12-03 09:04 WIB` — The last breathing rate stays on screen until three readings in a row fail, and the status line says why a reading failed (905f020, @Escavora)
- `2026-12-02 20:54 WIB` — The unit under the breathing rate now reads "napas/menit (bpm)" (5e2b90e, @Escavora)
- `2026-12-02 19:02 WIB` — The breathing rate now uses the last 30 seconds of signal and appears after 20 seconds instead of 58; the window length in the page text follows the setting (fac0cac, @Escavora)
- `2026-12-02 18:54 WIB` — The "Panduan" dialog lists the box-dragging step only while Method A is active (acd6a65, @Escavora)
- `2026-12-02 18:51 WIB` — The video and the breathing chart now fit on one screen without scrolling; the "Sebelum mulai" notes moved into a dialog opened by a "Panduan" button in the header (6980cee, @Escavora)
- `2026-12-02 18:32 WIB` — The breathing rate now uses the last 60 seconds of signal, appears once the full window is collected, and updates every 2 seconds; the chart and page text show 60 seconds (918b7f6, @Escavora)
- `2026-11-28 22:13 WIB` — Method A tracks points inside the dragged shoulder box with optical flow, keeps the signal continuous when points are re-seeded, and rejects boxes taller than 120 px (#2, @Escavora)
- `2026-11-28 22:13 WIB` — Method B measures shoulder height relative to the nose and scaled by shoulder width, so head movement and seating distance affect the signal less (#2, @Escavora)

### Fixed

- `2026-12-02 20:42 WIB` — The breathing rate is cleared when the shoulders are not tracked, instead of staying on screen next to the "not detected" message (bda26da, @Escavora)

[Unreleased]: https://github.com/Escavora/stm-if25-40305-123140184/commits/main/03_respiratory_tracking
