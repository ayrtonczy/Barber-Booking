export type ServiceOption = {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  priceLabel: string;
};

export type BarberOption = {
  id: string;
  name: string;
  bio: string | null;
  serviceIds: string[];
};

export type DayOption = {
  date: string; // YYYY-MM-DD, shop-local
  weekday: string;
  day: string;
  month: string;
  closed: boolean;
};

export type SlotOption = { start: string; label: string };

export type BookingState =
  | { status: "idle" }
  | {
      status: "success";
      booking: { serviceName: string; barberName: string; whenLabel: string; priceLabel: string };
    }
  | {
      status: "error";
      /** slot_taken: send the customer back to pick another time */
      code: "invalid" | "slot_taken" | "not_found";
      message: string;
      fieldErrors?: { name?: string; phone?: string };
    };
