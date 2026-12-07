# Foodie – Food Ordering System

A food ordering web app built as an **Advanced Web Technologies (AWT)** mini project.
It runs **entirely in the browser**: no server, no `npm`, no database to install. Just open it.

## Live demo

**https://harshbhargav49.github.io/Food-Ordering-System/**

(Or download the repo and double-click `index.html`.)

| Role     | Email            | Password |
|----------|------------------|----------|
| Customer | demo@food.com    | demo123  |
| Admin    | admin@food.com   | admin123 |

Admin panel: `admin.html` (also linked in the header after an admin logs in).

## Features

**Customer**
- Register and log in (passwords stored as SHA-256 hashes)
- Menu with category chips, live search, veg-only filter and sorting
- Cart with quantity controls (saved in the browser)
- Coupon codes `WELCOME10`, `SAVE15`, `FEAST20`, plus GST and delivery fee
- Checkout with address and phone validation, and Cash / UPI / Card options
- My Orders with a progress tracker, cancel (while *Placed*) and *Order again*
- Responsive for phone, tablet and desktop

**Admin**
- Dashboard: revenue, orders, customers, best sellers, orders by status
- Update order status (Placed → Preparing → Out for delivery → Delivered / Cancelled)
- Add, edit, hide and delete menu items

## Tech

HTML5, CSS3 and vanilla JavaScript (fetch API, async/await, localStorage, Web Crypto).

`js/api.js` is an in-browser "backend": it intercepts the app's `fetch('/api/...')` calls and answers them
from a database stored in `localStorage`. It has the same routes, validation, pricing and
role-based access (customer / admin) a real REST API would. This is what lets the project run on GitHub Pages.

## Project structure

```
index.html     Customer app
admin.html     Admin dashboard
css/style.css  Styles
js/api.js      In-browser backend (routes, validation, localStorage database)
js/app.js      Customer logic
js/admin.js    Admin logic
```

## Notes

- Data is stored **in your own browser**, so orders placed on one device are visible to the admin only on that same browser.
  To reset everything, clear the site data for the page.
- Payments are simulated; no real transactions happen.
- The first version used Node.js, Express and SQLite; it is kept in this repo's git history.
