FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 QWEN_MODEL_DIR=/models/qwen3-tts-base HF_HUB_DISABLE_XET=1
WORKDIR /app
RUN pip install --no-cache-dir torch torchaudio --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir qwen-tts==0.1.1 fastapi uvicorn python-multipart soundfile huggingface-hub
RUN python -c "from huggingface_hub import snapshot_download; snapshot_download('Qwen/Qwen3-TTS-12Hz-0.6B-Base', revision='5d83992436eae1d760afd27aff78a71d676296fc', local_dir='/models/qwen3-tts-base', allow_patterns=['*.json','*.txt','*.safetensors'])"
COPY app.py /app/app.py
CMD ["sh", "-c", "exec uvicorn app:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]
