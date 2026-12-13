# Task Manager API

Backend-проект курса: **Node.js + Express + Prisma + PostgreSQL + Redis + JWT**.
Система управления проектами и задачами с ролевой моделью (`USER` / `ADMIN`), refresh-токенами, пагинацией, фильтрацией и Swagger-документацией.

## Стек

- **Node.js 20** + Express
- **Prisma ORM** + PostgreSQL 16
- **Redis 7** (зарезервирован под кэш / очереди)
- **JWT** (access + refresh)
- **Zod** — валидация входных данных
- **Swagger** (`swagger-jsdoc` + `swagger-ui-express`)
- **Jest + Supertest** — тесты
- **Docker Compose** — окружение (app + db + redis)

## Быстрый старт

### 1. Клонировать и установить зависимости

```bash
git clone <repo-url> my-project
cd my-project
npm install
```

### 2. Подготовить `.env`

```bash
cp .env.example .env
```

Ключевые переменные (уже заполнены в `.env.example`):

| Переменная | Назначение |
|---|---|
| `PORT` | Порт приложения (3000) |
| `DATABASE_URL` | Postgres для Prisma CLI с хоста (`localhost:5433`) |
| `TEST_DATABASE_URL` | БД для тестов (`taskdb_test`) |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Креды для контейнера `db` |
| `REDIS_URL` | Адрес Redis |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | Секреты для подписи токенов |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | Время жизни (`15m` / `7d`) |

### 3. Поднять окружение

```bash
docker compose up -d --build
```

Будут запущены три сервиса:

- `db` — PostgreSQL 16 (порт `5433` на хосте, `5432` внутри сети)
- `redis` — Redis 7 (порт `6379`)
- `app` — Node.js (порт `3000`)

### 4. Применить миграции

```bash
npx prisma migrate dev --name init
```

### 5. Готово

- API: <http://localhost:3000>
- Swagger UI: <http://localhost:3000/api/docs>
- Health-check: <http://localhost:3000/health>

## Запуск без Docker (локально)

Если Postgres и Redis уже есть локально:

```bash
npm install
npx prisma migrate deploy
npm run dev
```

## Тесты

```bash
# один раз — создать тестовую БД (если её нет)
docker compose exec db psql -U postgres -c "CREATE DATABASE taskdb_test;"

# применить схему к тестовой БД
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/taskdb_test?schema=public" npx prisma migrate deploy

# прогон
npm test
```

Покрыто: регистрация, логин, refresh, CRUD проектов, проверка владельца, пагинация, валидация.

## Эндпоинты

Базовый префикс — `/api`. Все защищённые маршруты требуют `Authorization: Bearer <accessToken>`.

### Auth

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| `POST` | `/api/auth/register` | public | регистрация |
| `POST` | `/api/auth/login` | public | логин, выдаёт access + refresh |
| `POST` | `/api/auth/refresh` | public | обновить access по refresh |
| `POST` | `/api/auth/logout` | auth | отозвать refresh (logout) |

### Projects

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| `GET` | `/api/projects` | auth | список (своих; ADMIN — всех), пагинация `page`,`limit`,`search`,`sortBy`,`order` |
| `POST` | `/api/projects` | auth | создать проект |
| `GET` | `/api/projects/:id` | owner / ADMIN | получить проект |
| `PATCH` | `/api/projects/:id` | owner / ADMIN | обновить |
| `DELETE` | `/api/projects/:id` | owner / ADMIN | удалить |

### Tasks

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| `GET` | `/api/tasks` | auth | список, фильтры `status`,`projectId`,`assigneeId`,`search`, пагинация |
| `POST` | `/api/tasks` | project owner / ADMIN | создать задачу |
| `GET` | `/api/tasks/:id` | owner / assignee / ADMIN | получить |
| `PATCH` | `/api/tasks/:id` | owner / assignee / ADMIN | обновить |
| `DELETE` | `/api/tasks/:id` | project owner / ADMIN | удалить |

### Health

| Метод | Путь | Описание |
|---|---|---|
| `GET` | `/health` | liveness check |

## Единый формат ответов

### Успех

```json
{
  "success": true,
  "data": { ... },
  "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 }
}
```

(`meta` — только для пагинированных списков.)

### Ошибка

```json
{
  "success": false,
  "error": {
    "status": 422,
    "message": "Validation failed",
    "details": [{ "path": "email", "message": "Invalid email" }]
  },
  "timestamp": "2024-12-13T12:00:00.000Z"
}
```

## Модели

- **User** — `id, email, password (bcrypt), name, role (USER|ADMIN), refreshToken`
- **Project** — `id, title, description, ownerId → User`
- **Task** — `id, title, description, status (TODO|IN_PROGRESS|DONE), projectId → Project, assigneeId → User`

Связи: `User 1—N Project`, `Project 1—N Task`, `User 1—N Task (assignee)`.

## Скрипты

| Скрипт | Что делает |
|---|---|
| `npm run dev` | запуск через nodemon |
| `npm start` | prod-запуск |
| `npm test` | тесты Jest + Supertest |
| `npm run prisma:migrate` | `prisma migrate dev` |
| `npm run prisma:deploy` | `prisma migrate deploy` (prod) |
| `npm run prisma:studio` | Prisma Studio |

## Docker

```bash
docker compose up -d --build     # поднять всё
docker compose ps                # статус
docker compose logs -f app       # логи приложения
docker compose down              # остановить
docker compose down -v           # остановить + удалить volume (данные пропадут)
```