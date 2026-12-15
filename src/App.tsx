import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { RestaurantProvider, useRestaurant } from './contexts/RestaurantContext';
import { ToastProvider } from './contexts/ToastContext';
import {
  ForgotPasswordPage,
  JoinStaffPage,
  LoginPage,
  OnboardingWizardPage,
  RegisterPage,
} from './pages/auth/AuthPages';
import { CustomerMenuPage } from './pages/customer/CustomerMenuPage';
import { KitchenDisplayPage } from './pages/kitchen/KitchenDisplayPage';
import { HomePage } from './pages/marketing/HomePage';
import {
  FeaturesPage,
  HowItWorksPage,
  PricingPage,
} from './pages/marketing/MarketingSubpages';
import { BillingPage } from './pages/owner/BillingPage';
import {
  CustomersPage,
  FinancePage,
  ReportsPage,
} from './pages/owner/FinanceAndReportsPages';
import {
  CategoriesPage,
  MenuPage,
} from './pages/owner/MenuAndCategoriesPages';
import { OrdersPage } from './pages/owner/OrdersPage';
import { OverviewPage } from './pages/owner/OverviewPage';
import {
  ProfilePage,
  SettingsPage,
  StaffPage,
} from './pages/owner/StaffSettingsProfilePages';
import { QrCodesPage, TablesPage } from './pages/owner/TablesAndQrPages';
import { WaiterRequestsPage } from './pages/waiter/WaiterRequestsPage';
import type { RolePermissions } from './contexts/RestaurantContext';

function FullScreenSpinner() {
  return (
    <div className="min-h-screen bg-[#F8F8F6] flex items-center justify-center">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#A87C28] border-t-transparent" />
    </div>
  );
}

function ProtectedRoute({
  children,
  requireRestaurant = true,
  permissionKey,
}: {
  children: React.ReactNode;
  requireRestaurant?: boolean;
  permissionKey?: keyof RolePermissions;
}) {
  const { user, authReady, loadingData, restaurants } = useAuth();
  const { permissions, loadingMembership, role } = useRestaurant();

  if (!authReady || loadingData || loadingMembership) {
    return <FullScreenSpinner />;
  }

  if (!user || user.isAnonymous) {
    return <Navigate to="/login" replace />;
  }

  if (requireRestaurant && restaurants.length === 0) {
    return <Navigate to="/onboarding" replace />;
  }

  if (permissionKey && !permissions[permissionKey]) {
    if (role === 'kitchen') return <Navigate to="/dashboard/kitchen" replace />;
    if (role === 'waiter') return <Navigate to="/dashboard/waiter" replace />;
    return <Navigate to="/dashboard/profile" replace />;
  }

  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public Marketing Routes */}
      <Route path="/" element={<HomePage />} />
      <Route path="/features" element={<FeaturesPage />} />
      <Route path="/how-it-works" element={<HowItWorksPage />} />
      <Route path="/pricing" element={<PricingPage />} />

      {/* Auth & Onboarding */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/join-staff" element={<JoinStaffPage />} />
      <Route
        path="/onboarding"
        element={
          <ProtectedRoute requireRestaurant={false}>
            <OnboardingWizardPage />
          </ProtectedRoute>
        }
      />

      {/* Customer QR Menu Route */}
      <Route path="/r/:slug/t/:tableCode" element={<CustomerMenuPage />} />

      {/* Owner & Staff Admin Console */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute permissionKey="canViewOverview">
            <OverviewPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/orders"
        element={
          <ProtectedRoute permissionKey="canManageOrders">
            <OrdersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/menu"
        element={
          <ProtectedRoute permissionKey="canManageMenu">
            <MenuPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/categories"
        element={
          <ProtectedRoute permissionKey="canManageMenu">
            <CategoriesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/tables"
        element={
          <ProtectedRoute permissionKey="canManageTables">
            <TablesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/qr-codes"
        element={
          <ProtectedRoute permissionKey="canManageTables">
            <QrCodesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/kitchen"
        element={
          <ProtectedRoute permissionKey="canAccessKitchen">
            <KitchenDisplayPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/waiter"
        element={
          <ProtectedRoute permissionKey="canAccessWaiter">
            <WaiterRequestsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/customers"
        element={
          <ProtectedRoute permissionKey="canViewOverview">
            <CustomersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/billing"
        element={
          <ProtectedRoute permissionKey="canAccessBilling">
            <BillingPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/finance"
        element={
          <ProtectedRoute permissionKey="canAccessFinance">
            <FinancePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/reports"
        element={
          <ProtectedRoute permissionKey="canAccessReports">
            <ReportsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/staff"
        element={
          <ProtectedRoute permissionKey="canManageStaff">
            <StaffPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/settings"
        element={
          <ProtectedRoute permissionKey="canManageSettings">
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />

      {/* Dedicated Operational Consoles */}
      <Route
        path="/kitchen"
        element={
          <ProtectedRoute permissionKey="canAccessKitchen">
            <KitchenDisplayPage standalone />
          </ProtectedRoute>
        }
      />
      <Route
        path="/waiter"
        element={
          <ProtectedRoute permissionKey="canAccessWaiter">
            <WaiterRequestsPage standalone />
          </ProtectedRoute>
        }
      />

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <RestaurantProvider>
            <CartProvider>
              <BrowserRouter>
                <AppRoutes />
              </BrowserRouter>
            </CartProvider>
          </RestaurantProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
