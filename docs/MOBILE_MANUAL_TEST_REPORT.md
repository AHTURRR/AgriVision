# MOBILE MANUAL TEST REPORT - AgriVision

Tanggal: 2026-09-23  
Tester: QA browser pre-check  
Scope: pre-test melalui browser lokal; belum menggantikan pengujian HP nyata.

## 1. Environment

| Item | Value |
|---|---|
| Development machine | Windows |
| Frontend | React + TypeScript + Vite |
| Test URL | `http://192.168.100.113:3000/` |
| Local server | Vite, host `0.0.0.0`, port `3000` |
| Test browser | Integrated Chromium browser |
| Tested viewport | 360x800, 390x844, 412x915 |
| Real device / OS / browser | Not available in this run |
| Network | Local Wi-Fi interface detected as `192.168.100.113` |

Setup note: `npm install` failed with an `ERESOLVE` peer dependency conflict between Vite 8 and esbuild 0.25. Dependencies were installed locally with `npm install --legacy-peer-deps` for this pre-test. No application source was changed.

## 2. Test Cases

| ID | Feature | Scenario | Expected | Actual | Device | Status | Evidence |
|---|---|---|---|---|---|---|---|
| MOB-001 | Access | Open app over local server | App loads without blank screen | Home rendered successfully | Chromium viewport | PASS | Home screenshot captured |
| MOB-002 | Home | Check header, dashboard, scan CTA, cards, bottom nav | Components readable and touchable | Core Home content rendered | Chromium viewport | PASS | Home accessibility snapshot |
| MOB-003 | Navigation | Open Home, Scan, Detail, Visualization, Education, Account | Navigation does not crash | All five bottom-nav destinations opened; no overflow | Chromium viewport | PASS | Navigation checks |
| MOB-004 to MOB-010 | Camera | Camera permission, capture, lighting, focus, distance | Real camera capture works | Not testable in browser simulation; app displays a static camera image | No real phone | BLOCKED | Requires Android/iOS device |
| MOB-011 to MOB-015 | Upload | JPG, JPEG, PNG, high/low resolution | Valid files preview and continue | No valid local image fixture available in workspace | Chromium viewport | NOT TESTED | Requires image fixture/device gallery |
| MOB-016 | Upload | Select non-image file | File rejected with clear message | `package.json` accepted; preview became a broken image and no validation message appeared | Chromium viewport | FAIL | Reproducible invalid-file defect |
| MOB-017 | AI diagnosis | Scan -> processing -> result -> detail | Loading and detail result are readable | 1.2 s mock processing state reached Detail with symptoms, confidence, limitations, actions, and verification | Chromium viewport | PASS | Detail accessibility snapshot |
| MOB-018 | Low confidence | Use unclear/out-of-dataset image | Warning and non-absolute language shown | No low-confidence path exposed by current mock flow | Chromium viewport | NOT TESTED | Requires supported test image/backend behavior |
| MOB-019 to MOB-021 | Verification | Select Sesuai, Ragu, Beda and reopen detail | Status changes and persistence are clear | Selection and toast work in-session; reload returns to initial state | Chromium viewport | FAIL | Verification state is transient |
| MOB-022 | Education | Module, scroll, detail, quiz | Material and quiz usable | Education destination opened; complete module/quiz flow not executed | Chromium viewport | NOT TESTED | Requires full interaction pass |
| MOB-023 | Visualization | Open charts and check portrait overflow | Chart and labels remain within viewport | Visualization destination opened with no horizontal overflow at tested sizes | Chromium viewport | PASS | Responsive overflow check |
| MOB-024 to MOB-030 | Errors | Refresh, large file, offline, rapid taps, back during processing | Clear recovery and no crash | These cases were not fully exercised; invalid upload is recorded under MOB-016 | Chromium viewport | NOT TESTED | Requires targeted mobile/network pass |
| MOB-031 | Responsive | 360x800, 390x844, 412x915 | No horizontal overflow or clipping | `scrollWidth` did not exceed `clientWidth` at all three sizes | Chromium viewport | PASS | Automated viewport check |

## 3. Bug Reports

### MOB-BUG-001 - Non-image upload is accepted as an image

Environment: Integrated Chromium, local Vite server  
Steps:
1. Open Pindai AI.
2. Choose Galeri.
3. Select `package.json` or another non-image file.

