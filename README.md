# PHONE KH

PHONE KH is a bilingual Khmer and English phone and accessories storefront backed by the existing Express and MongoDB service.

## Project structure

```text
backend/
  config/        Database and application configuration
  controllers/   API request handlers
  middleware/    Express middleware
  models/        MongoDB models
  routes/        API routes
  utils/         Backend utilities
  server.js      API server entry point
frontend/
  public/        Static assets
  src/           React application
  index.html     Vite entry point
  vite.config.js Vite configuration
```

Install and run the backend and frontend separately, as described below.

## Configure MongoDB and the first administrator

The API reads `backend/.env`. If that file already contains your database connection, keep it and add the administrator settings below. Otherwise, start from [`backend/.env.example`](./backend/.env.example), copy it to `backend/.env`, and set:

- `MONGO_URI` to the connection string for your existing MongoDB database.
- `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 12 characters. The API creates this administrator on startup if the email is unused. If the email already belongs to a customer, the API refuses to promote it automatically; assign the role directly in MongoDB or use another unused admin email.
- `CLIENT_ORIGIN` to the frontend origin(s) allowed to call the API, separated by commas. Localhost origins are allowed automatically outside production; production deployments only allow origins listed in `CLIENT_ORIGIN`.
- `BAKONG_ACCOUNT` and `BAKONG_TOKEN` for the store's Bakong account and Bakong Open API token. Keep both values on the backend only; never expose the token as a `VITE_` variable. `BAKONG_MERCHANT_NAME` is optional and defaults to `PHONE KH`, controlling the merchant name shown when customers scan the KHQR.
- For hosted OTP delivery through the Gmail API, set `GMAIL_OAUTH_CLIENT_ID`, `GMAIL_OAUTH_CLIENT_SECRET`, `GMAIL_OAUTH_REFRESH_TOKEN`, and `GMAIL_SENDER_EMAIL` on the backend only. Enable the Gmail API and authorize the sender account with the `gmail.send` scope. `GMAIL_SENDER_NAME` and a stable `OTP_HASH_SECRET` are optional. When any Gmail API setting is present, the API path is selected and all required settings must be configured.
- For local development or an alternate deployment that allows SMTP egress, `SMTP_USER` and `SMTP_APP_PASSWORD` configure Gmail SMTP; create a Google App Password for the sending account. Optional `SMTP_HOST`, `SMTP_PORT`, and `SMTP_FROM` settings are shown in [`backend/.env.example`](./backend/.env.example). Registration accepts Gmail addresses only and requires a one-time code before an account is created.
- Gmail dot variations, plus-address aliases, and `googlemail.com` addresses are normalized to one mailbox so they cannot be used to create multiple accounts. Existing accounts are migrated to a unique mailbox key when the API starts.

Never commit `backend/.env` or share its database credentials.

## Run the app

In one terminal:

```sh
cd backend
npm install
npm run dev
```

In another terminal:

```sh
cd frontend
npm install
npm run dev
```

The frontend calls `http://localhost:5000/api` by default. Set `VITE_API_URL` if the API is hosted elsewhere.

All environments and roles use the same shipping rule: a $2 fee applies when the order subtotal after discounts is at least $1 and below $300; shipping is free below $1 or at $300 and above.

## Interface language

The storefront and administrator dashboard support Khmer and English. Use the language selector in the header; the selected language is saved in the browser and restored on the next visit. Khmer is used by default.

## MongoDB data

Products, registered users, password hashes, sessions, guest/account carts, coupons, and orders are stored in MongoDB. Each signed-in account has its own persistent cart; registering a new account starts with an empty cart, and signing out does not delete the account's cart. Guest carts remain separate and expire after 30 days. Orders are linked to the signed-in user when available and remain in that user's order history after checkout.

The administrator dashboard refreshes orders and customer contact messages every 15 seconds while open and shows notices for new orders, newly recorded payments, and new customer messages. Signed-in customers can send contact requests and continue the conversation from their account page. Administrators can reply from the customer messages page; both sides can read and respond in the same thread. Contact-form submissions are saved in MongoDB and can be reviewed, replied to, marked as read, or deleted by administrators. Bakong KHQR checkout generates a unique dynamic QR with the server-calculated order total, verifies its transaction with the Bakong Open API, and updates the order to paid automatically. Unpaid QR orders expire after 15 minutes and release reserved stock and coupon usage. The Bakong API token is only used by the backend. COD payments are still marked paid by an administrator. Revenue totals include only orders marked paid.

Signed-in customers can cancel pending or processing orders from their account. Cancelling a paid KHQR order requires an ABA/ACLEDA refund QR image; administrators can view it and mark the refund as sent after transferring funds manually, then the customer confirms receipt from their account. Unpaid Bakong orders can be cancelled without a refund QR, and expired QR orders are cancelled automatically. Customers can cancel COD orders without a refund QR. Administrators can delete COD orders or cancelled unpaid orders; paid KHQR orders must use the customer cancellation and refund flow. Cancellation restores reserved product stock and coupon usage. Bakong payments are verified automatically before the order can move to processing. Once the goods arrive at the pickup location, the administrator marks the order completed; the customer confirms receipt to finish the order.

The browser stores only opaque authentication and cart-session tokens; it no longer treats browser storage as the source of product, cart, profile, or order data. Data previously created only in browser storage by the demo version is not automatically imported into MongoDB. Passwords are hashed with Node's `scrypt`. Only authenticated administrators can create, edit, and delete products, update order status, view users, change user roles, and manage contact messages. Contact submissions and replies require an authenticated account and are only visible to the submitting customer and administrators.

The KHQR/COD choices are recorded with the order; actual payment processing is not connected yet.

## Checks

Run frontend checks from the `frontend/` directory:

```sh
npm run build
npm run lint
```

Run the backend syntax check from the repository root:

```sh
node --check backend/server.js
```
