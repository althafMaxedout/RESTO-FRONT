# Restaurant React apps

This workspace contains four independent React applications. Each app has its own source, configuration, and production build.

| App | Folder | URL | Command |
| --- | --- | --- | --- |
| Main admin | `main-admin/` | [Port 5176](http://127.0.0.1:5176/) | `npm.cmd run dev:main-admin` |
| Restaurant admin | `restaurant-admin/` | [Port 5174](http://127.0.0.1:5174/) | `npm.cmd run dev:restaurant-admin` |
| Cashier | `cashier/` | [Port 5175](http://127.0.0.1:5175/) | `npm.cmd run dev:cashier` |
| Customer | `customer/` | [Port 5173](http://127.0.0.1:5173/) | `npm.cmd run dev:customer` |

Run `npm.cmd ci` once, then start the apps you need in separate terminals. Run `npm.cmd run build` to build all four apps. Each app emits its own `dist/`.

## Shared environment

Copy `.env.example` to `.env.local` here on a fresh checkout. All four apps read the same file, including when you start them from their own folders. The Vite development and preview servers forward `/api/` to `DJANGO_API_ORIGIN`. Use an HTTPS Django origin without a path or credentials. Local development also allows HTTP on localhost, 127.0.0.1 and [::1]. An existing shell variable takes priority. Restart the running Vite apps after a change.

Keep passwords and Django secrets in the backend. Only values intended for the browser may use the VITE_PUBLIC_ prefix. DJANGO_API_ORIGIN is for the Vite development and preview proxy. In production, route each app's /api/ paths to Django through the frontend host.

## Request and menu architecture

Every app uses shared/api-fetch.js for same-origin API requests. It rejects redirects and omits browser cookies. The staff apps send their own role-specific session tokens. The customer app sends a visit identifier for the seat. Django checks permissions, current stock and pricing for each order.

The customer app indexes the current menu by product ID and each product's variants by ID. Cart edits reuse the indexes. Checkout fetches a fresh menu and compares prices and availability before submission. Run npm.cmd test from this workspace to check the shared request rules, proxy configuration and customer menu logic.

The Django backend lives in the sibling `Restaurat_project/`. Its local QR links default to the customer app on port 5173. Set `MENU_BASE_URL` in the backend environment to change the customer origin.

Main admin signs in with the Django superuser, then creates a restaurant and its owner. The owner creates cashier accounts, products, and table seats. The customer scans the table QR, chooses a seat, and shares location if the restaurant requires it. The cashier processes and settles the bill.

[Backend architecture](../Restaurat_project/ARCHITECTURE.md)
