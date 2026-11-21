#!/usr/bin/env bash
set -euo pipefail
work=$(mktemp -d)
pid=''
trap 'if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || :; fi; rm -rf "$work"' EXIT
code='TEST_ONLY_access_code_please_do_not_use_live_12345'
port=18777
ffmpeg -hide_banner -loglevel error -y -f lavfi -i color=c=0x142f3b:s=450x800:r=30 -frames:v 1 -update 1 "$work/a.jpg"
ffmpeg -hide_banner -loglevel error -y -f lavfi -i color=c=0x543b23:s=450x800:r=30 -frames:v 1 -update 1 "$work/b.jpg"
ffmpeg -hide_banner -loglevel error -y -f lavfi -i sine=frequency=260:duration=3.1 -c:a pcm_s16le "$work/voice.wav"
cat > "$work/captions.srt" <<'SRT'
1
00:00:00,000 --> 00:00:01,400
Первая сцена

2
00:00:01,450 --> 00:00:02,900
Вторая сцена
SRT
STUDIO_STAGING_ACCESS_CODE="$code" PORT="$port" node server.mjs >"$work/server.log" 2>&1 & pid=$!
for i in {1..50}; do if curl -fsS "http://127.0.0.1:$port/health" >/dev/null; then break; fi; sleep .2; done
curl -fsS "http://127.0.0.1:$port/health"
id="ci-ffmpeg-render-$(date +%s)"
for ix in 0 1; do
  inp="$work/a.jpg"; [[ "$ix" == 1 ]] && inp="$work/b.jpg"
  curl -fsS -X POST -H "X-Video-Access: $code" -H 'Content-Type: image/jpeg' --data-binary "@$inp" "http://127.0.0.1:$port/api/video/render/upload?projectId=$id&kind=clip&conceptIndex=0&index=$ix"
done
curl -fsS -X POST -H "X-Video-Access: $code" -H 'Content-Type: audio/wav' --data-binary "@$work/voice.wav" "http://127.0.0.1:$port/api/video/render/upload?projectId=$id&kind=voice"
curl -fsS -X POST -H "X-Video-Access: $code" -H 'Content-Type: text/plain' --data-binary "@$work/captions.srt" "http://127.0.0.1:$port/api/video/render/upload?projectId=$id&kind=subtitle"
body=$(printf '{"projectId":"%s","sceneCount":2,"conceptIndex":0,"musicMode":"none","subtitles":"simple","subtitleSource":"uploaded","transitionType":"fade","cameraMode":"push","sceneWeights":[0.75,1.25],"script":"Тест субтитров","musicVolume":0.12,"quality":"720p"}' "$id")
curl -fsS -X POST -H "X-Video-Access: $code" -H 'Content-Type: application/json' -d "$body" "http://127.0.0.1:$port/api/video/render/submit"
result=''
for i in {1..100}; do
  result=$(curl -fsS -H "X-Video-Access: $code" "http://127.0.0.1:$port/api/video/render/status?projectId=$id")
  if [[ "$result" == *'"COMPLETED"'* ]]; then break; fi
  if [[ "$result" == *'"FAILED"'* ]]; then cat "$work/server.log"; echo "$result"; exit 1; fi
  sleep 1
done
[[ "$result" == *'"COMPLETED"'* ]] || { echo "$result"; exit 1; }
curl -fsS -H "X-Video-Access: $code" "http://127.0.0.1:$port/api/video/render/file?projectId=$id" -o "$work/final.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate -of compact "$work/final.mp4"
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,codec_name -of csv=p=0 "$work/final.mp4" | grep -Eq '720,1280,h264|h264,720,1280'
ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "$work/final.mp4" | grep -q '^aac$'
ffprobe -v error -select_streams v:0 -show_entries stream=avg_frame_rate -of default=noprint_wrappers=1:nokey=1 "$work/final.mp4" | grep -q '^30/1$'
echo 'REAL FFMPEG RENDER PASS (SRT + crossfade + 30fps)'
