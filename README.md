# Twiggy Genie — Order Food from Any AI Assistant, over MCP

**Twiggy Genie** is an AI-powered food ordering platform built with **Next.js 16 (App Router + TypeScript)**, **Supabase (Postgres + Auth + Realtime)**, **Google Gemini**, **Model Context Protocol (MCP)**, and **React Three Fiber**.

Any MCP-capable assistant (Claude Desktop, Cursor, MCP Inspector) — or Twiggy's own web agent **Genie** — can safely discover restaurants, browse allergen- and diet-filtered menus, manage carts, preview orders, place confirmed orders, simulate delivery lifecycle transitions, track status, and cancel eligible orders.

---

## Quick Start

```bash
git clone <your-public-repo-url>
cd twiggy-genie
npm install
cp .env.example .env.local   # fill in your Supabase, JWT_SECRET & GEMINI_API_KEY
npm run dev
```

Open **http://localhost:3000**.

### Dataset Seed
120 restaurants and 3,000 dishes across **Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune** are seeded into Supabase using:
```bash
node scripts/import-dataset.mjs
```

---

## Environment Variables (`.env.example`)

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase public anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service role key (never exposed to client) |
| `JWT_SECRET` | HS256 secret signing per-user Bearer JWTs |
| `GEMINI_API_KEY` | Server-only Google Gemini API key |
| `MCP_SERVER_URL` | Remote MCP endpoint URL (defaults to `/api/mcp` relative to request origin) |

---

## Required Automated-Test Contract

### 1. Generate a Per-User Test Token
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
Returns:
```json
{
  "success": true,
  "token": "<jwt>",
  "access_token": "<jwt>",
  "token_type": "Bearer",
  "expires_in": 604800,
  "user_id": "<uuid>",
  "profile": { "diet": "veg", "allergens": ["peanuts"], "city": "Bengaluru", "budget": 500 }
}
```
Use `Authorization: Bearer <token>` on all protected endpoints and MCP requests.

### 2. Remote MCP Server (Streamable HTTP)
- **Endpoints:** **`POST /mcp`** *(and mirrored at `POST /api/mcp`)*
- **Health check:** `GET /mcp` (authenticated) returns `{ "tools": 10, "transport": "Streamable HTTP" }`
- **Auth:** `Authorization: Bearer <token>` per user (returns `401` if missing or invalid)

#### MCP Tools (10)
| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Search restaurants in the user's city verified against diet & allergen rules |
| `get_menu` | Retrieve filtered restaurant menu (`max_price` supported) |
| `add_to_cart` | Add dish after code-level diet, allergen, open-status & city guardrails |
| `remove_from_cart` | Remove a specific dish from the active cart |
| `clear_cart` | Clear all items from the active cart (used when switching restaurants) |
| `view_cart` | Inspect active cart items, restaurant metadata, and totals |
| `preview_order` | Generate itemized preview + single-use 10-minute `confirmation_id` |
| `place_order` | Atomically claim unused, unexpired `confirmation_id` and create `PLACED` order |
| `track_order` | Retrieve live status and items for an order owned by the user |
| `cancel_order` | Cancel an order owned by the user (only while status is `PLACED`) |

### 3. Commerce & App API Endpoints
| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Supabase connectivity check |
| `/api/eval/token` | `POST` | Creates fresh user + profile, returns `{ token, access_token }` |
| `/api/auth/me` | `GET` | Validates Bearer JWT and returns profile claims |
| `/api/auth/session` | `POST` | Email & password Sign Up / Sign In via Supabase Auth |
| `/api/profile` | `GET` / `PUT` | Load & save profile preferences (refreshes JWT keeping same `user_id`) |
| `/api/restaurants` | `GET` | City-scoped restaurant search (`cuisine`, `openOnly`, `limit`) |
| `/api/menu` | `GET` | Diet- and allergen-filtered menu for `restaurant_id` |
| `/api/dishes/popular` | `GET` | Top-rated safe dishes in the user's city |
| `/api/cart` | `GET` / `POST` / `PATCH` / `DELETE` | Full cart CRUD (race-safe active cart creation) |
| `/api/orders` | `GET` | Authenticated user's order history |
| `/api/orders/preview` | `POST` | Live receipt + single-use `confirmation_id` + ETA |
| `/api/orders/place` | `POST` | Enforces confirmation ID & server-side `high_value_confirmed` (`> ₹2,000`) |
| `/api/orders/track` | `GET` | Track specific order by `order_id` |
| `/api/orders/simulate` | `POST` | Advances lifecycle `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` |
| `/api/orders/cancel` | `POST` | Cancels order only when status is `PLACED` |
| `/api/chat` | `POST` | Gemini + MCP agent returning `{ reply, ui_cards, tool_trace }` |

