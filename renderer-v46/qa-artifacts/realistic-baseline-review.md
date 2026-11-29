# Realistic 3D baseline review — 2026-11-27

Source: the site's own `MotionOfflineExport`, not an external renderer.
Scenario: a researcher reads a letter in an office and smiles.

## Technical result

- PASS: 720×1280, 30 FPS, 6.000 seconds.
- PASS: VP8 WebM, 180 decoded frames, 180 unique frame hashes.
- PASS: no browser console errors during export.
- PASS: one storyboard identity requested and one pilot GLB loaded.
- First preview after local asset availability: 9.462 seconds.
- Production preview through Cloudflare/Railway: 12.725 seconds.
- Software WebGL export: 351.397 seconds (about 58.6× slower than real time).
- Audio: NOT TESTED in the saved WebM; MP4/AAC conversion needs the protected Studio route.

## Visual review (10-point working scale)

| Criterion | Score | Observation |
| --- | ---: | --- |
| Character realism | 6 | Recognizably realistic human model; still resembles a game character |
| Face quality | 5 | Stable face and eyes, limited skin/hair detail and expression nuance |
| Anatomy | 7 | Credible proportions and grounded feet; shoulders/arms remain somewhat rigid |
| Appearance diversity | NOT TESTED | Only one identity in this baseline |
| Movement | 4 | Stable pose changes, but restrained body acting and facial motion |
| Environment | 5 | Coherent office with PBR surfaces; sparse and visibly reusable set dressing |
| Lighting | 6 | Readable subject separation and shadows; limited cinematic depth |
| Composition | 6 | Clear vertical framing and subtitle safe area |
| Camera dynamics | 5 | Visible reframing without broken cuts; movement remains conservative |
| Scenario match | 7 | Letter, office, reading and closing smile are represented |
| Sound synchronization | NOT TESTED | Saved baseline is silent WebM |
| Smoothness | 8 technical | 180/180 unique frames at declared 30 FPS |
| Visual artifacts | 6 | No blank frames; hands, face and furniture still show synthetic geometry |
| Artistic quality | 5 | Usable as an engineering baseline, not yet premium cinema |
| TikTok suitability | 6 | Correct vertical format and readable captions; acting needs more energy |

There is no preserved comparable realistic video from before this change, so this
report does not claim a strict visual before/after improvement. The measured change
is loader behavior: a one-person storyboard requests one pilot GLB instead of all six.