Expected: File is rejected with a clear user-facing message.  
Actual: File is accepted, read as `data:application/json`, assigned to the image preview, and rendered with `naturalWidth: 0`. No error message is shown.  
Severity: Medium  
Frequency: Reproduced once in one attempt  
Possible cause: `ScanScreen` accepts any selected file and calls `FileReader` without checking MIME type, size, or image decode success.  
Evidence: Browser test result recorded during this run; screenshot should be captured on a real device during regression.

### MOB-BUG-002 - Verification state is not retained after reload

Environment: Integrated Chromium, local Vite server  
Steps:
1. Complete a scan.
2. Open Detail.
3. Select `Ragu`.
4. Reload the page.

Expected: The app clearly persists the verification or clearly labels it as session-only.  
Actual: The toast and selected status disappear after reload; app returns to initial Home state.  
Severity: Medium  
Frequency: Reproduced once in one attempt  
Possible cause: Verification is held in component state only; persistence was not observed.  
Evidence: Detail state before reload and Home state after reload.

## 4. Screenshot Evidence

- Home mobile screenshot captured at 360 px viewport during this run.
- Detail diagnosis accessibility snapshot captured after the mock scan.
- Invalid upload preview state was reproduced programmatically; a device screenshot remains required.

## 5. Performance Observations

| Feature | Measurement | Notes |
|---|---:|---|
| Initial DOM content loaded | ~107 ms | Local Chromium, not a real phone measurement |
| Initial load event | ~111 ms | Local Chromium, not a real phone measurement |
| Scan processing to Detail | ~1.2 s | Fixed frontend mock timer; not AI/backend latency |
| Open Scan / Detail / Education | Not timed | Requires dedicated stopwatch pass |

The result must not be interpreted as real AI performance because the current diagnosis flow uses mock data and a fixed delay.

## 6. Usability Observations

- Primary scan action is prominent and understandable from Home.
- Scan screen gives concrete framing, distance, light, and focus guidance.
- Detail screen explicitly says `Indikasi Awal AI (Bukan Vonis Mutlak)` and explains confidence as keyakinan, which reduces the risk of reading it as absolute accuracy.
- Verification controls are visible and have large touch targets.
- Real one-handed use, font readability in sunlight, and comprehension by users with varied digital literacy require HP testing.

## 7. AI Flow Observations

- The end-to-end mock flow works: Scan -> processing -> Detail.
- Detail includes crop, disease indication, confidence, symptoms, limitation, initial actions, and verification.
- Confidence is presented as `Keyakinan`, not as a guaranteed diagnosis.
- Low-confidence behavior and out-of-dataset handling were not available in this run.
- No conclusion about model accuracy or AI effectiveness is made.

## 8. Final Test Summary

Total test cases: 31  
PASS: 6  
FAIL: 4  
BLOCKED: 7  
NOT TESTED: 14

Functional issues:
- Non-image upload is not rejected.
- Verification state is transient after reload.

UI/UX issues:
- No horizontal overflow observed at the three requested viewport sizes.
- External avatar request was blocked by the browser (`ERR_BLOCKED_BY_ORB`); the page remained usable, but the avatar asset should be checked on a real device/network.

Camera issues:
- Real camera, permissions, front/back camera, lighting, and focus remain BLOCKED until HP testing.

AI flow issues:
- Mock diagnosis flow is readable and cautious.
- Low-confidence behavior remains unverified.

Critical bugs:
- None observed in this pre-test.

Recommended fixes:
- Validate MIME type, file size, and decoded image dimensions before accepting gallery input; show a recovery message.
- Persist verification through the intended backend or explicitly communicate session-only behavior.
- Add valid image fixtures and a low-confidence test fixture to automated/manual regression.
- Run the complete test matrix on at least one Android and one iOS device.

## 9. Regression Test List

1. Re-run MOB-016 for invalid extensions, incorrect MIME types, oversized files, and corrupt image contents.
2. Re-run MOB-019 to MOB-021 after persistence is implemented, including reload and reopening Detail.
3. Run MOB-004 to MOB-010 on rear/front cameras under bright, dark, close, distant, focused, blurred, and multi-object conditions.
4. Run MOB-018 with a known low-confidence or out-of-dataset image.
5. Run MOB-024 to MOB-030 with offline mode, refresh during processing, repeated taps, and back navigation.
6. Repeat MOB-031 on physical 360x800, 390x844, and 412x915 devices in portrait mode.
