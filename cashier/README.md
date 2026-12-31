# Restaurant cashier POS

The existing Django API handles access, bills, pricing, stock, payments and receipts. The cashier uses the same React workspace as the other roles. Each app needs its own origin with the Django proxy at `/api/`.

## Open the cashier

From the frontend workspace, run `npm.cmd run dev:cashier` and open [Cashier](http://127.0.0.1:5175/). Start the Django backend separately, with migrations applied. Use the username or email and password issued by the restaurant admin.

In **Restaurant admin → Cashiers → Edit**, the owner controls each cashier's tools independently.

- **Show Tables & seats** starts on. Turning it off hides the occupancy view, blocks the table list, and prevents transfers. Open bills still identify the customer's table and seat.
- **Add and edit menu products** starts off. Enabling it adds **Add products** to the sidebar. This changes the restaurant menu. Deleting products stays with the restaurant admin.
- **Add existing menu items to open customer bills** starts off. Enabling it adds **Add items** on an open bill. Select products, variants, extras and quantities, then confirm the round. The new round is accepted and stays on the same bill.
- The remaining choices cover payments, cancellations, transfers, receipt reprints and totals. Transfer requires table visibility. The register checks for changes every five seconds while connected. The refresh button checks immediately.

In **Settings → Payment methods**, configure enabled tenders, split and partial payments, receipt text and optionally a restaurant UPI address. Test the merchant details before use. The QR is available for one full INR balance. Scan only after all items are served or cancelled.

## Register workflow

- F2 opens tables and seats when permitted. Open a table and select an occupied seat to inspect its bill. A transfer keeps the original guest visit and moves the bill.
- **Live orders** is the home screen. F4 and F8 return to this workspace. Select a bill to view the items and advance rounds through service. Cancellation requires a reason and permission.
- Collect payment on the same screen once each round is served or cancelled. Select a full balance, amount, equal share or items. Combine other served bills when enabled. Use the exact cash button or enter tendered cash. The server applies the amount due and computes change.
- For UPI and card, verify the provider result separately and enter transaction identifiers only. Enter a terminal reference for card. Never enter account or card credentials. Payments are recorded manually. The app has no gateway or terminal connection.
- Confirm the summary only after receiving funds. If a response is lost, choose **Check outcome**. **Stop if missing** takes the same server lock as a collection. It returns the recorded transaction or permanently blocks that request ID. Review the drawer and provider before recording a replacement. A browser restart on the same origin and account can recover the request ID. Clearing site data removes this local reminder.
- **History → Bills** lists closed bills. Open a bill to see all amounts applied and print a receipt. **History → Payment details** shows individual allocations. A single bill can have multiple payments and a combined payment can apply to multiple bills. The cashier's own daily totals appear here when permitted.
- Choose 58 mm or 80 mm in **Device settings**. Match the paper in the print dialog, disable browser headers and footers, or use Save as PDF. No physical printer or drawer is controlled directly.

## Install

Use a production build for the service worker. From the frontend root run `npm.cmd run build --workspace cashier`, then `npm.cmd run preview --workspace cashier` for a local check. Use the localhost URL Vite prints. For a separate phone or tablet use a trusted HTTPS cashier origin with the same Django proxy. Plain network IPs over HTTP do not provide the required secure context.

Sign in, then use **Device settings → Install cashier app** where offered, or the browser’s install action. On iOS use Safari’s Add to Home Screen. The app opens standalone. Device settings offers a reload when a new worker is waiting. The shell caches static files only. Financial actions require an active connection. Lock ends the local session and requests token revocation. If offline, the prior server token may last until rotation or expiry.

## Verification

From the cashier directory run `npm.cmd test`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build` and `npm.cmd run test:browser`. Browser tests use local Chrome and isolated fixtures at an intercepted test origin. They require no running Django or Vite process and never contact a payment provider.
