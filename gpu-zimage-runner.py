#!/usr/bin/env python3
"""Golosovaya Studio: offline Z-Image-Turbo photo-real scene generator.

Runs ONLY on a user-selected CUDA GPU. Studio has no billing or cloud image
API access. Outputs are AI reconstructions, not genuine archive photographs.
The scoring below filters technical image defects; it cannot judge a face,
historical authenticity, or whether an image is visually exceptional.
"""
import argparse
import json
import pathlib
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent
MANIFEST = ROOT / "studio-gpu-manifest.json"
OUTPUT = ROOT / "studio-gpu-outputs"
MAX_SCENES = 10
MODEL = "Tongyi-MAI/Z-Image-Turbo"


def validate_manifest():
    if not MANIFEST.is_file():
        raise ValueError("Missing studio-gpu-manifest.json.")
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    if data.get("schema") != "studio-gpu-kit-v1" or data.get("model") != MODEL:
        raise ValueError("Unsupported schema/model.")
    if data.get("ownerGpuChargesAuthorized") is not False or data.get("noPaidApi") is not True:
        raise ValueError("This kit may not authorize billable GPU/API requests.")
    scenes = data.get("scenes")
    if not isinstance(scenes, list) or not 1 <= len(scenes) <= MAX_SCENES:
        raise ValueError("Expected 1–10 scenes.")
    seen = set()
    for scene in scenes:
        index = scene.get("index") if isinstance(scene, dict) else None
        if type(index) is not int or not 0 <= index < MAX_SCENES or index in seen:
            raise ValueError("Invalid/repeated scene index")
        seen.add(index)
        if (scene.get("file") != "scene_%02d.png" % (index + 1)
                or not isinstance(scene.get("prompt"), str)
                or not 15 <= len(scene["prompt"]) <= 2500):
            raise ValueError("Invalid scene filename or prompt")
        if type(scene.get("seed")) is not int or not 1 <= scene["seed"] <= 2147483646:
            raise ValueError("Invalid scene seed")
    if data.get("width") != 720 or data.get("height") != 1280:
        raise ValueError("Studio only accepts portrait 720x1280 PNG")
    if data.get("numInferenceSteps") != 9 or data.get("guidanceScale") != 0:
        raise ValueError("Unexpected Z-Image-Turbo inference settings")
    return data, scenes


