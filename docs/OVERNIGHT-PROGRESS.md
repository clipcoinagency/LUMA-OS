# Overnight job (started 2026-12-07 ~02:20) — progress log

Request (user, going to sleep): test for errors/bugs and fix; make the app better (small research, maybe one new feature);
make Etsy files + 6–7 listing images + 10 raw screenshots + 1 screen-recording listing video + 1 great marketing video +
7 Pinterest images + 3–4 Pinterest videos + 5–6 Reels videos (agency quality, different from before) + titles/captions/comments
in a phone-friendly copy-paste format (NOT VS Code).

Tools found: ffmpeg with H.264/AAC at `C:/Users/samiu/AppData/Local/Temp/ffm/node_modules/ffmpeg-static/ffmpeg.exe`
(if missing: `npm i ffmpeg-static` in a scratch folder). No python. Playwright + msedge work. Old packs: `etsy-delivery-v2/`,
`promo-video/`. New output goes to `../etsy-delivery-v3/` (never overwrite v1/v2).

Order of work (tick when done; check `git log` + the folders before redoing anything):
- [ ] 1. Bug sweep: unit + svelte-check + build + all e2e + overflow stress → fix → push
- [ ] 2. Research + one new feature (Routines) → tests → push (only merge to main when green)
- [ ] 3. Raw screenshots (10) → `etsy-delivery-v3/raw-screenshots/`
- [ ] 4. Etsy listing images (7) → `etsy-delivery-v3/listing-images/`
- [ ] 5. Pinterest images (7) → `etsy-delivery-v3/pinterest/images/`
- [ ] 6. Videos: listing screen-recording, marketing, Pinterest ×4, Reels ×6 → `etsy-delivery-v3/videos/…`
- [ ] 7. Copy-paste pack (txt + phone-friendly HTML + private artifact link)
- [ ] 8. Etsy delivery files v3 (zips + PDFs)
- [ ] 9. Final summary for the user

Rules: do not recolour or add themes; never fabricate data/claims in marketing copy; keep main green (CI) before merging.
