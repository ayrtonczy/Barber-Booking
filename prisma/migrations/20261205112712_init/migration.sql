-- CreateTable
CREATE TABLE "Shop" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ShopHours" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "openMinute" INTEGER NOT NULL,
    "closeMinute" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ShopHours_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- hand-written
    CONSTRAINT "ShopHours_valid" CHECK ("dayOfWeek" BETWEEN 0 AND 6 AND "openMinute" >= 0 AND "closeMinute" <= 1440 AND "closeMinute" > "openMinute")
);

-- CreateTable
CREATE TABLE "Barber" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "bio" TEXT,
    "avatarUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Barber_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BarberSchedule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopId" TEXT NOT NULL,
    "barberId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "endMinute" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BarberSchedule_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BarberSchedule_shopId_barberId_fkey" FOREIGN KEY ("shopId", "barberId") REFERENCES "Barber" ("shopId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- hand-written
    CONSTRAINT "BarberSchedule_valid" CHECK ("dayOfWeek" BETWEEN 0 AND 6 AND "startMinute" >= 0 AND "endMinute" <= 1440 AND "endMinute" > "startMinute")
);

-- CreateTable
CREATE TABLE "BarberTimeOff" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopId" TEXT NOT NULL,
    "barberId" TEXT NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "reason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BarberTimeOff_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BarberTimeOff_shopId_barberId_fkey" FOREIGN KEY ("shopId", "barberId") REFERENCES "Barber" ("shopId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- hand-written
    CONSTRAINT "BarberTimeOff_time_order" CHECK ("endsAt" > "startsAt")
);

-- CreateTable
CREATE TABLE "Service" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "durationMinutes" INTEGER NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Service_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- hand-written
    CONSTRAINT "Service_amounts" CHECK ("priceCents" >= 0 AND "durationMinutes" > 0)
);

-- CreateTable
CREATE TABLE "BarberService" (
    "shopId" TEXT NOT NULL,
    "barberId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("barberId", "serviceId"),
    CONSTRAINT "BarberService_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BarberService_shopId_barberId_fkey" FOREIGN KEY ("shopId", "barberId") REFERENCES "Barber" ("shopId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BarberService_shopId_serviceId_fkey" FOREIGN KEY ("shopId", "serviceId") REFERENCES "Service" ("shopId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Customer_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Appointment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shopId" TEXT NOT NULL,
    "barberId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "startTime" DATETIME NOT NULL,
    "endTime" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "priceCents" INTEGER NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "notes" TEXT,
    "cancelledAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Appointment_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Appointment_shopId_barberId_fkey" FOREIGN KEY ("shopId", "barberId") REFERENCES "Barber" ("shopId", "id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "Appointment_shopId_serviceId_fkey" FOREIGN KEY ("shopId", "serviceId") REFERENCES "Service" ("shopId", "id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "Appointment_shopId_customerId_fkey" FOREIGN KEY ("shopId", "customerId") REFERENCES "Customer" ("shopId", "id") ON DELETE NO ACTION ON UPDATE CASCADE,
    -- hand-written
    CONSTRAINT "Appointment_time_order" CHECK ("endTime" > "startTime"),
    CONSTRAINT "Appointment_amounts" CHECK ("priceCents" >= 0 AND "durationMinutes" > 0),
    CONSTRAINT "Appointment_status" CHECK ("status" IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'))
);

-- CreateIndex
CREATE UNIQUE INDEX "Shop_slug_key" ON "Shop"("slug");

-- CreateIndex
CREATE INDEX "ShopHours_shopId_dayOfWeek_idx" ON "ShopHours"("shopId", "dayOfWeek");

-- CreateIndex
CREATE UNIQUE INDEX "Barber_shopId_id_key" ON "Barber"("shopId", "id");

-- CreateIndex
CREATE INDEX "BarberSchedule_barberId_dayOfWeek_idx" ON "BarberSchedule"("barberId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "BarberTimeOff_barberId_startsAt_idx" ON "BarberTimeOff"("barberId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Service_shopId_id_key" ON "Service"("shopId", "id");

-- CreateIndex
CREATE INDEX "BarberService_serviceId_idx" ON "BarberService"("serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_shopId_id_key" ON "Customer"("shopId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_shopId_email_key" ON "Customer"("shopId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_shopId_phone_key" ON "Customer"("shopId", "phone");

-- CreateIndex
CREATE INDEX "Appointment_shopId_startTime_idx" ON "Appointment"("shopId", "startTime");

-- CreateIndex
CREATE INDEX "Appointment_barberId_startTime_idx" ON "Appointment"("barberId", "startTime");

-- CreateIndex
CREATE INDEX "Appointment_customerId_idx" ON "Appointment"("customerId");

-- ---------------------------------------------------------------------------
-- Hand-written: no double booking.
-- A barber can't have two PENDING/CONFIRMED appointments whose
-- [startTime, endTime) ranges overlap. Back-to-back slots are allowed.
-- SQLite caveat: if a later migration rebuilds the Appointment table, these
-- triggers and the CHECKs above are dropped and must be re-added there.
-- ---------------------------------------------------------------------------
CREATE TRIGGER "Appointment_no_overlap_insert"
BEFORE INSERT ON "Appointment"
WHEN NEW."status" IN ('PENDING', 'CONFIRMED')
BEGIN
    SELECT RAISE(ABORT, 'Appointment_no_overlap: barber already booked for this time')
    WHERE EXISTS (
        SELECT 1 FROM "Appointment" a
        WHERE a."barberId" = NEW."barberId"
          AND a."status" IN ('PENDING', 'CONFIRMED')
          AND a."startTime" < NEW."endTime"
          AND a."endTime" > NEW."startTime"
    );
END;

CREATE TRIGGER "Appointment_no_overlap_update"
BEFORE UPDATE OF "barberId", "startTime", "endTime", "status" ON "Appointment"
WHEN NEW."status" IN ('PENDING', 'CONFIRMED')
BEGIN
    SELECT RAISE(ABORT, 'Appointment_no_overlap: barber already booked for this time')
    WHERE EXISTS (
        SELECT 1 FROM "Appointment" a
        WHERE a."id" <> NEW."id"
          AND a."barberId" = NEW."barberId"
          AND a."status" IN ('PENDING', 'CONFIRMED')
          AND a."startTime" < NEW."endTime"
          AND a."endTime" > NEW."startTime"
    );
END;
