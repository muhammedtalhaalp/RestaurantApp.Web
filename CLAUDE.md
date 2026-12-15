# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Restaurant management web app (POS, kitchen display, table/floor plan, QR menu, admin reports). It runs on classic **ASP.NET MVC 5 on .NET Framework 4.7.2**, not ASP.NET Core. It uses Entity Framework 6 (database-first EDMX), SignalR 2 (OWIN) and jQuery/Bootstrap 5. UI text, comments, role names and status values are in **Turkish**.

The real project lives in `RestaurantApp.Web/`.

## Build & Run

- Open `RestaurantApp.Web.sln` in Visual Studio and run with IIS Express (`https://localhost:44309/`). The default route goes to the public landing page `Home/Index`; login is `/Auth/Login`.
- Command-line build (NuGet packages are restored into `packages/`):
  ```
  "C:\Program Files\Microsoft Visual Studio\2022\Community\MSBuild\Current\Bin\MSBuild.exe" RestaurantApp.Web.sln /p:Configuration=Debug
  ```
- The database is SQL Server Express: `.\SQLEXPRESS`, catalog `RestaurantAppDB`, integrated security (connection string `RestaurantAppDBEntities` in `Web.config`).
- Tests (see `tests/README.md`):
  - `tests/RestaurantApp.Tests` (MSTest, `dotnet test tests/RestaurantApp.Tests`): money and business rules in helpers (`OrderAmounts`, `DeliveryWorkflow`, commission, `PasswordHasher`, `LoginThrottle`, `ImageSignature`, `ProductDescription`, `Allergens`). It does not reference the web project (old-style csproj); it compiles the helper files and `Data/*.cs` directly through `<Compile Include>` links, so only helpers without `System.Web` can be tested. Code that changes money must get a test here.
  - `tests/js` (`node --test "tests/js/*.test.mjs"`): `CostCalc` and `RecipeImport` from `cost-calculation.js`, loaded with a jQuery stub (`load.mjs`).
  - `tests/api/yetki_testi.py <url>`: role × endpoint matrix against a running server (creates temporary users per role directly in the DB, deletes them at the end; read-only endpoints only). Add a row to `BEKLENEN` when an endpoint or its roles change.
  - CI: `.github/workflows/ci.yml` builds the solution (Release), runs the C# and JS tests, `node --check`s every page script and runs `flutter analyze`. The API test is not in CI (needs the DB).
- There is no lint setup.
- Secrets (`JwtSecretKey`, `SmtpSenderEmail`, `SmtpSenderPassword`) live in `RestaurantApp.Web/Secrets.config`, which is gitignored and pulled in by `<appSettings file="Secrets.config">` in `Web.config`. Copy `Secrets.config.example` to create it. Never put secrets back into code or `Web.config`. The file is not in the `.csproj`, so it must be copied to the server by hand on deploy.

## Architecture

### Data layer (database-first)
- `Data/Model1.edmx` is the source of truth. `Model1.Context.cs`, `Model1.cs` and the entity classes (`AppUsers`, `AppOrders`, `AppOrderDetails`, `AppProducts`, `AppCategories`, `AppTables`, `Companies`, `HygieneViolations`, `ChannelSettings`, `UserDevices`, `FloorPlanElements`, `FloorPlanSections`, `Cost*`, `ProductStockEvents`, `ForecastRuns`, `SalesForecasts`, `DailyClosings`, `OrderActionLogs`) are **T4-generated**. Don't hand-edit them: change the DB, then use "Update Model from Database" in the EDMX designer.
- Controllers create the context directly (`private RestaurantAppDBEntities db = new RestaurantAppDBEntities();`). There is no repository or service layer, and the business logic lives in the controller actions.
- **Multi-tenant by `CompanyId`.** `AppUsers`, `AppProducts`, `AppCategories`, `AppTables`, `AppOrders` and `HygieneViolations` all carry a `CompanyId`.
  - The current company comes **only** from the JWT `CompanyId` claim (`JwtHelper.CompanyIdClaim`). Never read it from a request parameter, and never fall back to "first admin" or `1`.
  - Controllers for logged-in users inherit `Controllers/TenantController`, which provides `CurrentCompanyId` and `CurrentUserId`.
  - Every query against those tables must filter by company. When looking a record up by id, include the company in the same lookup (e.g. `p.ProductId == id && p.CompanyId == CurrentCompanyId`), so another restaurant's ids come back as "not found".
  - `AppOrderDetails` has no `CompanyId`. Reach it through a company-checked order.
  - The public QR menu (`MenuController`) finds the company from `?tableId=` or `?companyId=` in the URL.
    - `GetMenuData` returns everything in one call: restaurant and table name, active categories, products, and `popularProductIds` (the best sellers of the last 30 days, topped up with the newest products).
    - Descriptions go out only as `ProductDescription.Text`. Recipes are internal kitchen data and must never reach this public endpoint.
    - **Allergens:** `AppProducts.Allergens` (`Database/024`): comma-separated keys from `Helpers/Allergens` (the 14 mandatory ones); `NULL` = not checked yet, empty = checked, none. Edited in Menü Yönetimi → "Alerjenler" (`allergens.js`, `Admin/GetAllergens` / `SaveAllergens`), which pre-selects suggestions read from the recipe ingredients. Only confirmed values reach the QR menu; an unchecked product says "ask our staff". Never publish a suggestion unconfirmed.
    - The page (`Views/Menu/Index.cshtml` + `qr-menu.js`) is phone-first. Search and the category scroll-spy run client-side.
    - QR codes are managed on their own Admin page, `/Admin/QrMenu` (`qr-menu-admin.js`/`.css`), which has its own sidebar entry and is no longer part of Masa Yönetimi.
      - `AdminController.GetQrCodes` returns the general menu link (`?companyId=`) and one link per table (`?tableId=`, so the menu shows the table name). QR images come from an external QR service.
      - The page can download, copy, preview and print labels for one table or for all tables.
      - The old `/Admin/TableManagement?modal=qr` link redirects there.
- Status values are Turkish string literals compared directly in code:
  - Order statuses: `Hazırlanıyor`, `Hazır`, `Servis Edildi`, `Teslim Edildi`, `Yolda` (delivery only), `Tamamlandı`, `İptal`.
  - Table statuses: `Bos`, `Dolu`.
  - Keep these spellings exactly.
