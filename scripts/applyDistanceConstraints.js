import sequelize from "../config/db.js";

async function applyDistanceConstraints() {
  try {
    await sequelize.query(`
        ALTER TABLE "PropertyNearbyPlaces"
        ADD CONSTRAINT "check_min_max_nearbyplace_distance"
        CHECK ("distance" >= 0 AND "distance" <= 1000);
        `);
    console.log("Constraint added successfully!");
  } catch (error) {
    console.error("Error applying distance constraint:", error);
  }
}

applyDistanceConstraints();
