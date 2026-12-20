FROM python:3.12-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    INSIGHTFACE_HOME=/home/scphoto/.insightface \
    HF_HOME=/home/scphoto/.insightface/hf_cache \
    LD_LIBRARY_PATH=/usr/local/lib/python3.12/site-packages/nvidia/cudnn/lib:/usr/local/lib/python3.12/site-packages/nvidia/cublas/lib:/usr/local/lib/python3.12/site-packages/nvidia/cuda_runtime/lib:/usr/local/lib/python3.12/site-packages/nvidia/cufft/lib:/usr/local/lib/python3.12/site-packages/nvidia/curand/lib

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    g++ \
    libgl1 \
    libglib2.0-0 \
    curl \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd -g 10101 scphoto && useradd -u 10101 -g 10101 -m -s /bin/bash scphoto

WORKDIR /app
COPY face-service/requirements.txt /app/requirements.txt
RUN pip install --upgrade pip && pip install -r /app/requirements.txt

COPY face-service/app.py face-service/vision_taxonomy.py /app/
RUN mkdir -p /home/scphoto/.insightface && chown -R scphoto:scphoto /app /home/scphoto

USER scphoto

EXPOSE 16106

HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=6 \
    CMD curl -fsS http://127.0.0.1:16106/health || exit 1

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "16106", "--workers", "1"]
