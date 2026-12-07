# Foodie – Food Ordering System

A full-stack food ordering web app built as an **Advanced Web Technologies (AWT)** mini project.
Customers browse the menu, build a cart, apply coupons, place orders and track them. Admins manage the menu and order status.

## Features

**Customer**
- Register / log in (JWT authentication, bcrypt-hashed passwords)
- Menu with category chips, live search, veg-only filter and sorting
- Cart with quantity controls (saved in the browser)
- Coupon codes (`WELCOME10`, `SAVE15`, `FEAST20`), GST and delivery fee, all calculated on the server
- Checkout with address, phone validation and Cash / UPI / Card options
- My Orders page with a progress tracker, cancel (while *Placed*) and *Order again*
- Responsive design for phone, tablet and desktop

**Admin** (`/admin.html`)
- Dashboard with revenue, orders, customers, best sellers and orders by status
- Update order status (Placed → Preparing → Out for delivery → Delivered / Cancelled)
- Add, edit, hide and delete menu items

## Tech stack

| Layer    | Technology                                   |
|----------|----------------------------------------------|
| Front end| HTML5, CSS3, vanilla JavaScript (fetch API)  |
| Back end | Node.js, Express 5, REST API                 |
| Database | SQLite (Node's built-in `node:sqlite`)       |
| Security | JWT, bcryptjs, server-side validation, HTML escaping |

## Run locally

Requires **Node.js 22.5 or newer**.

```bash
git clone <your-repo-url>
cd FoodOrderingSystem
npm install
npm start
```

Open <http://localhost:3000>. The database (`food.db`) is created and seeded automatically on first run.

### Demo accounts

| Role     | Email            | Password   |
|----------|------------------|------------|
| Customer | demo@food.com    | demo123    |
| Admin    | admin@food.com   | admin123   |

Admin panel: <http://localhost:3000/admin.html>

### Configuration

Copy `.env.example` values into your environment (`PORT`, `JWT_SECRET`). Defaults work for local use; set a strong `JWT_SECRET` if you deploy.

## Project structure

```
server.js        Express app and REST API
db.js            SQLite schema and seed data
public/
  index.html     Customer app
  admin.html     Admin dashboard
  css/style.css  Styles
  js/app.js      Customer logic
  js/admin.js    Admin logic
```

## API overview

| Method | Endpoint                        | Access   |
|--------|---------------------------------|----------|
| POST   | `/api/register`, `/api/login`   | public   |
| GET    | `/api/menu`, `/api/categories`  | public   |
| POST   | `/api/quote`                    | public   |
| POST   | `/api/orders`                   | customer |
| GET    | `/api/orders/mine`              | customer |
| POST   | `/api/orders/:id/cancel`        | customer |
| GET    | `/api/admin/stats`, `/api/admin/orders` | admin |
| PUT    | `/api/admin/orders/:id/status`  | admin    |
| GET/POST/PUT/DELETE | `/api/admin/menu`  | admin    |

## Note

This is a college project: payments are simulated (no real transactions).
