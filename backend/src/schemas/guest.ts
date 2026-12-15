import { z } from "zod";

// The guest's login token. Only the format is checked here, Supabase verifies it in the service.
export const claimGuestSchema = z.object({ guestToken: z.jwt() });
