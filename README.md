# 🍽️ Twiggy Genie
### Order food from any AI assistant — powered by MCP.

<p align="center">
  <strong>An AI-powered food ordering ecosystem that connects natural-language assistants to a real commerce backend through the Model Context Protocol.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Google-Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white" alt="Google Gemini" />
  <img src="https://img.shields.io/badge/MCP-Streamable%20HTTP-7C3AED?style=for-the-badge" alt="MCP" />
</p>

<p align="center">
  <a href="https://twiggy-genie-self-one.vercel.app/">🌐 Live Application</a> ·
  <a href="https://github.com/Adhi426/twiggy-genie">💻 Source Code</a>
</p>

---

## ✨ The Idea

What if you could order food simply by talking to an AI assistant?

No complicated navigation. No manually searching through endless menus. Just describe what you want, and let an AI assistant help you discover restaurants, explore dishes, manage your cart, and prepare your order.

**Twiggy Genie makes that possible.**

It combines a food commerce backend, a remote MCP server, and an intelligent conversational agent into one connected platform.

Users can interact through Twiggy's own AI assistant, **Genie**, or connect the remote MCP server to compatible clients such as Claude Desktop, Cursor, and MCP Inspector.

The system is designed around one important principle:

> AI can assist with decisions and actions, but critical ordering rules must always be enforced by the backend.

---

## 🚀 Explore Twiggy Genie

<p align="center">
  <a href="https://twiggy-genie-self-one.vercel.app/">
    <img src="https://img.shields.io/badge/OPEN%20LIVE%20APPLICATION-FF7043?style=for-the-badge&logo=vercel&logoColor=white" alt="Open Live Application" />
  </a>
</p>

### What you can do

| Experience | Description |
|---|---|
| 🏪 Restaurant discovery | Find restaurants based on city, cuisine, and availability. |
| 🥗 Smart menu filtering | Filter dishes using dietary preferences and allergen restrictions. |
| 🛒 Cart management | Add, remove, clear, and review cart items. |
| 🤖 Conversational ordering | Interact with Genie using natural language. |
| 🧾 Order preview | Review itemized totals, delivery fees, and estimated delivery time. |
| 🔐 Secure confirmation | Require a valid confirmation before placing an order. |
| 📦 Order tracking | Follow order status through the simulated delivery lifecycle. |
| 👥 Group ordering | Share a group-order link with other participants. |
| 🎙️ Voice interaction | Use speech input and text-to-speech responses. |
| 🌦️ Contextual suggestions | Explore meal suggestions using weather and time context. |

---

## 🧠 How It Works

Twiggy Genie is built around three connected layers.

```mermaid
flowchart TD
    A["User"] --> B["AI Assistant"]
    B --> C["Gemini Agent"]
    C --> D["MCP Client"]
    D --> E["Remote MCP Server"]
    E --> F["Authentication & Guardrails"]
    F --> G["Commerce Services"]
    G --> H[("Supabase PostgreSQL")]
    H --> G
    G --> E
    E --> D
    D --> C
    C --> B
    B --> A
```

### 1. Twiggy Commerce Backend

The commerce layer handles the actual application logic:

- Restaurant and menu discovery.
- User profiles and preferences.
- Cart operations.
- Order previews and confirmation.
- Order placement and cancellation.
- Order lifecycle simulation.
- Delivery tracking.

### 2. Remote MCP Server

The MCP server exposes the commerce functionality as structured tools.

It uses **Streamable HTTP transport** and authenticates requests using per-user Bearer JWTs.

This allows compatible external AI clients to discover and invoke Twiggy's ordering tools.

### 3. Genie AI Agent

Genie uses Google Gemini function calling to understand user requests and decide which MCP tools are appropriate.

It can ask follow-up questions when information is missing, execute supported operations, and present order previews before requesting approval.

---

## 🛠️ Technology Stack

| Technology | Role |
|---|---|
| Next.js 16 | Application framework and API routes |
| TypeScript | Type-safe application and backend logic |
| React | Interactive user interface |
| Supabase | PostgreSQL database, authentication, and realtime updates |
| Google Gemini | Natural-language understanding and tool calling |
| Model Context Protocol | Standardized AI-to-commerce tool integration |
| React Three Fiber | Interactive 3D food experiences |
| Tailwind CSS / CSS | Interface styling |
| Vercel | Production deployment |

---

## 🔌 MCP Tool Ecosystem

Twiggy exposes ten MCP tools through its remote server.

| Tool | Responsibility |
|---|---|
| `search_restaurants` | Discover restaurants matching the user's location and preferences. |
| `get_menu` | Retrieve restaurant menus with dietary and price filtering. |
| `add_to_cart` | Add eligible dishes to the active cart. |
| `remove_from_cart` | Remove a selected dish. |
| `clear_cart` | Clear the active cart. |
| `view_cart` | Retrieve cart items and calculated totals. |
| `preview_order` | Generate an order preview and confirmation ID. |
| `place_order` | Place an order using a valid confirmation ID. |
| `track_order` | Retrieve the status of an existing order. |
| `cancel_order` | Cancel an eligible order. |

