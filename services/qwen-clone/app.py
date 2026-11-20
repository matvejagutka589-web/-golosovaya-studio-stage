"""Private, self-hosted Qwen3-TTS voice clone inference.

The model weights are stored on this server; visitor audio is never sent to a
third-party inference provider. Only the site's Worker can call this service.
"""

import asyncio
import hmac
import io
import os
import wave
from contextlib import asynccontextmanager

import numpy as np
import soundfile as sf
import torch
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import Response
from qwen_tts import Qwen3TTSModel


MODEL_DIR = os.environ.get("QWEN_MODEL_DIR", "/models/qwen3-tts-base")
SECRET = os.environ.get("INFERENCE_TOKEN", "")
MAX_REFERENCE = 44 + 15 * 24000 * 2
inference_lock = asyncio.Lock()
model = None


@asynccontextmanager
async def lifespan(_app):
    global model
    if len(SECRET) < 32:
        raise RuntimeError("Set a random INFERENCE_TOKEN (at least 32 characters)")
    torch.set_num_threads(min(8, os.cpu_count() or 1))
    model = await asyncio.to_thread(
        Qwen3TTSModel.from_pretrained,
        MODEL_DIR,
        device_map="cpu",
        dtype=torch.float32,
        attn_implementation="sdpa",
        local_files_only=True,
    )
    yield
    model = None


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
async def health():
    return {"ready": model is not None}


def validate_wav(audio: bytes):
    try:
        with wave.open(io.BytesIO(audio), "rb") as wav:
            if (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) != (1, 2, 24000):
                raise ValueError("Нужен моно WAV PCM16 24 кГц.")
            frames = wav.getnframes()
            if not 4 * 24000 <= frames <= 15 * 24000 or len(audio) > MAX_REFERENCE:
                raise ValueError("Образец должен содержать от 4 до 15 секунд речи.")
            return wav.readframes(frames)
    except (EOFError, wave.Error) as error:
        raise ValueError("Повреждённый WAV-образец.") from error


def synthesize(text: str, reference_text: str, reference_pcm: bytes):
    # Full speech/text conditioning retains Russian pronunciation. Speaker
    # embedding only is deliberately disabled: it loses timing and phonemes.
    with torch.inference_mode():
        waves, sample_rate = model.generate_voice_clone(
            text=text,
            language="Russian",
            ref_audio=(np.frombuffer(reference_pcm, dtype="<i2").astype(np.float32) / 32768, 24000),
            ref_text=reference_text,
            x_vector_only_mode=False,
            non_streaming_mode=True,
            max_new_tokens=384,
        )
    if not waves or not len(waves[0]):
        raise RuntimeError("Модель вернула пустое аудио")
    buffer = io.BytesIO()
    sf.write(buffer, waves[0], sample_rate, format="WAV", subtype="PCM_16")
    return buffer.getvalue()


@app.post("/synthesize")
async def create_audio(
    text: str = Form(...),
    referenceText: str = Form(...),
    audio: UploadFile = File(...),
    x_inference_token: str = Header(default=""),
):
    if not hmac.compare_digest(x_inference_token, SECRET):
        raise HTTPException(401, "Unauthorized")
    if not text.strip() or len(text) > 280 or not referenceText.strip() or len(referenceText) > 1800:
        raise HTTPException(400, "Проверь текст и точную расшифровку образца.")
    if not any("а" <= char.lower() <= "я" or char.lower() == "ё" for char in referenceText):
        raise HTTPException(400, "Для русской речи нужен русский текст образца.")
    reference = await audio.read(MAX_REFERENCE + 1)
    try:
        pcm = validate_wav(reference)
    except ValueError as error:
        raise HTTPException(400, str(error)) from error
    if inference_lock.locked():
        raise HTTPException(429, "Модель занята. Повтори запрос после завершения текущей озвучки.")
    async with inference_lock:
        try:
            result = await asyncio.to_thread(synthesize, text, referenceText, pcm)
        except Exception as error:
            # Never echo the model exception: it can include a path or input.
            raise HTTPException(502, "Синтез не завершился. Проверь образец и повтори запрос.") from error
    return Response(result, media_type="audio/wav", headers={"Cache-Control": "no-store"})
