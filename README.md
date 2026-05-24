# Akhila's Boutique & Tech - Inventory Reservation System

A complete, production-ready, collapsed full-stack eCommerce inventory reservation system built for Akhila using Next.js 15, TypeScript, Prisma ORM, PostgreSQL, and Tailwind CSS.

---

## 🎨 Branding & Catalog Details

- **Store Name:** Akhila's Boutique & Tech
- **UI Aesthetic:** Premium glassmorphism dark-mode layout with glowing violet/indigo accents.
- **Fulfillment Centers (Warehouses):**
  1. Akhila's NY Fulfillment Center (New York, NY)
  2. West Coast Hub (Los Angeles, CA)
  3. International Gateway (London, UK)
- **Product Catalog:**
  1. Designer Leather Bag ($349.00)
  2. Smart Watch Series S ($199.00)
  3. Noise-Canceling Headphones ($149.00)
  4. Portable Projector 4K ($299.00)
  5. Glassmorphic Mechanical Keyboard ($129.00)

---

## 📂 Strict Two-File Routing Architecture

To keep the codebase clean and simple, the entire app routing and business logic is collapsed into exactly two files:

1. **Backend Route Handler:** [app/api/[...action]/route.ts](file:///Users/skarthik/Desktop/Sneha_reservetion/app/api/%5B...action%5D/route.ts)
   - Initializes the global Prisma client singleton.
   - Declares Zod schemas for request validation.
   - Lazily releases expired pending holds before processing new holds.
   - Contains database transactions with row-level locks supporting product stock fetch, warehouse lists, creating holds, final order checkout, and manual releases.
2. **Frontend Storefront Dashboard:** [app/page.tsx](file:///Users/skarthik/Desktop/Sneha_reservetion/app/page.tsx)
   - Clean client storefront displaying the product catalog grid and fulfillment stocks.
   - Features a real-time ticking `MM:SS` timer using React state hooks.
   - Automatically disables actions and prompts alerts upon time expiration.
   - Renders animated successful checkouts, orders, and manual release options.

---

## ⚙️ Setup & Installation

### 1. Configure Environment Variables
Copy the env template file:
```bash
cp .env.example .env
```
Ensure the `DATABASE_URL` matches your local or Neon PostgreSQL credentials. For example:
```env
DATABASE_URL="postgresql://skarthik@localhost:5432/akhila_boutique?schema=public"
```

### 2. Install Project Dependencies
Run npm install to pull in all node dependencies:
```bash
npm install
```

### 3. Initialize PostgreSQL Database & Run Migrations
Run the Prisma command to create the tables in PostgreSQL and track schema migrations:
```bash
npx prisma migrate dev --name init
```

### 4. Seed Product Catalog & Stock Allocations
Seed the 5 customized products, 3 warehouses, and set each inventory to `15` total units:
```bash
npx tsx prisma/seed.ts
```

---

## 🔒 Concurrency Safety Criteria

Race conditions are prevented inside database transactions using PostgreSQL exclusive row locks. When `POST /api/reservations` is requested:
1. **Lazy Cleanups:** Old expired holds are released and their stock is returned back to active inventory.
2. **Row Locking:** An `UPDATE` command is executed on the specific `Inventory` row to increment `reservedUnits`. In PostgreSQL, this secures an exclusive row-level write-lock (`FOR UPDATE` equivalent), blocking other concurrent transactions trying to alter the row.
3. **Double Claim Check:** The database transaction checks if `reservedUnits > totalUnits`. If stock is exceeded, it throws an `INSUFFICIENT_STOCK` error which automatically rolls back all changes, ensuring no phantom claims occur.
4. **Create Hold:** If stock exists, a reservation row is created with status `PENDING` and a `10-minute` expiration.

### Running Concurrency Tests
Execute the stress-test script, which seeds a temporary item with `5` units and fires `10` parallel requests:
```bash
npx tsx scratch/test-concurrency.ts
```
Expected output: Exactly `5` successes and `5` failures (with `INSUFFICIENT_STOCK` error codes), leaving the final database state in perfect, consistent order.

---

## 🚀 Running the Storefront Locally

Start the Next.js development server:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your web browser to test the interactive catalog selection and ticking checkout countdown.
