# SprinterFlow

Веб-орієнтована автоматизована система управління транспортними перевезеннями.
Курсова робота з дисципліни «Веб-технології та веб-дизайн», НУ «Львівська політехніка», кафедра АСУ.
Виконав: Красівський Ярослав Володимирович, група ОІ-33.

Система автоматизує роботу диспетчера експедит-перевезень фургонами класу Sprinter: облік вантажів
від брокерів, розрахунок маржі рейсу, підбір водія за вагою, габаритами, відстанню та прибутковістю,
супровід рейсу за статусами, зберігання документів (Rate Confirmation, BOL, POD) і звіти.

## Технології

| Шар | Технологія |
|---|---|
| Сервер | Python 3.11+, FastAPI, SQLAlchemy 2, Pydantic 2 |
| База даних | MySQL 8 (для тестів — SQLite) |
| Клієнт | HTML5, CSS3, JavaScript (ES2020), без фреймворків |
| Тести | pytest, FastAPI TestClient |

## Запуск

```bash
# 1. Залежності
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# 2. База даних MySQL (через Docker або власний сервер)
docker compose up -d
cp .env.example .env               # за потреби змініть DATABASE_URL
export $(grep -v '^#' .env | xargs)   # Windows PowerShell: задайте змінні вручну

# 3. Таблиці і демо-дані
python -m app.seed --reset

# 4. Сервер
uvicorn app.main:app --reload
```

Відкрийте http://localhost:8000. Документація API (Swagger): http://localhost:8000/docs.

Без MySQL система запускається на SQLite: досить пропустити крок 2, тоді файл `sprinterflow.db`
створиться автоматично.

## Демо-облікові записи

| Роль | Email | Пароль |
|---|---|---|
| Адміністратор | admin@sprinterflow.local | admin12345 |
| Диспетчер | dispatcher@sprinterflow.local | disp12345 |
| Водій | driver@sprinterflow.local | driver12345 |

## Тести

```bash
python -m pytest -v
```

## Структура проєкту

```
app/
  main.py            точка входу FastAPI
  config.py          параметри (мін. маржа, швидкість, макс. порожній пробіг)
  database.py        підключення до БД
  models.py          ORM-моделі (9 таблиць)
  schemas.py         перевірка вхідних даних (Pydantic)
  security.py        хешування паролів, токени, ролі
  seed.py            демо-дані
  routers/           REST API: auth, directory, loads, trips, reports
  services/
    geo.py           відстань за формулою гаверсинусів
    pricing.py       розрахунок маржі рейсу
    matching.py      алгоритм підбору водія
    trip_status.py   скінченний автомат статусів рейсу
    reports.py       звіти і експорт CSV
static/              веб-інтерфейс (index.html, css, js)
sql/schema.sql       DDL для MySQL
tests/               модульні та інтеграційні тести
```
