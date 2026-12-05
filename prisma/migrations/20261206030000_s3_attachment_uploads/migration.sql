ALTER TABLE "Attachment" ADD COLUMN "isUploaded" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Attachment" ADD COLUMN "uploadExpiresAt" TIMESTAMP(3);
