import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChefHat, CreditCard, Lock, QrCode, ShieldCheck, Users } from 'lucide-react';
import { MarketingLayout } from '../../components/layout/MarketingLayout';

export function FeaturesPage() {
  const modules = [
    {
      title: 'Customer QR Table Ordering',
      icon: <QrCode className="h-5 w-5 text-[#D4AF5A]" />,
      points: [
        'Instant browser menu with zero app installs',
        'Unguessable per-table security tokens',
        'Item variants, add-ons, and kitchen instructions',
        'Live order progress tracker from New to Served',
      ],
    },
    {
      title: 'Kitchen Display System (KDS)',
      icon: <ChefHat className="h-5 w-5 text-[#D4AF5A]" />,
      points: [
        'Real-time Firestore ticket streaming',
        'Elapsed prep timer and priority cues',
        'Category filtering and full-screen tablet mode',
        'Staff-controlled gentle sound alerts',
      ],
    },
    {
      title: 'Billing, GST & UPI Verification',
      icon: <CreditCard className="h-5 w-5 text-[#D4AF5A]" />,
      points: [
        'Configurable GST and service charge rates',
        'Immutable pricing snapshots on every order',
        'Dynamic UPI QR + UTR reference submission',
        'Staff-authorized verification and PDF invoices',
      ],
    },
    {
      title: 'Multi-Role Staff Access',
      icon: <Users className="h-5 w-5 text-[#D4AF5A]" />,
      points: [
        'Owner, Admin, Manager, Kitchen, Waiter, Cashier roles',
        'Invite-code team onboarding without password sharing',
        'Strict database rules blocking cross-tenant reads',
        'Staff activity audit trail for payments & orders',
      ],
    },
  ];

  return (
    <MarketingLayout>
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-widest text-[#D4AF5A]">Platform Capabilities</p>
          <h1 className="mt-3 font-display text-4xl font-semibold text-[#FAF7F0] text-balance">
            Every workflow from table scan to financial close.
          </h1>
          <p className="mt-4 text-base text-[#C7BFA9] leading-relaxed">
            Built with real-time database sync, role-based staff security, and zero paid gateway lock-in.
          </p>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-2">
          {modules.map((mod) => (
            <div key={mod.title} className="rounded-2xl border border-white/10 bg-[#17130E] p-7">
              <div className="flex items-center gap-3">
                {mod.icon}
                <h2 className="font-display text-xl font-semibold text-[#FAF7F0]">{mod.title}</h2>
              </div>
              <ul className="mt-5 space-y-3">
                {mod.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5 text-sm text-[#D3CCB9]">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF5A]" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </MarketingLayout>
  );
}

export function HowItWorksPage() {
  const steps = [
    {
      step: '01',
      title: 'Register & Configure Restaurant',
      detail: 'Create your owner account, enter restaurant branding, GST/service charge rates, and UPI payee ID in our guided onboarding wizard.',
    },
    {
      step: '02',
      title: 'Build Menu & Print Table QRs',
      detail: 'Add categories, dishes, variants, and add-ons (or load the sample menu to test), then generate and print unique QR tent cards per table.',
    },
    {
      step: '03',
      title: 'Diners Scan, Order & Call Waiters',
      detail: 'Guests scan at the table, browse without logging in, customize dishes, submit orders to the kitchen, and tap Call a Waiter anytime.',
    },
    {
      step: '04',
      title: 'Kitchen Preps & Cashier Verifies UPI',
      detail: 'Kitchen staff advance orders from New to Ready. Guests pay via UPI and submit their UTR; cashiers verify payment and issue PDF invoices.',
    },
  ];

  return (
    <MarketingLayout>
      <section className="mx-auto max-w-5xl px-6 py-20">
        <p className="text-xs font-medium uppercase tracking-widest text-[#D4AF5A]">Customer & Staff Journey</p>
        <h1 className="mt-3 font-display text-4xl font-semibold text-[#FAF7F0] text-balance">
          From table arrival to settled check in four steps.
        </h1>

        <div className="mt-12 space-y-6">
          {steps.map((s) => (
            <div
              key={s.step}
              className="flex flex-col sm:flex-row gap-6 rounded-2xl border border-white/10 bg-[#17130E] p-7"
            >
              <div className="font-mono text-2xl font-semibold text-[#D4AF5A] shrink-0">
                {s.step}.
              </div>
              <div>
                <h2 className="font-display text-xl font-semibold text-[#FAF7F0]">{s.title}</h2>
                <p className="mt-2 text-sm text-[#C7BFA9] leading-relaxed">{s.detail}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-12 flex items-center gap-4">
          <Link
            to="/register"
            className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF5A] px-6 py-3 text-sm font-semibold text-[#110E0B] hover:bg-[#c59f4b]"
          >
            Start Free Trial
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </MarketingLayout>
  );
}

export function PricingPage() {
  return (
    <MarketingLayout>
      <section className="mx-auto max-w-5xl px-6 py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-widest text-[#D4AF5A]">Transparent Launch Plan</p>
          <h1 className="mt-3 font-display text-4xl font-semibold text-[#FAF7F0] text-balance">
            Start free with full kitchen, QR ordering, and UPI billing.
          </h1>
          <p className="mt-4 text-base text-[#C7BFA9]">
            No credit card or payment gateway setup required to launch your restaurant today.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-[#D4AF5A]/50 bg-[#1B1611] p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D4AF5A]">
              7-Day Trial & Spark Free Tier
            </p>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-mono text-4xl font-bold text-[#FAF7F0]">₹0</span>
              <span className="text-sm text-[#A89F8D]">/ full access evaluation</span>
            </div>
            <p className="mt-3 text-sm text-[#C7BFA9]">
              Everything an independent restaurant needs to run QR dining and kitchen operations.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-[#E5DEC9]">
              {[
                'Unlimited categories, menu items & variants',
                'Unique security-token QR codes per table',
                'Live Kitchen Display & Waiter Request Console',
                'Direct UPI QR + cashier UTR verification',
                'GST billing, PDF invoices & CSV finance exports',
                'Multi-role staff invites (Kitchen, Waiter, Cashier)',
              ].map((feat) => (
                <li key={feat} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF5A]" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
            <Link
              to="/register"
              className="mt-8 block w-full rounded-xl bg-[#D4AF5A] py-3.5 text-center text-sm font-semibold text-[#110E0B] hover:bg-[#c59f4b]"
            >
              Start Free Now
            </Link>
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#17130E] p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#D4AF5A]">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-xs font-semibold uppercase tracking-wider">Hospitality Groups</span>
              </div>
              <h2 className="mt-4 font-display text-2xl font-semibold text-[#FAF7F0]">
                Multi-Branch Management
              </h2>
              <p className="mt-3 text-sm text-[#C7BFA9] leading-relaxed">
                Manage multiple dining outlets under a single owner login with strict tenant separation, independent menus, and consolidated per-outlet reporting.
              </p>
              <div className="mt-6 rounded-2xl border border-white/10 bg-black/25 p-4 text-xs text-[#B5AD99] space-y-2">
                <p className="flex items-center gap-2 text-[#FAF7F0] font-medium">
                  <Lock className="h-4 w-4 text-[#D4AF5A]" />
                  No Paid Gateways Needed
                </p>
                <p>
                  UPI payments route directly to your configured merchant VPA without per-transaction gateway commissions.
                </p>
              </div>
            </div>
            <Link
              to="/register"
              className="mt-8 block w-full rounded-xl border border-white/20 py-3.5 text-center text-sm font-medium text-[#FAF7F0] hover:bg-white/10"
            >
              Register Your First Outlet
            </Link>
          </div>
        </div>
      </section>
    </MarketingLayout>
  );
}
