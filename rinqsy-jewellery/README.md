# Rinqsy Jewellery

A responsive multi-page jewellery and luxury watch store built with HTML, CSS, Vanilla JavaScript, Node.js, Express and MongoDB. The original supplied Rinqsy logo is included unchanged at `frontend/assets/images/rinqsy-logo.webp`.

## Run locally
1. Install Node.js and MongoDB.
2. Open this folder in VS Code.
3. Run `npm install`.
4. Copy `.env.example` to `.env` and set a strong `JWT_SECRET`, MongoDB URI, and SMTP settings for order email notifications.
5. Run `npm start` and open `http://localhost:5000`.

## Deploy to Vercel
1. Import the repository in Vercel and set the project **Root Directory** to `rinqsy-jewellery`.
2. Keep the framework preset as **Other**. The included `vercel.json` serves `frontend/` as static files and routes `/api/*` to the Express function.
3. Add production environment variables in Vercel, at minimum `MONGODB_URI` (use a hosted MongoDB connection string) and a strong, private `JWT_SECRET`. Add the SMTP and Gemini variables from `.env.example` to enable email and chatbot features.
4. Deploy. The local MongoDB fallback is not available in Vercel; database-backed storefront features require a reachable hosted MongoDB instance.

The frontend is served by Express. The storefront catalogue is initially sourced from `frontend/js/products.js` and seeded into the `products` collection in MongoDB without overwriting existing stock. The storefront then reads live prices and stock from the database. Orders are saved in the `orders` collection in the `rinqsy_jewellery` database. Open `http://localhost:5000/admin/dashboard.html` and sign in to review orders and manage inventory.

Inventory is deducted atomically per product when a valid COD order is placed. Checkout uses database prices and rejects changed prices or insufficient stock. Cancelling an order before shipment restores its reserved quantities once; shipped orders cannot be cancelled. For a return, set the order status to `Returned`, inspect each returned quantity in the admin dashboard, and select whether it is usable or damaged. Only quantities marked usable are added back to inventory. Stock can also be adjusted by an administrator in the Inventory section of the dashboard.

To receive order-summary emails, copy `.env.example` to `.env` and replace the SMTP placeholders with your email provider's credentials. For Gmail, enable 2-Step Verification and create an App Password in your Google Account; use that 16-character App Password for `SMTP_PASS` (not your regular Gmail password). Set `SMTP_USER` and `EMAIL_FROM` to the sending Gmail address, and set `ADMIN_NOTIFICATION_EMAIL` to the address that should receive store notifications. Restart the server after changing `.env`. Orders are still saved if SMTP is missing or fails; the checkout confirmation shows the email delivery status and the server logs the failure code.

The Contact Us form submits to `POST /api/contact` and sends the visitor's name, reply email and message to `ADMIN_NOTIFICATION_EMAIL`. It defaults to `manhaashan@gmail.com`; SMTP credentials are required for delivery.

Admin account creation is intentionally not exposed publicly. Register a store account, then securely change that account's `role` to `admin` in the `users` collection before signing in to the dashboard. Do not make customer accounts administrators.

## Important launch checks
Replace the demo product imagery and sample contact/social links with approved business assets. Confirm return/exchange terms, courier, SMTP provider, gift-card denominations/validity and support hours before launch. Configure HTTPS, backups, production secrets, email delivery and admin provisioning before accepting real orders.

## Business rules implemented
- Cash on Delivery only.
- Customer email is required at checkout; order summaries are emailed to the customer and the configured admin notification address.
- Watches are listed from Rs. 4,080 to Rs. 7,000; the sale collection shows only discounted items.
- Rs. 250 standard delivery.
- Free delivery when eligible merchandise subtotal after discounts is at least Rs. 5,000.
- Pakistan serviceability must be confirmed by the courier.
- Product prices and available stock are stored in MongoDB; successful orders reserve stock, pre-shipment cancellations restore it, and only inspected usable returns are restocked.

## AI chatbot

