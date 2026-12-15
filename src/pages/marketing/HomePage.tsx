import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, ChefHat, Check, QrCode, Receipt, Smartphone, Utensils } from 'lucide-react';
import { MarketingLayout } from '../../components/layout/MarketingLayout';
import { DishImage } from '../../components/common/UiPrimitives';
import { SAMPLE_FOOD_IMAGES } from '../../services/seedService';

export function HomePage() {
  const [activePreview, setActivePreview] = useState<'customer' | 'kitchen' | 'upi'>('customer');

  return (
    <MarketingLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0">
          <img
            src="/src/assets/images/hero_dining_ambiance_1797336400740.jpg"
            alt="Warm upscale restaurant dining room"
            className="h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#110E0B]/85 via-[#110E0B]/75 to-[#110E0B]" />
        </div>

        <div className="relative mx-auto max-w-7xl px-6 py-20 lg:py-28">
          <div className="grid items-stretch gap-12 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-medium tracking-widest uppercase text-[#D4AF5A]">
                Zero App Downloads · Instant Table Service
              </p>
              <h1 className="mt-4 font-display text-[clamp(2.4rem,4.5vw,4rem)] font-semibold leading-[1.08] tracking-tight text-[#FAF7F0] text-balance">
                No more waving for the menu, waiter, or bill.
              </h1>
              <p className="mt-5 max-w-xl text-base text-[#D3CCB9] leading-relaxed">
                Guests scan the QR tent at their table, browse a warm editorial menu, place orders straight to your kitchen display, call a waiter in one tap, and settle via UPI.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF5A] px-6 py-3.5 text-sm font-semibold text-[#110E0B] transition-colors hover:bg-[#c59f4b]"
                >
                  Launch Your Restaurant
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/how-it-works"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-medium text-[#FAF7F0] transition-colors hover:bg-white/10"
                >
                  See Customer Flow
                </Link>
              </div>

              <div className="mt-10 grid grid-cols-3 gap-6 border-t border-white/10 pt-6">
                <div>
                  <p className="font-mono text-2xl font-semibold text-[#D4AF5A] tabular-nums">&lt; 5 min</p>
                  <p className="mt-1 text-xs text-[#A89F8D]">Menu & table setup</p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-semibold text-[#D4AF5A] tabular-nums">1 Tap</p>
                  <p className="mt-1 text-xs text-[#A89F8D]">Waiter & water calls</p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-semibold text-[#D4AF5A] tabular-nums">0 Fees</p>
                  <p className="mt-1 text-xs text-[#A89F8D]">Direct UPI QR checkout</p>
                </div>
              </div>
            </div>

            {/* Interactive Reference-Inspired Showcase Card */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="rounded-3xl border border-[#D4AF5A]/25 bg-[#1B1611]/95 p-5 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-1 rounded-xl bg-black/30 p-1">
                    <button
                      type="button"
                      onClick={() => setActivePreview('customer')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        activePreview === 'customer'
                          ? 'bg-[#D4AF5A] text-[#110E0B]'
                          : 'text-[#C7BFA9] hover:text-white'
                      }`}
                    >
                      Table QR Menu
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePreview('kitchen')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        activePreview === 'kitchen'
                          ? 'bg-[#D4AF5A] text-[#110E0B]'
                          : 'text-[#C7BFA9] hover:text-white'
                      }`}
                    >
                      Kitchen Display
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePreview('upi')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        activePreview === 'upi'
                          ? 'bg-[#D4AF5A] text-[#110E0B]'
                          : 'text-[#C7BFA9] hover:text-white'
                      }`}
                    >
                      UPI & Bill
                    </button>
                  </div>
                  <span className="font-mono text-xs text-[#A89F8D]">Live Workflow Preview</span>
                </div>

                {activePreview === 'customer' && (
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl bg-[#FAF7F0] p-4 text-[#1C1610]">
                      <div className="flex items-center justify-between border-b border-[#E5DEC9] pb-2.5">
                        <div>
                          <p className="font-display text-sm font-semibold">Saffron & Hearth</p>
                          <p className="text-[11px] text-[#7A6B52]">Table 04 · Verified QR</p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#8E671F]">2 items</span>
                      </div>
                      <div className="mt-3 space-y-2.5">
                        <div className="flex items-center gap-3 rounded-xl border border-[#E6DEC8] bg-white p-2.5">
                          <DishImage
                            src={SAMPLE_FOOD_IMAGES.soup}
                            alt="Truffle Mushroom Soup"
                            className="h-14 w-14 rounded-lg shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold">Truffle Mushroom Soup</p>
                            <p className="font-mono text-xs text-[#8E671F] tabular-nums">₹320.00</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 rounded-xl border border-[#E6DEC8] bg-white p-2.5">
                          <DishImage
                            src={SAMPLE_FOOD_IMAGES.tikka}
                            alt="Chargrilled Paneer Tikka"
                            className="h-14 w-14 rounded-lg shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold">Chargrilled Paneer Tikka</p>
                            <p className="font-mono text-xs text-[#8E671F] tabular-nums">₹380.00</p>
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between rounded-xl bg-[#131D18] px-3.5 py-2.5 text-xs text-white">
                        <span>Place Order</span>
                        <span className="font-mono tabular-nums">₹700.00</span>
                      </div>
                    </div>

                    <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#15110D] p-4">
                      <div>
                        <p className="text-xs font-medium text-[#D4AF5A]">One-Tap Table Service</p>
                        <h3 className="mt-1 font-display text-lg font-semibold text-[#FAF7F0]">
                          Scan. Order. Relax.
                        </h3>
                        <p className="mt-2 text-xs text-[#B5AD99] leading-relaxed">
                          Diners customize spice or add-ons, track kitchen prep progress live, and summon a waiter for water, cutlery, or the bill without waving.
                        </p>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-[#E5DEC9]">
                        <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                          <Bell className="h-4 w-4 text-[#D4AF5A]" />
                          <p className="mt-1.5 font-medium">Call Waiter</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                          <Utensils className="h-4 w-4 text-[#D4AF5A]" />
                          <p className="mt-1.5 font-medium">Extra Cutlery</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activePreview === 'kitchen' && (
                  <div className="mt-5 rounded-2xl border border-white/10 bg-[#F8F8F6] p-4 text-stone-900">
                    <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                      <div className="flex items-center gap-2">
                        <ChefHat className="h-4 w-4 text-[#131D18]" />
                        <span className="text-xs font-semibold">Live Kitchen Display Queue</span>
                      </div>
                      <span className="font-mono text-xs text-stone-500">Order #RF-4082</span>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                        <div className="flex justify-between text-xs font-semibold">
                          <span>Table 04</span>
                          <span className="font-mono text-amber-800">2m ago</span>
                        </div>
                        <ul className="mt-2 space-y-1 text-xs text-stone-700">
                          <li>1x Truffle Mushroom Soup</li>
                          <li>1x Garlic Butter Naan (No cilantro)</li>
                        </ul>
                        <div className="mt-3 rounded-lg bg-[#131D18] py-1.5 text-center text-xs font-medium text-white">
                          Accept & Start Prep
                        </div>
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                        <div className="flex justify-between text-xs font-semibold">
                          <span>Table 09</span>
                          <span className="font-mono text-emerald-800">Ready</span>
                        </div>
                        <ul className="mt-2 space-y-1 text-xs text-stone-700">
                          <li>2x Chicken Dum Biryani</li>
                          <li>2x Saffron Mango Lassi</li>
                        </ul>
                        <div className="mt-3 rounded-lg border border-emerald-700/20 bg-white py-1.5 text-center text-xs font-semibold text-emerald-800">
                          Ready for Runner
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activePreview === 'upi' && (
                  <div className="mt-5 rounded-2xl bg-[#FAF7F0] p-5 text-[#1C1610]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5DEC9] pb-4">
                      <div>
                        <p className="text-xs font-medium text-[#8E671F]">Direct UPI Settlement</p>
                        <p className="font-display text-lg font-semibold">Invoice #RF-4082 · Table 04</p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-xs text-stone-500">Grand Total (incl. GST)</p>
                        <p className="font-mono text-xl font-bold tabular-nums">₹1,148.00</p>
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
                      <div className="rounded-xl border border-[#E5DEC9] bg-white p-3">
                        <p className="font-semibold text-stone-900">1. Customer Pays via UPI App</p>
                        <p className="mt-1 text-stone-600">Scans dynamic UPI QR or taps UPI intent, then submits UTR reference.</p>
                      </div>
                      <div className="rounded-xl border border-[#E5DEC9] bg-white p-3">
                        <p className="font-semibold text-stone-900">2. Cashier Verifies & Prints</p>
                        <p className="mt-1 text-stone-600">Staff confirms payment receipt before revenue enters ledger & PDF bill.</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Flow */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-widest text-[#D4AF5A]">
            End-to-End Hospitality Platform
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold text-[#FAF7F0] text-balance">
            Built for dining rooms, kitchens, and finance teams working in sync.
          </h2>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[
            {
              num: '01.',
              icon: <QrCode className="h-5 w-5 text-[#D4AF5A]" />,
              title: 'Cryptographic Table QR Codes',
              desc: 'Every table receives an unguessable token URL. Guests cannot spoof another table by editing the browser address bar.',
            },
            {
              num: '02.',
              icon: <Smartphone className="h-5 w-5 text-[#D4AF5A]" />,
              title: 'Editorial Mobile Menu',
              desc: 'Veg/non-veg markers, variants, add-ons, prep times, and instant availability sync directly from your menu console.',
            },
            {
              num: '03.',
              icon: <ChefHat className="h-5 w-5 text-[#D4AF5A]" />,
              title: 'Real-Time Kitchen Display',
              desc: 'Orders stream immediately to kitchen tablets with elapsed timers, item modifiers, optional audio chime, and full-screen view.',
            },
            {
              num: '04.',
              icon: <Bell className="h-5 w-5 text-[#D4AF5A]" />,
              title: 'One-Tap Waiter Requests',
              desc: 'Guests request water, cutlery, cleaning, or their check. Waiters acknowledge and close requests with live diner updates.',
            },
            {
              num: '05.',
              icon: <Receipt className="h-5 w-5 text-[#D4AF5A]" />,
              title: 'GST Billing & Verified UPI',
              desc: 'Configurable GST and service charges, split billing, PDF invoices, and staff-verified UPI UTR settlement.',
            },
            {
              num: '06.',
              icon: <Utensils className="h-5 w-5 text-[#D4AF5A]" />,
              title: 'Multi-Tenant Isolation',
              desc: 'Each restaurant has isolated menus, staff roles, orders, and financial reports enforced by Firestore security rules.',
            },
          ].map((item) => (
            <div
              key={item.num}
              className="rounded-2xl border border-white/10 bg-[#17130E] p-6 transition-colors hover:border-[#D4AF5A]/40"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-[#D4AF5A]">{item.num}</span>
                {item.icon}
              </div>
              <h3 className="mt-4 font-display text-lg font-semibold text-[#FAF7F0]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm text-[#B5AD99] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Conversion Banner */}
      <section className="border-t border-white/10 bg-[#17130E] py-20 px-6">
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-8 rounded-3xl border border-[#D4AF5A]/30 bg-[#110E0B] p-8 sm:p-12 md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#FAF7F0] text-balance">
              Set up your digital menu and table QRs in minutes.
            </h2>
            <ul className="mt-4 space-y-2 text-sm text-[#D3CCB9]">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#D4AF5A]" />
                Free 7-day trial · Works on every smartphone
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#D4AF5A]" />
                Optional one-click sample menu to test immediately
              </li>
            </ul>
          </div>
          <Link
            to="/register"
            className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF5A] px-6 py-3.5 text-sm font-semibold text-[#110E0B] hover:bg-[#c59f4b] whitespace-nowrap shrink-0"
          >
            Create Restaurant Account
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </MarketingLayout>
  );
}
