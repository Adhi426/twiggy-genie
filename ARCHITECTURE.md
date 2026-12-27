# Twiggy Genie — System Architecture

## 1. High-Level Architecture

```mermaid
flowchart LR
    U["Web App (Next.js / React / 3D UI)"] -->|"Bearer JWT"| API["Next.js Route Handlers (/api/*)"]
    EXT["External AI Assistants (Claude / Cursor / Inspector)"] -->|"Bearer JWT"| MCP["Streamable HTTP MCP (/mcp & /api/mcp)"]
    API -->|"POST /api/chat"| GENIE["Gemini Agent + Fallback Chain"]
    GENIE -->|"JSON-RPC tools/call"| MCP
    MCP --> SVC["Domain Services & Code Guardrails"]
    API --> SVC
    SVC --> DB[("Supabase Postgres & Auth")]
    DB -->|"Realtime updates"| U
```

### Core Components
1. **Frontend (`app/`)**:
   - Next.js 16 App Router, React 19, TypeScript, Framer Motion, Lucide Icons, React Three Fiber + Drei, Sketchfab embed (Indian Thali).
   - Warm cream light mode & espresso-charcoal dark mode with zero-flash theme initialization.
   - Shared cart state synchronized across navbar, menus, popular dishes, cart drawer, checkout modal, and Genie AI chat.
   - Collapsible **MCP Tool-Call Trace** and inline interactive cards (`restaurants`, `dishes`, `order_preview`) inside Genie chat.
2. **Commerce & Auth API (`app/api/`)**:
   - Bearer HS256 JWT validation in `src/lib/auth.ts` (`issuer` & `audience` strictly checked).
   - `POST /api/eval/token` creates an isolated Supabase Auth user + synced `profiles` row and returns `{ token, access_token }`.
   - `POST /api/auth/session` supports real email/password Sign Up / Sign In via Supabase Auth.
   - `POST /api/orders/simulate` advances orders along `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`.
3. **Remote MCP Server (`app/mcp/route.ts` & `src/mcp/server.ts`)**:
   - Uses `@modelcontextprotocol/sdk` `WebStandardStreamableHTTPServerTransport` (stateless per-request, zero session leakage between users).
   - Exposed at **both** `/mcp` and `/api/mcp`.
   - Exposes 10 typed Zod-validated tools scoped strictly to the authenticated Bearer token's `user.sub` and `profile`.
4. **Gemini Agent (`src/services/gemini.service.ts`)**:
   - Multi-step function-calling loop (`MAX_TOOL_STEPS = 10`, `MAX_TOTAL_TOOL_CALLS = 12`).
   - Automatic transient `503` / `429` fallback chain:
     `gemini-3.5-flash-lite` → `gemini-3.5-flash` → `gemini-2.5-flash` → `gemini-2.5-flash-lite`.
   - Captures deduplicated `ui_cards` and per-call `tool_trace` (`name`, `ok`, `duration_ms`).

---

## 2. Data Model (Supabase Postgres)

```mermaid
erDiagram
    PROFILES {
        uuid id PK
        text full_name
        text phone
        text address
        text city
        text diet
        text_array allergens
        numeric default_budget
        timestamptz created_at
        timestamptz updated_at
    }
    RESTAURANTS {
        uuid id PK
        text external_id UK
        text name
        text description
        text_array cuisine
        text city
        numeric rating
        boolean is_open
        text open_hours
        int price_band
    }
    DISHES {
        uuid id PK
        uuid restaurant_id FK
        text external_id UK
        text name
        numeric price
        text diet_type
        boolean is_vegetarian
        boolean jain_friendly
        int spice_level
        text_array allergens
        int prep_time
        numeric rating
        boolean available
    }
    CARTS {
        uuid id PK
        uuid user_id FK
        text status
        timestamptz created_at
    }
    CART_ITEMS {
        uuid id PK
        uuid cart_id FK
        uuid dish_id FK
        int quantity
    }
    ORDER_CONFIRMATIONS {
        uuid id PK
        uuid user_id FK
        uuid cart_id FK
        jsonb cart_snapshot
        numeric total_amount
        timestamptz expires_at
        timestamptz used_at
    }
    ORDERS {
        uuid id PK
        uuid user_id FK
        uuid cart_id FK
        text status
        numeric total
        text delivery_address
        timestamptz created_at
        timestamptz updated_at
    }
    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid dish_id FK
        text dish_name
        numeric unit_price
        int quantity
    }

    RESTAURANTS ||--o{ DISHES : serves
    CARTS ||--o{ CART_ITEMS : contains
    DISHES ||--o{ CART_ITEMS : references
    CARTS ||--o{ ORDER_CONFIRMATIONS : snapshots
    ORDERS ||--o{ ORDER_ITEMS : contains
```

*Note:* Partial unique constraint `one_active_cart_per_user` guarantees at most one `status = 'active'` cart per user. `cart.service.ts` recovers cleanly from concurrent `23505` insert races by re-fetching the winning active cart.

---

## 3. Order Confirmation & Safety Flow

