# Backend CodeLearn

Каркас backend для платформы с задачами по программированию. Структура ориентирована на локальную разработку сейчас и простой перенос на школьный сервер позже, когда он станет доступен.

## Что уже заложено

- `Express` как API-слой
- `PostgreSQL` как основная база данных
- модульная структура по доменам: `auth`, `problems`, `submissions`, `groups`, `contests`, `stats`
- отдельный каталог `workers` под judge-процесс
- стартовая SQL-миграция под текущий фронтовый контракт
- единая точка входа `/api`

Сейчас это не готовый продакшен-бэкенд, а чистый стартовый скелет, на который удобно наращивать реализацию.

## Стек

- Node.js 20+
- Express
- PostgreSQL
- Nginx как reverse proxy перед API
- отдельный worker для проверки решений

## Структура

```text
backend/
  .env.example
  package.json
  README.md
  src/
    app.js
    server.js
    config/
      env.js
    db/
      pool.js
      run-migrations.js
      migrations/
        0001_init.sql
    middlewares/
      error-handler.js
      not-found.js
    modules/
      auth/
        auth.routes.js
      contests/
        contests.routes.js
      groups/
        groups.routes.js
      problems/
        problems.routes.js
      stats/
        stats.routes.js
      submissions/
        submissions.routes.js
    routes/
      index.js
    utils/
      api-error.js
      not-implemented.js
    workers/
      judge.worker.js
```

## Быстрый старт

1. Перейдите в папку backend:

```bash
cd backend
```

2. Установите зависимости:

```bash
npm install
```

3. Создайте локальный `.env`:

```bash
cp .env.example .env
```

На Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

4. Поднимите PostgreSQL и создайте базу `codelearn`.

5. Примените миграции:

```bash
npm run migrate
```

6. Запустите API:

```bash
npm run dev
```

API по умолчанию будет доступен на `http://localhost:3000`, а фронт может ходить в `http://localhost:3000/api`.

## Переменные окружения

| Переменная | Назначение | Значение по умолчанию |
|---|---|---|
| `NODE_ENV` | режим запуска | `development` |
| `HOST` | адрес bind | `0.0.0.0` |
| `PORT` | порт API | `3000` |
| `API_PREFIX` | префикс API | `/api` |
| `CORS_ORIGIN` | разрешенные origin для dev | `http://localhost:5173` |
| `BODY_LIMIT` | лимит JSON body | `1mb` |
| `DATABASE_URL` | строка подключения к PostgreSQL | `postgresql://postgres:postgres@localhost:5432/codelearn` |
| `DATABASE_SSL` | нужен ли SSL для БД | `false` |
| `DATABASE_POOL_MAX` | размер пула соединений | `10` |
| `JWT_SECRET` | секрет для JWT | `change-me` |
| `JWT_EXPIRES_IN` | срок жизни токена | `7d` |
| `JUDGE_CONCURRENCY` | число параллельных проверок | `2` |

## Как это должно работать в проде

Базовая схема развертывания:

```text
Browser
  -> Nginx
    -> /      static client/dist
    -> /api   Express API
Express API
  -> PostgreSQL
  -> judge_jobs
Worker
  -> берет job из judge_jobs
  -> запускает код в изоляции
  -> обновляет submissions
```

Для вашей нагрузки в 20-100 одновременных учеников этого достаточно, если:

- не исполнять пользовательский код внутри процесса API
- держать проверку решений в отдельном worker
- ограничить параллелизм judge-процесса
- поставить индексы на таблицы `submissions`, `tests`, `group_students`, `judge_jobs`

## Приоритет разработки

Рекомендуемый порядок:

1. Реализовать `auth`, `problems`, `submissions`, `groups`
2. Подключить фронт в режиме `VITE_USE_MOCK=false`
3. Реализовать judge worker и очередь `judge_jobs`
4. Добавить `stats`
5. Только потом делать `contests` и OAuth

## Контракт API

Фронт уже ожидает определенные эндпоинты. Основной ориентир лежит в:

- `../client/API_CONTRACT.md`

Роуты в `src/modules/*/*.routes.js` уже разложены по этому контракту и сейчас возвращают `501 Not Implemented`, чтобы команда видела полный API-каркас.

## Что делать следующим

Ближайшие практические шаги:

1. Дописать `auth` и базовый `users` flow
2. Поднять реальную работу с PostgreSQL через repository/service слой
3. Реализовать `GET /problems`, `GET /problems/:id`, `POST /submissions`
4. Добавить JWT middleware и role-based access control
5. Вынести запуск кода в sandboxed worker

## Примечание по judge

Файл `src/workers/judge.worker.js` сейчас только заготовка. Он нужен как напоминание, что проверка решений должна жить отдельно от API. Для школьного сервера это особенно важно: один плохой submission не должен подвешивать авторизацию, списки задач и работу учителя.