def score_image(image, other_fingerprints=()):
    """Pillow-only technical QC; no model calls, no GPU, no third-party APIs.

    Evaluate 72x128 portrait samples so the entire first-frame composition
    counts, not blurred letterbox bars. Detect blank, duplicated, heavily
    clipped, flat or heavily underexposed frames conservatively.
    """
    from PIL import ImageOps, ImageStat, ImageFilter

    image = image.convert("RGB")
    small = ImageOps.fit(image, (72, 128))
    gray = small.convert("L")
    stat = ImageStat.Stat(gray)
    brightness = float(stat.mean[0])
    contrast = float(stat.stddev[0])
    hist = gray.histogram()
    total = max(sum(hist), 1)
    almost_black = sum(hist[:8]) / total
    almost_white = sum(hist[248:]) / total
    edge_level = float(ImageStat.Stat(gray.filter(ImageFilter.FIND_EDGES)).mean[0])
    dh = gray.resize((9, 8))
    px = list(dh.getdata())
    fingerprint = "".join("1" if px[y*9+x] > px[y*9+x+1] else "0"
                          for y in range(8) for x in range(8))
    distance = min((sum(x != y for x, y in zip(fingerprint, old))
                    for old in other_fingerprints if isinstance(old, str)
                    and len(old) == 64), default=65)
    flags = []
    if contrast < 9 or almost_black > .96 or almost_white > .96:
        flags.append("flat_or_blank")
    if brightness < 23:
        flags.append("underexposed")
    if brightness > 233:
        flags.append("overexposed")
    if edge_level < 3 and contrast >= 9:
        flags.append("little_visible_detail")
    if distance <= 3 and contrast >= 16 and edge_level >= 3:
        flags.append("near_duplicate_scene")
    critical = ("flat_or_blank" in flags or "near_duplicate_scene" in flags)
    # Heuristic ranking only: intentionally soft pictures need human review.
    score = max(0.0, min(100.0,
        40 + min(30, contrast * .55) + min(18, edge_level * .65)
        - max(0, 30-brightness) * .45
        - max(0, brightness-224) * .5
        - (18 if "little_visible_detail" in flags else 0)
        - (100 if critical else 0)))
    return {"score": round(score, 2), "critical": critical,
            "brightness": round(brightness, 2),
            "contrast": round(contrast, 2),
            "edgeLevel": round(edge_level, 2),
            "duplicateDistance": distance if distance <= 64 else None,
            "fingerprint": fingerprint, "flags": flags,
            "verifiedArtisticQuality": False,
            "verifiedHistoricalAccuracy": False}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Golosovaya local-only high-quality photo stills")
    parser.add_argument("--candidates", type=int, choices=(1, 2, 3), default=1,
                        help="Explicitly authorise 1–3 LOCAL GPU versions of each scene (default 1).")
    parser.add_argument("--dry-run", action="store_true",
                        help="Validate manifest without loading model or using any GPU.")
    args = parser.parse_args(argv)
    data, scenes = validate_manifest()
    if args.dry_run:
        print("DRY RUN: %d scenes, candidate cap %d, no AI requests, no GPU,"
              " no spend" % (len(scenes), args.candidates))
        return 0

    try:
        import torch
        from PIL import Image
        from diffusers import ZImagePipeline
    except ImportError as ex:
        raise SystemExit("Install CUDA PyTorch, Pillow and recent Diffusers first.") from ex
    if not torch.cuda.is_available():
        raise SystemExit("No CUDA GPU; Railway CPU cannot run premium Z-Image.")
    cap = torch.cuda.get_device_properties(0).total_memory / (1024 ** 3)
    print("CUDA GPU:", torch.cuda.get_device_name(0), "%.1f GB" % cap)
    if cap < 14:
        raise SystemExit("VRAM below the conservative 14 GB safety requirement.")
    if not torch.cuda.is_bf16_supported():
        raise SystemExit("GPU does not support the bfloat16 precision required by this kit.")

    OUTPUT.mkdir(parents=True, exist_ok=True)
    shutil.copy2(MANIFEST, OUTPUT / "studio-gpu-manifest.json")
    print("Loading official open Z-Image-Turbo weights; GPU run explicitly authorized.")
    pipe = ZImagePipeline.from_pretrained(
        MODEL, torch_dtype=torch.bfloat16, low_cpu_mem_usage=False
    ).to("cuda")
    report = {"schema": "studio-zimage-scene-qa-v1",
              "candidatesAuthorizedPerScene": args.candidates,
              "model": MODEL, "noPaidApi": True,
              "gpuChargeBilledByStudio": False,
              "notHistoricalArchive": True, "verifiedArtisticQuality": False,
              "scenes": []}
    fingerprints = []
    failures = []
    try:
        for i, scene in enumerate(scenes):
            target = OUTPUT / scene["file"]
            checks = []
            if target.exists():
                try:
                    with Image.open(target) as original:
                        if original.size != (720, 1280):
                            raise ValueError("Wrong dimensions")
                        original.load()
                        q = score_image(original, fingerprints)
                except Exception as ex:
                    raise RuntimeError("Existing %s is damaged: %s."
                                       " Move it aside before retrying." % (target.name, ex))
                if q["critical"]:
                    raise RuntimeError("Existing %s is technically poor. Move it"
                                       " aside before regenerating." % target.name)
                fingerprints.append(q["fingerprint"])
                report["scenes"].append({"index": scene["index"], "file": target.name,
                                         "status": "existing_review_required", "quality": q})
                print("%d/%d: prior %s inspected and preserved"
                      % (i + 1, len(scenes), target.name), flush=True)
                continue

            print("%d/%d: generating up to %d variations for %s" %
                  (i + 1, len(scenes), args.candidates, target.name), flush=True)
            best = None
            for attempt in range(args.candidates):
                seed = 1 + (int(scene["seed"]) + attempt*104729) % 2147483646
                picture = pipe(
                    prompt=scene["prompt"], height=1280, width=720,
                    num_inference_steps=9, guidance_scale=0.0,
                    generator=torch.Generator(device="cuda").manual_seed(seed)
                ).images[0]
                if picture.size != (720, 1280):
                    raise RuntimeError("Model returned an incorrect portrait resolution")
                quality = score_image(picture, fingerprints)
                checks.append({"attempt": attempt+1, "seed": seed,
                               "quality": quality})
                print("  candidate %d/%d: technical score %.2f, flags %s" %
                      (attempt+1, args.candidates, quality["score"],
                       ",".join(quality["flags"]) or "none"), flush=True)
                if not quality["critical"] and (best is None or
                        quality["score"] > best["quality"]["score"]):
                    best = {"image": picture.copy(), "quality": quality,
                            "seed": seed, "attempt": attempt+1}
                del picture
            if best is None:
                failures.append(scene["index"]+1)
                report["scenes"].append({"index": scene["index"], "file": target.name,
                                         "status": "REJECT_all_candidates",
                                         "candidates": checks})
                print("REJECTED SCENE %d: all generated candidates are technically"
                      " blank or near duplicates." % (scene["index"]+1), flush=True)
                continue

            # Atomic output protects against interrupted mobile/offline GPU runs.
            temporary = OUTPUT / ("." + target.name)
            best["image"].save(temporary, format="PNG")
            temporary.replace(target)
            fingerprints.append(best["quality"]["fingerprint"])
            report["scenes"].append({
                "index": scene["index"], "file": target.name,
                "status": "REVIEW_required",
                "selectedCandidate": best["attempt"],
                "selectedSeed": best["seed"],
                "quality": best["quality"], "candidates": checks
            })
            print("  ✓ selected candidate %d, wrote %s. Human review still required."
                  % (best["attempt"], target.name), flush=True)
            del best
    finally:
        del pipe
        torch.cuda.empty_cache()
        (OUTPUT / "studio-image-quality.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    print("Output:", OUTPUT)
    print("Quality report:", OUTPUT / "studio-image-quality.json")
    if failures:
        raise RuntimeError("No suitable still image in scenes %s. Rework the"
                           " prompts or rerun with --candidates 2 or 3."
                           % ", ".join(map(str, failures)))
    print("All scenes technically valid. Inspect all images before animating.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:
        print("Z-Image Studio:", str(error), file=sys.stderr)
        sys.exit(1)