- Non-obvious column semantics. Read these before touching orders or payments:
  - **`AppOrderDetails.ReturnReason` doubles as the per-item kitchen status.** `null` means it is being prepared. `"Hazır"` means ready. `"Servis Edildi"` means served. Only when `IsReturned = true` does it hold an actual return reason. Kitchen, waiter and report queries all filter on these values.
  - **`AppOrders.TotalAmount` is the remaining unpaid balance, not the order total.** Amounts actually collected are in `CashAmount`, `CreditCardAmount`, `MealCardAmount` and, for prepaid delivery orders, `OnlineAmount`. Use `Helpers/OrderAmounts.Value(order)` (paid + remaining) for revenue and reports.
    - Always update `TotalAmount` **incrementally**: add the value of added items, and subtract returns, deletions and payments (`TableController.ApplyPayment`).
    - Never recompute it from `AppOrderDetails`. Doing so silently wipes out payments already taken, and older orders also have detail rows that were deleted by the previous item-payment code.
  - **Complimentary items and discounts** (Admin and Kasiyer only; `TableController.MakeComplimentary` / `UndoComplimentary` / `ApplyDiscount` / `RemoveDiscount`; UI in `bill-actions.js`, shared by Masa Kontrolü and Masa Yönetimi, shown when `window.canDiscountBill`):
    - A complimentary line has `UnitPrice = 0` (part of a line is split off into its own row); the old price is in the log. A discount only reduces `TotalAmount`; there is no discount column, the bill's discount is read from the log (`discountTotal` in `GetActiveOrderByTableId`). So revenue reports are already net of both.
    - With a discount, item prices can add up to more than the remaining bill; payment screens cap at the remaining amount.
  - **Action log** (`OrderActionLogs`, `Database/024`, `Helpers/ActionLog`): every action that lowers a bill (complimentary, discount, return, item deletion, delivery cancellation) records who, when, why and how much, and shows as "İşlem kaydı" on Gün Sonu. It can't be deleted in the app. New code that lowers a bill must call `ActionLog.Add` in the same `SaveChanges`. `DeleteOrderItem` requires a reason.
  - `AppOrderDetails.PaidQuantity` records how many units of a line have been paid by item-based payment. Paid lines are no longer deleted. A line with `PaidQuantity > 0` cannot be returned or reduced.
  - `AppOrders.ReadyDate` (`Database/016`) is set by `KitchenController` when the whole order becomes ready. Kitchen Performance measures `CreatedDate` → `ReadyDate`; older orders without it fall back to `DeliveredDate` for dine-in only, because a delivery order's `DeliveredDate` is the hand-over to the customer (courier time included).
  - `AppOrderDetails.CreatedDate` is when the item was added. The kitchen waiting time is measured from it. `AppOrders.CreatedDate` is when the order was first opened and must not be reset when items are appended.
  - `CreateOrder` takes unit prices from the database (`AppProducts.Price`). It ignores any price sent by the client. Only Admin, Garson and Kasiyer may call it, and one line is capped at 999 units. Product prices must be between 0 and 1,000,000 (`AddProduct` / `UpdateProduct`).
  - POS screen (`Views/Order/POS.cshtml` + `pos.js`): the table picker opens directly (its header also has "Paket servis"). Tapping a whole product card adds it and a badge shows the quantity in the cart; a product tapped before a table is chosen is kept in `pendingProductId` and added after the choice. Search covers all products and ignores Turkish characters; Enter adds the only match. The sidebar starts collapsed on this page. There is one note for the whole order, not per item (user's decision).
  - Kitchen cards (`kitchen.js`, `.kt-*`): items and the full order note are on the card, with no detail dialog. Tapping an item marks it ready (`kitchenCheckedItems`, kept across refreshes); the button sends the marked items or the whole order. Header: purple, amber from 10 min, red from 15 min or when urgent. The strip above sums dishes that occur in several orders.
    - **Undo ready:** both "ready" actions return an `undoToken`; a box at the bottom of the kitchen screen offers "Geri al" for `ReadyUndoSeconds` (60 s) and then disappears. `KitchenController.UndoReady` keeps the data only in memory, refuses once items are served or the order is out for delivery/closed, and sends a correction push to waiters/courier.
  - Change calculator (`BillActions.changeBox`): on the payment dialogs of Masa Kontrolü and Masa Yönetimi the cashier enters or taps the cash given and sees the change. Display only, never stored.
  - Urgent/VIP orders: the POS "Acil Sipariş" checkbox under the order note sends `IsPriority` with `CreateOrder`. The kitchen, courier and delivery board sort these first. There is no way to toggle priority after the order is created.
  - Categories are managed in Menü Yönetimi's "Kategoriler" dialog: add, rename (`Category/Rename`, unique name per company), reorder, deactivate and delete.
    - **Order:** `AppCategories.SortOrder` (`Database/021`) is set by dragging rows (pointer events, so it works with touch from the grip handle; `Category/Reorder` takes every category id of the company in the new order). `GetCategories`, the QR menu, the recipes page, the cost page and the product lists (`Order/GetProducts`, kitchen) sort by it, and the Menü Yönetimi table groups products in that order. New categories go to the end. Any new category list must use `OrderBy(c => c.SortOrder).ThenBy(c => c.CategoryId)`.
    - **Sold by piece:** `AppCategories.SoldByPiece` (`Database/023`, the "Adetle satılır (içecek)" switch, `Category/SetSoldByPiece`; new categories named "içecek" start on) marks drinks and packaged products. They are counted in pieces ("adet"), never portions: they are left out of every best-seller list (Ciro ve Grafikler, Mutfak Performansı, QR menu "popular") and portion count (kitchen "Çıkan Porsiyon", the cost page's monthly portions), and the forecast page lists them in their own section with "adet" (`byPiece` in `GetLatest` and `GetSalesHistory`; `sales_forecast.py` keeps `totalPortions`/`dailyTotal` food-only and reports drinks as `totalPieces`/`dailyTotalPieces`; the page bases the reliability label on portions only). Revenue still includes them. New best-seller or portion queries must filter `!d.AppProducts.AppCategories.SoldByPiece`.
    - `Category/Delete` deletes only a category with **no products at all**, counting inactive products too.
    - The reason is that `FK_AppProducts_AppCategories` is NO ACTION and products are referenced by past orders.
    - Otherwise the user is told to move the products away or to deactivate the category.
    - `GetCategories.productCount` counts all products.
  - **Recipes are stored as JSON inside `AppProducts.Description`**, as `{hasRecipe, productDesc, cookTime, station, ingredients, instructions, chefTip}`; see `KitchenController.SaveRecipe`. Any code that shows a product description must handle both plain text and this JSON. On the server use `Helpers/ProductDescription`: `Text` returns the readable text, `HasRecipe` tells whether a recipe exists, and `WithText` changes only `productDesc` and keeps the recipe. `UpdateProduct` and `SaveRecipe` use it. `KitchenController.DeleteRecipe` (Admin and Mutfak Şefi only; the view hides the button through `window.canDeleteRecipe`) uses `WithoutRecipe`, which keeps only the menu description. Never assign a form value to `Description` directly.
  - A table is meant to have one open order. "Open" means status is not `Tamamlandı` and not `İptal`, and `CreateOrder` appends items to the oldest open order. Existing data does contain tables with several open orders, so table-level code must sum and loop over all of them rather than taking `FirstOrDefault`.
- Schema changes are hand-written, idempotent SQL scripts in `Database/` (numbered, e.g. `001_...sql`), run against `.\SQLEXPRESS` with `sqlcmd -S .\SQLEXPRESS -E -I -i <file>`.
  - **Always pass `-I`** (QUOTED_IDENTIFIER ON). `AppOrders` has a filtered index (`IX_AppOrders_CourierId`), so without `-I` both its creation and any later ad-hoc `sqlcmd` UPDATE or DELETE on `AppOrders`/`AppUsers` fail. EF connections already have the setting on.
  - Make each step of a script check its own existence, so that a half-failed run can simply be re-run. After each script, update the EDMX by hand: SSDL, CSDL and mapping must all change together, along with the matching generated entity class. Alternatively, run "Update Model from Database" in Visual Studio.
  - **New server:** `Database/000_Baseline_Schema.sql` creates the whole schema (database with `Turkish_CI_AS`, all tables except `DemoOrderMarks`, defaults, indexes, FKs) in one run; the numbered scripts can still run after it (they are idempotent). It is generated from the live DB by `tools/db-schema/semayi-yaz.ps1` (SMO); **after every schema script, regenerate it** and commit both.
  - Indexes for the hot paths (`Database/025`): `IX_AppOrderDetails_OrderId`, `IX_AppOrders_TableId_Status`.
  - Backups: `tools/db-backup/yedekle.ps1` (full backup with CHECKSUM + `RESTORE VERIFYONLY`, optional copy to another disk, keeps 14). SQL Express has no Agent, so it runs from Task Scheduler (the user registers it; see its README). Photos and secrets are not in the DB.

### Public site and free trial
- The default route is `Home/Index`, the public landing page (`HomeController`, `[AllowAnonymous]`, no layout, `Library/styles/landing.css` + `landing.js`, the same dark purple look as Login). It shows features, the AI modules (marked as pilot), how it works, packages without prices, an FAQ and the contact details. A logged-in user sees "Uygulamaya git" (`RoleHome.For(role)`). "Ücretsiz dene" opens `/Auth/Login?kayit=1`, which starts on the sign-up form; Login has an "Ana sayfa" link back.
- Landing effects, all in `landing.js` + `landing.css`:
  - The hero heading has a rotating phrase (`.lp-rotator`; every phrase sits in the same grid cell, so the layout never shifts).
  - The app mock is live: tables change state, the bill for Masa 1 fills line by line and gets paid, and the floats ping. The rows box has a reserved `min-height`.
  - The mock tilts toward the mouse and a glare follows it (fine pointer only, above 900px).
  - The background has an aurora drift.
  - A stats band shows real numbers only (10 modules, 6 roles, 2 AI modules, trial days).
  - The "Maliyet" section (`#maliyet`, `lpCost`) shows a sample cost card whose scenes (heavier portion, ingredient price rise) recompute cost and suggested price with the same formula as the app.
  - Feature cards have a cursor spotlight and a border glow.
  - The camera box has a scan line, scripted table states and the alert appearing and disappearing.
  - The "Nasıl çalışır" line fills on scroll. It is horizontal only; when the steps stack on phones there is no line, but the numbers still light up.
  - Loops run only while their element is on screen and the tab is visible (`visibleLoop`).
  - `prefers-reduced-motion` turns everything off, and without JS the page stays static.
- **Scroll scenes** (2026-12-12). An inline script in the `<head>` of `Index.cshtml` adds `lp-motion` to `<html>` when motion is allowed, and `lp-webgl` when the browser can draw WebGL. Every scene is shown only under these classes; without them the page is the old static one.
  - **Intro** (`#lpIntro`, before the hero, 240vh with a sticky stage): a 3D serving cloche (the logo) on a plate. On scroll the lid lifts away and light leaks out. Under it the restaurant itself is "served": a miniature 3D restaurant on the plate (`buildDiorama`, built in real metres and scaled by `DIO_SCALE`): a wooden parquet floor, tables with chairs, seated guests with plates and glasses while a table is busy, a soft coloured ring on the floor for the table state (empty/busy/ready), a kitchen with a steel counter, burning hob and a chef, a cash desk with a cashier, and an aproned waiter carrying a tray from the pass to the tables (`makePerson`: jointed humanoid figures with walk and sit poses; the user asked for human-like figures, not puppets). Warm light and soft shadows (shadows above 900px only). HTML tags (`#lpIntroTags`; on narrow screens only "Masa 4 · Hazır"). The caption sits at the top where the title was, so it never covers the plate. The user rejected an app card coming out from under the lid (2026-12-12). `landing.js` sets `--p`/`--k` for the title and the caption; until the 3D is ready (or if it fails) the logo tile is shown instead.
  - **"Bir siparişin yolculuğu"** (`#yolculuk`, after the features, 460vh sticky): five app screens (POS → kitchen → waiter phone → payment with change → end of day) turn in 3D as you scroll; `[data-at]` parts appear by the screen's own progress. It is plain HTML/CSS driven by `landing.js`. Without `lp-motion`: step list on the left, the screens below each other.
  - **Salon krokisi** (`#salon`, before the AI section, 420vh sticky, needs `lp-webgl`): a low-poly 3D floor (walls, kitchen, bar, cash desk, 10 tables). The camera flies from a top-down plan into the room; tables appear, fill (purple), become ready (teal), and the ceiling camera flags "sat down, no order" / "needs clearing" (amber). Captions and HTML tags over tables follow the scroll. If Three.js fails to load, `lp-no3d` hides the section.
  - **Devices** (`#ekranlar`, before "Nasıl çalışır"): a CSS 3D tablet, kitchen monitor and phone with mini app screens; they turn as the section passes and lean toward the mouse. Size per breakpoint through `--s`.
  - Small touches: a scroll progress line under the top bar, `h2` headings rise word by word, Lenis smooth scrolling (CDN, mouse devices only; touch keeps native scrolling).
  - The 3D code is in `landing-3d.js` (an ES module). It loads Three.js **0.187.0** from jsDelivr (`/+esm`, a single minified file, ~160 KB gzip) only when both classes are present. Models, materials and the studio reflections are generated in code; there are no model or texture files. Scenes render only while on screen and the tab is visible, at a pixel ratio of at most 1.75; shadows only above 900px. Scroll smoothing is time-based, so slow devices don't lag behind.
- Packages and contact details live in `Helpers/ProductInfo` (`Plans`; `ContactEmail`/`ContactPhone`/`ContactWhatsApp` appSettings; empty ones are hidden). The repo is public, so the real values go in the gitignored `Secrets.config` (it overrides the empty keys in `Web.config`).
- **Sign-up is e-mail verified:** `ApiRegister` validates the form and e-mails a 6-digit code (`EmailHelper.SendRegistrationCode`); the details wait in Session (`PendingRegistration`, password already hashed, 10 min, 5 wrong tries, 3 resends). `RegisterVerify(code)` creates the company and Admin; `RegisterResendCode` sends a new code. Login shows the code step in the `LzOtp` dialog.
- **Free trial:** `RegisterVerify` sets `Companies.TrialEndsAt = now + TrialStatus.TrialDays` (14; `Database/012`). `NULL` means no limit, which covers existing restaurants and paid ones. `Helpers/TrialStatus` caches the end date for 1 minute.
  - `JwtAuthorizeAttribute` checks it after the role check. An expired company's browser requests redirect to `/Subscription/Expired`, and API clients get 403 `{code:"trial_expired"}`. Only actions/controllers marked `[AllowExpiredTrial]` (the `SubscriptionController`) stay open; `Auth/Logout` has no filter.
  - `ApiLogin` sends an expired company straight to `/Subscription/Expired`. Data is never deleted. To extend or activate: `UPDATE dbo.Companies SET TrialEndsAt = NULL` (or a new date). There is no payment integration yet.
  - `_Layout` shows Admins a "X gün kaldı" bar (`.lz-trial-bar`, amber when 3 days or fewer) while a trial runs.

### Auth
- Custom JWT, not ASP.NET Identity. `AuthController.ApiLogin` issues the token with `Helpers/JwtHelper` and stores `JWToken`, `UserId`, `UserRole` and `FullName` in **Session**. The client also keeps the token in `localStorage`, and every page JS sends it through `$.ajaxSetup`.
- `Filters/JwtAuthorizeAttribute` reads the token from Session, or from an `Authorization: Bearer` header, validates it with `JwtHelper.ValidateToken` (signature, expiry, and presence of the `CompanyId` claim) and checks `Roles`.
  - Browser requests (token in Session) are redirected to `Auth/Login` or `Error/AccessDenied`.
  - API clients (token in the `Authorization: Bearer` header, or an `X-Client-App` header, as the Flutter app and the hygiene camera send) get `401`/`403` with JSON `{ success:false, code:"unauthorized"|"forbidden", message }` instead of a redirect.
  - After the signature check it asks `Helpers/UserStatus.IsValid(userId, role, companyId)` (30 s cache): a deactivated or deleted account, or one whose role/company changed, is rejected even with an unexpired token. Code that deactivates or changes a user must call `UserStatus.Forget(userId)`. The hub applies the same check when joining the company group.
  - Leaving `Roles` empty means any logged-in user. On success it sets `HttpContext.User`. To find the current user, read the `ClaimTypes.NameIdentifier` claim (see `AuthController.GetCurrentUser`), and never fall back to "the first active user".
- Passwords are stored with `Helpers/PasswordHasher` (PBKDF2-SHA256, format `PBKDF2$iter$salt$hash`). Legacy plaintext passwords are still accepted and are re-hashed on the next successful login. Always use `PasswordHasher.Hash` and `Verify`, and never compare `PasswordHash` in a LINQ query.
- `ApiLogin` is throttled by `Helpers/LoginThrottle` (in memory: 5 failures per account and 20 per IP within 15 minutes; staff passwords are 6-digit numbers, so this matters). `ApiRegister` allows 5 sign-ups per IP per hour.
- **Security rules for new code** (from the security review, 2026-12-03): anyone can sign up as the Admin of a new trial company, so Admin-only endpoints are reachable by strangers and must never trust input either.
  - Uploads that land in a web-served folder take their extension from the file content (`Helpers/ImageSignature`), never from the client file name.
  - Text typed by any user (notes, reasons, names, addresses, recipes) goes into HTML only through `escapeHtml(...)` (defined once in `_Layout`; it also escapes quotes, so it is safe inside attributes. Only the no-layout QR menu `qr-menu.js` has its own copy. Don't add local copies), or `.text()`. Plain-text exports (Excel) are not escaped.
  - `Web.config` sends `X-Frame-Options`, `nosniff`, `Referrer-Policy`, a minimal `Content-Security-Policy` (`frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'`; no script rules, because views use inline scripts), hides version headers and sets `SameSite=Lax` cookies; `Web.Release.config` adds `requireSSL`, HSTS and `customErrors On`. Request size: `maxRequestLength` 6144 KB and `maxAllowedContentLength` 6 MB, so 5 MB photo uploads reach the action and get a proper JSON answer.
  - Every CDN `<script>`/`<link>` carries `integrity="sha384-…" crossorigin="anonymous"` (SRI), including the Lenis script `landing.js` adds at runtime. When a CDN version changes, recompute the hash (`curl -s URL | openssl dgst -sha384 -binary | openssl base64 -A`), or the browser refuses the file.
  - `AppProducts.ImageUrl` must be the default image or `/Content/images/products/<guid>.<ext>` (`AdminController.IsValidProductImage`); anything else is rejected by `AddProduct`/`UpdateProduct`.
- Roles (exact strings): `Admin`, `Garson`, `Kasiyer`, `Mutfak Şefi`, `Mutfak`, `Kurye`. A `Kurye` is sent to `/Courier/Index` after login. The old combined role `Garson/Kasiyer` was renamed to `Kasiyer` by `Database/007`; don't reintroduce it.
- **First login with a temporary password:** `AddStaff` sets `AppUsers.MustChangePassword` (`Database/017`). Until the user picks a password, `JwtAuthorizeAttribute` (via `UserStatus.MustChangePassword`) sends browsers to `/Auth/SetPassword` and gives API clients 403 `{code:"password_change_required"}`; only actions marked `[AllowPasswordChange]` (`SetPassword`, `SetInitialPassword`, `DeviceController`) stay open. `ApiLogin` returns `mustChangePassword`; the mobile app then shows `set_password_screen.dart` and keeps the token in memory only. Every place that sets a user-chosen password clears the flag and calls `UserStatus.Forget`.
- Staff referenced by orders (`AppOrders.UserId` or `CourierId`) cannot be hard-deleted. `AdminController.DeleteStaff` sets `IsActive = false` instead, which blocks login and hides them from lists. Personel Yönetimi can edit name, e-mail and role (`UpdateStaff`; never an Admin account, never the Admin role, e-mail unique; `Username` follows the e-mail when it was the e-mail; a role change logs the user out through `UserStatus.Forget`) and show/re-activate inactive staff (`GetStaffList?includeInactive=true`, `ActivateStaff`). Access is applied per controller and per action with `[JwtAuthorize(Roles = "...")]`. `_Layout.cshtml` builds the navigation from `Session["UserRole"]`.
- `JwtAuthorizeAttribute` honors `[AllowAnonymous]` on the action or the controller. The only public endpoints are `MenuController` (the QR menu for customers) and the `Auth` login actions.
- `AiVisionController` is called by the hygiene-camera program in `tools/hygiene-camera/`, not by page JS. See below.

### Real-time (SignalR)
- `Startup.cs` (OWIN) calls `app.MapSignalR()`. `Hubs/OrderHub` (`orderHub`) sends `onNewOrderCreated`, `onOrderReady`, `onOrderDelivered` and `receiveHygieneAlert`.
- **Notifications are per company.** On connect, the hub validates the JWT passed as `access_token` in the query string and adds the connection to the group `OrderHub.CompanyGroup(companyId)`. Client JS must set `$.connection.hub.qs = { access_token: getAuthToken() }` before `hub.start()`. `getAuthToken()` is defined in `_Layout.cshtml` and returns the **Session** token rendered into the page (`window.lezzetAuthToken`). Don't rely on `localStorage` alone: it was never filled by the real login page, which once broke every live notification. Send to `Clients.Group(...)`, never `Clients.All`.
- Server code pushes through `GlobalHost.ConnectionManager.GetHubContext<OrderHub>()` (for example in `OrderController`). `OrderHub` has **no client-callable send methods**: `onOrderReady` is sent by `KitchenController.BroadcastReady` and `onOrderDelivered` by `OrderController.ApproveOrderDelivery`. Don't add hub methods that relay client-supplied text to other users.
- A page that needs SignalR includes `~/Scripts/jquery.signalR-2.4.3.min.js` and `~/signalr/hubs` in its `scripts` section.

### Front-end
- Each page is a Razor view plus its own JS/CSS pair: `Library/scripts/<page>.js` and `Library/styles/<page>.css`. The views load these through `@section styles` / `@section scripts` with a `?v=@DateTime.Now.Ticks` cache-buster.
- All CDN files are pinned to exact versions with `integrity` hashes (see the security rules above); when upgrading, change both and recompute the hash.
- jQuery, Bootstrap, Font Awesome, SweetAlert2 and Chart.js come from CDNs in `_Layout` (and in the views without a layout). The only local vendor script is `Scripts/jquery.signalR-2.4.3*.js`.
  - There is no bundling: `BundleConfig` and the Web.Optimization/WebGrease/Antlr packages were removed together with the unused template copies of Bootstrap, jQuery, jQuery Validation and Modernizr. Don't bring them back.
  - The `jQuery` NuGet package stays in `packages.config` only because SignalR.JS depends on it.
- **Home pages** (`Admin/Index`, and `Order/Index` for Garson/Kasiyer) render `Views/Shared/_HomeCards.cshtml` + `home-cards.css`: a plain white greeting strip (logo tile, greeting, date and role, quick actions) and grouped cards. All cards stay in the brand purple; the user does not want other card colors. The cards come from `Helpers/HomeMenu` (`ForAdmin`, `ForStaff`) and must list the same pages as that role's sidebar in `_Layout`; when you add a sidebar page, add its card there too.
- **New pages must use `_Layout.cshtml`** and follow the existing look: an `h4` title with a purple icon plus a muted subtitle, white rounded cards, and the brand color `#4a154b`. Users expect the same sidebar, profile menu and logout on every role's screen.
- **Design system: `Library/styles/lezzet-ui.css`** (light theme, font Plus Jakarta Sans).
  - `_Layout` loads it **after** the page's `@section styles`, so Bootstrap components (card, btn, form, table, modal, badge, dropdown, nav) and the shared purple classes (`btn-purple`, `btn-purple-main`, `btn-brand`, `btn-outline-purple`/`-brand`, `text-purple-main`, `text-brand`, `card-clean`) look the same on every page. SweetAlert2 and jQuery UI are themed there too.
  - **Logo (one everywhere):** a serving cloche with a leaf on top, in a purple gradient rounded square. Files: `Content/images/brand/lezzet-glyph.svg` (white drawing, no background) and `lezzet-mark.svg` (with background; favicon), plus `favicon.ico`. Inside a purple tile write `<span class="lz-logo"></span>` (in `lezzet-ui.css`, `landing.css` and inline on Login). It is used in the sidebar, landing, Login (a non-clickable brand mark with the name under it), the loader and the Swal loader. The mobile app uses the same drawing (`ic_launcher_foreground/monochrome.xml`, mipmap PNGs, `assets/brand/logo_glyph.png` on the login screen). Don't bring back Font Awesome leaf/utensils as the logo.
  - Loading states use the brand loader `.lz-loader` (the purple logo pulsing inside a rotating gradient ring; `.lz-loader-sm` is the small side-by-side form for table rows and modals). Page JS builds it with `lzLoader(text, small)` from `_Layout`; static views write the markup directly. The same CSS restyles SweetAlert2's `Swal.showLoading()` ring (`.swal2-loader`; never give it a `display`, Swal toggles that). Small in-button "Kaydediliyor…" spinners stay `fa-spinner`.
  - Charts use Chart.js **pinned to 4.4.1** plus `Library/scripts/lz-charts.js` (`LzCharts`), which sets the theme (font, recessive solid grid, tooltip with the value first) and provides Turkish money formatting (`money` → 1.234,50 ₺, `moneyAxis(v, this.max)` one style per axis: 5.000 ₺ / 15 bin ₺ / 1,2 Mn ₺), `emphasis` (single-series charts: the key bar in accent `#7b2d7e`, the rest muted `#c4a6c7`), the `referenceLine` and `valueLabels` plugins, and stat-tile `delta` and `sparkline`. Label selectively (the emphasised bar, or the tips of a few ranked bars); never a number on every point. Used by Ciro ve Grafikler (`financial-reports.js`) and Mutfak Performans.
  - `GetFinancialData` also returns `comparison` (yesterday up to the same time of day) and a 12-day `trend` (revenue, order count, average ticket) for the stat tiles. Buckets that haven't started yet are `null`, so they render empty rather than as zero.
  - Verification-code entry uses the dark dialog component `Library/scripts/lz-otp.js` + `Library/styles/lz-otp.css` (`LzOtp.open(view)`, `dialog.setView`, `LzOtp.post` = form-encoded fetch with the session cookie). Digit boxes with a border light trace per digit, shimmer when complete, paste/autofill typed in one by one; on success the card glows teal, the boxes merge into a check badge and a "Devam et" button appears. A view's `onSubmit` returns `{success:false,message,clearCode}`, `{success:true,next:view}` or `{success:true,successTitle,…,onContinue}`. Used by the login "Şifremi unuttum" flow (e-mail → 6-digit code + new password) and Profil Ayarları password change (4-digit code → new password). The component carries its own colors because the login page doesn't load `lezzet-ui.css`.
  - List tables use `.lz-table` inside `.lz-table-wrap` (dark purple header, white/lilac rows, `.lz-n` for right-aligned numbers); with `.lz-list-card`, `.lz-toolbar`, `.lz-search`, `.lz-chips`/`.lz-chip` (filter chips with counts) and `.btn-action-icon` around them; used by Mutfak Raporu, Menü Yönetimi (`Admin/Dashboard`) and Personel Yönetimi.
  - **Sipariş Takip** is one page for Admin, Garson and Kasiyer: `/Order/OrderTracking` (`order-tracking.js`/`.css`, `.ot-*` cards in a `.lz-list-card` with search and chips; ready tables first, teal like the kroki "ready" state; "Teslim aldım" → `ApproveOrderDelivery`; a ready push plays the chosen sound, kept in `localStorage.WaiterSelectedSound`, and shows a toast). The old `/Admin/OrderTracking` and `/Order/WaiterOrderTracking` redirect there. The kitchen report (`GetKitchenReportByDate`) is Admin-only.
  - Use its `--lz-*` tokens instead of new hard-coded colors. Page CSS should only hold page-specific pieces, styled with more specific selectors.
  - The sidebar is a dark purple gradient, and the top bar is a floating frosted-glass strip.
- `Views/Auth/Login.cshtml` uses the dark, premium style of the mobile app.
  - The sign-in/sign-up switch moves `.forms`, `.card-hero-inner` and `.active-bar` by `top` in JS. Keep the 520px panel heights and the 200%/33.33% sizes.
- In `.cshtml` files, CSS at-rules must be written `@@media` / `@@keyframes`, or Razor treats them as code.
- `_Layout.cshtml` is responsive.
  - Below 992px the sidebar slides off-canvas and is opened with the top-bar `#btnMobileMenu` (the `body.sidebar-open` class, with a backdrop).
  - The desktop collapse button is hidden there.
  - The "ready orders" bell is not rendered for `Kurye`.
- `Views/Auth/Login.cshtml` has no layout. Its login and register AJAX are **inline scripts in the view**; there is no separate login JS file.
- The page JS talks to controller actions returning `JsonResult` through `$.ajax` with hard-coded URLs (for example `/Kitchen/GetActiveOrders`). Responses are usually `{ success, message, data }`-style objects.
- **The server culture is tr-TR**, where the decimal separator is a comma, while JS sends `125.5`. `Helpers/InvariantDecimalModelBinder`, registered for `decimal` and `decimal?` in `Global.asax.cs`, binds form and query values with InvariantCulture. Don't remove it, and don't parse money strings with the current culture.
- The project uses the old-style `.csproj`, so new files (views, JS, CSS, C#) must be added to `RestaurantApp.Web.csproj` as `Content`/`Compile` items, or they won't deploy or compile.
- **New `.cshtml` files must be saved as UTF-8 *with BOM*.** Without a BOM, Razor reads the file with the Windows Turkish code page, and every Turkish character in the view's own text shows up garbled (e.g. "ÅŸ" instead of "ş"). All existing views start with `EF BB BF`. Check with `head -c3 file | od -An -tx1`. There must be **exactly one** BOM. The Write tool keeps an existing BOM when it overwrites a file, so don't prepend another. A doubled BOM is output as a text character, which pushes `<meta>` into `<body>` and leaves an empty line at the top of the page.

### Floor plan (Kroki)
- Each area or floor (Salon, Alt Kat, 1. Kat Balkon…) has its own plan on a **logical 1200x700 canvas**.
  - Tables keep their place in `AppTables.PosX/PosY/Width/Height/Shape` (`Square`/`Circle`).
  - Architectural items live in `FloorPlanElements` (`Database/009`), per company and section, with `Rotation`.
  - `zemin` (floor / room) draws the building's real outline. An L-shaped shop is two `zemin` pieces, and everything outside them is shown hatched as "outside the building".
  - The other items are kolon, mutfak, kasa, fırın, bar, wc, depo, merdiven, kapı, pencere, duvar, bitki and yazı.
- **Draft and publish.** The admin's edits autosave as a *draft*.
  - `FloorPlanSections` (`Database/010`) holds each area's sort order and publish state. "Yayınla" (`PublishSection`) validates the area and copies its current layout into `PublishedJson`. Validation rules:
    - the area is not empty;
    - no two tables overlap;
    - if `zemin` exists, every table lies inside it (rotated rects handled for 90°/270°).
  - **Table pickers only use `GetPublishedPlan`.** It takes positions from the snapshot and table names and occupancy live, and it skips deleted tables.
  - Edits after publishing set `UpdatedDate`. `hasChanges` is true when the area was edited after publishing, or when its set of tables no longer matches the snapshot. These changes don't reach the POS until the area is published again.
  - If nothing is published, the POS "Kroki" view says the plan isn't finished and points to the cards.
- `FloorPlanController` authorization: the class allows Admin, Garson and Kasiyer (used by `GetPublishedPlan`). Every editing action, including `GetFloorPlan` (the draft), carries `[JwtAuthorize(Roles = "Admin")]`.
  - Class and action filters are **both** applied, so put the broadest roles on the class and restrict per action. Never do it the other way round.
  - The server validates element types (keep `ElementTypes` in sync with `FloorPlan.TYPES` in JS) and clamps everything inside the canvas.
- `Library/scripts/floor-plan-view.js` (+ `floor-plan.css`) is the **shared renderer**. It draws one section, scales it to the container width and always puts `zemin` underneath. It is used by:
  - the editor `/Admin/FloorPlanManagement` (`floor-plan-management.js`): own pointer-based drag and resize, a grid snap of 10, autosave, an inspector, publish bar and status dots, and "Masaları otomatik diz";
  - the POS table picker: the "Kartlar | Kroki" toggle, remembered in `localStorage.posTableView`. Clicking a table calls `selectPosTable`, shared with the cards.
- The editor is linked from the sidebar (Masa Yönetimi → Kroki Yönetimi) and from the "Kroki" button on Masa Yönetimi.
- New tables start at the same default spot. `FloorPlan.stackedTableCount` warns about this in the editor, and publishing refuses overlapping tables.
- Areas are one list per company, shared by Masa Yönetimi ("Alan Yönet", `table-management.js`) and the kroki editor. The list is `FloorPlanSections` plus any section used by an active table or an element (`FloorPlanController.GetSections`, Admin; "Salon" when empty, not saved).
  - `AddSection` adds an area.
  - `DeleteSection` refuses while active tables are in the area, and otherwise deletes the area's elements and its publish row as well.
  - The old browser-only list (`localStorage.custom_restaurant_sections`) is migrated once on page load (only names outside the old default list) and then removed.

### Cost calculation (Maliyet Hesaplama)
- `CostController` (Admin only) + `Views/Cost/Index.cshtml` + `cost-calculation.js`/`.css`, sidebar "Maliyet Hesaplama". Tables from `Database/013`, all per company (`CostRecipeItems` through its company-checked recipe):
  - `CostIngredients`: purchase price per `kg`/`lt`/`adet` and `WastePercent`. Recipes use g / ml / adet. An ingredient used by a recipe cannot be deleted or change unit.
  - `CostRecipes` (+ `CostRecipeItems`): a cost card with `Yield` (portions per batch), optional `ProfitPercent` and optional `ProductId` (one card per product).
  - `CostExpenses` (monthly fixed costs) and `CostSettings` (VAT, default profit, optional manual `MonthlyPortions`; defaults 10 % / 25 % when no row).
- **All arithmetic lives in `CostCalc` in `cost-calculation.js`**; the server only stores data. Per portion: ingredients (fire: price ÷ (1 − waste)) ÷ yield, plus overhead = monthly expenses ÷ monthly portions (manual value, else the real non-returned, non-cancelled portions sold in the last 30 days, from `GetData`). Suggested price = full cost × (1 + profit) × (1 + VAT), rounded up (multiples of 5 ₺ from 50 ₺). Menu prices are treated as VAT-inclusive.
- Menu prices change only through `AddToMenu` (creates the product from a card and links it) and `UpdateMenuPrice`; both invalidate the product cache. The suggested price is only a starting value: the card editor ("Yeni menü fiyatı") and the list ("Fiyatı güncelle", shown with "önerilen X" when cost or profit changes move it) let the user type any price, with live profit and food-cost at that price.
- **Menu profitability list:** the card list starts with four KPIs (sales-weighted food cost, shown for information against the usual 35 % `FOOD_TARGET`, never red; products needing attention = losing money, or `lowProfit`: profit per portion below the card's profit target, i.e. price too close to cost. A high food-cost ratio alone never flags a product (user's decision, 2026-12-09); products whose suggested price is above the menu price, estimated profit of the last 30 days = portions sold × profit per portion) and has filter chips (loss / profit below target / price update / not on menu), search and sorting. `recipeRowData` computes every row once; list, KPIs and filters share it.
- **Delivery platforms:** `GetData` also returns `channels` (commission rates from `ChannelSettings`, edited on Paket Servis → Komisyon Oranları) and `settings.packagingCost` (`CostSettings.PackagingCost`, `Database/020`, ₺ per portion). `CostCalc.atChannel` = price ÷ (1 + VAT) − commission on the VAT-inclusive price − packaging − full cost; `CostCalc.channelPrice` is the platform price that keeps the card's profit rate. The card editor shows both per platform, and the list shows the worst platform's profit at the menu price. Advisory only: the app has one product price, platform prices are entered in the platform panels.
- **Ingredient price change impact:** saving a changed price or waste of an ingredient used by cards opens a before/after table (full cost, food cost, profit at menu price or suggested price) with "Fiyatı güncelle" per product.
- **Card from the kitchen recipe:** `GetData` sends each product's recipe ingredient text (`ProductDescription.Ingredients`, free text, one ingredient per line). The page lists products with a recipe but no card, and the card editor offers "Reçeteden doldur". `RecipeImport` in `cost-calculation.js` reads each line as quantity + unit + name ("100 g pirinç", "1 paket vanilin (5 g)", "2 yemek kaşığı un" ≈ 30 g), converts it to the card unit (g/ml/adet), and matches existing ingredients by name, longest contained name winning ("toz şeker" → "Şeker"). The user confirms in a preview, enters only the purchase price of new ingredients and the portion count, and unreadable lines stay unchecked. It is a one-time copy: later recipe edits do not change the card, and the card never writes back to the recipe.

### End of day (Gün Sonu)
- `DailyReportController` (Admin and Kasiyer) + `Views/DailyReport/Index.cshtml` + `daily-report.js`/`.css`; sidebar "Gün Sonu" for Admin and Kasiyer, and a home card for both. The selected day is in the URL (`?tarih=YYYY-MM-DD`).
- `GetReport(date)` is computed live from the orders every time, so any past day can be opened. An order belongs to the period its **creation time** falls in (same rule as Ciro ve Grafikler). Where a day ends is a per-company setting (`Companies.DayEndMode` / `DayEndMinutes`, `Database/019`; Admin only, `SaveSettings`, "Gün sonu ayarı" on the page):
  - `elle` (default for new companies): the day ends when the cash drawer is closed. Today's report is the open period from the last closing's `PeriodEnd` (or today 00:00) to now; closing stamps `PeriodStart`/`PeriodEnd` on `DailyClosings`. Orders after a closing fall into the next day. An unclosed past day is shown as the calendar day. Closings before 06:00 belong to the previous day.
  - `sabit`: the day ends at a fixed time every day (`FixedBounds`). A time at or before 12:00 continues the night (02:00 → 3 Dec = 3 Dec 02:00 – 4 Dec 02:00); a later time ends the day (22:00 → 3 Dec = 2 Dec 22:00 – 3 Dec 22:00). The current business day comes from the server (`today`), so after 22:00 "Bugün" is already tomorrow.
  - A closed day always keeps the range stored at closing (`Resolve` checks the closing first), so changing the setting never moves closed days. `GetMonth` uses the same ranges. Registration must set `DayEndMode` (the column is NOT NULL). It returns summary, payments (cash/card/meal card/online/unpaid), channels, staff (who opened the order), returns, cancellations, the cash drawer and the order list (filtered client-side by type, payment, staff, status and text).
- Cash drawer: expected cash = opening cash + cash of that day's orders **without a courier** + courier cash **settled that day** (`CourierSettledDate`, any order date). Courier cash not yet settled is shown separately and is not in the drawer.
- `CloseDay` stores the count in `DailyClosings` (`Database/018`, one row per company and day) together with a snapshot of the day's figures, the expected cash and the period. A Kasiyer can close only the open day (`elle`) or today/yesterday (`sabit`), once; an Admin can close any past day and correct a closing. If the live expected cash later differs from the snapshot, the page warns ("kapanıştan sonra değişti"); the shown difference stays the one at closing.
- `GetMonth(month)` lists the month's days with sales, order count and closing state.

### Sales forecast (Satış Tahmini, M4)
- The computation runs in `tools/sales-forecast/sales_forecast.py` (numpy + scikit-learn, own `.venv`, gitignored `config.json` with an Admin account; see its README). It follows the TÜBİTAK proposal's M4 section: next-day portions per product; baselines "same day last week" and moving average vs gradient-boosted trees; only features known at forecast time; chronological train → validation → test, with window, GBDT settings and the recommended method chosen **only on validation**; MAE primary, MAPE only on series without zero sales, relative improvement vs last week (target 20 %); closed days and stock-out days excluded. Under 21 open days no performance is reported, under 84 only the baselines.
- `ForecastController` (Admin): `GetSalesHistory` (daily non-cancelled, non-returned portions per product by `AppOrderDetails.CreatedDate`, products, stock events), `ReportForecasts` (raw JSON body read with Newtonsoft because MVC's JSON binder stops at 1000 members; products company-checked; method keys must match `Methods` and the tool's `METHODS`), `GetLatest` (latest run, last week's actual, ingredient needs from cost cards). Runs older than 90 days are deleted. Page: `Views/Forecast/Index.cshtml` + `forecast.js`/`.css`. It is written for a restaurant owner in plain Turkish: expected portions and revenue for the forecast day, a sortable product table with category chips (top 10, show-all; drinks in their own table), and a reliability label based on the daily-total error. Ingredient needs were removed from this page (user's request, 2026-12-10); `GetLatest` still returns them for the planned mobile screen. Method names, MAE and the 20 % target live only in the collapsed "Teknik ayrıntılar" section. The forecast is advisory and never changes stock, production or prices. Users never run anything: `sales_forecast.py --gerekirse` only recomputes when the page's forecast date is older than the next due day and exits quietly when the site is down; `demo_orders.py` calls it at the end of every scheduled run (dev PC). In production schedule it on the server.
- **`ProductStockEvents`** (`Database/014`) logs every `IsAvailable` change through `Helpers/StockLog.RecordIfChanged` (Admin update/toggle, kitchen toggle). Any new code that changes `IsAvailable` must call it.

### Demo orders (`tools/demo-orders/`)
- `demo_orders.py` writes random, fully completed table and delivery orders (25-30 a day, more at weekends, plus 4-6 between 14:30 and 18:30 from 2026-12-09 via `afternoon_orders`, appended after the main plan so earlier slots keep their numbers) straight into the DB with `sqlcmd`, using the same field values as the real flows (POS, kitchen, `TableController` payments, `DeliveryWorkflow`, courier settlement). The user asked for this for company 1 so the reports have data; they are not real sales.
- Each day's plan is seeded. Today's orders are written **live** (user's request, 2026-12-07): an order whose opening time has come is inserted in its current state (`Hazırlanıyor`, table `Dolu`, items `null`/`Hazır`/`Servis Edildi`, delivery `Yolda`), advanced on each run (`live_state`: details rewritten, OrderId kept) and set to its final state when its cycle ends (paid, table `Bos` unless another order is open on it). Past days are written finished. Returns and cancellations appear only at the end. Live rows have `DemoOrderMarks.IsLive = 1` (`Database/022`); a live order closed or cancelled from the app is left alone. Every demo order is recorded in `DemoOrderMarks` (`Database/015`, not in the EDMX, not used by the app) with its day and slot; `--sil` deletes them all. Any real measurement (e.g. TÜBİTAK M4) must exclude or delete them.
- `gorev-kur.ps1` registers a Task Scheduler job (every 30 min + at logon) that runs `wscript gizli-calistir.vbs <python>`, so no console window appears (the .vbs must stay ASCII); the user runs it, Claude may not create scheduled tasks.
- **Automatic day close (user's request, 2026-12-03):** company 1 is set to Gün Sonu `sabit` 23:00. At the end of each run `auto_close` logs in with the Admin account from `tools/sales-forecast/config.json` and closes every ended, unclosed business day (from `auto_close_from`, at most `auto_close_lookback_days` back) once that day's demo orders are all written, through `/DailyReport/CloseDay` with counted cash = expected and a note saying it was automatic. It does nothing in `elle` mode or when the site is down.

### Delivery orders (Paket Servis)
- A delivery order is an `AppOrders` row with `OrderType = "PaketServis"`.
  - `OrderChannel` is one of `Telefon`, `GelAl`, `Yemeksepeti`, `Getir`, `Trendyol`, `Diger`.
  - `DeliveryPaymentPlan` is one of `Online`, `KapidaNakit`, `KapidaKart`.
  - Keys and labels live in `Helpers/DeliveryOptions.cs` (server) and `Library/scripts/delivery-channels.js` (client). Keep the two in sync.
  - Platform logos are optional PNG files in `Content/images/channels/` (`yemeksepeti.png`, `getir.png`, `trendyol.png`). `DeliveryChannels.iconHtml` shows the logo once it loads and falls back to the Font Awesome icon if it is missing.
- Lifecycle, managed only by `DeliveryController` / the `/Delivery/Index` board:
  - `Hazırlanıyor` → kitchen marks all items ready → `Yolda` (`MarkOutForDelivery`, sets `OutForDeliveryDate`) → `Tamamlandı` (`CompleteDelivery`). `GelAl` skips `Yolda`.
  - `CancelOrder` sets `İptal` and requires a `CancelReason`.
  - The board's "ready" stage is computed from the items (`DeliveryOptions.IsKitchenReady`), not stored.
- Payment:
  - **`Online`**: `CreateOrder` moves the whole amount into **`OnlineAmount`** (platform-collected money that never enters the till) and leaves `TotalAmount = 0`.
  - **`KapidaNakit` / `KapidaKart`**: the amount stays in `TotalAmount` until `CompleteDelivery(paymentMethod: "Nakit"|"Kart")` books it to `CashAmount` / `CreditCardAmount`.
  - `OrderAmounts.Paid` includes `OnlineAmount`. Use `OrderAmounts.PaidAtRestaurant` for anything about cash in the till.
- The step rules ("out for delivery" and "complete + collect payment") live in **`Helpers/DeliveryWorkflow`**, shared by `DeliveryController` (cashier board) and `CourierController` (courier phone screen). Change the rules there, not in either controller.
- Couriers:
  - `AppOrders.CourierId` holds the assigned `Kurye` user, set on the board with `AssignCourier`. Assignment is company-checked, and `GelAl` orders cannot get a courier.
  - `CourierController` (role `Kurye`) serves `Views/Courier/Index.cshtml`, which uses the shared `_Layout`, so profile settings and logout come from the layout like every other role. A courier only sees and acts on orders where `CourierId == CurrentUserId`.
  - End-of-day courier cash: completed orders with a courier and `CourierSettledDate == null` are the cash the courier still holds. `SettleCourier(courierId, expectedCash)` stamps `CourierSettledDate`, and refuses if the amount has changed since it was shown.
- Platform commission:
  - Rates are stored per company and channel in **`ChannelSettings`** (Admin only: `GetChannelSettings` / `SaveChannelSettings`).
  - `CreateOrder` snapshots the rate into **`AppOrders.CommissionRate`**, so later rate changes don't rewrite history.
  - `DeliveryOptions.CommissionAmount(order)` = order value × that rate. `AdminController.GetChannelReport` shows gross, commission and net per channel, with dine-in orders as a "Masa" row, on the "Ciro ve Grafikler" page.
- Delivery orders are excluded from the "Sipariş Takip" page (`/Order/OrderTracking`, `GetPendingDeliveryOrders`), and `ApproveOrderDelivery` rejects them. Don't push them through the table/"Servis Edildi" flow.
- The POS opens the delivery modal directly with `/Order/POS?paket=1`.

### Mobile staff app (`mobile/lezzet_kurye/`, Flutter)
- One Android app, labeled "LezzetPOS", for the `Admin`, `Garson` and `Kurye` roles. Other roles are refused at login. It is a separate client of the same server and is not part of the .NET build.
- After login, `screens/home_for_role.dart` picks the home screen by role. The role is stored with the token; older courier-only installs default to `Kurye`.
- **Courier screens** match the web courier page: "Teslimatlarım" and the collect-payment sheet.
- **Waiter screens** live in `screens/waiter/`.
  - Masalar: section chips and table cards, from `/Order/GetTables`.
  - Table detail: items with kitchen status (`/Admin/GetActiveOrderByTableId`, which also returns each item's `orderId`), plus "servis ettim" (`/Order/ApproveOrderDelivery`).
  - Menu and cart: `/Category/GetCategories` and `/Order/GetProducts`. "Mutfağa Gönder" posts **JSON** to `/Order/CreateOrder` (`OrderType: "Masa"`), so the order reaches the kitchen exactly as from the web POS.
  - Hazır Siparişler: `/Admin/GetPendingDeliveryOrders` and `/Admin/GetOrderDetails`.
  - The waiter does **not** use the table QR. The QR stays the customer-facing web menu.
- **Admin:** `screens/admin/admin_home_screen.dart` is only a greeting for now; the report and staff screens are planned (`docs/modules/`). Admin phones are not registered for push.
- **Sign-up and forgot password** (`register_screen.dart`, `forgot_password_screen.dart`, shared form parts in `widgets/auth_form.dart`) use the web's `/Auth/ApiRegister`, `RegisterVerify`, `RegisterResendCode` and `ForgotPassword*`. `RegisterVerify` returns no token, so the app then calls `ApiLogin`.
- All roles share the profile screen: name/e-mail, password change by e-mail code, logout.
- It talks to the server through `lib/core/api_client.dart`:
  - Every request carries the JWT as `Authorization: Bearer` plus the header `X-Client-App: lezzet-kurye`, so the server answers with 401/403 JSON instead of redirects.
  - POST bodies are form-encoded, as the MVC actions expect. `postJson` is used only where the action binds nested data (`CreateOrder`).
  - It keeps the `ASP.NET_SessionId` cookie because the password-change OTP lives in Session.
  - It uses only the same endpoints as the web pages (listed above plus `/Auth/*`, `/Courier/*` and `/Device/*`). Don't add mobile-only copies of business rules; change the shared controller action or `DeliveryWorkflow` instead.
- Development connection:
  - The phone reaches Visual Studio's IIS Express over USB with `adb reverse tcp:50693 tcp:50693`; the app's default server is `http://localhost:50693`.
  - The address can be changed on the login screen.
  - Cleartext HTTP is allowed only in the debug manifest.
- Toolchain: Flutter SDK lives in `C:\src\flutter_windows_3.47.8-stable\flutter`. `flutter build apk --debug`, then `flutter install -d <device>`. `flutter analyze` must be clean.
- UI rules live in `docs/05-arayuz-kurallari.md`: colors only from `AppColors`, money `formatMoney`, dates `formatDateTime`/`formatDate`, and every screen uses `lib/widgets/feedback.dart` (`goToLogin`, `showMessage`, `EmptyCard`, `ConnectionWarning` over stale data, `ProfileButton`) instead of private copies.
- Channel keys, labels and colors in `lib/widgets/channel_badge.dart` mirror `delivery-channels.js`; the logos are copied into `assets/channels/`.

### Push notifications (Firebase Cloud Messaging)
- Devices are identified by their **Firebase Installation ID (FID)**, not the classic FCM token.
  - The classic `getToken()` fails on this new Firebase project with "FCM Registration failed".
  - The app calls `FirebaseMessaging.register()` and receives the FID through `onRegistered`. The Android manifest needs `firebase_messaging_installation_id_enabled=true`.
  - The server targets the message with `"fid"` instead of `"token"`.
- `UserDevices` (`Database/008`) stores the FIDs; its column is still named `Token`. `DeviceController.RegisterToken` / `UnregisterToken` manage them. An FID registered by another user moves to that user.
- `Helpers/PushNotifier` sends through FCM HTTP v1.
  - It signs the Google OAuth JWT itself with `CngKey`/`RSACng`, so no NuGet package is needed.
  - It queues the send with `HostingEnvironment.QueueBackgroundWorkItem` and deletes tokens FCM reports as unregistered.
  - If the key file is missing, pushes are silently skipped.
- **The service-account key is a secret.** It lives in `App_Data/firebase/service-account.json`, which is gitignored and must be copied to the server by hand. `FirebaseServiceAccountPath` in `Secrets.config` can override the location. Never print it or commit it. `mobile/lezzet_kurye/android/app/google-services.json` is not secret.
- `Helpers/CourierNotifications` holds the texts:
  - `Assigned` and `Unassigned`, sent from `DeliveryController.AssignCourier`.
  - `Ready`, sent from the `KitchenController` ready actions when a delivery order becomes fully ready.
  - `Cancelled`, sent from `DeliveryController.CancelOrder`.
- `Helpers/WaiterNotifications.ItemsReady` runs when the kitchen marks items of a dine-in (`Masa`) order ready. It notifies **every active `Garson` of the company** with "<masa>: sipariş hazır", like the web bell.
- Android channel ids are `deliveries` (courier) and `tables` (waiter), passed as `NotifyUser(..., channelId)`. Test a send without a phone through FCM HTTP v1 with `validate_only: true`: a fake FID returns 404 UNREGISTERED, which means the server credentials are fine.

### Shared tool module (`tools/lezzet_common/`)
- The Python tools share one package (see its README): `server.LezzetPosClient` (ApiLogin, Bearer + `X-Client-App`, one re-login on 401, 403/AccessDenied → the tool's own message), `camera.FrameSource` (camera number, http/rtsp stream, real-time looping video file), `detection.YoloDetector` (local Ultralytics `detect`/`track` → `Detection(name, confidence, box, track_id)`), `drawing` (`ascii_name`, `draw_text`, `draw_status`, `draw_box`) and `config`. Each tool puts `tools/` on `sys.path`; no install step. Fix shared behaviour there, keep tool-specific rules (violation counting, table states, forecast methods) in the tools. `table_camera.py` re-exports `FrameSource`, `source_of`, `load_config`, `draw_text`, `ascii_name` for its helper scripts.

### Hygiene camera (`tools/hygiene-camera/`)
- `hygiene_camera.py` is a standalone Python program (OpenCV + Ultralytics YOLOv8s, through `lezzet_common`). Its image source can be a camera, an IP stream or a video file (`camera_source` / `--source`). The model is our own: `models/hijyen.pt`, trained on 6 merged open datasets (classes `bone`, `bonesiz`, `onluk`, `onluksuz`; scripts and Colab notebook in `training/`). Detection runs locally; frames never go to a detection service. Do not reintroduce Roboflow inference (the advisor wants a self-hosted model); Roboflow is only used by `training/prepare_dataset.py` to download open datasets, with the key from `ROBOFLOW_API_KEY`. It runs on the PC the kitchen camera is attached to. It is not part of the .NET build.
- How it works:
  - It logs in through `/Auth/ApiLogin` with a `Mutfak` account and calls `/AiVision/ReportHygieneViolation` with `Authorization: Bearer <token>`, sending `violationType` and an optional `image` file (JPEG/PNG, up to 2 MB).
  - Model classes listed in `violation_classes` (e.g. `bonesiz`, `no-hairnet`) count as violations. A violation is reported only after it has been seen in M of the last N checks, and then not again until a cooldown has passed.
- Setup, metrics (test mAP@0.5 0.96) and known weaknesses are in its `README.md`.
- The program's settings live in `config.json`, which is gitignored (it holds the camera account's password). Model settings are under `model` (`path`, `confidence`, `overlap`, `class_confidence`). Its virtualenv `.venv/` is also gitignored.
- Violation photos are employee images. They are stored in `App_Data/hygiene/<CompanyId>/`, which is not web-accessible and is gitignored, and they are served only through `AiVisionController.GetViolationImage` after a company check. Never move them under `Content/`.
- The kitchen screen (`kitchen.js`, `receiveHygieneAlert(violationType, timeStr, imageUrl)`) shows the photo. `violationType` comes from outside the app, so it is HTML-escaped (`escapeHtml`) before being shown.
- The kitchen screen also has a "Hijyen İhlalleri" history modal: `AiVision/GetViolations?range=today|week|month` (month = last 30 days, max 500 rows) lists the violations and returns `unresolvedTodayCount` for the button badge, and `AiVision/MarkViolationResolved` sets `IsResolved`. Both are company-scoped. A new alert refreshes the badge.
  - `AiVision/DeleteViolations` bulk-deletes records together with their photo files. It is restricted to **Admin and Mutfak Şefi**, so kitchen staff and the camera account cannot erase their own violations. The view hides the checkboxes through `window.canDeleteHygieneViolations`.
  - The camera program sends one merged report per trigger (e.g. `"Bone takılmamış, Önlük giyilmemiş"`). When any violation passes `detections_required`, every violation seen at least `detections_to_include` times in the same window is added to that report. Per-class thresholds can be set with `model.class_confidence`.
  - Known weakness: on close-up laptop-webcam photos (black tank top) it mistakes the top for an apron (only 2/19 no-apron found). Fine-tuning with own camera images is planned.
  - Own-data tools in `training/` (see its README): `record_frames.py` (webcam, Space record, O/B toggle apron/hairnet state per frame → `kendi-veri/<session>/`), `label_frames.py` (YOLOv8n-pose proposes head and body boxes, class from the recorded state; the user approves or redraws → YOLO labels), `add_own_data.py` (copies approved frames into `dataset/` as `kendi_*`, split **by session**, `--test` sessions never trained on; re-runnable). `kendi-veri/` holds people's images: gitignored, never uploaded to AI tools. The 19 benchmark photos stay test-only.

### Table occupancy camera (`tools/table-camera/`)
- `table_camera.py` is a standalone Python program (OpenCV + Ultralytics YOLOv8n, pretrained on COCO, which runs locally). It is not part of the .NET build. It is the TÜBİTAK 2209-A pre-study.
- How it works:
  - The image source is `camera_source` in `config.json` (or `--source`): a camera number, an `http://`/`rtsp://` stream (a ceiling IP camera, or a phone running an IP-camera app), or a video file.
    - `FrameSource` plays video files at real-time speed and loops them, so recorded ceiling footage behaves like a live camera.
    - The target deployment is a ceiling-corner camera looking down at the whole hall.
  - `--calibrate`: the admin draws each table's area on the camera image and matches it to a table from `/TableCamera/GetTables`. The areas are saved as relative coordinates in `config.json`, which is gitignored.
    - Ways to draw an area:
      - drag a rectangle;
      - click corners and close with a right-click (for tilted tables);
      - press H to map from the kroki (homography): click 4 floor points on the image, then the same 4 on the kroki window drawn from `/TableCamera/GetPlan`. Every table of that section is then projected into the image, grown by `seat_margin` for the chairs. Tables not visible are skipped.
        - Simulated ceiling-camera test: mean IoU 0.93.
      - press F for the whole frame;
      - press A to auto-detect tables.
    - Space freezes the frame. A video file starts frozen.
    - Automatic regions (H, A) keep `auto_polygon` and `reviewed`. After H a review step opens (`review_regions`): each table is shown in turn, corners or the whole area can be dragged, Enter approves, D deletes, G resumes later. The proposal (2.2) says floor-homography table regions are not trusted without this check. S warns once if any automatic region is unreviewed.
    - On save, `logs/kalibrasyon.csv` gets one row per table: method, reviewed, IoU between the automatic and the final region (pixel-mask IoU, works for non-convex shapes), plus total, kroki-mapping and review seconds. These are the proposal's "IoU and setup time" measurements.
  - For each frame it decides a raw state per area:
    - `Dolu`: a person overlaps the area;
    - `Toplanacak`: no person, but a cup, bowl or food is inside;
    - `Bos`: neither.
  - Person–table assignment has two modes (`person_assignment`; default `kesisim` until the salon-video comparison picks one):
    - `kesisim` (reference): a person box overlapping the area by `person_overlap`.
    - `takip`: persons get temporary track ids (Ultralytics ByteTrack via `Detector.detect_tracked`, needs the `lap` package). `PersonAssigner` assigns a track to a table only if its **foot point** (bottom-centre of the box) is inside the table region (nearest centre wins), it has stayed there `dwell_seconds`, and its foot path in that window is at most `still_ratio` × its box height. Walkers, back-to-back passers and a neighbour whose box spills over don't occupy the table.
    - `poz`: `takip` plus posture. `PoseEstimator` runs YOLOv8n-pose, matches its boxes to tracked boxes by IoU, and `posture_from_keypoints` says `oturuyor` (knee angle < `sit_knee_angle` or thigh-drop/torso < `sit_thigh_ratio`), `ayakta`, or None when knees/hips are hidden. A track whose reliable postures in the dwell window are mostly `ayakta` (`standing_share`) is not assigned; None never decides alone. The hip is never used as a floor position. Thresholds (`pose` in config) are starting values to tune on the salon video.
    - `evaluate_tracked(frame, regions, detector, assigners, now, config, pose)` returns raw states for `kesisim` and every assigner (`takip`, `poz`) from the same detections.
  - `StatusTracker` confirms a new state only after it has lasted its own `hold_seconds` (Dolu 3 s, Bos/Toplanacak 8 s). Interruptions shorter than `gap_tolerance_seconds` don't reset a pending state. If no frame arrives for `stale_after_seconds`, no new decision is made and reports stop, so the last state is kept.
  - Every confirmed change, outage and resume is appended to `logs/kararlar-YYYY-MM-DD.csv` (state and time only, no images; gitignored).
  - `evaluate_video.py` is the offline M1 evaluation. It runs a recorded video once (with tracking), records three raw states per sample (`ham_durum` overlap, `ham_takip` tracking, `ham_poz` tracking + pose) and feeds them to six methods: `referans`/`zamansal`, `takip`/`takip_zamansal`, `poz`/`poz_zamansal` (single frame / + `StatusTracker`). `--no-pose` skips the pose model. Old `ham.csv` files without a column skip those methods. With a label CSV it reports macro-F1, false clearing, false occupancy, transition delay (mean/median/p95, per transition type) and per-frame time. `--from-raw` replays a saved `ham.csv` to tune durations on validation data. New methods (e.g. table-crop classification) go into its `methods` dict. Keep it aligned with the TÜBİTAK proposal (sections 2.2/2.4).
  - Data tools for the salon videos (videos go in `videolar/`, crops in `kirpintilar/`; both gitignored because they contain people, never uploaded anywhere, and Claude does not view their frames, only CSV/report outputs):
    - `label_events.py <video>`: play the video and press B/D/T/E per table (G for a walk-past) to write the `<video>_etiket.csv` that `evaluate_video.py --labels` reads; reopening resumes.
    - `crop_tables.py <video>`: saves each calibrated table's bounding crop every `--every` s for the "Toplanacak" table-crop classifier (development videos only, never the test video).
    - `label_crops.py <folder>`: 1 temiz / 2 servis_gereci / 0 atla into `etiketler.csv`. The training script and the classifier method in `evaluate_video.py` come once labelled data exists.
  - Changes are posted to `/TableCamera/ReportStatus` immediately (JSON `{tables:[{TableId,Status}]}`). Unchanged states are re-sent every `heartbeat_seconds`.
- **Frames are never saved or sent**; only table id and state leave the PC.
- Server side:
  - `TableCameraController` (Admin, Kasiyer, Garson, Mutfak): `GetTables` and `GetPlan` (draft kroki: table rects + elements, for calibration). It stores the state in `AppTables.CameraStatus` / `CameraStatusDate` (`Database/011`). It is company-checked, and unknown states are skipped.
  - It pushes `onTableCameraStatus` to the company group when something changes.
  - `Helpers/TableCameraStatus.Current` ignores data older than 2 minutes (camera off) and is used for change detection.
  - For display, the plan JSON uses `LastKnown` (up to 12 h) plus `cameraStale`/`cameraTime`. A stale state is shown as a grey "güncel değil" badge with a "Kamera bağlantısı yok" note on the POS. It never produces conflict alerts. Per the TÜBİTAK proposal, an outage keeps the last decision with a staleness warning and makes no new decision.
- **The camera state is advisory only.** It never changes orders or `AppTables.Status`.
  - The floor-plan JSON carries `cameraStatus`. `FloorPlan.cameraAlert(t)` compares it with `isOccupied`:
    - "seated but no order";
    - "looks empty but the bill is open";
    - "needs clearing".
  - The POS Kroki view shows a badge on each table, a pulsing ring on conflicts and an alert strip.
  - While it is open it stays current through SignalR (`pos.js`, `initPosSignalR`): `onTableCameraStatus` and `onNewOrderCreated` refresh it at once (debounced).
  - A 30 s fallback poll remains, because payments and closed tables send no push.
  - Without a live connection it polls every 5 s and retries the connection (5 s after a drop, then every 10 s). After reconnecting it refreshes once.

### Helpers
- `CacheHelper` is a `MemoryCache` wrapper. Cached keys such as `Company_Products_{companyId}` and `AllCategories` must be invalidated with `CacheHelper.Remove(...)` after any write to products or categories. Existing write actions already do this.
- **Errors:** controllers never put `ex.Message` in a response. Use `"...: " + ErrorLog.Hide(ex)`, which writes the details to `App_Data/logs/hata-YYYY-MM-DD.log` (gitignored, not web-served) under a short code and returns a plain Turkish sentence with that code. `Application_Error` logs unhandled exceptions too.
- `EmailHelper` sends mail over Gmail SMTP. If the environment variable `LEZZET_MAIL_PICKUP_DIR` is set (test IIS only), mails are written there as `.eml` files instead of being sent (OTP codes for password reset and profile changes; the OTP is held in Session).
- Uploaded product images are saved to `Content/images/products/` with GUID file names. Only JPEG/PNG/GIF/WEBP (by signature, max 5 MB) are accepted. The folder is gitignored (only `.gitkeep` is tracked): photos are restaurant data, so copy them to the server by hand like the secrets.
