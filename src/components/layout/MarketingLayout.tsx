import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Logo } from '../common/Logo';
import { useAuth } from '../../contexts/AuthContext';

export function MarketingLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAuthenticated = Boolean(user && !user.isAnonymous);

  return (
    <div className="min-h-screen bg-[#110E0B] text-[#F7F3EA] flex flex-col">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#110E0B]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <Logo variant="light" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#E5DEC9]">
            <NavLink
              to="/features"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#D4AF5A] ${isActive ? 'text-[#D4AF5A] underline underline-offset-8' : ''}`
              }
            >
              Features
            </NavLink>
            <NavLink
              to="/how-it-works"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#D4AF5A] ${isActive ? 'text-[#D4AF5A] underline underline-offset-8' : ''}`
              }
            >
              How It Works
            </NavLink>
            <NavLink
              to="/pricing"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#D4AF5A] ${isActive ? 'text-[#D4AF5A] underline underline-offset-8' : ''}`
              }
            >
              Pricing
            </NavLink>
            <NavLink
              to={isAuthenticated ? '/dashboard' : '/login'}
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#D4AF5A] ${isActive ? 'text-[#D4AF5A] underline underline-offset-8' : ''}`
              }
            >
              {isAuthenticated ? 'Dashboard' : 'Login'}
            </NavLink>
          </nav>

          <div className="hidden md:flex items-center shrink-0">
            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              className="rounded-xl bg-[#D4AF5A] px-4 py-2 text-xs font-semibold text-[#110E0B] transition-colors hover:bg-[#c49f4c] whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Open Console' : 'Start 7-Day Trial'}
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden rounded-lg p-2 text-[#E5DEC9] hover:bg-white/10"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#18130E] px-6 py-4 space-y-3">
            <Link to="/features" onClick={() => setMobileOpen(false)} className="block py-1.5 text-sm text-[#E5DEC9]">
              Features
            </Link>
            <Link to="/how-it-works" onClick={() => setMobileOpen(false)} className="block py-1.5 text-sm text-[#E5DEC9]">
              How It Works
            </Link>
            <Link to="/pricing" onClick={() => setMobileOpen(false)} className="block py-1.5 text-sm text-[#E5DEC9]">
              Pricing
            </Link>
            <Link to="/login" onClick={() => setMobileOpen(false)} className="block py-1.5 text-sm text-[#E5DEC9]">
              Login
            </Link>
            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              onClick={() => setMobileOpen(false)}
              className="mt-2 block w-full rounded-xl bg-[#D4AF5A] py-2.5 text-center text-sm font-semibold text-[#110E0B]"
            >
              {isAuthenticated ? 'Open Console' : 'Start 7-Day Trial'}
            </Link>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-white/10 bg-[#0D0A08] py-12 px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div>
            <Logo variant="light" />
            <p className="mt-3 max-w-sm text-xs text-[#A89F8D] leading-relaxed">
              Multi-restaurant QR table ordering, kitchen display, waiter calls, and UPI billing verification.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#C7BFA9]">
            <Link to="/features" className="hover:text-[#D4AF5A]">Features</Link>
            <Link to="/how-it-works" className="hover:text-[#D4AF5A]">How It Works</Link>
            <Link to="/pricing" className="hover:text-[#D4AF5A]">Pricing</Link>
            <Link to="/join-staff" className="hover:text-[#D4AF5A]">Staff Invite</Link>
            <Link to="/login" className="hover:text-[#D4AF5A]">Owner Sign In</Link>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-7xl border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#7D7567]">
          <span>© {new Date().getFullYear()} RestroDesk Hospitality Systems.</span>
          <span>Built for independent restaurants & dining groups.</span>
        </div>
      </footer>
    </div>
  );
}
