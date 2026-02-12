# SwiftReload Backend – Wallet & Order Management System

A production‑ready Express.js + TypeScript + PostgreSQL + Prisma backend with JWT authentication, RBAC, idempotency, reserve logic, audit ledger, and Docker support.

---

## 📦 Tech Stack

- **Runtime**: Node.js 18+
- **Framework**: Express.js (TypeScript)
- **Database**: PostgreSQL + Prisma ORM
- **Auth**: JWT (bcrypt)
- **Validation**: Joi
- **Logging**: Winston (JSON, daily rotate)
- **Testing**: Jest + Supertest
- **Container**: Docker / Docker Compose

---

## 🚀 Quick Start with Docker (Recommended)

1. **Clone the repository**

   ```bash
   git clone https://github.com/tanvirch0750/swift-reload-task-backend.git
   cd swift-reload-task-backend
   ```

2. **Create `.env` file**  
   Copy the example and adjust if needed (defaults work for Docker):

   ```bash
   cp .env.example .env
   ```

3. **Start all services**

   ```bash
   docker compose up -d
   ```

   This starts:
   - PostgreSQL on port `5432`
   - Backend API on port `3000`
   - Admin Console (Next.js) on port `3001`

4. **Run database migrations & seed**

   ```bash
   docker compose exec app npx prisma migrate deploy
   docker compose exec app npm run seed
   ```

   Test users are created:
   - Admin: `admin@example.com` / `admin123`
   - Partner: `partner1@example.com` / `partner123`
   - Viewer: `viewer@example.com` / `viewer123`

5. **API is ready** at `http://localhost:3000/api`

---

## 🛠 Manual Setup (Without Docker)

1. **Install Node.js 18+ and PostgreSQL 15+**
2. **Clone & install dependencies**
   ```bash
   git clone https://github.com/tanvirch0750/swift-reload-task-backend.git
   cd swift-reload-task-backend
   npm install
   ```
3. **Configure environment**  
   Copy `.env.example` to `.env` and update `DATABASE_URL` with your PostgreSQL credentials.
4. **Setup database**
   ```bash
   npx prisma migrate dev --name init
   npm run seed
   ```
5. **Start development server**
   ```bash
   npm run dev
   ```
   Server runs on `http://localhost:3000`

---

## ✅ Running Tests

```bash
npm test
```

Tests cover:

- Idempotency
- Reserve logic
- Order rollback
- Refund flow
- RBAC
- Ledger audit

---

## 📘 API Documentation

All endpoints are prefixed with `/api`.  
**Authentication**: Use `Bearer <token>` header.

---

### 🔐 Authentication

| Method | Endpoint       | Description     | Role   |
| ------ | -------------- | --------------- | ------ |
| POST   | `/users/login` | Login → get JWT | Public |

**Request**

```json
{
  "email": "partner1@example.com",
  "password": "partner123"
}
```

**Response**

```json
{
  "success": true,
  "data": {
    "token": "eyJhbGc...",
    "user": { "id": "...", "email": "...", "role": "PARTNER" }
  }
}
```

---

### 👤 Users

| Method | Endpoint         | Description              | Role          |
| ------ | ---------------- | ------------------------ | ------------- |
| GET    | `/users/profile` | Get current user profile | Authenticated |
| PUT    | `/users/profile` | Update profile           | Authenticated |
| GET    | `/users`         | List all users           | ADMIN         |
| GET    | `/users/:id`     | Get user by ID           | ADMIN         |
| DELETE | `/users/:id`     | Delete user              | ADMIN         |

---

### 💰 Wallets

| Method | Endpoint                          | Description                     | Role           |
| ------ | --------------------------------- | ------------------------------- | -------------- |
| GET    | `/wallets/my-wallet`              | Get wallet of logged‑in partner | PARTNER, ADMIN |
| PUT    | `/wallets/my-wallet/reserve`      | Update own reserve %            | PARTNER, ADMIN |
| GET    | `/wallets/all`                    | List all partner wallets        | ADMIN          |
| GET    | `/wallets/:partnerId`             | Get specific partner wallet     | ADMIN          |
| PUT    | `/wallets/:partnerId/reserve`     | Update partner reserve %        | ADMIN          |
| POST   | `/wallets/:partnerId/add-balance` | Add funds to wallet             | ADMIN          |

**Add balance example**

```json
{ "amount": 1000 }
```

---

### 📦 Orders

