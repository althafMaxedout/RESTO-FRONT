# Main admin

Open [Platform administration](http://127.0.0.1:5176/) and sign in with an active Django staff superuser's username and password. The frontend uses the existing session token client. If the app is stopped, start Django separately using the backend project's instructions and run `npm.cmd run dev:main-admin` from the frontend workspace. Start each process only once.

## Working in the app

- **Dashboard** shows totals across the entire platform. Select a card or a chart legend to open its filtered directory. Use the date menu to switch between 7 days, 30 days, 6 months and 12 months.
- **Restaurants** supports search by restaurant name, address, administrator name, administrator email or restaurant phone. Use **Ctrl+K** or **Cmd+K** for global search. CSV includes all pages matching the current filters. It includes account contact information and should be handled accordingly.
- **Add restaurant** collects restaurant details, location and ordering preferences, then the administrator account. Review the details before creating both records in one transaction. Leaving the form discards unsaved work after confirmation.
- Select a restaurant name to view details. The pencil edits the restaurant. Ordering availability and administrator sign-in are independent.
- **Administrators** lists assigned restaurant accounts. The account control edits the person's name, email, password or access. Leave password fields blank to retain the existing password. Changing sign-in details or access ends the administrator's current session.
- The theme preference persists in the browser. The profile and sign-out controls are available from the account menu and sidebar.

## API and data coverage

All routes below are relative to `/api/main-admin/`. Platform permissions are checked in Django.

| Route | Purpose |
| --- | --- |
| POST `login/`, GET `me/`, POST `logout/` | Existing superuser session |
| GET `overview/` | Current totals, daily registrations for twelve calendar months including this month, date coverage, and up to five restaurants |
| GET `restaurants/` | Optional `search`, `access` (active, disabled, assigned, unassigned), `ordering` (open, paused), `sort` (name, -name, recent, oldest), `page`, `page_size` up to 100 |
| POST `restaurants/` | Provision restaurant and owner after review |
| PATCH `restaurants/{id}/` | Changed restaurant fields |
| PATCH `owners/{id}/` | Changed owner fields |

Ordering totals reflect the restaurant's ordering switch. The details panel also shows current availability, which can depend on scheduled hours. Registrations use the earliest recorded Django creation event for each existing restaurant. The timeline uses the platform time zone. Undated restaurants are included in totals and appear last when sorting by date. If no creation events exist, the dashboard shows current account status and an alphabetical list.

The restaurant model has no dedicated registration or update timestamp. Complete historical coverage requires a verified source for missing dates. Future timestamp fields would need a backend migration. No migration is required for this redesign. No platform notification, comprehensive audit feed or platform configuration API is available.

## Verification

Use the following commands in the frontend workspace.

```cmd
npm.cmd test
npm.cmd run typecheck --workspace main-admin
npm.cmd run lint --workspace main-admin
npm.cmd run build --workspace main-admin
npm.cmd run test:browser --workspace main-admin
```

The browser check requires an existing Vite process at port 5176, Chrome, and the sibling Restaurat_project virtual environment. Playwright routes browser API calls to Django's test client using a temporary in-memory SQLite database. Test accounts exist only there. The check does not start a web server. It writes screenshots to [screenshots](./screenshots/) outside the production build.

[Sign-in](screenshots/login.png) · [Dashboard](screenshots/dashboard-1366.png) · [Dark theme](screenshots/dashboard-dark.png) · [Tablet](screenshots/dashboard-768.png) · [Mobile](screenshots/dashboard-390.png) · [Directory](screenshots/restaurants.png) · [Restaurant details](screenshots/details.png) · [Onboarding](screenshots/onboarding.png) · [Mobile review](screenshots/review-mobile.png)

## Implementation inventory

| Area | Files |
| --- | --- |
| Updated app and design tokens | `index.html`, `src/main.jsx`, `src/App.jsx`, `src/style.css`, `package.json`, workspace `package-lock.json`, this README |
| Sign-in and brand | `src/Login.jsx`, `src/login.css`, `public/mark.svg`, `public/network.svg` |
| Navigation, shared components and authenticated data | `src/Layout.jsx`, `src/layout.css`, `src/ui.jsx`, `src/api.js` |
| Charts, directory and export | `src/Dashboard.jsx`, `src/dashboard.css`, `src/Directory.jsx`, `src/directory.css`, `src/data.js` |
| Drawers, stepper, review and validation | `src/Panels.jsx`, `src/Editor.jsx`, `src/Fields.jsx`, `src/forms.js`, `src/panels.css` |
| Frontend checks | `jsconfig.json`, `eslint.config.js`, `test/platform.test.js`, `checks/browser.mjs` |
| Updated Django platform API | `restaurant/main_admin/queries.py`, `serializers.py`, `views.py`, `urls.py` |
| Django test coverage | `restaurant/tests/test_platform_overview.py`, `restaurant/tests/platform_browser.py` |

Runtime dependencies added to this workspace are Lucide React for icons and Fontsource Geist for locally served fonts. React and SVG render the charts. New development tools include TypeScript and React type declarations for checking JavaScript, ESLint for linting and Playwright Core for browser verification.
