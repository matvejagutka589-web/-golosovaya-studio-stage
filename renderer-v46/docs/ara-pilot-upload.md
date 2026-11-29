# Ara pilot upload

Use only `fix/human-v2-android-pilot`. Upload the exact file `golosovaya-studio-ara-pilot.zip` to repository root, without unpacking or renaming. SHA-256: `63ce75be00f81d325d9e4404d28d1226edde42cec903d0ad43d11e4e343b9562`. Build command must be `npm run build` (Python 3 required when ZIP exists). Build fails closed on archive/source hash mismatch or npm test failure. Verify Cloudflare preview deployment and `/integrated-pilot/motion-report.json` before opening `/video-editor/?araPilot=1`.

Select Human V2, 6 seconds, exact text: `Привет! Это живая мимика и синхронизация губ Голосовой.` Apply. For actual speech test, use the supplied `demo-russian-voice-6s.wav`. The fixed pilot visemes correspond to that recording, not arbitrary speech. Export WebM 720×1280/30 fps. Preview APIs are disabled; server MP4 conversion is not guaranteed. Physical QA and license review before production; do not merge.
