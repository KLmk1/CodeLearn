# Инструкция по развёртыванию CodeLearn

## Требования к серверу

- **Docker** (версия 20+)
- **Docker Compose** (версия 2+)
- Открытый **порт 80** (HTTP)

## Что нужно скопировать на сервер

Скопируй **всю папку** `CodeLearn` на сервер, **исключив** следующие папки:
- `client/node_modules/`
- `client/dist/`
- `backend/node_modules/`

Должна получиться такая структура:
```
CodeLearn/
├── docker-compose.yml
├── nginx/
│   └── nginx.conf
├── backend/
│   ├── Dockerfile
│   ├── Dockerfile.judger
│   ├── package.json
│   ├── package-lock.json
│   └── src/
│       └── ... (весь код бэкенда)
└── client/
    ├── Dockerfile
    ├── package.json
    ├── package-lock.json
    ├── index.html
    ├── public/
    ├── vite.config.js
    └── src/
        └── ... (весь код фронтенда)
```

## Как запустить

1. Зайти в папку проекта:
   ```bash
   cd CodeLearn
   ```

2. Запустить всё одной командой:
   ```bash
   docker compose up -d --build
   ```

3. Готово! Сервис доступен по адресу: `http://<IP-сервера>` (порт 80)

## Что произойдёт автоматически

- Поднимется **PostgreSQL** (данные сохраняются в Docker volume)
- Соберётся и запустится **бэкенд** (API на порту 3000, внутренний)
- Соберётся и запустится **judger** (проверка задач, C++ и Python)
- Соберётся **фронтенд** (Vite → статика) и запустится через **Nginx**
- Nginx проксирует `/api/` → бэкенд, остальное → фронтенд

## Учётные данные по умолчанию

| Роль    | Email             | Пароль     |
|---------|-------------------|------------|
| Учитель | teacher@test.com  | teacher123 |

Пароль студентов по умолчанию: `student123`

## Полезные команды

| Действие | Команда |
|----------|---------|
| Посмотреть логи | `docker compose logs -f` |
| Логи конкретного сервиса | `docker compose logs -f backend` |
| Остановить всё | `docker compose down` |
| Перезапустить | `docker compose restart` |
| Пересобрать и запустить | `docker compose up -d --build` |
| Удалить всё включая БД | `docker compose down -v` |

## ⚠️ Важно

- **Не удаляй volume** (`docker compose down -v`), иначе потеряешь все данные из БД
- Если сервер за NAT/файрволом — открой **порт 80**
- Если нужен HTTPS — потребуется настроить SSL в nginx (сертификат + ключ)
