#!/usr/bin/env python3
"""Studio offline/bring-your-own-GPU Z-Image-Turbo image pack runner.

Run on a machine you control with Nvidia CUDA GPU (~16GB recommended).
First use downloads Apache-2.0 model weights; no pay-per-image API is used.
Studio does not host, pay for, or automatically trigger this worker.
"""
import json
import pathlib
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent
MANIFEST = ROOT / "studio-gpu-manifest.json"
OUTPUT = ROOT / "studio-gpu-outputs"

def main():
    if not MANIFEST.is_file():
        raise SystemExit("Missing studio-gpu-manifest.json in the same folder.")
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    if data.get("schema") != "studio-gpu-kit-v1" or data.get("model") != "Tongyi-MAI/Z-Image-Turbo":
        raise SystemExit("Unsupported manifest schema or model.")
    scenes = data.get("scenes")
    if not isinstance(scenes, list) or not 1 <= len(scenes) <= 10:
        raise SystemExit("Expected 1-10 scene records.")
    indices = set()
    for row in scenes:
        if not isinstance(row, dict) or type(row.get("index")) is not int or not 0 <= row["index"] <= 9:
            raise SystemExit("Invalid scene index.")
        if row["index"] in indices:
            raise SystemExit("Duplicate scene index.")
        indices.add(row["index"])
        expected = "scene_%02d.png" % (row["index"] + 1)
        if row.get("file") != expected or not isinstance(row.get("prompt"), str) or not 15 <= len(row["prompt"]) <= 2500:
            raise SystemExit("Invalid scene file or prompt.")
        if type(row.get("seed")) is not int or not 1 <= row["seed"] <= 2147483646:
            raise SystemExit("Invalid seed.")
    if data.get("width") != 720 or data.get("height") != 1280:
        raise SystemExit("Studio expects 720x1280 source images.")
    try:
        import torch
        from diffusers import ZImagePipeline
    except ImportError as ex:
        raise SystemExit("Install CUDA PyTorch and latest Diffusers. Details in README.txt.") from ex
    if not torch.cuda.is_available():
        raise SystemExit("No CUDA GPU. This is NOT designed for free Railway CPU.")
    cap = torch.cuda.get_device_properties(0).total_memory / (1024 ** 3)
    print("Detected CUDA GPU:", torch.cuda.get_device_name(0), "%.1fGB" % cap)
    if cap < 14:
        raise SystemExit("Conservative safety stop: fewer than 14GB VRAM. Use a GPU with ~16GB; don't risk out-of-memory.")
    if not torch.cuda.is_bf16_supported():
        raise SystemExit("GPU lacks bfloat16 support. Use a compatible Nvidia GPU.")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    # Preserve the exact source manifest in the output set for safe import
    # into the original Studio project; no API token or access code is used.
    shutil.copy2(MANIFEST, OUTPUT / "studio-gpu-manifest.json")
    print("Loading Z-Image-Turbo locally. First use downloads model weights...")
    pipe = ZImagePipeline.from_pretrained(
        "Tongyi-MAI/Z-Image-Turbo",
        torch_dtype=torch.bfloat16,
        low_cpu_mem_usage=False
    ).to("cuda")
    try:
        for i, scene in enumerate(scenes):
            target = OUTPUT / scene["file"]
            if target.exists():
                print("%d/%d: existing %s preserved" % (i + 1, len(scenes), target.name))
                continue
            print("%d/%d: rendering %s" % (i + 1, len(scenes), target.name), flush=True)
            picture = pipe(
                prompt=scene["prompt"],
                height=1280, width=720,
                num_inference_steps=9,
                guidance_scale=0.0,
                generator=torch.Generator(device="cuda").manual_seed(scene["seed"])
            ).images[0]
            # Write to a temporary file, then atomically commit so a crash
            # cannot leave a corrupted but apparently finished scene.
            interim = OUTPUT / ("."+scene["file"])
            picture.save(interim, format="PNG")
            interim.replace(target)
        print("Completed. Review the images before uploading them into Studio.")
        print("Output directory:", OUTPUT)
    finally:
        del pipe
        torch.cuda.empty_cache()

if __name__ == "__main__":
    main()
