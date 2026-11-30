# Video reference

## Source

- Attached file: `C:\Users\eyadm\OneDrive\Documents\WhatsApp Video 2026-11-30 at 2.13.46 AM.mp4`
- Duration: `19.1 s`
- Resolution: `576 × 1024` (portrait phone recording)
- Role: visual/motion reference for the mobile feel of the HEAVEN remake.

This session could not visually transcribe the frames (the model has no image-input mode), so the authoritative behavior is the shipped implementation described in `interaction-contract.md`. The motion/color sampling below is only a structural cue for re-opening the clip later.

## How to re-inspect the clip

If the session supports image viewing or a multimodal model:

```powershell
Copy-Item "C:\Users\eyadm\OneDrive\Documents\WhatsApp Video 2026-11-30 at 2.13.46 AM.mp4" ".heaven-video-qa.mp4" -Force
python -m http.server 3003 --bind 127.0.0.1
```

Then open `http://localhost:3003/.heaven-video-qa.mp4` in the browser, seek to a timestamp, and screenshot. Remove `.heaven-video-qa.mp4` afterwards; it is a temporary QA copy, not a site asset.

## Motion/color sampling notes

Canvas sampling at low resolution showed:

| Time | Sampled cue | Likely meaning |
| --- | --- | --- |
| `0–6 s` | Stable cool/gray hold | Opening/hero state resting on screen |
| `6–10 s` | Increasing frame difference and darkening | Scroll or transition into deeper sections |
| `10–13 s` | Warm gold/navy shift | Immersive cards / story area |
| `13–16 s` | Strongest dark/gold variation | Join/form or highlighted interaction |
| `16–19 s` | Settling darker frame | End state or final section |

Do not treat this table as a UI transcription. Use it only to confirm that the recording should feel like a slow, continuous phone walkthrough with the floating rail always present.

## What to preserve from the recording

- Portrait-first layout with no sideways motion.
- Calm, slow handoff between sections rather than abrupt jumps.
- Floating navigation visible at the bottom on phones.
- 3D depth visible but never covering text.
- FAQ, form, and support button remain easy to tap.
- Gold/navy rhythm stays consistent with the existing brand.

If the user points to a specific moment in the video, update `interaction-contract.md` with that exact behavior rather than guessing from the sampling table.