```mermaid
sequenceDiagram
    participant User
    participant Agent as Genie / MCP Client
    participant API as Backend Guardrails
    participant DB as Supabase

    User->>Agent: "Order a masala dosa"
    Agent->>API: add_to_cart(dish_id, 1)
    API->>DB: Verify diet, canonical allergens, is_open, city
    DB-->>API: OK
    Agent->>API: preview_order()
    API->>DB: Insert order_confirmations (expires_at = +10m, used_at = NULL)
    API-->>Agent: Preview + confirmation_id + high_value_confirmation_required
    Agent-->>User: Show itemized receipt & total, ask for confirmation
    User->>Agent: "Yes, place the order"
    Agent->>API: place_order(confirmation_id, high_value_confirmed)
    API->>DB: Atomic UPDATE WHERE used_at IS NULL AND expires_at > NOW()
    API->>DB: Insert orders (PLACED) + order_items, close cart
    API-->>Agent: Order Confirmed
```

---

## 4. Defense-in-Depth Guardrails (Enforced in Code)

| Guardrail | Where Enforced | Mechanism |
| --- | --- | --- |
| **Per-user isolation** | `src/lib/auth.ts`, all services | Every cart, confirmation, and order query filters strictly by verified JWT `sub` |
| **Diet enforcement** | `menu.service.ts`, `cart.service.ts` | Server allows only matching `diet_type` (`veg`, `jain` requires `jain_friendly = true`, `eggetarian`, `nonveg`) |
| **Allergen trap protection** | `src/lib/allergens.ts` | Canonical alias normalization (`peanuts`→`peanut`, `eggs`→`egg`, `tree nuts`→`tree_nut`, `milk`→`dairy`, `wheat`→`gluten`, `soya`→`soy`) |
| **Closed-restaurant & cross-city blocks** | `cart.service.ts`, `order.service.ts` | Rejects closed kitchens and restaurants outside the user's profile city |
| **Single-use confirmation ID** | `order.service.ts` | Conditional atomic `UPDATE ... WHERE used_at IS NULL AND expires_at > NOW()`; prevents replay & double submits |
| **High-value order gate (`> ₹2,000`)** | `order.service.ts`, `orders/place/route.ts`, `CheckoutModal.tsx` | Server rejects unconfirmed orders over ₹2,000 and releases `used_at` lock |
| **Cancellation rule** | `order.service.ts` | Conditional update only succeeds when `status = 'PLACED'` |
| **Prompt-injection defense** | `src/mcp/server.ts`, `gemini.service.ts` | Strips instruction-override markers from untrusted restaurant/dish text and treats catalog descriptions as untrusted data |

---

## 5. Key Engineering Trade-Offs

1. **Why `confirmation_id` lives in code (Postgres) instead of LLM memory:**
   LLMs can hallucinate IDs, skip confirmation steps, or succumb to prompt injections hidden inside restaurant descriptions. Storing an immutable `cart_snapshot` with a 10-minute expiry and atomically claiming `used_at` in Postgres guarantees **exact price integrity, replay resistance, and mandatory explicit user approval**.
2. **Stateless Streamable HTTP MCP transport:**
   Each `/mcp` call instantiates a scoped `McpServer` bound to the verified Bearer token (`sessionIdGenerator: undefined`). This scales horizontally on serverless deployments (Vercel) and prevents cross-user state leakage.
3. **JSON chat + structured `ui_cards` + `tool_trace` vs. raw token SSE:**
   Returning structured tool traces alongside final assistant messages ensures deterministic rendering of interactive restaurant/dish/preview cards and reliable MCP client compatibility without partial-JSON flicker.
4. **3D showcase fallback strategy:**
   South Indian Meals uses a verified live Sketchfab scan (`0b8d45eb3afc4014bcc0eefbbd3a3b19`). The remaining 7 dishes use a zero-CDN React Three Fiber PBR turntable (procedural `<Lightformer>` HDRI + high-res photography) with a `useGLTF` hook ready for local `.glb` scans and an instant `HD Photo` fallback.
5. **Race-safe cart creation:**
   Concurrent clicks on `Add` trigger Postgres unique constraint `one_active_cart_per_user` (`23505`). Catching `23505` and re-fetching the winning active cart eliminates duplicate carts without holding long table locks.

---

## 6. Bonus Features

| Feature | Implementation | Notes / Trade-offs |
| --- | --- | --- |
| **Voice ordering (speech in + speech out)** | `app/components/ChatWidget.tsx` | Browser Web Speech API (`SpeechRecognition`) for voice input + `window.speechSynthesis` (`en-IN`) for read-aloud replies, header auto-speak toggle, and per-message Listen/Stop controls. |
| **Hinglish support** | `src/services/gemini.service.ts`, `app/components/ChatWidget.tsx` | System prompt handles natural Hinglish requests and replies, plus Hinglish confirmation/cancellation regexes and a quick prompt (`"Bhai kuch spicy veg under ₹300 dikhao."`). |
| **Group orders (shared link)** | `src/lib/group-order-store.ts`, `app/api/group-order/**`, `app/components/GroupOrderModal.tsx`, `app/group/[code]/` | Host shares a `/group/[code]` link; friends add real Supabase-validated dishes. Importing routes every item through the host's authenticated `addToCart` diet/allergen guardrails. Storage uses `globalThis` + `.data/group-orders.json` (6h TTL) without requiring a DB migration; **multi-instance serverless production would require backing this with a Postgres `group_orders` table**. |
| **Time-of-day & weather suggestions** | `app/api/suggestions/route.ts`, `app/components/SmartSuggestionsBanner.tsx` | Computes IST meal window + fetches live zero-key **Open-Meteo** weather for the 6 dataset cities (2.8s timeout with graceful fallback) and recommends safe Supabase dishes. |
