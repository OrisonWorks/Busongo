-- Contact messages: mark as handled in Admin.
ALTER TABLE "ContactMessage" ADD COLUMN "handledAt" TIMESTAMP(3);
