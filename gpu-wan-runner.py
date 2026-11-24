#!/usr/bin/env python3
"""Golosovaya Wan2.2 genuine image-to-video runner for LOCAL ComfyUI only.

No paid cloud API, tokens, or hidden GPU provisioning. A CUDA-capable device
with the open Wan2.2 TI2V 5B model already installed is required.
DO NOT publish animated historic reconstructions as authentic newsreel.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

MODEL = 'Wan2.2-TI2V-5B'
MAX_DOWNLOAD = 80 * 1024 * 1024
SUPPORTED_HOSTS = ('127.0.0.1', 'localhost', '[::1]')


def local_origin(host, port):
    if host not in SUPPORTED_HOSTS:
        raise ValueError('For privacy and zero unapproved GPU charges, only LOCAL ComfyUI is allowed.')
    port = int(port)
    if not 1024 <= port <= 65535:
        raise ValueError('Invalid ComfyUI port')
    return f'http://{host}:{port}'


def verified_project(base):
    manifest = json.loads((base / 'motion-manifest.json').read_text('utf-8'))
    graph = json.loads((base / 'wan22-api-workflow.json').read_text('utf-8'))
    if (manifest.get('schema') != 'golosovaya-wan-motion-v1'
            or manifest.get('model') != MODEL or manifest.get('studioPaysGpu') is not False):
        raise ValueError('Invalid or unsupported motion manifest')
    image = manifest.get('inputFile')
    if not isinstance(image, str) or not re.fullmatch(r'scene-first-frame\.(?:jpg|png)', image):
        raise ValueError('Unsafe first-frame name')
    path = base / image
    if not path.is_file() or not 1000 <= path.stat().st_size <= 2_000_000:
        raise ValueError('First frame absent or outside 1KB–2MB')
    if not isinstance(graph, dict) or graph.get('55', {}).get('class_type') != 'Wan22ImageToVideoLatent':
        raise ValueError('Workflow must be TRUE first-frame-to-video diffusion')
    if graph.get('55', {}).get('inputs', {}).get('start_image') != ['56', 0]:
        raise ValueError('Model is not conditioned on the uploaded FIRST FRAME')
    if graph.get('56', {}).get('class_type') != 'LoadImage':
        raise ValueError('Missing LoadImage node')
    if graph.get('37', {}).get('inputs', {}).get('unet_name') != 'wan2.2_ti2v_5B_fp16.safetensors':
        raise ValueError('Model mismatch')
    if graph.get('6', {}).get('inputs', {}).get('text') != manifest.get('prompt'):
        raise ValueError('Story prompt altered')
    if graph.get('3', {}).get('inputs', {}).get('seed') != manifest.get('seed'):
        raise ValueError('Scene seed altered')
    if graph.get('58', {}).get('class_type') != 'SaveVideo':
        raise ValueError('Missing actual generated-video output')
    return manifest, graph, path


class NoRedirects(urllib.request.HTTPRedirectHandler):
    """ComfyUI must never redirect the uploaded face or input data to an outside host."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise RuntimeError('ComfyUI redirected to a different URL; denied to protect private scene files')


_LOCAL_HTTP = urllib.request.build_opener(
    urllib.request.ProxyHandler({}), NoRedirects())


def request(url, body=None, content_type=None, timeout=15):
    parsed = urllib.parse.urlsplit(url)
    if (parsed.scheme != 'http' or parsed.hostname not in ('127.0.0.1', 'localhost', '::1')
            or parsed.username or parsed.password or parsed.fragment):
        raise ValueError('Model input must never leave this local ComfyUI runtime')
    headers = {'User-Agent': 'GolosovayaStudio-LocalWan/1.0'}
    if body is not None and content_type:
        headers['Content-Type'] = content_type
    req = urllib.request.Request(url, data=body, headers=headers)
    with _LOCAL_HTTP.open(req, timeout=timeout) as response:
        if int(response.status) != 200:
            raise RuntimeError('ComfyUI returned HTTP ' + str(response.status))
        data = response.read(MAX_DOWNLOAD + 1)
        if len(data) > MAX_DOWNLOAD:
            raise RuntimeError('ComfyUI response exceeds safe size')
        return data