### Connect to the MCP server

Production endpoint:

```text
https://twiggy-genie-self-one.vercel.app/mcp
```

Transport: **Streamable HTTP**

Authentication:

```http
Authorization: Bearer YOUR_USER_TOKEN
```

The `/api/mcp` endpoint is also available as a mirrored route.

Compatible MCP clients can use the remote endpoint with their supported Streamable HTTP configuration.

---

## 🔐 Security & Ordering Guardrails

Security is enforced in the backend rather than relying only on the AI model's instructions.

### User authentication

- Per-user JWT authentication.
- Protected commerce and MCP operations.
- User-specific profiles and carts.
- Server-side authorization checks.

### Dietary and allergen protection

The backend enforces restrictions for:

- Vegetarian preferences.
- Jain preferences.
- Eggetarian preferences.
- Non-vegetarian preferences.
- User-defined allergen exclusions.

Allergen aliases are normalized before comparison to avoid mismatches such as `peanut` versus `peanuts` and `tree_nut` versus `tree nuts`.

### Order confirmation lifecycle

Placing an order requires a valid confirmation ID generated by `preview_order`.

```mermaid
sequenceDiagram
    participant U as User
    participant A as Genie Agent
    participant M as MCP Server
    participant D as Database

    U->>A: Request an order
    A->>M: preview_order
    M->>D: Save confirmation snapshot
    D-->>M: Confirmation ID
    M-->>A: Order preview
    A-->>U: Display total and delivery estimate
    U->>A: Explicit approval
    A->>M: place_order
    M->>D: Validate confirmation and cart
    D-->>M: Create order
    M-->>A: Order confirmation
    A-->>U: Order placed
```

The confirmation mechanism includes:

- A unique confirmation ID.
- A 10-minute validity period.
- User-bound confirmation records.
- Single-use confirmation enforcement.
- Cart snapshot validation.
- Protection against concurrent order placement.
- Additional server-side confirmation for orders above ₹2,000.

The backend also sanitizes untrusted restaurant and menu text to reduce prompt-injection risks.

---

## 🗺️ Dataset & Database

Twiggy uses a seeded restaurant dataset containing:

| Dataset | Quantity |
|---|---:|
| Restaurants | 120 |
| Dishes | 3,000 |
| Cities | 6 |

Supported cities:

- Bengaluru
- Mumbai
- Delhi
- Hyderabad
- Chennai
- Pune

The dataset is stored in Supabase PostgreSQL.

### Core database entities

- `profiles`
- `restaurants`
- `dishes`
- `carts`
- `cart_items`
- `orders`
- `order_items`
- `order_confirmations`

Supabase Realtime is used to support live order updates in the application.

---

## 📡 API Reference

### Authentication & profiles

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | GET | Check backend and database connectivity. |
| `/api/eval/token` | POST | Create a test user and generate a JWT. |
| `/api/auth/me` | GET | Validate the authenticated user. |
| `/api/auth/session` | POST | Sign up or sign in. |
| `/api/profile` | GET / PUT | Retrieve or update profile preferences. |

### Restaurant & menu

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/restaurants` | GET | Search restaurants. |
| `/api/menu` | GET | Retrieve filtered menus. |
| `/api/dishes/popular` | GET | Retrieve popular eligible dishes. |

### Cart & orders

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/cart` | GET / POST / PATCH / DELETE | Manage cart contents. |
| `/api/orders` | GET | Retrieve order history. |
| `/api/orders/preview` | POST | Generate an order preview. |
| `/api/orders/place` | POST | Place a confirmed order. |
| `/api/orders/track` | GET | Retrieve order tracking details. |
| `/api/orders/simulate` | POST | Advance simulated order status. |
| `/api/orders/cancel` | POST | Cancel an eligible order. |
| `/api/chat` | POST | Interact with the Gemini-powered agent. |

---

## 🧪 Evaluation & Testing

Twiggy includes a reproducible end-to-end evaluation suite:

```bash
node scripts/eval.mjs
```

The suite tests the deployed application and checks authentication, MCP connectivity, restaurant discovery, menu filtering, cart operations, order confirmation, security restrictions, and agent behavior.

### Latest reported production evaluation

<p align="center">
  <img src="https://img.shields.io/badge/EVALUATION-26%2F26%20PASSED-16A34A?style=for-the-badge" alt="26 out of 26 evaluations passed" />
  <img src="https://img.shields.io/badge/CONSTRAINT%20VIOLATIONS-0-16A34A?style=for-the-badge" alt="Zero constraint violations" />
</p>

| Metric | Production result |
|---|---:|
| Total tasks | 26 |
| Passed | **26 / 26** |
| Success rate | **100%** |
| Constraint violations | **0** |
| Average tool calls per task | 1.00 |
| Average latency per task | 1,260 ms |
| Estimated LLM cost per run | $0.0008 |

### An important bug caught during evaluation

One evaluation scenario revealed that a user with `peanuts` in their allergen profile could add a dish whose dataset allergen was stored as `peanut`.

