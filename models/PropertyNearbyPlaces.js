import { DataTypes } from "sequelize";
import sequelize from "../config/db.js";

const PropertyNearbyPlaces = sequelize.define(
  "PropertyNearbyPlaces",
  {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    category: {
      type: DataTypes.ENUM([
        "shopping_groceries",
        "healthcare",
        "education",
        "public_transport",
        "food_dining",
        "recreation_fitness",
        "safety_emergency",
        "financial_services",
        "fuel_automotive",
      ]),
      allowNull: false,
    },
    latitude: {
      type: DataTypes.DECIMAL(10, 8),
      validate: {
        min: -90,
        max: 90,
      },
      allowNull: false,
    },
    longitude: {
      type: DataTypes.DECIMAL(11, 8),
      validate: {
        min: -180,
        max: 180,
      },
      allowNull: false,
    },
    osmType: {
      type: DataTypes.ENUM("node", "way", "relation"),
      allowNull: false,
    },
    osmId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    distance: {
      type: DataTypes.INTEGER,
      validate: {
        min: 0,
        max: 10000,
      },
      allowNull: false,
    },
  },
  {
    indexes: [
      {
        unique: true,
        fields: ["property_id", "osmType", "osmId"],
      },
    ],
  },
);

export default PropertyNearbyPlaces;
