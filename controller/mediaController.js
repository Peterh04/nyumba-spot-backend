import cloudinary from "../config/cloudinary.js";
import Property from "../models/Property.js";
import PropertyMedia from "../models/PropertyMedia.js";
import checkIntegerFields from "../utils/validation/checkIntegerFields.js";
import { checkPositiveNumberFields } from "../utils/validation/checkPositiveNumberFields.js";
import { checkRequiredFields } from "../utils/validation/checkRequiredFields.js";

export const addPropertyMedia = async (req, res) => {
  try {
    const propertyId = Number(req.params.propertyId);

    const requiredFields = {
      propertyId,
    };

    const numberFields = {
      propertyId,
    };

    const missingFields = checkRequiredFields(requiredFields);

    if (missingFields.length > 0)
      return res.status(400).json({
        message: "Required fields missing",
        fields: missingFields,
      });

    if (checkIntegerFields(numberFields).length > 0)
      return res
        .status(400)
        .json({ message: "propertyId should be a whole number" });

    if (checkPositiveNumberFields(numberFields).length > 0)
      return res
        .status(400)
        .json({ message: "propertyId should be a positive whole number" });

    const existingPropertyMedia = await PropertyMedia.findAll({
      where: { propertyId },
      attributes: ["mediaType", "displayOrder"],
    });

    const existingPropertyMediaCount = existingPropertyMedia.length;

    if (existingPropertyMediaCount >= 6)
      return res
        .status(400)
        .json({ message: "Please delete one or more media to upload" });

    const images = req.files?.propertyImages ?? [];

    const video = req.files?.propertyVideo ?? [];

    const combinedMediaArray = [...images, ...video];

    if (combinedMediaArray.length === 0)
      return res.status(400).json({ message: "Upload at least one media" });

    const remainingPropertyMediaCount = 6 - existingPropertyMediaCount;

    if (combinedMediaArray.length > remainingPropertyMediaCount)
      return res.status(400).json({
        message: `Only ${remainingPropertyMediaCount} media upload remaining`,
      });

    const existingPropertyMediaImages = existingPropertyMedia.filter(
      (media) => media.mediaType === "image",
    );
    const existingPropertyMediaVideo = existingPropertyMedia.filter(
      (media) => media.mediaType === "video",
    );

    if (existingPropertyMediaImages.length === 0 && images.length < 3) {
      return res
        .status(400)
        .json({ message: "Property requires a minimum of 3 images" });
    }
    if (existingPropertyMediaImages.length + images.length > 5)
      return res
        .status(400)
        .json({ message: "Property requires a maximum of 5 images only" });

    if (existingPropertyMediaVideo.length + video.length !== 1)
      return res
        .status(400)
        .json({ message: "Property requires a video upload" });

    const property = await Property.findByPk(propertyId, {
      attributes: ["id"],
    });
    if (!property)
      return res.status(404).json({ message: "Property does not exist" });

    // const uploadToCloudinary = (fileBuffer, options = {}) => {
    //   return new Promise((resolve, reject) => {
    //     const uploadStream = cloudinary.uploader.upload_stream(
    //       options,
    //       (error, result) => {
    //         if (error) {
    //           console.log(
    //             "Error properties:",
    //             Object.getOwnPropertyNames(error),
    //           );
    //           console.dir(error.response, { depth: 10 });
    //           console.log("Response headers:", error.response?.headers);
    //           console.log("Response body:", error.response?.body);

    //           return reject(error);
    //         }

    //         resolve(result);
    //       },
    //     );
    //     uploadStream.end(fileBuffer);
    //   });
    // };

    const uploadToCloudinary = (fileBuffer, options = {}) => {
      return new Promise((resolve, reject) => {
        const start = Date.now();

        const uploadStream = cloudinary.uploader.upload_stream(
          options,
          (error, result) => {
            console.log(
              `Cloudinary ${options.resource_type} upload took: ${
                Date.now() - start
              }ms`,
            );

            if (error) {
              console.log(
                "Error properties:",
                Object.getOwnPropertyNames(error),
              );
              console.dir(error.response, { depth: 10 });
              console.log("Response headers:", error.response?.headers);
              console.log("Response body:", error.response?.body);

              return reject(error);
            }

            resolve(result);
          },
        );

        uploadStream.end(fileBuffer);
      });
    };

    const uploadedMedia = await Promise.allSettled(
      combinedMediaArray.map((file) => {
        return uploadToCloudinary(file.buffer, {
          folder: "nyumbaspot-properties",
          resource_type: "auto",
        });
      }),
    );

    console.log("Incoming files:", combinedMediaArray.length);

    console.log(
      "Upload results:",
      uploadedMedia.map((media) =>
        media.status === "fulfilled"
          ? {
              status: media.status,
              public_id: media.value.public_id,
              resource_type: media.value.resource_type,
              secure_url: media.value.secure_url,
            }
          : {
              status: media.status,
              error: media.reason,
            },
      ),
    );

    const successfullUploadedMeda = uploadedMedia.filter(
      (media) => media.status === "fulfilled",
    );

    const failedUploadedMeda = uploadedMedia.filter(
      (media) => media.status === "rejected",
    );

    if (failedUploadedMeda.length > 0) {
      const deletedMedia = await Promise.allSettled(
        successfullUploadedMeda.map(async (media) => {
          await cloudinary.uploader.destroy(media.value.public_id, {
            resource_type: media.value.resource_type,
          });
        }),
      );

      const failedDeletedMedia = deletedMedia.filter(
        (media) => media.status === "rejected",
      );

      if (failedDeletedMedia.length >= 1)
        console.error("Cloudinary cleanup failed:", failedDeletedMedia);
      return res.status(500).json({ message: "Failed to upload Media" });

      console.error("Cloudinary upload errors:", failedUploadedMeda);
    }

    const imagePositions = [1, 2, 3, 4, 5];
    const existingImagePositions = existingPropertyMediaImages.map(
      (media) => media.displayOrder,
    );

    const freeImagePositions = imagePositions.filter(
      (position) => !existingImagePositions.includes(position),
    );

    let imageIndex = 0;

    const modifiedUploadedMedia = successfullUploadedMeda.map((media) => ({
      propertyId: propertyId,
      src: media.value.secure_url,
      mediaType: media.value.resource_type,
      mediaPublicId: media.value.public_id,
      displayOrder:
        media.value.resource_type === "image"
          ? freeImagePositions[imageIndex++]
          : 6,
    }));

    try {
      await PropertyMedia.bulkCreate(modifiedUploadedMedia);
      return res.status(201).json({
        message: "Successfully uploaded media",
      });
    } catch (error) {
      console.error("PropertyMedia database insertion failed:", error);
      const deletedMedia = await Promise.allSettled(
        modifiedUploadedMedia.map(async (media) => {
          await cloudinary.uploader.destroy(media.mediaPublicId, {
            resource_type: media.mediaType,
          });
        }),
      );

      const failedDeletedMedia = deletedMedia.filter(
        (media) => media.status === "rejected",
      );

      if (failedDeletedMedia.length >= 1)
        console.error("Cloudinary cleanup failed:", failedDeletedMedia);
      return res.status(500).json({ message: "Failed to upload Media" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to add property media" });
  }
};
