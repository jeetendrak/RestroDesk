import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  ChefHat,
  ClipboardList,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  QrCode,
  Receipt,
  Settings,
  Table2,
  UserCircle,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { Logo } from '../common/Logo';
import { RestaurantLogo } from '../common/RestaurantLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useRestaurant } from '../../contexts/RestaurantContext';
import { useToast } from '../../contexts/ToastContext';
import { useOrderSoundNotifications } from '../../hooks/useOrderSoundNotifications';
import { useRealtimeOrders } from '../../hooks/useRealtimeOrders';
import { useRealtimeServiceRequests } from '../../hooks/useRealtimeServiceRequests';
import { useSoundAlert } from '../../hooks/useSoundAlert';
import { useWaiterSoundNotifications } from '../../hooks/useWaiterSoundNotifications';
import { logoutUser } from '../../lib/firebase/auth';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  visible: boolean;
}

export function DashboardLayout({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, restaurants, isPlatformAdmin } = useAuth();
  const { activeRestaurant, role, permissions, selectRestaurant } = useRestaurant();
  const { showToast } = useToast();
  const { soundEnabled, toggleSound, playBeep } = useSoundAlert(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const orderAlertsEnabled = Boolean(
    activeRestaurant?.id && (permissions.canManageOrders || permissions.canAccessKitchen),
  );
  const waiterAlertsEnabled = Boolean(activeRestaurant?.id && permissions.canAccessWaiter);

  const { orders: recentOrders, loading: ordersLoading } = useRealtimeOrders({
    restaurantId: activeRestaurant?.id,
    enabled: orderAlertsEnabled,
    maxLimit: 50,
  });

  useOrderSoundNotifications({
    orders: recentOrders,
    loading: ordersLoading,
    restaurantId: activeRestaurant?.id,
    currency: activeRestaurant?.currency || 'INR',
    enabled: orderAlertsEnabled,
    playBeep,
    showToast,
  });

  const { requests: serviceRequests, loading: requestsLoading } = useRealtimeServiceRequests({
    restaurantId: activeRestaurant?.id,
    enabled: waiterAlertsEnabled,
    maxLimit: 50,
  });

  useWaiterSoundNotifications({
    requests: serviceRequests,
    loading: requestsLoading,
    enabled: waiterAlertsEnabled,
    mode: 'staff',
    playBeep,
    showToast,
  });

  const newOrderCount = recentOrders.filter((o) => o.status === 'new').length;
  const pendingWaiterCalls = serviceRequests.filter((r) => r.status === 'pending').length;

  const navItems: NavItem[] = [
    {
      label: 'Overview',
      to: '/dashboard',
      icon: <LayoutDashboard className="h-4 w-4" />,
      visible: permissions.canViewOverview,
    },
    {
      label: 'Orders',
      to: '/dashboard/orders',
      icon: <ClipboardList className="h-4 w-4" />,
      visible: permissions.canManageOrders,
    },
    {
      label: 'Menu',
      to: '/dashboard/menu',
      icon: <UtensilsCrossed className="h-4 w-4" />,
      visible: permissions.canManageMenu,
    },
    {
      label: 'Categories',
      to: '/dashboard/categories',
      icon: <FolderKanban className="h-4 w-4" />,
      visible: permissions.canManageMenu,
    },
    {
      label: 'Tables',
      to: '/dashboard/tables',
      icon: <Table2 className="h-4 w-4" />,
      visible: permissions.canManageTables,
    },
    {
      label: 'QR Codes',
      to: '/dashboard/qr-codes',
      icon: <QrCode className="h-4 w-4" />,
      visible: permissions.canManageTables,
    },
    {
      label: 'Kitchen',
      to: '/dashboard/kitchen',
      icon: <ChefHat className="h-4 w-4" />,
      visible: permissions.canAccessKitchen,
    },
    {
      label: 'Waiter Requests',
      to: '/dashboard/waiter',
      icon: <Bell className="h-4 w-4" />,
      visible: permissions.canAccessWaiter,
    },
    {
      label: 'Customers',
      to: '/dashboard/customers',
      icon: <Users className="h-4 w-4" />,
      visible: permissions.canViewOverview,
    },
    {
      label: 'Billing',
      to: '/dashboard/billing',
      icon: <Receipt className="h-4 w-4" />,
      visible: permissions.canAccessBilling,
    },
    {
      label: 'Finance',
      to: '/dashboard/finance',
      icon: <Wallet className="h-4 w-4" />,
      visible: permissions.canAccessFinance,
    },
    {
      label: 'Reports',
      to: '/dashboard/reports',
      icon: <BarChart3 className="h-4 w-4" />,
      visible: permissions.canAccessReports,
    },
    {
      label: 'Staff',
      to: '/dashboard/staff',
      icon: <CreditCard className="h-4 w-4" />,
      visible: permissions.canManageStaff,
    },
    {
      label: 'Restaurant Settings',
      to: '/dashboard/settings',
      icon: <Settings className="h-4 w-4" />,
      visible: permissions.canManageSettings,
    },
    {
      label: 'Profile',
      to: '/dashboard/profile',
      icon: <UserCircle className="h-4 w-4" />,
      visible: true,
    },
  ].filter((item) => item.visible);

  const handleLogout = async () => {
    await logoutUser();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#131D18] text-[#EDEAE2]">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <Link to="/" className="whitespace-nowrap">
          <Logo variant="light" size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden rounded-lg p-1 text-stone-400 hover:text-white"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Multi-Restaurant Switcher */}
      <div className="border-b border-white/10 p-4">
        <label className="block text-[11px] font-medium text-[#A3B1A9]">Active Restaurant</label>
        <div className="mt-1.5 flex items-center gap-2">
          <select
            value={activeRestaurant?.id || ''}
            onChange={(e) => void selectRestaurant(e.target.value)}
            className="w-full truncate rounded-lg border border-white/15 bg-[#1B2922] px-2.5 py-2 text-xs font-medium text-white focus:border-[#D4AF5A] focus:outline-none"
          >
            {restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <Link
            to="/onboarding"
            title="Add another restaurant"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#1B2922] text-[#D4AF5A] hover:bg-[#25382e]"
          >
            <Plus className="h-4 w-4" />
          </Link>
        </div>
        {(isPlatformAdmin || role) && (
          <p className="mt-2 text-[11px] text-[#A3B1A9] capitalize">
            Signed in as{' '}
            <span className="font-semibold text-[#D4AF5A]">
              {isPlatformAdmin ? 'Platform Admin' : role}
            </span>
          </p>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {navItems.map((item) => {
          const isExact = item.to === '/dashboard' && location.pathname === '/dashboard';
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/dashboard'}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive || isExact
                    ? 'bg-[#D4AF5A] text-[#110E0B] font-semibold'
                    : 'text-[#D6DDD8] hover:bg-white/8 hover:text-white'
                }`
              }
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-stone-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="h-4 w-4" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F8F6] text-stone-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-stone-200">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[85vw] h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#E6E4DE] bg-white/95 px-5 py-3.5 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg border border-stone-200 p-2 text-stone-700 hover:bg-stone-100"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-3 min-w-0">
              {activeRestaurant && (
                <RestaurantLogo
                  logoUrl={activeRestaurant.logoUrl}
                  name={activeRestaurant.name}
                  size="md"
                />
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-stone-400 truncate">
                  {activeRestaurant?.name || 'RestroDesk'} / {title}
                </p>
                <h1 className="font-display text-lg font-semibold text-stone-900 truncate">
                  {title}
                </h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {actions}
            {orderAlertsEnabled &&
              newOrderCount > 0 &&
              location.pathname !== '/dashboard/orders' &&
              location.pathname !== '/dashboard/kitchen' && (
                <Link
                  to={permissions.canAccessKitchen ? '/dashboard/kitchen' : '/dashboard/orders'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  {newOrderCount} New {newOrderCount === 1 ? 'Order' : 'Orders'}
                </Link>
              )}
            {permissions.canAccessWaiter && pendingWaiterCalls > 0 && location.pathname !== '/dashboard/waiter' && (
              <Link
                to="/dashboard/waiter"
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
              >
                <Bell className="h-3.5 w-3.5" />
                {pendingWaiterCalls} {pendingWaiterCalls === 1 ? 'Call' : 'Calls'}
              </Link>
            )}
            {(orderAlertsEnabled || waiterAlertsEnabled) && (
              <button
                type="button"
                onClick={toggleSound}
                title={soundEnabled ? 'Mute order & waiter alert beeps' : 'Enable order & waiter alert beeps'}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  soundEnabled
                    ? 'border-[#D4AF5A]/50 bg-[#FAF7F0] text-[#8E671F]'
                    : 'border-stone-200 bg-white text-stone-500'
                }`}
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{soundEnabled ? 'Alerts On' : 'Muted'}</span>
              </button>
            )}
            {user && !user.emailVerified && user.providerData[0]?.providerId === 'password' && (
              <Link
                to="/dashboard/profile"
                className="hidden sm:inline-flex items-center rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800"
              >
                Verify Email
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
