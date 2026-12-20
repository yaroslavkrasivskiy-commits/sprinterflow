# SprinterFlow

Веб-орієнтована автоматизована система управління транспортними перевезеннями.
Курсова робота з дисципліни «Веб-технології та веб-дизайн», НУ «Львівська політехніка», кафедра АСУ.
Виконав: Красівський Ярослав Володимирович, група ОІ-33. Керівник: Ковалів Т. А.

Система автоматизує роботу диспетчера експедит-перевезень фургонами класу Sprinter: облік вантажів
від брокерів, розрахунок маржі рейсу, підбір водія за вагою, габаритами, відстанню та прибутковістю,
супровід рейсу за статусами, зберігання документів (Rate Confirmation, BOL, POD) і звіти.

## Технології

| Шар | Технологія |
|---|---|
| Клієнт | React 19, React Router 7, Vite 8, CSS Grid/Flexbox |
| Сервер | Node.js 22, Express 5, Knex, zod, JWT |
| База даних | MySQL 8 (для тестів і демо — SQLite) |
| Тести | node:test, supertest |
| Автоматизація | npm-скрипти, GitHub Actions (тести на SQLite і MySQL), Dockerfile |

## Запуск

```bash
git clone https://github.com/yaroslavkrasivskiy-commits/sprinterflow.git
cd sprinterflow
npm install

# База даних MySQL (через Docker або власний сервер)
docker compose up -d
cp .env.example .env

npm run seed -- --reset   # таблиці й демо-дані
npm run dev               # сервер на :3001 + клієнт на :5173
```

Відкрийте http://localhost:5173.

Без MySQL: у `.env` поставте `DB_CLIENT=better-sqlite3` (або не створюйте `.env` зовсім),
тоді база буде у файлі `sprinterflow.db`.

Робоча збірка: `npm run build && npm start`, сайт на http://localhost:3001.

## Демо-облікові записи

| Роль | Email | Пароль |
|---|---|---|
| Адміністратор | admin@sprinterflow.local | admin12345 |
| Диспетчер | dispatcher@sprinterflow.local | disp12345 |
| Водій | driver@sprinterflow.local | driver12345 |

## Тести

```bash
npm test
```

## Структура проєкту

```
server/src/
  index.js           точка входу
  app.js             Express: маршрути, статика, обробка помилок
  config.js          параметри (мін. маржа, швидкість, макс. порожній пробіг)
  db.js, schema.js   підключення і схема БД (9 таблиць)
  schemas.js         перевірка вхідних даних (zod)
  security.js        хешування паролів (PBKDF2), JWT, ролі
  repo.js            читання записів зі зв'язаними даними
  seed.js            демо-дані
  routes/            REST API: auth, directory, loads, trips, reports
  services/
    geo.js           відстань за формулою гаверсинусів
    pricing.js       розрахунок маржі рейсу
    matching.js      алгоритм підбору водія
    tripStatus.js    скінченний автомат статусів рейсу
    reports.js       звіти і експорт CSV
client/src/
  App.jsx            маршрути React Router
  components/        DataTable, StatusBadge, KpiCard, Panel, FormModal, Layout…
  pages/             Dashboard, Loads, LoadDetail, Trips, TripDetail, Drivers…
server/test/         модульні та інтеграційні тести
sql/schema.sql       DDL для MySQL
.github/workflows/   CI: збирання і тести на кожен push
```
