# Restaurant admin

This React and Vite app uses the Django restaurant APIs for admin sign-in, cashier accounts, menu products, floors, areas, tables, table QR downloads, daily sales, and restaurant settings.

## Run locally

From the Django project directory, apply migrations and start the backend.

```powershell
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

In a second terminal, open the React app.

```powershell
Set-Location testing-admin
npm.cmd ci
npm.cmd run dev
```

The platform admin sets up restaurants and their owner accounts in the [platform panel](http://127.0.0.1:8000/admin/). Sign in with the email and password provided by the platform admin. Owners with an existing username-based account can select **Sign in with username**. [Open the restaurant dashboard](http://127.0.0.1:5174/)

Vite forwards requests under `/api/` to Django. To use a different backend port, set `DJANGO_API_ORIGIN` in the React terminal before starting Vite.

## Cashier credentials

Under **Cashiers**, add a sign-in email when creating or editing a cashier. Leave the new password field empty when adding an email to an existing cashier who should keep their password. Cashiers can still use their username.

A cashier app that uses email sends `email`, `password`, and `role: "cashier"` to `POST /api/auth/login/`.

## Production build

Run `npm.cmd run build` in `testing-admin`. Serve `dist/` from your frontend host and configure that host to forward `/api/` to Django over HTTPS.

## Manage tables and menu items

Open **Tables & QR codes → Floors & areas** to add or rename locations. Assign a floor and area in **Add table** or **Edit table**. Deleting a location only clears that assignment. **View QR** downloads one shared code per table. Guests choose their seat after scanning.

Use **Delete** on the relevant table, product or empty category. Deleting a product removes its variants too. For one variant, open **Products → Edit → Variants & add-ons**, choose **Delete variant**, then save the product. Choose **Undo** before saving to keep the variant. Close affected bills first. Sales history stays available.
