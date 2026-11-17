import dotenv from "dotenv";

import Property from "../models/Property.js";
import PropertyNearbyPlaces from "../models/PropertyNearbyPlaces.js";
import getPlaceCategory from "../utils/generatePlaceCategory.js";
import calculateDistance from "../utils/calculateDistance.js";

import generateValidOsmType from "../utils/generateValidOsmType.js";
import { checkNumberFields } from "../utils/validation/checkNumberFields.js";
import { checkPositiveNumberFields } from "../utils/validation/checkPositiveNumberFields.js";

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
