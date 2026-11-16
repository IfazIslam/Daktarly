import { v2 as cloudinary } from "cloudinary";
import type { DocMeta } from "./validate";

// Documents live in Cloudinary. Private ones ("authenticated") need a signed link, which only this server can make.

export interface CloudinarySettings {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export const configure = (s: CloudinarySettings): void => {
  cloudinary.config({ cloud_name: s.cloudName, api_key: s.apiKey, api_secret: s.apiSecret, secure: true });
};

export const docUrl = (d: DocMeta): string =>
  cloudinary.url(d.publicId, {
    resource_type: d.resourceType,
    type: d.deliveryType,
    sign_url: d.deliveryType !== "upload",
    secure: true,
    format: d.format || undefined,
    version: d.version,
  });

// Asks Cloudinary whether the file really exists, and takes the real size and format from it
// (so an applicant cannot claim a document they did not upload).
export const verifyDocument = async (d: DocMeta): Promise<DocMeta> => {
  const info = (await cloudinary.api.resource(d.publicId, { resource_type: d.resourceType, type: d.deliveryType })) as {
    format?: string;
    bytes?: number;
    version?: number;
  };
  const format = (info.format ?? d.format ?? "").toLowerCase();
  if (!/^(pdf|jpe?g|png)$/.test(format)) throw new Error("not an allowed file type");
  return { ...d, format, bytes: info.bytes ?? d.bytes, version: info.version };
};
