import cloudinary from "./config/cloudinary.js";
import path from "node:path";

const imagePath = path.resolve("./1bK1.jpeg");

try {
  const result = await cloudinary.uploader.upload(imagePath, {
    folder: "nyumbaspot-debug",
    resource_type: "image",
  });

  console.log("Upload successful:", {
    public_id: result.public_id,
    secure_url: result.secure_url,
  });
} catch (error) {
  console.error("Upload failed:");
  console.dir(error, { depth: 10 });
}
