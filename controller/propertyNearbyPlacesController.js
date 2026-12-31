import dotenv from "dotenv";

import Property from "../models/Property.js";
import PropertyNearbyPlaces from "../models/PropertyNearbyPlaces.js";
import getPlaceCategory from "../utils/generatePlaceCategory.js";
import calculateDistance from "../utils/calculateDistance.js";

import generateValidOsmType from "../utils/generateValidOsmType.js";
import { checkNumberFields } from "../utils/validation/checkNumberFields.js";
import { checkPositiveNumberFields } from "../utils/validation/checkPositiveNumberFields.js";
import { Op } from "sequelize";
import { checkRequiredFields } from "../utils/validation/checkRequiredFields.js";
import checkIntegerFields from "../utils/validation/checkIntegerFields.js";

dotenv.config();

export const getPropertyNearbyPlaces = async (req, res) => {
  try {
    const propertyId = Number(req.params.propertyId);

    const numberField = {
      id: propertyId,
    };

    if (checkNumberFields(numberField).length > 0)
      return res.status(400).json({
        message: "propertyId should be a number.",
      });

    if (checkPositiveNumberFields(numberField).length > 0)
      return res.status(400).json({
        message: "Invalid poitive propertyId number.",
      });

    const property = await Property.findByPk(propertyId, {
      attributes: ["latitude", "longitude"],
    });
    if (!property)
      return res.status(404).json({ message: "Property not found" });

    const latitude = property.latitude;
    const longitude = property.longitude;

    // const overpassUrl = "https://overpass-api.de/api/interpreter";
    // const overpassUrl =
    //   "https://maps.mail.ru/osm/tools/overpass/api/interpreter";
    // const overPassQuery = `
    // [out:json][timeout:25];
    // (
    // nwr(around:1000,${latitude},${longitude})["shop"~"^(supermarket|convenience|car_repair)$"]["name"];

    // nwr(around:1000,${latitude},${longitude})["amenity"~"^(hospital|clinic|school|university|restaurant|cafe|police|fire_station|ambulance_station|bank|atm|fuel)$"]["name"];

    // nwr(around:1000,${latitude},${longitude})["highway"="bus_stop"]["name"];
    // nwr(around:1000,${latitude},${longitude})["railway"="station"]["name"];

    // nwr(around:1000,${latitude},${longitude})["leisure"~"^(park|fitness_centre)$"]["name"];
    // );

    // out center tags;
    // `;

    //Changed from Overpass to Geoapify due to Overpass server capacity issues

    const geoapifyUrl = `https://api.geoapify.com/v2/places?categories=commercial.supermarket,commercial.marketplace,commercial.shopping_mall,commercial.chemist,catering.cafe,education.school,education.university,healthcare.clinic_or_praxis,service.police,public_transport.bus,service.fire_station,railway.train&filter=circle:${longitude},${latitude},1000&bias=proximity:${longitude},${latitude}&lang=en&limit=50&apiKey=${process.env.GEOAPIFY_API_KEY}`;
    try {
      const response = await fetch(geoapifyUrl);

      if (!response.ok) {
        // return res.status(response.status).json(response.status);
        const errorBody = await response.text();
        console.log("Geoapify error:", errorBody);

        return res.status(response.status).json({
          message: "Geoapify request failed",
          error: errorBody,
        });
      }

      const data = await response.json();
      const nearbyPlaces = data.features;

      const transformedNearbyPlaces = nearbyPlaces
        .map((place) => {
          return {
            name: place.properties.name,
            osmType: generateValidOsmType(
              place.properties.datasource.raw.osm_type,
            ),
            osmId: String(place.properties.datasource.raw.osm_id),
            latitude: place.geometry.coordinates[1],
            longitude: place.geometry.coordinates[0],
            category: getPlaceCategory(place.properties.categories),
            distance: place.properties.distance,
          };
        })
        .filter(
          (place) =>
            place.category !== null &&
            Boolean(place.name) &&
            Number.isFinite(place.latitude) &&
            Number.isFinite(place.longitude) &&
            place.osmType !== null &&
            Number.isFinite(place.distance),
        );
      const uniqueTransformedNearbyPlaces = transformedNearbyPlaces
        .filter(
          (place, idx, originalArray) =>
            idx ===
            originalArray.findIndex((p) => {
              const distanceBetweenPlaces = calculateDistance(
                place.latitude,
                place.longitude,
                p.latitude,
                p.longitude,
              );

              return (
                p.name.trim().toLowerCase() ===
                  place.name.trim().toLowerCase() &&
                p.category === place.category &&
                distanceBetweenPlaces <= 20
              );
            }),
        )
        .slice(0, 20);

      res
        .status(200)
        .json({ message: "Success", uniqueTransformedNearbyPlaces });
    } catch (error) {
      console.error(error);
      console.error("Geoapify error:", error);
      return res.status(500).json({ message: "Error querying Geoapify API" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to get property nearby places" });
  }
};

export const addPropertyNearbyPlaces = async (req, res) => {
  try {
    const propertyId = Number(req.params.propertyId);
    const { nearbyPlaces } = req.body;

    const requiredFields = {
      propertyId,
      nearbyPlaces,
    };

    const invalidRequiredFields = checkRequiredFields(requiredFields);

    if (invalidRequiredFields.length > 0)
      return res.status(400).json({
        message: "Missing required fields",
        fields: invalidRequiredFields,
      });

    if (!Array.isArray(nearbyPlaces))
      return res
        .status(400)
        .json({ message: "nearbyPlaces should be an array" });

    if (nearbyPlaces.length === 0)
      return res
        .status(400)
        .json({ message: "nearbyPlaces should not be an empty array" });

    if (
      !nearbyPlaces.every(
        (nearbyPlace) =>
          nearbyPlace !== null &&
          typeof nearbyPlace === "object" &&
          "name" in nearbyPlace &&
          "category" in nearbyPlace &&
          "latitude" in nearbyPlace &&
          "longitude" in nearbyPlace &&
          "osmType" in nearbyPlace &&
          "osmId" in nearbyPlace &&
          "distance" in nearbyPlace,
      )
    )
      return res.status(400).json({
        message:
          "nearbyPlaces should be an array of objects with each object containing these properties : name,category,latitude, longitude,osmType, osmId, distance",
      });

    const nearbyPlaceNames = nearbyPlaces.map((place) => place.name);
    const InvalidNearbyPlaceNames = nearbyPlaceNames.flatMap((name, idx) => {
      if (typeof name !== "string" || name.trim() === "") {
        return [nearbyPlaces[idx]];
      }
      return [];
    });

    if (InvalidNearbyPlaceNames.length > 0)
      return res.status(400).json({
        message: "Invalid string names on nearbyPlaces",
        InvalidNearbyPlaceNames,
      });

    const validCategories = [
      "shopping_groceries",
      "healthcare",
      "education",
      "public_transport",
      "food_dining",
      "recreation_fitness",
      "safety_emergency",
      "financial_services",
      "fuel_automotive",
    ];

    const nearbyPlaceCategories = nearbyPlaces.map((place) => place.category);
    const InvalidNearbyPlaceCategories = nearbyPlaceCategories.flatMap(
      (category, idx) => {
        if (!validCategories.includes(category)) {
          return [nearbyPlaces[idx]];
        }
        return [];
      },
    );

    if (InvalidNearbyPlaceCategories.length > 0)
      return res.status(400).json({
        message: "Invalid categories on nearbyPlaces",
        nearbyPlaceCategories,
      });

    const nearbyPlaceLatitude = nearbyPlaces.map((place) => place.latitude);
    const InvalidNearbyPlaceLatitude = nearbyPlaceLatitude.flatMap(
      (latitude, idx) => {
        if (
          typeof latitude !== "number" ||
          !Number.isFinite(latitude) ||
          latitude < -90 ||
          latitude > 90
        ) {
          return [nearbyPlaces[idx]];
        }
        return [];
      },
    );

    if (InvalidNearbyPlaceLatitude.length > 0)
      return res.status(400).json({
        message: "Invalid latitude number on nearbyPlaces",
        InvalidNearbyPlaceLatitude,
      });

    const nearbyPlaceLongitude = nearbyPlaces.map((place) => place.longitude);
    const InvalidNearbyPlaceLongitude = nearbyPlaceLongitude.flatMap(
      (longitude, idx) => {
        if (
          typeof longitude !== "number" ||
          !Number.isFinite(longitude) ||
          longitude < -180 ||
          longitude > 180
        ) {
          return [nearbyPlaces[idx]];
        }
        return [];
      },
    );

    if (InvalidNearbyPlaceLongitude.length > 0)
      return res.status(400).json({
        message: "Invalid longitude number on nearbyPlaces",
        InvalidNearbyPlaceLongitude,
      });

    const validOsmTypes = ["node", "way", "relation"];

    const nearbyPlaceOsmTypes = nearbyPlaces.map((place) => place.osmType);
    const invalidNearbyPlaceOsmTypes = nearbyPlaceOsmTypes.flatMap(
      (osm_type, idx) => {
        if (!validOsmTypes.includes(osm_type)) {
          return [nearbyPlaces[idx]];
        }
        return [];
      },
    );

    if (invalidNearbyPlaceOsmTypes.length > 0)
      return res.status(400).json({
        message: "Invalid osmType on nearbyPlaces",
        invalidNearbyPlaceOsmTypes,
      });

    const nearbyPlaceOsmIds = nearbyPlaces.map((place) => place.osmId);
    const invalidNearbyPlaceOsmIds = nearbyPlaceOsmIds.flatMap((id, idx) => {
      if (typeof id !== "string" || id.trim() === "") {
        return [nearbyPlaces[idx]];
      }
      return [];
    });

    if (invalidNearbyPlaceOsmIds.length > 0)
      return res.status(400).json({
        message: "Invalid osmId on nearbyPlaces",
        invalidNearbyPlaceOsmIds,
      });

    const nearbyPlaceDistance = nearbyPlaces.map((place) => place.distance);
    const invalidNearbyPlaceDistance = nearbyPlaceDistance.flatMap(
      (distance, idx) => {
        if (
          typeof distance !== "number" ||
          distance < 0 ||
          !Number.isFinite(distance) ||
          distance > 1000
        ) {
          return [nearbyPlaces[idx]];
        }
        return [];
      },
    );

    if (invalidNearbyPlaceDistance.length > 0)
      return res.status(400).json({
        message: "Invalid positive distance on nearbyPlaces",
        invalidNearbyPlaceDistance,
      });

    const duplicateNearbyPlaces = [];
    const seen = new Set();

    const uniqueNearbyPlaces = nearbyPlaces.filter((place) => {
      const key = `${place.osmType},${place.osmId}`;

      if (seen.has(key)) {
        duplicateNearbyPlaces.push(place);
        return false;
      }

      seen.add(key);
      return true;
    });

    if (duplicateNearbyPlaces.length >= 1)
      return res.status(400).json({
        message: "nearbyPlaces contains duplicates",
        duplicateNearbyPlaces,
      });

    const transformedUniqueNearbyPlaces = uniqueNearbyPlaces.map((place) => {
      return {
        property_id: propertyId,
        name: place.name,
        osmType: place.osmType,
        osmId: place.osmId,
        latitude: place.latitude,
        longitude: place.longitude,
        category: place.category,
        distance: place.distance,
      };
    });

    const property = await Property.findByPk(propertyId, {
      attributes: ["id"],
    });

    if (!property)
      return res.status(404).json({ message: "Property does not exist" });

    const existingearbyPlacesInProperty = await PropertyNearbyPlaces.findAll({
      where: { property_id: propertyId },
    });

    const totalCountExistingearbyPlacesInProperty =
      existingearbyPlacesInProperty.length;

    const transformedUniqueNearbyPlacesCount =
      transformedUniqueNearbyPlaces.length;

    if (totalCountExistingearbyPlacesInProperty >= 10)
      return res
        .status(400)
        .json({ message: "Maximum number of nearby places reached" });

    if (
      totalCountExistingearbyPlacesInProperty +
        transformedUniqueNearbyPlacesCount >
      10
    )
      return res.status(400).json({
        message: `Only ${10 - totalCountExistingearbyPlacesInProperty} additional ${10 - totalCountExistingearbyPlacesInProperty === 1 ? "nearbyPlace" : "nearbyPlaces"} accepted`,
      });

    const duplicateExistingearbyPlacesInProperty =
      existingearbyPlacesInProperty.filter((existingPlace) =>
        transformedUniqueNearbyPlaces.some(
          (nearbyPlace) =>
            nearbyPlace.osmType === existingPlace.osmType &&
            nearbyPlace.osmId === existingPlace.osmId,
        ),
      );

    if (duplicateExistingearbyPlacesInProperty.length > 0)
      return res.status(409).json({
        message: "Property already contains these nearbyPlaces",
        duplicateExistingearbyPlacesInProperty,
      });

    await PropertyNearbyPlaces.bulkCreate(transformedUniqueNearbyPlaces);
    res.status(201).json({
      message: `Successfully added ${transformedUniqueNearbyPlaces.length === 1 ? "nearbyPlace" : "nearbyPlaces"}`,
    });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ message: "Failed to add nearby places to the property" });
  }
};

export const deletePropertyNearbyPlaces = async (req, res) => {
  try {
    const propertyId = Number(req.params.propertyId);
    const { nearbyPlacesIds } = req.body;

    const requiredFields = {
      propertyId,
      nearbyPlacesIds,
    };

    const invalidRequiredFields = checkRequiredFields(requiredFields);

    if (invalidRequiredFields.length > 0)
      return res.status(400).json({
        message: "Missing required fields",
        fields: invalidRequiredFields,
      });

    if (!Array.isArray(nearbyPlacesIds))
      return res
        .status(400)
        .json({ message: " nearbyPlacesIds should be an array" });

    if (nearbyPlacesIds.length === 0)
      return res
        .status(400)
        .json({ message: "nearbyPlacesIds should not be an empty array" });

    if (new Set(nearbyPlacesIds).size !== nearbyPlacesIds.length)
      return res
        .status(400)
        .json({ message: "nearbyPlacesIds contains duplicates" });

    const numberFields = {
      propertyId,
    };

    const invalidIntegerNumberFields = checkIntegerFields(numberFields);
    const invalidIntegerNearbyPlacesIds = checkIntegerFields(nearbyPlacesIds);
    const invalidPositiveNumberFields = checkPositiveNumberFields(numberFields);
    const invalidPositiveNearbyPlacesIds =
      checkPositiveNumberFields(nearbyPlacesIds);

    if (invalidIntegerNumberFields.length > 0)
      return res.status(400).json({
        message: "Invalid whole number fields",
        fields: invalidIntegerNumberFields,
      });

    if (invalidIntegerNearbyPlacesIds.length > 0)
      return res.status(400).json({
        message: "Invalid whole number ids",
        fields: invalidIntegerNearbyPlacesIds,
      });

    if (invalidPositiveNumberFields.length > 0)
      return res.status(400).json({
        message: "Invalid positve number fields",
        fields: invalidPositiveNumberFields,
      });

    if (invalidPositiveNearbyPlacesIds.length > 0)
      return res.status(400).json({
        message: "Invalid positve number ids",
        fields: invalidPositiveNearbyPlacesIds,
      });

    const existingNearbyPlaces = await PropertyNearbyPlaces.findAll({
      where: {
        id: {
          [Op.in]: nearbyPlacesIds,
        },
      },
    });

    const existingNearbyPlacesIds = existingNearbyPlaces.map(
      (existingNearbyPlace) => existingNearbyPlace.id,
    );

    const missingNearbyPlacesIds = nearbyPlacesIds.filter(
      (nearbyPlacesId) => !existingNearbyPlacesIds.includes(nearbyPlacesId),
    );

    if (missingNearbyPlacesIds.length > 0)
      return res.status(404).json({
        message: `${missingNearbyPlacesIds.length === 1 ? "nearbyPlace does not exists" : "nearbyPlaces do not exist"}`,
        missingMoveInCosts: missingNearbyPlacesIds,
      });

    const property = await Property.findByPk(propertyId, {
      attributes: ["id"],
    });

    if (!property)
      return res.status(404).json({ message: "Property not found" });

    const existinNearbyPlacesInProperty = await PropertyNearbyPlaces.findAll({
      where: {
        property_id: propertyId,
        id: {
          [Op.in]: nearbyPlacesIds,
        },
      },
      attributes: ["id"],
    });

    const existingIds = existinNearbyPlacesInProperty.map(
      (existingNearbyPlaceInProperty) => existingNearbyPlaceInProperty.id,
    );

    const nonExistingIds = nearbyPlacesIds.filter(
      (id) => !existingIds.includes(id),
    );
    if (nonExistingIds.length > 0)
      return res.status(404).json({
        message: "These nearbyPlaces do not exist in the property",
        nonExistingIds,
      });

    await PropertyNearbyPlaces.destroy({
      where: {
        property_id: propertyId,
        id: {
          [Op.in]: nearbyPlacesIds,
        },
      },
    });
    res
      .status(204)
      .json({ message: "Successfully deleted nearbyPlaces from property" });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Failed to delte nearbyPlaces from property" });
  }
};
