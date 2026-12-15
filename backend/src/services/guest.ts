import { prisma } from "../lib/prisma.js";
import { supabase } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

// Moves a guest's projects to an account that already exists.
// The guest's token is the proof that the caller is that guest. An id would not be enough:
// then anyone who knew a guest's id could take their projects.
export async function claimGuestProjects(userId: string, guestToken: string) {
  const { data, error } = await supabase.auth.getUser(guestToken);
  if (error || !data.user) throw new HttpError(400, "The guest session is invalid or has expired");
  // Projects are never moved out of a normal account
  if (!data.user.is_anonymous) throw new HttpError(400, "Only a guest's projects can be moved");

  // Everything else (items, tasks, images...) belongs to the project, so it follows along
  const { count } = await prisma.project.updateMany({
    where: { userId: data.user.id },
    data: { userId },
  });
  return { moved: count };
}
