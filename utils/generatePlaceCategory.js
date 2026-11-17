const getPlaceCategory = (category) => {
  const nyumbaSpotCategory = {
    shopping_groceries: [
      "commercial.supermarket",
      "commercial.marketplace",
      "commercial.shopping_mall",
    ],
    fuel_automotive: ["car_repair", "fuel"],
    healthcare: [
      "commercial.chemist",
      "healthcare.clinic_or_praxis",
      "pharmacy",
    ],
    education: ["education.school", "education.university"],
    public_transport: [
      "public_transport.bus",
      "public_transport.platform",
      "railway.train",
    ],
    food_dining: ["catering.cafe", "cafe"],
    safety_emergency: [
      "service.police",
      "service.fire_station",
      "ambulance_station",
    ],
    financial_services: ["bank", "atm"],
    recreation_fitness: ["park"],
  };

  for (const val of category) {
    for (const [key, value] of Object.entries(nyumbaSpotCategory)) {
      if (value.includes(val)) return key;
    }
  }
  return null;
};

export default getPlaceCategory;
