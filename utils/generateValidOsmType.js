const generateValidOsmType = (osm_type) => {
  if (osm_type === "n") return "node";
  if (osm_type === "w") return "way";
  if (osm_type === "r") return "relation";
  return null;
};

export default generateValidOsmType;