def upload_image(origin, image):
    boundary = 'Golosovaya' + uuid.uuid4().hex
    filename = image.name
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="image"; '
            f'filename="{filename}"\r\nContent-Type: '
            f'{"image/png" if image.suffix == ".png" else "image/jpeg"}\r\n\r\n').encode()
    body += image.read_bytes() + (f'\r\n--{boundary}--\r\n').encode()
    data = json.loads(request(origin + '/upload/image', body,
                              'multipart/form-data; boundary=' + boundary, timeout=60))
    name = data.get('name')
    if not isinstance(name, str) or not re.fullmatch(r'[\w.\- ]{1,180}', name):
        raise RuntimeError('ComfyUI gave an unsafe uploaded image filename')
    return name


def submit(origin, graph):
    payload = json.dumps({'prompt': graph, 'client_id': uuid.uuid4().hex}).encode('utf-8')
    data = json.loads(request(origin + '/prompt', payload, 'application/json', timeout=40))
    pid = data.get('prompt_id')
    if not isinstance(pid, str) or not re.fullmatch(r'[0-9a-f-]{10,80}', pid):
        raise RuntimeError('ComfyUI did not acknowledge video generation: ' + str(data)[:220])
    return pid


def wait_for_result(origin, prompt_id, timeout=1800):
    limit = time.monotonic() + timeout
    while time.monotonic() < limit:
        job = json.loads(request(origin + '/history/' + prompt_id, timeout=20)).get(prompt_id)
        if job:
            if job.get('status', {}).get('status_str') == 'error':
                raise RuntimeError('Wan generation failed: ' + str(job.get('status', {}))[:350])
            outputs = job.get('outputs', {}).get('58', {})
            for kind in ('videos', 'gifs', 'files', 'animated'):
                for media in outputs.get(kind, []):
                    if isinstance(media, dict) and str(media.get('filename', '')).lower().endswith(
                            ('.mp4', '.webm')):
                        return media
            if job.get('status', {}).get('completed'):
                raise RuntimeError('Wan completed but SaveVideo returned no MP4/WebM')
        time.sleep(3)
    raise TimeoutError('Local GPU generation did not finish. Check ComfyUI; never auto-resubmit an unknown job.')


def download_result(origin, item, output):
    name = item.get('filename', '')
    subfolder = item.get('subfolder', '')
    typ = item.get('type', 'output')
    if (not isinstance(name, str) or len(name) > 180 or '/' in name or '\\' in name
            or not isinstance(subfolder, str) or len(subfolder) > 130 or '..' in subfolder
            or not isinstance(typ, str) or typ not in ('output', 'temp')):
        raise ValueError('Invalid generated-video metadata')
    query = urllib.parse.urlencode({'filename': name, 'subfolder': subfolder, 'type': typ})
    output.write_bytes(request(origin + '/view?' + query, timeout=90))
    if not 4000 <= output.stat().st_size <= MAX_DOWNLOAD:
        raise RuntimeError('Generated file has implausible size')


def verify_video(file, minimum=2.0, maximum=6.0):
    p = subprocess.run(['ffprobe', '-v', 'error', '-show_format', '-show_streams',
                        '-of', 'json', str(file)], capture_output=True, text=True, timeout=25,
                       check=True)
    info = json.loads(p.stdout)
    video = next((x for x in info.get('streams', []) if x.get('codec_type') == 'video'), {})
    duration = float(info.get('format', {}).get('duration', 0))
    if video.get('codec_name') != 'h264' or int(video.get('width', 0)) != 720 or \
       int(video.get('height', 0)) != 1280 or not minimum <= duration <= maximum:
        raise ValueError('Expected silent portrait H.264 720x1280, 2–6 seconds')
    return {'seconds': duration, 'width': 720, 'height': 1280, 'codec': 'h264'}


def encode_result(src, final):
    cmd = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-nostdin',
           '-i', str(src), '-vf',
           'fps=24,scale=720:1280:force_original_aspect_ratio=decrease,'
           'pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1',
           '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19',
           '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(final)]
    subprocess.run(cmd, check=True, timeout=180)
    return verify_video(final)



