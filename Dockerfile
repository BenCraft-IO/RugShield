FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml ./
RUN pip install --no-cache-dir aiogram==3.13.1 fastapi==0.115.6 uvicorn==0.32.1 sqlalchemy==2.0.36 alembic==1.14.0 redis==5.2.1 mnemonic==0.21 cryptography==44.0.0 httpx==0.28.1
COPY . .
CMD ["python3","-m","apps.api.main"]
