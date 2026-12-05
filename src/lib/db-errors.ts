import { Prisma } from "@/generated/prisma/client";

/**
 * True if a write failed because the barber is already booked
 * (the Appointment_no_overlap triggers in the init migration).
 *
 * On SQLite, Prisma's libSQL adapter reports every trigger RAISE as a
 * foreign-key error (P2003), so the error code alone can't tell a double
 * booking from a real FK problem. The trigger's own message is kept in
 * meta.driverAdapterError.cause.originalMessage.
 */
export function isAppointmentOverlapError(e: unknown): boolean {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError)) return false;
  const cause = (e.meta?.driverAdapterError as { cause?: { originalMessage?: string } } | undefined)?.cause;
  return cause?.originalMessage?.includes("Appointment_no_overlap") ?? false;
}
