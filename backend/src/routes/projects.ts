import { Router } from "express";
import type { z } from "zod";
import { requireAuth } from "../middleware/requireAuth.js";
import { validate } from "../middleware/validate.js";
import {
  createProjectSchema,
  projectIdSchema,
  updateProjectSchema,
} from "../schemas/projects.js";
import {
  createProject,
  deleteProject,
  getOwnedProject,
  listProjects,
  updateProject,
} from "../services/projects.js";
import { claimGuestSchema } from "../schemas/guest.js";
import { claimGuestProjects } from "../services/guest.js";
import { getProjectProgress } from "../services/progress.js";
import { getProjectWarnings } from "../services/warnings.js";
import { getProjectChecklist } from "../services/checklist.js";

export const projectsRouter = Router();

// every project router need a logged in user
projectsRouter.use(requireAuth);

projectsRouter.post("/", validate(createProjectSchema), async (req, res) => {
  const project = await createProject(req.userId!, req.body);
  res.status(201).json(project);
});

// A guest logs in to an account they already have: move the guest's projects to it.
// req.userId is the account, the body holds the guest's token.
projectsRouter.post("/claim-guest", validate(claimGuestSchema), async (req, res) => {
  const { guestToken } = req.body as z.infer<typeof claimGuestSchema>;
  res.json(await claimGuestProjects(req.userId!, guestToken));
});

// List projects
projectsRouter.get("/", async (req, res) => {
  res.json(await listProjects(req.userId!));
});

// Get one project
projectsRouter.get("/:id", validate(projectIdSchema, "params"), async (req, res) => {
  // Express types params as string | string[]. validate() has already checked it is a uuid string.
  const { id } = req.params as z.infer<typeof projectIdSchema>;
  res.json(await getOwnedProject(id, req.userId!));
});

// Progress overview: done / total per category and in total
projectsRouter.get("/:id/progress", validate(projectIdSchema, "params"), async (req, res) => {
  const { id } = req.params as z.infer<typeof projectIdSchema>;
  res.json(await getProjectProgress(id, req.userId!));
});

// Warnings for overlooked things, e.g. a page with no components
projectsRouter.get("/:id/warnings", validate(projectIdSchema, "params"), async (req, res) => {
  const { id } = req.params as z.infer<typeof projectIdSchema>;
  res.json(await getProjectWarnings(id, req.userId!));
});

// The "before you start programming" checklist: every check with passed true/false
projectsRouter.get("/:id/checklist", validate(projectIdSchema, "params"), async (req, res) => {
  const { id } = req.params as z.infer<typeof projectIdSchema>;
  res.json(await getProjectChecklist(id, req.userId!));
});

// Update name and/or description
projectsRouter.patch(
  "/:id",
  validate(projectIdSchema, "params"),
  validate(updateProjectSchema),
  async (req, res) => {
    const { id } = req.params as z.infer<typeof projectIdSchema>;
    res.json(await updateProject(id, req.userId!, req.body));
  },
);

// delete project
projectsRouter.delete("/:id", validate(projectIdSchema, "params"), async (req, res) => {
  const { id } = req.params as z.infer<typeof projectIdSchema>;
  await deleteProject(id, req.userId!);
  res.status(204).end();
});