def score_visual_continuity(video):
    """Fast, offline heuristic. Does NOT verify faces or historical facts."""
    cmd = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin',
           '-i', str(video), '-vf', 'fps=6,scale=96:170:flags=fast_bilinear,format=gray',
           '-an', '-sn', '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1']
    out = subprocess.run(cmd, capture_output=True, timeout=35, check=True).stdout
    size = 96 * 170
    if len(out) % size or not 10 <= len(out) // size <= 54:
        raise ValueError('Generated video does not decode into a valid short moving shot')
    frames = [memoryview(out)[i:i + size] for i in range(0, len(out), size)]
    differences = []
    fractions = []
    brightness = []
    for i, current in enumerate(frames):
        brightness.append(sum(current[::8]) / len(current[::8]))
        if i == 0:
            continue
        previous = frames[i - 1]
        diffs = [abs(a - b) for a, b in zip(previous[::8], current[::8])]
        differences.append(sum(diffs) / len(diffs))
        fractions.append(sum(v > 13 for v in diffs) / len(diffs))
    sorted_diff = sorted(differences)
    idx = int(.9 * (len(sorted_diff) - 1))
    p90 = sorted_diff[idx]
    tail = differences[-6:]
    static_tail = len(tail) == 6 and all(x < .45 for x in tail)
    flickers = sum(abs(a - b) > 42 for a, b in zip(brightness, brightness[1:]))
    hard_cuts = sum(x > 60 for x in differences)
    frozen = max(differences) < .04
    score = (min(8.0, p90) * 10
             + min(.2, sorted(fractions)[idx]) * 150
             - flickers * 16
             - hard_cuts * 12
             - (30 if static_tail else 0)
             - (300 if frozen else 0))
    return {'score': round(score, 2), 'p90Motion': round(p90, 3),
            'flickers': flickers, 'hardCuts': hard_cuts,
            'staticTail': static_tail, 'frozen': frozen,
            'notice': 'Heuristic only. Artist must inspect identity, hands and physics.'}

