import { Route, Routes } from "react-router-dom";
import AppLayout from "./layouts/AppLayout";
import Dashboard from "./pages/Dashboard";
import PatientQueue from "./pages/PatientQueue";
import PatientRegistration from "./pages/PatientRegistration";
import PatientDetails from "./pages/PatientDetails";
import LiveMonitoring from "./pages/LiveMonitoring";
import AIExplanations from "./pages/AIExplanations";
import AuditHistory from "./pages/AuditHistory";
import SettingsPage from "./pages/SettingsPage";

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="queue" element={<PatientQueue />} />
        <Route path="register" element={<PatientRegistration />} />
        <Route path="patients/:id" element={<PatientDetails />} />
        <Route path="monitoring" element={<LiveMonitoring />} />
        <Route path="explanations" element={<AIExplanations />} />
        <Route path="audit" element={<AuditHistory />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>);
}
