# Документация для Backend-разработчика

Привет! Это руководство поможет легко подключить ваш бэкенд к фронтенду CodeLearn. 

Фронтенд уже имеет всю необходимую прослойку для общения с реальным сервером через модуль `src/api/realApi.js`.

## Как запустить фронтенд локально

1. Установите зависимости:
```bash
npm install
```
2. Запустите сервер для разработки:
```bash
npm run dev
```
По умолчанию приложение будет доступно на `http://localhost:5173`.

## Перевод фронтенда на реальный Backend

Сейчас фронтенд может работать в режиме MOCK (с заглушками вместо запросов). Чтобы фронтенд начал стучаться на ваш сервер:

1. Скопируйте файл `.env.example` и назовите его `.env`.
2. В файле `.env` установите следующие переменные:
```env
VITE_USE_MOCK=false
VITE_API_BASE_URL=http://localhost:3000/api
```
*(Замените `http://localhost:3000/api` на базовый URL вашего сервера).*

После этого все запросы из фронтенда автоматически будут идти на ваш API.

## Механизм авторизации и JWT токены

Фронтенд ожидает, что при успешном логине или регистрации бэкенд вернет JSON с таким форматом:
```json
{
  "token": "ваш_jwt_токен",
  "user": {
    "id": "123",
    "name": "Имя",
    "email": "user@example.com",
    "role": "student",          // или "teacher"
    "createdAt": "2023-10-01..."
  }
}
```

Фронтенд сам сохраняет этот `token` в `localStorage` и **автоматически** подставляет его во все последующие запросы:
```http
Authorization: Bearer <ваш_jwt_токен>
```
Если ваш сервер возвращает `401 Unauthorized`, фронтенд автоматически разлогинит пользователя и перекинет на страницу `/login`.

---

## Спецификация ожидаемых API эндпоинтов

Ниже перечислены маршруты, их HTTP методы и ожидаемые тела запросов, которые фронтенд будет отправлять по адресу `VITE_API_BASE_URL`.

Все запросы отправляются с заголовком `Content-Type: application/json`.

### 1. Авторизация (Auth)

*   **POST** `/auth/login`
    *   *Body:* `{ "email": "...", "password": "..." }`
    *   *Response:* `{ "token": "...", "user": {...} }`
*   **POST** `/auth/register`
    *   *Body:* `{ "email": "...", "password": "...", "name": "...", "role": "student" }`
    *   *Response:* `{ "token": "...", "user": {...} }`
*   **POST** `/auth/google` (Google OAuth)
    *   *Body:* `{ "credential": "<google_jwt_credential>", "role": "student" }`
    *   *Response:* `{ "token": "...", "user": {...} }`
*   **GET** `/auth/me`
    *   *Response:* `{ "id": "...", "name": "...", "email": "...", "role": "...", "avatar": "...", "createdAt": "..." }`

### 2. Задачи (Problems)

*   **GET** `/problems`
    *   *Response:* Массив объектов задач `[ { "id": "...", "title": "...", "difficulty": "easy/medium/hard", "topic": "...", "authorId": "...", "likes": 0, "solvedBy": 0 }, ... ]`
*   **GET** `/problems/:id`
    *   *Response:* Объект подробной задачи (включает `description`, `examples`, `initialCode` и т.д.)
*   **POST** `/problems` (Только для роли `teacher`)
    *   *Body:* `{ "title": "...", "difficulty": "...", "topic": "...", "description": "...", "examples": [...], "testCases": [...] }`
    *   *Response:* Созданная задача.

### 3. Решения (Submissions)

*   **POST** `/submissions`
    *   *Body:* `{ "problemId": "...", "language": "javascript/python/cpp", "code": "..." }`
    *   *Response:* Результат проверки (например, `{ "id": "...", "status": "Accepted", "executionTime": 120, "memory": 2.5 }`)
*   **GET** `/submissions/:id`
    *   *Response:* Детали конкретного решения.
*   **GET** `/submissions/my`
    *   *Response:* Массив решений текущего пользователя.
*   **GET** `/problems/:problemId/submissions`
    *   *Response:* Массив всех решений по конкретной задаче.
*   **GET** `/submissions`
    *   *Response:* Массив решений (возможно с пагинацией) для ленты активности.

### 4. Статистика (Stats)

Отображается в профиле пользователя. Различается для учителя и ученика.
*   **GET** `/stats`
    *   *Response (Student):* `{ "solvedProblems": 15, "totalProblems": 100, "totalSubmissions": 45, "successRate": 33 }`
    *   *Response (Teacher):* `{ "totalProblems": 5, "totalSubmissions": 120, "totalStudents": 45, "successRate": 60 }`

### 5. Группы (Groups) - *Функционал учителя*

*   **GET** `/groups`
    *   *Response:* Массив групп учителя `[ { "id": "...", "name": "...", "studentCount": 10 }, ... ]`
*   **GET** `/groups/:id`
    *   *Response:* Подробная инфа группы, включая массив `students`.
*   **POST** `/groups`
    *   *Body:* `{ "name": "..." }`
    *   *Response:* Созданная группа.
*   **POST** `/groups/:id/students`
    *   *Body:* `{ "email": "student@example.com" }`
    *   *Response:* Обновленная группа или объект добавленного студента.
*   **DELETE** `/groups/:groupId/students/:studentId`
    *   *Response:* Статус 200/204.
*   **DELETE** `/groups/:id`
    *   *Response:* Статус 200/204.

### 6. Соревнования (Contests)

*   **GET** `/contests`
    *   *Response:* Массив контестов `[ { "id": "...", "title": "...", "startTime": "...", "endTime": "...", "status": "active/upcoming/past" }, ... ]`
*   **GET** `/contests/:id`
    *   *Response:* Конкретный контест со списком задач.
*   **POST** `/contests` (Для учителя)
    *   *Body:* `{ "title": "...", "description": "...", "startTime": "...", "endTime": "...", "problems": ["prob_id1", "prob_id2"] }`
*   **GET** `/contests/:id/scoreboard`
    *   *Response:* Таблица лидеров турнира.

---

*Прим.: Если структура ответа вашего бэкенда немного отличается, вы можете адаптировать файл `src/api/realApi.js` под ваши форматы, не меняя логику самих компонентов React!*
