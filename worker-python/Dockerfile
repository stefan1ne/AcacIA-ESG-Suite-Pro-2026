FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_DEFAULT_TIMEOUT=180

# (opzionale) dipendenze OCR/PDF se le stai usando
RUN apt-get update && apt-get install -y --no-install-recommends \
    poppler-utils \
    tesseract-ocr \
    tesseract-ocr-ita \
    tesseract-ocr-eng \
    ghostscript \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .

# pip più robusto: timeout alto + retry
RUN python -m pip install --upgrade pip && \
    pip install --no-cache-dir --retries 10 --timeout 180 -r requirements.txt

COPY worker ./worker

CMD ["python", "-m", "worker.main"]