import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./auth/ProtectedRoute";
import { ProjectsPage } from "./pages/ProjectsPage";
import { NewProjectPage } from "./pages/NewProjectPage";
import { ProjectPage } from "./pages/ProjectPage";
import { ItemPage } from "./pages/ItemPage";
import { DescriptionPage, InspirationPage, PlanPage } from "./pages/ProjectViews";
import { TasksPage } from "./pages/TasksPage";
import { ChecklistPage } from "./pages/ChecklistPage";
import { HelpPage } from "./pages/HelpPage";
import { ProjectOverview } from "./features/projects/ProjectOverview";
import { Login } from "./auth/Login";
import { Register } from "./auth/Register";
import { ForgotPassword } from "./auth/ForgotPassword";
import { ResetPassword } from "./auth/ResetPassword";
import { SaveAccount } from "./auth/SaveAccount";
import { ConnectAccount } from "./auth/ConnectAccount";
import { AppLayout } from "./components/AppLayout";
import { ErrorPage } from "./components/ErrorPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public pages */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* requires login  */}
        <Route element={<ProtectedRoute />}>
          {/* A guest adds an email here to become a permanent user */}
          <Route path="/save-account" element={<SaveAccount />} />
          {/* Or logs in to an account they already have */}
          <Route path="/connect-account" element={<ConnectAccount />} />
          <Route element={<AppLayout />}>
          <Route path="/" element={<ProjectsPage />} />
          <Route path="/projects/new" element={<NewProjectPage />} />
          {/* Behind login because the categories come from the template API, which needs a token */}
          <Route path="/help" element={<HelpPage />} />
          {/* ProjectPage is the frame (sub header and File view). The nested route fills its Outlet. */}
          <Route path="/projects/:projectId" element={<ProjectPage />}>
            <Route index element={<ProjectOverview />} />
            <Route path="description" element={<DescriptionPage />} />
            <Route path="moodboard" element={<InspirationPage />} />
            <Route path="plan" element={<PlanPage />} />
            {/* Old addresses (bookmarks, links) now open the combined page */}
            <Route path="files" element={<Navigate to="../plan?view=list" replace />} />
            <Route path="map" element={<Navigate to="../plan?view=map" replace />} />
            <Route path="tasks" element={<TasksPage />} />
            {/* Progress is now on the Tasks & progress page */}
            <Route path="progress" element={<Navigate to="../tasks" replace />} />
            <Route path="checklist" element={<ChecklistPage />} />
            <Route path="items/:itemId" element={<ItemPage />} />
            {/* An unknown page inside a project: 404 inside the project frame */}
            <Route path="*" element={<ErrorPage kind="notFound" inFrame />} />
          </Route>
          {/* Any other address that matches no route above: 404 */}
          <Route path="*" element={<ErrorPage kind="notFound" />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