The site includes a floating Rinqsy Assistant on public storefront pages and a full-page chat at `/chatbot.html`. It uses the existing Express backend and Google's official `@google/genai` SDK with the Gemini Interactions API. The default model is `gemini-3.5-flash-lite`; set `GEMINI_MODEL` to another currently supported model if needed.

**Age eligibility:** The store owner has confirmed that Rinqsy is intended for adults aged 18 and over. The chat asks users to self-confirm they are at least 18, and the API rejects requests without that confirmation. This is not identity or age verification. Do not enable Gemini if the site is directed to or likely to be accessed by under-18s; review Google's current [Gemini API terms](https://ai.google.dev/gemini-api/terms) before deployment.

### Configure and run

1. Copy `.env.example` to `.env` if you have not already done so.
2. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey) and add it privately as `GEMINI_API_KEY` in `.env`. Never paste the key into chat, frontend files, or a public repository.
   The app also reads `GEMINI_API_KEY` from the workspace-level `../Private/.env` as a fallback when it is not set in this folder's `.env`.
3. Keep the model and request limits in `.env` as needed. Do not expose the key in any browser-visible setting.
4. Run `npm run generate:knowledge` to rebuild private knowledge files. `npm start` and `npm run dev` also regenerate them before starting the server.
5. Start the website with `npm start` and open `http://localhost:5000`. Open the chat button or visit `http://localhost:5000/chatbot.html`.

If `GEMINI_API_KEY` is not configured, the widget displays setup guidance and does not fabricate an AI reply. The chat API is available at `GET /api/chat/status`, `POST /api/chat`, and `POST /api/chat/clear`.

### Knowledge and privacy

- `backend/generate-chat-knowledge.js` scans public HTML pages (excluding admin pages and the chatbot itself), reads public product descriptions and prices from `frontend/js/products.js`, and combines them with `backend/chat-knowledge.manual.txt`.
- The generated `backend/chat-knowledge.txt` and `backend/chat-manifest.json`, plus `backend/chat-system-prompt.txt`, stay outside the Express-served `frontend/` directory. Edit the manual file to maintain verified content that is created dynamically by the storefront.
- The entire compact store knowledge base is sent to Gemini with each question. No model training or public knowledge endpoint is used. If regeneration reports an extraction error or the knowledge exceeds `CHAT_MAX_KNOWLEDGE_CHARS`, fix it before starting the server.
- Current transcript text is held in the browser tab's `sessionStorage` and temporary server memory. Server sessions expire after `CHAT_SESSION_TTL_MS` (30 minutes by default) and are removed on clear; no conversation is written to MongoDB.
- Chat messages are sent to Google Gemini. Google's data handling differs by service tier; see its current [terms](https://ai.google.dev/gemini-api/terms). The privacy policy advises visitors not to enter sensitive information.

### Usage controls and deployment

Defaults limit messages to 1,000 characters, output to 512 tokens, conversation context to 12 messages, requests to 8 per client IP per minute, and the process to 1,000 chat requests per UTC day. Configure these with the `CHAT_*` variables in `.env`. These in-memory limits reset on process restart and apply per application instance. Set provider-side quotas and billing alerts as well; do not treat the application limit as a billing guarantee.

For production, deploy the Express API over HTTPS and store `GEMINI_API_KEY` in the host's secret manager. Same-origin requests work without CORS configuration. If the frontend is hosted separately, list its exact origin(s), comma-separated, in `CORS_ORIGINS`. Conversation state is process-local; use a privacy-reviewed shared store and rate-limit strategy before scaling across multiple backend instances. Do not deploy public infrastructure or enable paid services without owner approval.

### Checks

- `npm test` runs the focused chatbot service tests.
- Inventory lifecycle integration checks can be run against a dedicated local test database with `INVENTORY_TEST_MONGODB_URI=mongodb://127.0.0.1:27017/rinqsy_inventory_test RUN_INVENTORY_TESTS=1 node --test tests/inventory.test.js`. The test clears the collections in that specifically named test database.
- `npm run generate:knowledge` verifies that public pages and products can be extracted.
- A real Gemini response requires a valid private API key, an eligible adult-only application, an available model, and provider quota. Without those, only setup and error handling can be verified.
