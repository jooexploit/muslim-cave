CREATE TABLE "listener_events" (
  "id" TEXT PRIMARY KEY,
  "event" TEXT NOT NULL,
  "page" TEXT NOT NULL,
  "device" TEXT NOT NULL,
  "detail" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "listener_events_created_at_idx" ON "listener_events" ("created_at");

CREATE TABLE "listener_feedback" (
  "id" TEXT PRIMARY KEY,
  "kind" TEXT NOT NULL,
  "page" TEXT NOT NULL,
  "device" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "resolved" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "listener_feedback_created_at_idx" ON "listener_feedback" ("created_at");