The issue was caused by inconsistent singular, plural, and alias representations.

**The fix:** I introduced canonical allergen normalization in `src/lib/allergens.ts` and integrated it into menu retrieval, popular dish filtering, and cart validation.

After the fix:

- The four previously missed peanut-containing dishes were excluded.
- The affected evaluation passed.
- The complete evaluation suite reached 26/26.
- Constraint violations dropped to zero.

The evaluation script can be run against a local production build or a configured deployment.

Local production test:

```bash
npm run build
npm run start
```

In another terminal:

```bash
BASE_URL=http://localhost:3000 node scripts/eval.mjs
```

---

## ⚙️ Getting Started

### Prerequisites

Make sure you have:

- Node.js (compatible with your Next.js 16 setup).
- npm.
- A Supabase project.
- A Google Gemini API key.

### 1. Clone the repository

```bash
git clone https://github.com/Adhi426/twiggy-genie.git
cd twiggy-genie
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env.local
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Configure the following values:

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase public anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service-role key |
| `JWT_SECRET` | Secret used to sign per-user JWTs |
| `GEMINI_API_KEY` | Google Gemini API key |
| `MCP_SERVER_URL` | Optional remote MCP server URL |

Never commit `.env.local` or expose server-only credentials in client-side code.

### 4. Import the dataset

After configuring Supabase and applying the required database schema:

```bash
node scripts/import-dataset.mjs
```

This imports the restaurant and dish dataset.

### 5. Start the development server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

---

## 🧾 Automated Test Token

Twiggy provides a dedicated endpoint for generating isolated test users.

Example request:

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "profile": {
      "diet": "veg",
      "allergens": ["peanuts"],
      "city": "Bengaluru",
      "budget": 500
    }
  }'
```

The response includes a user ID, profile, and Bearer JWT.

Use the returned token when calling protected APIs and MCP tools:

```http
Authorization: Bearer YOUR_GENERATED_TOKEN
```

The token endpoint is intended for automated evaluation and testing.

---

## 🎯 Project Milestones

| Milestone | Implementation | Status |
|---|---|---|
| M1 | Authentication and user profiles | Complete |
| M2 | Commerce APIs and order lifecycle | Complete |
| M3 | Remote MCP server and tools | Complete |
| M4 | Gemini-powered multi-turn agent | Complete |
| M5 | Backend security and guardrails | Complete |
| M6 | Automated evaluation suite | Complete |
| G1 | Visible MCP tool-call traces | Complete |
| G2 | Realtime order updates | Complete |
| Bonus | Voice, Hinglish, group orders, contextual meal suggestions | Implemented |

---

## 📁 Project Structure

```text
twiggy-genie/
│
├── app/
│   ├── api/
│   │   ├── auth/
│   │   ├── chat/
│   │   ├── restaurants/
│   │   ├── menu/
│   │   ├── cart/
│   │   ├── orders/
│   │   ├── eval/
│   │   └── mcp/
│   │
│   ├── components/
│   └── ...
│
├── src/
│   ├── lib/
│   ├── services/
│   └── mcp/
│
├── scripts/
│   ├── eval.mjs
│   └── import-dataset.mjs
│
├── public/
├── .env.example
├── ARCHITECTURE.md
├── README.md
└── package.json
```

---

## 🧩 Architecture Documentation

For a deeper look at the implementation, database relationships, design decisions, and order confirmation flow, see:

**[ARCHITECTURE.md](./ARCHITECTURE.md)**

---

## 🤖 AI Development & Verification

Google Antigravity was used as an AI coding assistant during development for code review, debugging, iterative implementation, and documentation support.

Development included:

- TypeScript and React debugging.
- MCP tool integration.
- Gemini function-calling workflows.
- Authentication and backend security improvements.
- Cart concurrency handling.
- Allergen normalization.
- Prompt-injection sanitization.
- Evaluation script development.

Implementation decisions and application behavior were verified through local builds, lint checks, and end-to-end tests against the configured backend and production deployment.

---

## 🔒 Security Notes

- Environment secrets are kept in `.env.local`.
- `.env.local` is excluded from Git.
- `.env.example` contains configuration placeholders.
- Service-role credentials remain server-side.
- Protected endpoints require valid authentication.
- Order confirmations are validated by the backend.
- User-owned orders and carts are checked before operations.

---

## 📌 Current Deployment

| Resource | Link |
|---|---|
| Live application | [twiggy-genie-self-one.vercel.app](https://twiggy-genie-self-one.vercel.app/) |
| GitHub repository | [github.com/Adhi426/twiggy-genie](https://github.com/Adhi426/twiggy-genie) |
| MCP endpoint | [Production MCP Server](https://twiggy-genie-self-one.vercel.app/mcp) |
| Architecture | [ARCHITECTURE.md](./ARCHITECTURE.md) |

---

<p align="center">
  <h3>🍽️ Less searching. More enjoying.</h3>
  <strong>Meet Twiggy Genie — where AI meets food ordering.</strong>
</p>

<p align="center">
  Built with curiosity, code, and a little help from AI.
</p>
