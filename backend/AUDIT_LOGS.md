# Log Audit

Ниже минимальный сценарий, чтобы собрать логи и быстро проверить их на ошибки.

## 1. Снять backend лог

```powershell
cd C:\Users\klima\Documents\CodeLearn\backend
npm run dev *> .\backend.log
```

Если нужен запуск в новом окне:

```powershell
Start-Process powershell -ArgumentList '-NoExit', '-Command', 'cd C:\Users\klima\Documents\CodeLearn\backend; npm run dev *> .\backend.log'
```

## 2. Снять client лог

```powershell
cd C:\Users\klima\Documents\CodeLearn\client
npm run dev *> .\client.log
```

## 3. Прогнать audit

Из папки `backend`:

```powershell
npm run audit:logs -- -BackendLog .\backend.log
```

Или сразу по двум логам:

```powershell
npm run audit:logs -- -BackendLog .\backend.log -ClientLog ..\client\client.log
```

Чтобы audit падал и на warning:

```powershell
npm run audit:logs -- -BackendLog .\backend.log -ClientLog ..\client\client.log -FailOnWarning
```

## 4. Live audit

Если нужен потоковый режим, который сразу печатает события в консоль по мере появления новых строк:

```powershell
npm run audit:logs:watch -- -BackendLog .\backend.log
```

Или сразу по двум логам:

```powershell
npm run audit:logs:watch -- -BackendLog .\backend.log -ClientLog ..\client\client.log
```

По умолчанию live audit начинает следить с конца файла и показывает только новые события.
При старте он также переигрывает последние найденные совпадения из уже существующего лога.
Если нужно прочитать лог с начала, добавь `-FromStart`.

```powershell
npm run audit:logs:watch -- -BackendLog .\backend.log -FromStart
```

Если не нужен стартовый replay, можно отключить его:

```powershell
npm run audit:logs:watch -- -BackendLog .\backend.log -ReplayMatches 0
```

Остановка: `Ctrl+C`.

## Что ищет audit

- critical:
  - `uncaughtException`
  - `unhandledRejection`
  - `[error]`
  - `ECONNREFUSED`
  - `EADDRINUSE`
  - ошибки `migrate/seed/import`
  - `TypeError`, `ReferenceError`, `SyntaxError`
- warning:
  - `[auth] login failed`
  - `401`, `403`
  - CORS ошибки
  - `is not implemented yet`
  - `Failed to load`
- info:
  - `[auth] login success ... role="teacher|student|admin"`
  - `[auth] me success ... role="teacher|student|admin"`
  - `[server] listening on ...`
- health markers:
  - backend стартовал: `[server] listening on ...`

В live-режиме выводятся только совпадения по этим правилам, а не весь лог целиком.

## Интерпретация

- `exit code 0`: критичных ошибок не найдено
- `exit code 1`: найден critical, либо включён `-FailOnWarning` и есть warning/missing health marker