| Method | Endpoint                              | Description                        | Role           |
| ------ | ------------------------------------- | ---------------------------------- | -------------- |
| POST   | `/orders`                             | Create new order (Idempotency‑Key) | PARTNER, ADMIN |
| GET    | `/orders`                             | List orders (filterable)           | Authenticated  |
| GET    | `/orders/:id`                         | Get order details                  | Authenticated  |
| POST   | `/orders/:id/process`                 | Process order (simulate provider)  | ADMIN          |
| POST   | `/orders/:id/process?force_fail=true` | Force provider failure (demo)      | ADMIN          |
| POST   | `/orders/:id/refund`                  | Refund confirmed order             | ADMIN          |
| GET    | `/orders/:id/ledgers`                 | Get ledger entries for an order    | Authenticated  |

**Create order (with idempotency)**  
Headers: `Idempotency-Key: unique-key`

```json
{
  "amount": 500,
  "partnerId": "optional-uuid", // only for admin
  "metadata": { "product": "Widget" }
}
```

**Process order** (90% success, 10% fail; use `?force_fail=true` for deterministic failure)

---

### 📊 Ledger (Audit Trail)

| Method | Endpoint   | Description                         | Role                                             |
| ------ | ---------- | ----------------------------------- | ------------------------------------------------ |
| GET    | `/ledgers` | List all ledger events (filterable) | Authenticated (ADMIN sees all, partners see own) |

**Query parameters**

- `partnerId` – filter by partner
- `eventType` – e.g., `RESERVE_CREATED`
- `startDate` / `endDate` – ISO date
- `page`, `limit` – pagination (default 20)

---

## 🧪 Idempotency – How It Works

1. Client sends `Idempotency-Key` header.
2. Server hashes the request (body + path + method + user).
3. If key exists:
   - Same hash → returns cached **200 OK** response.
   - Different hash → **409 Conflict**.
4. New key → stores response after successful operation.

Prevents duplicate charges on retries.

---

## 📈 Reserve Logic

- Each partner has `reservePercentage` (default **10%**).
- On order **process**:
  - `available_balance` decreases by **full amount**.
  - `reserve_balance` increases by `amount × reservePercentage`.
- On **provider success** → reserve is captured (removed from reserve).
- On **provider failure** → reserve released (available restored).
- On **refund** → available balance increased by full amount.

---

## 🔐 RBAC Summary

| Role    | Capabilities                                                                |
| ------- | --------------------------------------------------------------------------- |
| ADMIN   | Full access: create orders for any partner, process, refund, manage wallets |
| PARTNER | Create orders for self, view own orders & wallet, update own reserve %      |
| VIEWER  | Read‑only: view orders & wallets (no create, process, refund)               |

---

## 🐳 Docker Commands

| Action             | Command                                             |
| ------------------ | --------------------------------------------------- |
| Start all services | `docker-compose up -d`                              |
| Stop services      | `docker-compose down`                               |
| View logs          | `docker-compose logs -f app`                        |
| Run migrations     | `docker-compose exec app npx prisma migrate deploy` |
| Seed database      | `docker-compose exec app npm run seed`              |
| Run tests          | `docker-compose exec app npm test`                  |

---

## 📁 Project Structure

```
src/
├── modules/
│   ├── auth/          # JWT middleware, RBAC
│   ├── user/          # User CRUD, login
│   ├── wallet/        # Wallet balance, reserve updates
│   ├── order/         # Order lifecycle, provider simulation
│   └── ledger/        # Audit ledger queries
├── shared/
│   ├── config/        # Environment configuration
│   ├── middleware/    # Idempotency, error handler, health
│   └── utils/         # Logger, database client, validation
├── tests/             # Jest test suites
└── index.ts           # App entry point
prisma/
├── schema.prisma      # Database schema
└── seed.ts            # Seeder with test users
```

---

## 📬 Postman Collection

Import the ready‑to‑use collection:  
[Postman Collection Link](https://www.postman.com/your-collection-link)  
_(or manually import from `/postman/collection.json` in the repo)_

Environment variables:

- `base_url`: `http://localhost:3000/api`
- `admin_token`, `partner_token` – set after login

---

## ✅ Health Check

```
GET /health
```

Returns service status, uptime, and database connectivity.

---

## 🧰 Environment Variables

| Variable       | Description                  | Default                              |
| -------------- | ---------------------------- | ------------------------------------ |
| DATABASE_URL   | PostgreSQL connection string | postgresql://... (see .env.example)  |
| JWT_SECRET     | Secret for signing tokens    | your-secret-key-change-in-production |
| JWT_EXPIRES_IN | Token expiry                 | 24h                                  |
| PORT           | Server port                  | 3000                                 |
| NODE_ENV       | Environment                  | development                          |
| LOG_LEVEL      | Winston log level            | debug                                |
| LOG_DIR        | Log directory                | logs                                 |

---

## 📄 License

This project is part of a technical assessment.

---

**Questions?** Contact [your email]