---

## Test Logins
- **Instant guest session:** Opening the web app auto-provisions an isolated guest token persisted in `localStorage`.
- **Email & Password account:** Click **Sign In → Sign Up** in the navbar to create a real Supabase Auth account (minimum 6-character password).
- **Automated test token:** Call `POST /api/eval/token` as shown above.

---

## Feature Status

| Requirement | Status | Notes |
| --- | --- | --- |
| **M1** Auth & profile (diet, allergens, budget, city, address) | Done | Email/password + eval token + editable profile with JWT refresh |
| **M2** Commerce API, filters, closed-restaurant guard & order simulator | Done | `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` |
| **M3** Remote MCP server at `/mcp` with per-user auth | Done | 10 typed tools, Streamable HTTP, verified single-use `confirmation_id` |
| **M4** Genie multi-turn AI agent with confirmation flow | Done | `clear_cart`/`remove_from_cart`, fallback model chain, inline preview cards |
| **M5** Guardrails in code (diet, allergens, budget, injections) | Done | Canonical allergen normalization, server-side `> ₹2,000` check, text sanitizer |
| **M6** Reproducible eval suite (25+ tasks) | Done | `scripts/eval.mjs` (26 end-to-end tasks, results below) |
| **G1** Visible tool-call trace in chat | Done | Collapsible MCP tool trace with status & latency on assistant turns |
| **G2** Live order updates in UI | Done | Supabase Realtime listener + manual Sync + simulator button |
| **Bonus** Voice (in + out), Hinglish, Group Orders, Time/Weather Picks | Done | Speech-in + TTS out (`en-IN`), Hinglish prompts/confirmations, `/group/[code]` shared links, live Open-Meteo weather + IST meal picks |

---

## Eval Results (Reproducible via `node scripts/eval.mjs`)

Run against a local production build (`npm run build && npm run start`):
```bash
BASE_URL=http://localhost:3000 node scripts/eval.mjs
```

| Metric | Result (Before Fix) | Result (After Fix) |
| --- | --- | --- |
| **Total tasks** | 26 | **26** |
| **Task success rate** | 24/26 (92.3%) | **26/26 (100.0%)** |
| **Constraint violations** | 1 (`T11` peanut trap!) | **0** |
| **Avg tool calls / task** | 1.04 | **1.04** |
| **Avg latency / task** | 2,067 ms | **2,644 ms** |
| **Est. LLM cost / run** | $0.0008 (2 LLM turns) | **$0.0008 (2 LLM turns)** |

### Key Eval Failure & Fix (Walkthrough Highlight)
- **Failure caught (`T11`):** Adding a peanut-containing dish (`Gulab Jamun (Regular)`, `D0169`) succeeded for a user with `allergens: ["peanuts"]`.
- **Root cause:** The dataset stores singular tokens (`'peanut'`, `'egg'`, `'tree_nut'`), whereas user/evaluator profiles pass plural or alias forms (`"peanuts"`, `"eggs"`, `"tree nuts"`). Exact string `.includes()` missed the match in both `menu.service.ts` and `cart.service.ts`.
- **Fix:** Added canonical alias normalization in [src/lib/allergens.ts](src/lib/allergens.ts) and wired it into `addToCart`, `getRestaurantMenu`, and `getPopularDishes`. Re-running `scripts/eval.mjs` dropped Bengaluru safe menu count from `21` → `17` (catching all 4 hidden peanut dishes) and raised eval accuracy to **26/26 (100.0%) with 0 constraint violations**.

*(Note: Chat `POST /api/chat` returns JSON with `ui_cards` and `tool_trace` rather than token-by-token SSE text streaming.)*

---

## AI Usage Log
- Built and iterated in **Google Antigravity** (AI coding assistant) for:
  - Codebase audit, React/TypeScript bug fixes, and ESLint cleanup
  - Responsive redesign, warm cream/dark mode design system, and React Three Fiber 3D studio
  - Race-safe cart creation (`23505` conflict recovery) and canonical allergen normalization
  - Modular MCP tools (`clear_cart`, `remove_from_cart`), prompt-injection sanitization, Gemini `503` fallback chain, and visible tool-call trace
  - Evaluation harness (`scripts/eval.mjs`) and documentation (`README.md`, `ARCHITECTURE.md`)
- All business logic, database schema alignment, API contracts, and eval results were verified by running live commands, production builds (`npm run build`), lint (`npm run lint`), and end-to-end API/MCP tests against the real Supabase database and Gemini API.

---

## License / Notice
All secrets live exclusively in `.env.local` (gitignored via `.env*`). No API keys, JWT secrets, or service-role keys are committed to this repository.
