import multer from "multer";
import path from "path";

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedFormats = new Map([
    [".jpg", "image/jpeg"],
    [".jpeg", "image/jpeg"],
    [".png", "image/png"],
    [".webp", "image/webp"],
    [".mp4", "video/mp4"],
    [".mov", "video/quicktime"],
  ]);

  const extName = path.extname(file.originalname).toLowerCase();
  const mimeType = file.mimetype;

  if (allowedFormats.has(extName) && allowedFormats.get(extName) === mimeType)
    return cb(null, true);
  return cb(new Error("Only images and videos are allowed"));
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024,
    files: 6,
  },
});

export const checkSizeLimit = (req, res, next) => {
  try {
    if (typeof req.files === "undefined")
      return res.status(400).json({ message: "No media provided" });

    const propertyImages = req.files.propertyImages;
    const propertyVideo = req.files.propertyVideo;

    if (typeof propertyImages !== "undefined" && propertyImages.length > 0) {
      const exceededLimitPropertyImages = propertyImages.filter((image) => {
        const imageSize = image.size;
        const imageSizeMb = imageSize / (1024 * 1024);

        return imageSizeMb > 5;
      });

      if (exceededLimitPropertyImages.length >= 1)
        return res.status(400).json({
          message: `${exceededLimitPropertyImages.length === 1 ? "image" : "images"} exceeded 5Mb limit`,
        });
    }

    if (typeof propertyVideo !== "undefined" && propertyVideo.length > 0) {
      const videoSize = propertyVideo[0].size;
      const videoSizeMb = videoSize / (1024 * 1024);

      if (videoSizeMb > 50)
        return res.status(400).json({ message: "Video exceeded 50Mb limit" });
    }

    next();
  } catch (error) {
    next(error);
  }
};
