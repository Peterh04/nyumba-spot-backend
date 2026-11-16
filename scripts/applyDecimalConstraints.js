import sequelize from "../config/db.js";

async function applyDecimalConstraints() {
  try {
    await sequelize.query(
      `ALTER TABLE "PropertyNearbyPlaces"
        ADD CONSTRAINT "check_min_max_decimal"
        CHECK("latitude" >= -90 AND "latitude" <= 90 AND "longitude" >= -180 AND "longitude" <= 180)
        `,
    );

    console.log("Constraint added successfully!");
  } catch (error) {
    console.error("Error applying constraint:", error);
  }
}

applyDecimalConstraints();
