import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import "dotenv/config";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not defined in environment");
}

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function runTest() {
  console.log("Starting Concurrency Verification Test...");

  // 1. Setup temporary test records
  const testProduct = await prisma.product.create({
    data: {
      name: "Concurrency Test Leather Bag",
      price: 99.00,
      description: "Temporary product used to verify atomic locks under high concurrent load.",
    },
  });

  const testWarehouse = await prisma.warehouse.create({
    data: {
      name: "Concurrency Test Fulfillment Center",
      location: "San Francisco, CA",
    },
  });

  // Allocation: totalUnits = 5, reservedUnits = 0
  const totalStock = 5;
  await prisma.inventory.create({
    data: {
      productId: testProduct.id,
      warehouseId: testWarehouse.id,
      totalUnits: totalStock,
      reservedUnits: 0,
    },
  });

  console.log(`Seeded test product with exactly ${totalStock} units of stock.`);
  console.log("Triggering 10 parallel reservation requests of 1 unit each...");

  // 2. Spawn 10 concurrent requests to reserve 1 unit in parallel
  const quantityToReserve = 1;
  
  const reservationPromises = Array.from({ length: 10 }).map(async (_, idx) => {
    try {
      const reservation = await prisma.$transaction(async (tx) => {
        // Execute atomic update to increment reservedUnits.
        // In PostgreSQL, this secures an exclusive row-level write-lock (FOR UPDATE equivalent).
        const updatedInventory = await tx.inventory.update({
          where: {
            productId_warehouseId: {
              productId: testProduct.id,
              warehouseId: testWarehouse.id,
            },
          },
          data: {
            reservedUnits: {
              increment: quantityToReserve,
            },
          },
        });

        // Check if reservedUnits has exceeded totalUnits
        if (updatedInventory.reservedUnits > updatedInventory.totalUnits) {
          throw new Error("INSUFFICIENT_STOCK");
        }

        // If valid, create the PENDING reservation row
        const now = new Date();
        const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);
        return await tx.reservation.create({
          data: {
            productId: testProduct.id,
            warehouseId: testWarehouse.id,
            quantity: quantityToReserve,
            status: "PENDING",
            expiresAt,
          },
        });
      });
      
      return { index: idx, success: true, id: reservation.id };
    } catch (err: any) {
      return { index: idx, success: false, error: err.message };
    }
  });

  const results = await Promise.all(reservationPromises);

  const successes = results.filter((r) => r.success);
  const failures = results.filter((r) => !r.success);

  console.log("\n================ TEST RESULTS ================");
  console.log(`Successful Reservations: ${successes.length} / 10`);
  console.log(`Failed Reservations:     ${failures.length} / 10`);

  console.log("\nFailure Details:");
  failures.forEach((f, idx) => {
    console.log(`  Fail #${idx + 1} (Request ${f.index}): ${f.error}`);
  });

  // 3. Query final inventory state in DB
  const finalInventory = await prisma.inventory.findUnique({
    where: {
      productId_warehouseId: {
        productId: testProduct.id,
        warehouseId: testWarehouse.id,
      },
    },
  });

  const finalActiveReservations = await prisma.reservation.count({
    where: {
      productId: testProduct.id,
      warehouseId: testWarehouse.id,
      status: "PENDING",
    },
  });

  console.log("\nFinal Database State:");
  console.log(`  - Total Inventory Units: ${finalInventory?.totalUnits}`);
  console.log(`  - Reserved Inventory Units: ${finalInventory?.reservedUnits}`);
  console.log(`  - Active Pending Reservation Rows: ${finalActiveReservations}`);
  console.log("==============================================\n");

  // 4. Clean up test records
  console.log("Cleaning up test records...");
  await prisma.reservation.deleteMany({ where: { productId: testProduct.id } });
  await prisma.inventory.deleteMany({ where: { productId: testProduct.id } });
  await prisma.product.delete({ where: { id: testProduct.id } });
  await prisma.warehouse.delete({ where: { id: testWarehouse.id } });

  // 5. Final Assertions
  const isSuccessCountCorrect = successes.length === totalStock;
  const isFailureCountCorrect = failures.length === (10 - totalStock);
  const isDbStateConsistent = finalInventory?.reservedUnits === totalStock && finalActiveReservations === totalStock;

  if (isSuccessCountCorrect && isFailureCountCorrect && isDbStateConsistent) {
    console.log("CONCURRENCY VERIFICATION PASSED! 🎉");
    console.log("PostgreSQL row-level write-locks functioned perfectly under parallel stress load.");
    return true;
  } else {
    console.error("CONCURRENCY VERIFICATION FAILED! ❌");
    console.error(`Expected: ${totalStock} successes, ${10 - totalStock} failures, reservedUnits = ${totalStock}.`);
    console.error(`Received: ${successes.length} successes, ${failures.length} failures, reservedUnits = ${finalInventory?.reservedUnits}.`);
    return false;
  }
}

runTest()
  .catch((e) => {
    console.error("Unhandle exception during test execution:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
