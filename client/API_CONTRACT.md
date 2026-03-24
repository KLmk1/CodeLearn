# API Contract — CodeLearn

Этот документ описывает **все** API-эндпоинты, которые ожидает фронтенд.
Бэкенд-разработчик должен реализовать эти эндпоинты с указанными форматами запросов/ответов.

## Базовый URL
```
http://localhost:3000/api
```

## Авторизация
Все защищённые (🔒) эндпоинты ожидают заголовок:
```
Authorization: Bearer <JWT_TOKEN>
```

JWT-токен содержит: `{ id, email, role }`.

---

## 1. Аутентификация

### POST /auth/register
Регистрация нового пользователя.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "password123",
  "name": "Имя пользователя",
  "role": "student"
}
```
- `role` — `"student"` или `"teacher"`

**Response (201):**
```json
{
  "token": "jwt_token_here",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "name": "Имя пользователя",
    "role": "student",
    "createdAt": "2026-02-24T12:00:00Z"
  }
}
```

**Ошибки:**
- `400` — валидация (пароль < 6 символов, некорректный email)
- `409` — пользователь с таким email уже существует

---

### POST /auth/login

**Request:**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response (200):**
```json
{
  "token": "jwt_token_here",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "name": "Имя пользователя",
    "role": "student",
    "createdAt": "2026-02-24T12:00:00Z"
  }
}
```

**Ошибки:**
- `401` — неверный email или пароль

---

### POST /auth/google
Авторизация/регистрация через Google OAuth.

**Request:**
```json
{
  "credential": "google_access_token_or_id_token",
  "role": "student"
}
```
- `credential` — access token или ID token от Google OAuth
- `role` — роль для **новых** пользователей (`"student"` / `"teacher"`)

**Логика:**
1. Декодировать токен Google, получить `email`, `name`, `picture`, `sub` (Google ID)
2. Если пользователь с таким email **уже существует** → логин, `isNewUser: false`
3. Если пользователь **новый** → регистрация с указанной `role`, `isNewUser: true`

**Response (200):**
```json
{
  "token": "jwt_token_here",
  "user": {
    "id": 1,
    "email": "google.user@gmail.com",
    "name": "Google User",
    "role": "student",
    "avatar": "https://lh3.googleusercontent.com/...",
    "googleId": "google_sub_id",
    "createdAt": "2026-02-24T12:00:00Z"
  },
  "isNewUser": false
}
```

---

### GET /auth/me
🔒 Возвращает текущего авторизованного пользователя.

**Response (200):**
```json
{
  "id": 1,
  "email": "user@example.com",
  "name": "Имя пользователя",
  "role": "student",
  "createdAt": "2026-02-24T12:00:00Z"
}
```

**Ошибки:**
- `401` — токен невалидный или отсутствует

---

## 2. Задачи (Problems)

### GET /problems
🔒 Список задач (без тестов).

**Логика видимости:**
- `admin` — видит все задачи
- `teacher` — видит задачи без `groupId` + задачи из своих групп
- `student` — видит только задачи из групп, в которых он состоит

**Response (200):**
```json
[
  {
    "id": 1,
    "title": "Сумма двух чисел",
    "timeLimit": 1000,
    "memoryLimit": 256,
    "difficulty": "easy",
    "topic": "math",
    "groupId": null,
    "authorId": 1,
    "createdAt": "2026-02-20T10:00:00Z"
  }
]
```

- `difficulty` — `"easy"` | `"medium"` | `"hard"`
- `topic` — тема задачи (строка, например `"math"`, `"strings"`, `"arrays"` и т.д.)
- `groupId` — `null` для публичных задач, ID группы для приватных

---

### GET /problems/:id
🔒 Одна задача с **sample** тестами.

**Response (200):**
```json
{
  "id": 1,
  "title": "Сумма двух чисел",
  "statement": "Даны два целых числа a и b. Выведите их сумму.\n\n**Формат ввода:** два целых числа\n**Формат вывода:** одно целое число",
  "timeLimit": 1000,
  "memoryLimit": 256,
  "difficulty": "easy",
  "topic": "math",
  "groupId": null,
  "authorId": 1,
  "createdAt": "2026-02-20T10:00:00Z",
  "tests": [
    { "input": "2\n3", "output": "5", "isSample": true }
  ]
}
```

> ⚠️ **ВАЖНО:** Возвращать **только** тесты с `isSample: true`. Скрытые тесты НЕ отправлять клиенту!

---

### POST /problems
🔒 Создание новой задачи (только `teacher` / `admin`).

**Request:**
```json
{
  "title": "Название задачи",
  "statement": "Текст условия",
  "timeLimit": 1000,
  "memoryLimit": 256,
  "difficulty": "easy",
  "topic": "math",
  "groupId": 1,
  "tests": [
    { "input": "2\n3", "output": "5", "isSample": true },
    { "input": "10\n20", "output": "30", "isSample": false }
  ]
}
```

- `groupId` — опционально, если указан — задача привязана к группе
- `tests` — массив тестов, минимум один с `isSample: true`

**Response (201):** Созданная задача (тот же формат, что `GET /problems/:id`)

**Ошибки:**
- `403` — нет прав на создание задач

---

## 3. Решения (Submissions)

### POST /submissions
🔒 Отправка решения на проверку.

**Request:**
```json
{
  "problemId": 1,
  "language": "python",
  "code": "a, b = map(int, input().split())\nprint(a + b)"
}
```

- `language` — `"python"` | `"cpp"` | `"javascript"`

**Response (201):**
```json
{
  "id": 1,
  "problemId": 1,
  "userId": 2,
  "language": "python",
  "code": "...",
  "status": "Pending",
  "createdAt": "2026-02-24T14:00:00Z"
}
```

---

### GET /submissions/:id
🔒 Получить конкретное решение (используется для polling статуса).

**Response (200):**
```json
{
  "id": 1,
  "problemId": 1,
  "userId": 2,
  "language": "python",
  "code": "...",
  "status": "OK",
  "createdAt": "2026-02-24T14:00:00Z"
}
```

**Возможные значения `status`:**

| Статус    | Описание |
|-----------|----------|
| `Pending` | Проверяется |
| `OK`      | Принято (все тесты пройдены) |
| `WA`      | Неверный ответ (Wrong Answer) |
| `TLE`     | Превышение времени (Time Limit Exceeded) |
| `RE`      | Ошибка выполнения (Runtime Error) |
| `CE`      | Ошибка компиляции (Compilation Error) |
| `ML`      | Превышение памяти (Memory Limit) |

---

### GET /submissions/my
🔒 Решения текущего пользователя.

**Логика:**
- `student` — только свои решения
- `teacher` — решения по задачам, созданным этим учителем
- `admin` — все решения

**Response (200):**
```json
[
  {
    "id": 1,
    "problemId": 1,
    "userId": 2,
    "userName": "Алексей Смирнов",
    "language": "python",
    "code": "...",
    "status": "OK",
    "createdAt": "2026-02-24T14:00:00Z"
  }
]
```

> Сортировка: по дате, **новые первые** (desc)

---

### GET /problems/:id/submissions
🔒 Решения по конкретной задаче.

**Логика:**
- `student` — только свои решения по этой задаче
- `teacher` / `admin` — все решения по этой задаче

**Response (200):** Тот же формат массива, что `GET /submissions/my`

---

### GET /submissions
🔒 Все решения (для дашборда учителя / администратора).

**Response (200):** Массив всех решений, сортировка по дате (desc).

---

## 4. Статистика

### GET /stats
🔒 Статистика пользователя. Ответ зависит от роли.

**Для ученика (student):**
```json
{
  "totalProblems": 6,
  "solvedProblems": 3,
  "totalSubmissions": 5,
  "successRate": 60
}
```

**Для учителя (teacher):**
```json
{
  "totalProblems": 6,
  "totalSubmissions": 15,
  "totalStudents": 3,
  "successRate": 45
}
```

- `successRate` — процент решений со статусом `OK` из всех решений (0–100)

---

## 5. Группы (Groups)

### GET /groups
🔒 Список групп текущего преподавателя или администратора.

**Response (200):**
```json
[
  {
    "id": 1,
    "name": "Группа 11-А",
    "teacherId": 1,
    "studentCount": 3,
    "createdAt": "2026-02-20T10:00:00Z"
  }
]
```

---

### GET /groups/:id
🔒 Детали группы с учениками и их прогрессом по задачам.

**Response (200):**
```json
{
  "id": 1,
  "name": "Группа 11-А",
  "teacherId": 1,
  "createdAt": "2026-02-20T10:00:00Z",
  "students": [
    {
      "id": 2,
      "name": "Алексей Смирнов",
      "email": "student@test.com",
      "solved": 3,
      "attempted": 4,
      "totalSubmissions": 5,
      "progress": [
        { "problemId": 1, "status": "OK", "attempts": 1 },
        { "problemId": 2, "status": "WA", "attempts": 2 },
        { "problemId": 3, "status": null, "attempts": 0 }
      ]
    }
  ],
  "contests": [
    {
      "id": 4,
      "title": "Контрольная по графам",
      "groupId": 1,
      "groupName": "Группа 11-А",
      "problemIds": [7, 8, 9],
      "startsAt": "2026-03-05T08:00:00Z",
      "endsAt": "2026-03-05T10:00:00Z",
      "createdAt": "2026-03-01T10:00:00Z"
    }
  ],
  "problems": [
    { "id": 1, "title": "Сумма двух чисел", "difficulty": "easy" }
  ]
}
```

- `progress.status` — `"OK"` | `"WA"` | `"TLE"` | `"RE"` | `null` (не начинал)
- `progress.attempts` — количество попыток

**Ошибки:**
- `403` — группа не принадлежит этому учителю
- `404` — группа не найдена

---

### POST /groups
🔒 Создание группы.

**Request:**
```json
{
  "name": "Группа 11-А"
}
```

**Response (201):**
```json
{
  "id": 1,
  "name": "Группа 11-А",
  "teacherId": 1,
  "studentIds": [],
  "createdAt": "2026-02-20T10:00:00Z"
}
```

---

### POST /students
🔒 Создание отдельного ученика (только `teacher` / `admin`).

**Request:**
```json
{
  "name": "Иван Петров",
  "login": "ivan-7a",
  "password": "secret123"
}
```

**Response (201):**
```json
{
  "id": 2,
  "name": "Иван Петров",
  "login": "ivan-7a",
  "email": "ivan-7a"
}
```

**Ошибки:**
- `400` — пароль короче 6 символов
- `409` — пользователь с таким логином уже существует

---

### POST /groups/:id/students
🔒 Добавить в группу уже существующего ученика по логину или email.

**Request:**
```json
{
  "login": "student@test.com"
}
```

**Response (201):**
```json
{
  "id": 2,
  "name": "Алексей Смирнов",
  "login": "student@test.com",
  "email": "student@test.com"
}
```

**Ошибки:**
- `400` — если вместе с добавлением пытаются создать нового ученика через этот эндпоинт
- `404` — ученик с таким логином не найден (или не является студентом)
- `409` — ученик уже в группе

---

### DELETE /groups/:id/students/:studentId
🔒 Удалить ученика из группы.

**Response (200):**
```json
{ "success": true }
```

---

### DELETE /groups/:id
🔒 Удалить группу целиком.

**Response (200):**
```json
{ "success": true }
```

---

## 6. Контесты (Contests)

### GET /contests
🔒 Список контестов.

**Логика видимости:**
- `teacher` — контесты из своих групп
- `student` — контесты из групп, в которых он состоит
- `admin` — все контесты

**Response (200):**
```json
[
  {
    "id": 1,
    "title": "Контрольная по теме «Массивы»",
    "teacherId": 1,
    "groupId": 1,
    "problemIds": [1, 2, 3],
    "createdAt": "2026-03-01T10:00:00Z"
  }
]
```

---

### GET /contests/:id
🔒 Детали контеста с задачами.

**Response (200):**
```json
{
  "id": 1,
  "title": "Контрольная по теме «Массивы»",
  "teacherId": 1,
  "groupId": 1,
  "groupName": "Группа 11-А",
  "problemIds": [1, 2, 3],
  "createdAt": "2026-03-01T10:00:00Z",
  "problems": [
    {
      "id": 1,
      "title": "Сумма двух чисел",
      "timeLimit": 1000,
      "memoryLimit": 256,
      "difficulty": "easy",
      "topic": "math",
      "authorId": 1,
      "createdAt": "2026-02-20T10:00:00Z"
    }
  ]
}
```

> В `problems` возвращаются задачи **без тестов** (тесты получаются через `GET /problems/:id`).

---

### POST /contests
🔒 Создание контеста (только `teacher` / `admin`).

**Request:**
```json
{
  "title": "Контрольная по теме «Массивы»",
  "groupId": 1,
  "problemIds": [1, 2, 3],
  "startsAt": "2026-03-01T08:00:00Z",
  "endsAt": "2026-03-01T10:00:00Z",
  "importedProblems": [
    {
      "title": "A. Сумма",
      "statement": "Даны два числа...",
      "timeLimit": 1000,
      "memoryLimit": 256,
      "difficulty": "easy",
      "topic": "math",
      "tests": [
        { "input": "2 3", "output": "5", "isSample": true }
      ]
    }
  ]
}
```

- `problemIds` — существующие задачи, которые нужно включить в контест
- `importedProblems` — новые задачи, которые нужно создать и сразу включить в контест
- `startsAt` / `endsAt` — опциональное окно проведения

**Response (201):**
```json
{
  "id": 1,
  "title": "Контрольная по теме «Массивы»",
  "teacherId": 1,
  "groupId": 1,
  "groupName": "Группа 11-А",
  "problemIds": [1, 2, 3],
  "startsAt": "2026-03-01T08:00:00Z",
  "endsAt": "2026-03-01T10:00:00Z",
  "createdAt": "2026-03-01T10:00:00Z"
}
```

---

### GET /contests/:id/scoreboard
🔒 Таблица результатов контеста.

**Response (200):**
```json
[
  {
    "id": 2,
    "name": "Алексей Смирнов",
    "totalSolved": 2,
    "problems": {
      "1": { "status": "OK", "attempts": 1 },
      "2": { "status": "OK", "attempts": 3 },
      "3": { "status": "WA", "attempts": 2 }
    }
  }
]
```

- `problems` — объект, ключи = `problemId` (строка)
- `status` — `"OK"` | `"WA"` | `"none"` (не начинал)
- Сортировка: по `totalSolved` (desc)

---

## Коды ошибок

| Код | Значение |
|-----|----------|
| 400 | Неверный запрос (ошибка валидации) |
| 401 | Не авторизован (токен отсутствует/невалидный) |
| 403 | Нет доступа (недостаточно прав) |
| 404 | Не найдено |
| 409 | Конфликт (дубликат email, ученик уже в группе) |

**Формат ошибки:**
```json
{
  "error": "Описание ошибки на русском языке"
}
```

---

## Сводная таблица эндпоинтов

| Метод    | Путь                                 | Авторизация | Роли               | Описание |
|----------|--------------------------------------|:-----------:|:------------------:|----------|
| `POST`   | `/auth/register`                     | ❌          | все                | Регистрация |
| `POST`   | `/auth/login`                        | ❌          | все                | Авторизация |
| `POST`   | `/auth/google`                       | ❌          | все                | Google OAuth |
| `GET`    | `/auth/me`                           | 🔒          | все                | Текущий пользователь |
| `GET`    | `/problems`                          | 🔒          | все                | Список задач |
| `GET`    | `/problems/:id`                      | 🔒          | все                | Одна задача |
| `POST`   | `/problems`                          | 🔒          | teacher, admin     | Создание задачи |
| `POST`   | `/submissions`                       | 🔒          | все                | Отправка решения |
| `GET`    | `/submissions/:id`                   | 🔒          | все                | Получить решение |
| `GET`    | `/submissions/my`                    | 🔒          | все                | Мои решения |
| `GET`    | `/problems/:id/submissions`          | 🔒          | все                | Решения по задаче |
| `GET`    | `/submissions`                       | 🔒          | teacher, admin     | Все решения |
| `GET`    | `/stats`                             | 🔒          | все                | Статистика |
| `GET`    | `/groups`                            | 🔒          | teacher, admin     | Список групп |
| `GET`    | `/groups/:id`                        | 🔒          | teacher, admin     | Детали группы |
| `POST`   | `/groups`                            | 🔒          | teacher, admin     | Создать группу |
| `POST`   | `/students`                          | 🔒          | teacher, admin     | Создать ученика |
| `POST`   | `/groups/:id/students`               | 🔒          | teacher, admin     | Добавить ученика в группу |
| `DELETE` | `/groups/:id/students/:studentId`    | 🔒          | teacher, admin     | Удалить ученика |
| `DELETE` | `/groups/:id`                        | 🔒          | teacher, admin     | Удалить группу |
| `GET`    | `/contests`                          | 🔒          | все                | Список контестов |
| `GET`    | `/contests/:id`                      | 🔒          | все                | Детали контеста |
| `POST`   | `/contests`                          | 🔒          | teacher, admin     | Создать контест |
| `GET`    | `/contests/:id/scoreboard`           | 🔒          | все                | Таблица результатов |

---

## Модели данных (база данных)

### User
| Поле       | Тип      | Описание |
|------------|----------|----------|
| id         | int (PK) | Авто-инкремент |
| email      | string   | Уникальный |
| password   | string?  | `null` для Google-аккаунтов |
| name       | string   | Имя пользователя |
| role       | enum     | `student` / `teacher` / `admin` |
| avatar     | string?  | URL аватара (для Google) |
| googleId   | string?  | Google Sub ID |
| createdAt  | datetime | Дата регистрации |

### Problem
| Поле        | Тип      | Описание |
|-------------|----------|----------|
| id          | int (PK) | Авто-инкремент |
| title       | string   | Название |
| statement   | string   | Условие (Markdown) |
| timeLimit   | int      | Лимит времени (мс) |
| memoryLimit | int      | Лимит памяти (МБ) |
| difficulty  | enum     | `easy` / `medium` / `hard` |
| topic       | string?  | Тема задачи |
| groupId     | int? (FK)| Привязка к группе |
| authorId    | int (FK) | Создатель |
| createdAt   | datetime | Дата создания |

### Test
| Поле      | Тип       | Описание |
|-----------|-----------|----------|
| id        | int (PK)  | Авто-инкремент |
| problemId | int (FK)  | Задача |
| input     | text      | Входные данные |
| output    | text      | Ожидаемый вывод |
| isSample  | boolean   | Видим ли ученику |

### Submission
| Поле      | Тип       | Описание |
|-----------|-----------|----------|
| id        | int (PK)  | Авто-инкремент |
| problemId | int (FK)  | Задача |
| userId    | int (FK)  | Автор решения |
| language  | enum      | `python` / `cpp` / `javascript` |
| code      | text      | Исходный код |
| status    | enum      | `Pending` / `OK` / `WA` / `TLE` / `RE` / `CE` / `ML` |
| createdAt | datetime  | Дата отправки |

### Group
| Поле       | Тип      | Описание |
|------------|----------|----------|
| id         | int (PK) | Авто-инкремент |
| name       | string   | Название группы |
| teacherId  | int (FK) | Учитель-владелец |
| createdAt  | datetime | Дата создания |

### GroupStudent (joining table)
| Поле      | Тип      | Описание |
|-----------|----------|----------|
| groupId   | int (FK) | Группа |
| studentId | int (FK) | Ученик |

### Contest
| Поле       | Тип      | Описание |
|------------|----------|----------|
| id         | int (PK) | Авто-инкремент |
| title      | string   | Название контеста |
| teacherId  | int (FK) | Создатель |
| groupId    | int (FK) | Для какой группы |
| createdAt  | datetime | Дата создания |

### ContestProblem (joining table)
| Поле      | Тип      | Описание |
|-----------|----------|----------|
| contestId | int (FK) | Контест |
| problemId | int (FK) | Задача |
