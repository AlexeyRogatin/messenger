import { Attachment } from "@prisma/client";

export type AttachementDraft = Pick<
  Attachment,
  "fileKey" | "fileName" | "mimeType"
>;
