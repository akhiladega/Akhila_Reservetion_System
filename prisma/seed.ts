import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import "dotenv/config";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not defined in the environment");
}

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const productsData = [
  {
    name: "Designer Leather Bag",
    price: 349.00,
    description: "Premium handcrafted Italian leather bag, featuring elegant brass hardware and spacious compartments.",
  },
  {
    name: "Smart Watch Series S",
    price: 199.00,
    description: "Advanced health tracking smart watch with an always-on OLED display, active heart rate monitoring, and GPS.",
  },
  {
    name: "Noise-Canceling Headphones",
    price: 149.00,
    description: "Wireless over-ear headphones with hybrid active noise cancellation, ambient sound pass-through, and 40-hour battery life.",
  },
  {
    name: "Portable Projector 4K",
    price: 299.00,
    description: "Ultra-compact 4K home theater projector, equipped with smart TV apps, built-in dual speakers, and auto-focus.",
  },
  {
    name: "Glassmorphic Mechanical Keyboard",
    price: 129.00,
    description: "Stunning aesthetic keyboard with frosted glass casing, customizable RGB backlighting, and hot-swappable tactile switches.",
  },
];

const warehousesData = [
  {
    name: "Akhila's NY Fulfillment Center",
    location: "New York, NY",
  },
  {
    name: "West Coast Hub",
    location: "Los Angeles, CA",
  },
  {
    name: "International Gateway",
    location: "London, UK",
  },
];

async function main() {
  console.log("Cleaning database...");
  await prisma.reservation.deleteMany();
  await prisma.inventory.deleteMany();
  await prisma.product.deleteMany();
  await prisma.warehouse.deleteMany();

  console.log("Seeding products...");
  const products = [];
  for (const item of productsData) {
    const product = await prisma.product.create({
      data: item,
    });
    products.push(product);
  }

  console.log("Seeding warehouses...");
  const warehouses = [];
  for (const item of warehousesData) {
    const warehouse = await prisma.warehouse.create({
      data: item,
    });
    warehouses.push(warehouse);
  }

  console.log("Seeding inventory allocations...");
  for (const product of products) {
    for (const warehouse of warehouses) {
      await prisma.inventory.create({
        data: {
          productId: product.id,
          warehouseId: warehouse.id,
          totalUnits: 15,
          reservedUnits: 0,
        },
      });
    }
  }

  console.log("Seeding completed successfully! 🎉");
}

main()
  .catch((e) => {
    console.error("Error during seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