def run_batch(root, args):
    """Validate every job before submitting any GPU work, run serially."""
    batch = json.loads((root / 'wan-batch.json').read_text('utf-8'))
    entries = batch.get('scenes', [])
    if (batch.get('schema') != 'golosovaya-wan-batch-v1'
            or batch.get('studioPaysGpu') is not False
            or not isinstance(entries, list) or not 1 <= len(entries) <= 10):
        raise ValueError('Invalid batch manifest')
    jobs, seen = [], set()
    for entry in entries:
        index = entry.get('index')
        if type(index) is not int or not 0 <= index < 10 or index in seen:
            raise ValueError('Invalid or duplicate scene index')
        seen.add(index)
        prefix, fmt = f'scene-{index+1:02d}', entry.get('format')
        if entry.get('prefix') != prefix or fmt not in ('jpg', 'png'):
            raise ValueError('Invalid scene filename')
        job = root / (prefix + '-job')
        job.mkdir(exist_ok=True)
        if job.is_symlink():
            raise ValueError('Refusing symlink job directory')
        for source, target in [(prefix+'-manifest.json', 'motion-manifest.json'),
                               (prefix+'-graph.json', 'wan22-api-workflow.json'),
                               (prefix+'.'+fmt, 'scene-first-frame.'+fmt)]:
            data = (root / source).read_bytes()
            if len(data) > 2_000_000:
                raise ValueError('Oversized scene input')
            dest = job / target
            if dest.is_symlink():
                raise ValueError('Refusing symlink input')
            dest.write_bytes(data)
        m, _, _ = verified_project(job)
        expected = f'animated-scene-{index+1:02d}.mp4'
        if (m.get('projectId') != batch.get('projectId')
                or m.get('conceptIndex') != batch.get('conceptIndex')
                or m.get('sceneIndex') != index or m.get('outputFile') != expected):
            raise ValueError('Scene identity mismatch')
        runner = job / 'gpu-wan-runner.py'
        if runner.is_symlink():
            raise ValueError('Refusing symlink runner')
        runner.write_bytes(Path(__file__).read_bytes())
        jobs.append((job, expected))
    if not args.dry_run:
        local_origin(args.host, args.port)
    report = []
    for job, expected in jobs:
        cmd = [sys.executable, str(job / 'gpu-wan-runner.py'), '--host', args.host,
               '--port', str(args.port), '--candidates', str(args.candidates)]
        if args.dry_run:
            cmd.append('--dry-run')
        result = subprocess.run(cmd, cwd=job, check=False)
        report.append({'scene': expected, 'status': 'PASS' if result.returncode == 0 else 'FAILED'})
        if result.returncode:
            break  # no automatic resubmission or further quota usage after errors
        if not args.dry_run:
            (root / expected).write_bytes((job / expected).read_bytes())
    (root / 'wan-batch-report.json').write_text(json.dumps(report, indent=2), 'utf-8')
    if len(report) != len(jobs) or any(x['status'] != 'PASS' for x in report):
        raise RuntimeError('Batch stopped; completed outputs preserved')
    print('BATCH VERIFIED', len(report), 'scenes', 'DRY RUN' if args.dry_run else 'LOCAL GPU')
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description='Real image-to-video via self-hosted local Wan2.2 ComfyUI')
    parser.add_argument('--dry-run', action='store_true',
                        help='Validate and write resolved API graph WITHOUT a GPU or ComfyUI')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8188)
    parser.add_argument('--candidates', type=int, choices=[1, 2, 3], default=1,
                        help='Explicitly authorize 1–3 local GPU generations; compare technical quality')

    args = parser.parse_args(argv)
    root = Path(__file__).resolve().parent
    if (root / 'wan-batch.json').is_file():
        return run_batch(root, args)
    manifest, graph, image = verified_project(root)
    graph['56']['inputs']['image'] = image.name
    plan = root / 'wan22-resolved-api.json'
    plan.write_text(json.dumps(graph, ensure_ascii=False, indent=2) + '\n', 'utf-8')
    if args.dry_run:
        print('DRY RUN verified: input=', image.name, 'model=', MODEL,
              'real first-frame node=', graph['55']['inputs']['start_image'],
              'no GPU, no paid API, no submission')
        return 0
    origin = local_origin(args.host, args.port)
    # Only self-hosted local model. Multiple full generations consume the
    # GPU quota, so --candidates 2/3 requires the explicit user's CLI choice.
    print('LOCAL ComfyUI:', origin, 'image:', image.name, 'frames:',
          manifest['frames'], 'candidates authorised:', args.candidates,
          'prompt:', manifest['prompt'][:120])
    graph['56']['inputs']['image'] = upload_image(origin, image)
    candidates = []
    for attempt in range(args.candidates):
        # Reuse same first frame/prompt and vary only the seed, keeping
        # composition consistent across candidate reviews.
        graph['3']['inputs']['seed'] = 1 + (int(manifest['seed']) +
                                            attempt * 19391) % 2147483646
        prompt_id = submit(origin, graph)
        print('WAN REAL DIFFUSION candidate', attempt + 1, 'of', args.candidates,
              'on local GPU. ComfyUI job:', prompt_id)
        result = wait_for_result(origin, prompt_id)
        ext = Path(result['filename']).suffix.lower()
        raw = root / ('golosovaya-wan-raw-' + str(attempt + 1) + ext)
        download_result(origin, result, raw)
        candidate = root / ('wan-candidate-' + str(attempt + 1) + '.mp4')
        try:
            verification = encode_result(raw, candidate)
            motion = score_visual_continuity(candidate)
            print('Candidate', attempt + 1, ':', json.dumps(motion))
            candidates.append({'index': attempt + 1, 'file': str(candidate),
                               'technical': verification, 'motion': motion})
        finally:
            raw.unlink(missing_ok=True)
    if not candidates:
        raise RuntimeError('No valid generated video. Original first frame preserved.')
    good = [c for c in candidates if not c['motion']['frozen']]
    if not good:
        raise RuntimeError('ALL local Wan candidates froze. Review prompt and scene. Nothing imported into Studio.')
    best = max(good, key=lambda c: c['motion']['score'])
    final = root / manifest['outputFile']
    final.write_bytes(Path(best['file']).read_bytes())
    report = {'selectedCandidate': best['index'], 'attempts': len(candidates),
              'selectedTechnical': best['technical'],
              'allCandidates': candidates,
              'verifiedArtisticQuality': False,
              'automaticPaidProviderCharges': False}
    (root / 'wan-candidate-review.json').write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + '\n', 'utf-8')
    print('SELECTED TRUE-GENERATED MP4:', final.name, 'bytes:', final.stat().st_size,
          'candidate:', best['index'], 'technical:', best['technical'])
    print('Visually review ALL candidates before importing into Studio.')
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as ex:
        print('Wan image-to-video: ' + str(ex), file=sys.stderr)
        sys.exit(1)
