import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider, useAuth, type UserRole } from './context/AuthContext';
import DashboardLayout from './layouts/DashboardLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import PatientsPage from './pages/PatientsPage';
import PatientProfilePage from './pages/PatientProfilePage';
import DoctorsPage from './pages/DoctorsPage';
import DepartmentsPage from './pages/DepartmentsPage';
import AppointmentsPage from './pages/AppointmentsPage';
import OpdPage from './pages/OpdPage';
import IpdWardsPage from './pages/IpdWardsPage';
import PrescriptionsPage from './pages/PrescriptionsPage';
import PharmacyPage from './pages/PharmacyPage';
import LaboratoryPage from './pages/LaboratoryPage';
import BillingPage from './pages/BillingPage';
import StaffPage from './pages/StaffPage';
import ReportsPage from './pages/ReportsPage';
import AiAssistantPage from './pages/AiAssistantPage';
import PatientPortalPage from './pages/PatientPortalPage';
import SettingsPage from './pages/SettingsPage';

function ProtectedRoute({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: UserRole[];
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-slate-500">
        Loading MediCare HMS...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={user.role === 'Patient' ? '/portal' : '/dashboard'} replace />;
  }
  return <>{children}</>;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'Patient' ? '/portal' : '/dashboard'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<RootRedirect />} />

          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse', 'Pharmacist', 'Laboratory Technician', 'Accountant']}>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/portal"
              element={
                <ProtectedRoute roles={['Patient']}>
                  <PatientPortalPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/patients"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse', 'Accountant']}>
                  <PatientsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/patients/:id"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse', 'Accountant', 'Patient']}>
                  <PatientProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/doctors"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Receptionist', 'Doctor', 'Nurse']}>
                  <DoctorsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/departments"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Receptionist', 'Doctor']}>
                  <DepartmentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/appointments"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse']}>
                  <AppointmentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/opd"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Doctor', 'Nurse', 'Receptionist']}>
                  <OpdPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ipd"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Doctor', 'Nurse', 'Receptionist']}>
                  <IpdWardsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/prescriptions"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Doctor', 'Pharmacist', 'Nurse']}>
                  <PrescriptionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pharmacy"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Pharmacist', 'Doctor']}>
                  <PharmacyPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/laboratory"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Laboratory Technician', 'Doctor', 'Nurse']}>
                  <LaboratoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/billing"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Accountant', 'Receptionist']}>
                  <BillingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Accountant', 'Receptionist']}>
                  <StaffPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Accountant', 'Pharmacist', 'Doctor']}>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ai-assistant"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin', 'Accountant', 'Pharmacist', 'Doctor']}>
                  <AiAssistantPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute roles={['Super Admin', 'Hospital Admin']}>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
      <ToastContainer position="bottom-right" autoClose={3500} hideProgressBar newestOnTop />
    </AuthProvider>
  );
}
