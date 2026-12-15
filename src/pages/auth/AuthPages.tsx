import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CheckCircle2, KeyRound, Mail, Store } from 'lucide-react';
import { Logo } from '../../components/common/Logo';
import { RestaurantLogoField } from '../../components/common/RestaurantLogoField';
import { Button, Input, Select } from '../../components/common/UiPrimitives';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  sendResetPassword,
} from '../../lib/firebase/auth';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import {
  loginSchema,
  onboardingSchema,
  registerSchema,
} from '../../lib/validation/schemas';
import { createRestaurantWithOnboarding } from '../../services/restaurantService';
import { acceptStaffInviteByCode } from '../../services/staffService';
import type { z } from 'zod';

type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;
type OnboardingForm = z.infer<typeof onboardingSchema>;

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.17 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.04A7.18 7.18 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.04A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.04 5.18l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.83 1.04 6.82l3.99 3.14c.98-2.94 3.73-5.21 6.97-5.21Z"
      />
    </svg>
  );
}

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#110E0B] flex flex-col justify-center px-6 py-12">
      <div className="mx-auto w-full max-w-md">
        <Link to="/" className="inline-block">
          <Logo variant="light" />
        </Link>
        <div className="mt-8 rounded-3xl border border-white/10 bg-white p-7 sm:p-8 shadow-2xl text-stone-900">
          <h1 className="font-display text-2xl font-semibold text-stone-900">{title}</h1>
          <p className="mt-1.5 text-sm text-stone-500">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { refreshAccount } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (data: LoginForm) => {
    setSubmitting(true);
    setAuthError('');
    try {
      await loginWithEmail(data.email, data.password);
      await refreshAccount();
      showToast('Signed in successfully', 'success');
      navigate('/dashboard');
    } catch (err) {
      setAuthError(formatReadableFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    setAuthError('');
    try {
      await loginWithGoogle();
      await refreshAccount();
      showToast('Signed in with Google', 'success');
      navigate('/dashboard');
    } catch (err) {
      setAuthError(formatReadableFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to manage your restaurant, kitchen, or service floor."
    >
      {authError && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 leading-relaxed">
          {authError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Email address"
          type="email"
          placeholder="owner@restaurant.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Password"
          type="password"
          placeholder="Enter your password"
          error={errors.password?.message}
          {...register('password')}
        />
        <div className="flex items-center justify-between text-xs">
          <Link to="/forgot-password" className="font-medium text-[#8E671F] hover:underline">
            Forgot password?
          </Link>
          <Link to="/join-staff" className="font-medium text-stone-600 hover:text-stone-900">
            Have a staff invite code?
          </Link>
        </div>

        <Button type="submit" variant="primary" className="w-full" size="lg" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-200" />
        <span>or</span>
        <span className="h-px flex-1 bg-stone-200" />
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        size="lg"
        onClick={handleGoogle}
        disabled={submitting}
      >
        <GoogleIcon />
        Continue with Google
      </Button>

      <p className="mt-6 text-center text-xs text-stone-600">
        New restaurant owner?{' '}
        <Link to="/register" className="font-semibold text-[#8E671F] hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { refreshAccount } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (data: RegisterForm) => {
    setSubmitting(true);
    setAuthError('');
    try {
      await registerWithEmail(data.email, data.password, data.displayName);
      await refreshAccount();
      showToast(
        'Account created',
        'success',
        'A verification email has been sent. Let us set up your restaurant.',
      );
      navigate('/onboarding');
    } catch (err) {
      setAuthError(formatReadableFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    setAuthError('');
    try {
      await loginWithGoogle();
      await refreshAccount();
      navigate('/onboarding');
    } catch (err) {
      setAuthError(formatReadableFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Register your restaurant"
      subtitle="Create an owner account to launch digital menus and QR table ordering."
    >
      {authError && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 leading-relaxed">
          {authError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Full name"
          placeholder="Aarav Mehta"
          error={errors.displayName?.message}
          {...register('displayName')}
        />
        <Input
          label="Work email"
          type="email"
          placeholder="owner@restaurant.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Password"
          type="password"
          placeholder="At least 6 characters"
          error={errors.password?.message}
          {...register('password')}
        />
        <Input
          label="Confirm password"
          type="password"
          placeholder="Repeat password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button type="submit" variant="primary" className="w-full" size="lg" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create Owner Account'}
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-200" />
        <span>or</span>
        <span className="h-px flex-1 bg-stone-200" />
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        size="lg"
        onClick={handleGoogle}
        disabled={submitting}
      >
        <GoogleIcon />
        Sign up with Google
      </Button>

      <p className="mt-6 text-center text-xs text-stone-600">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#8E671F] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError('');
    try {
      await sendResetPassword(email);
      setSent(true);
      showToast('Password reset link sent', 'success');
    } catch (err) {
      setError(formatReadableFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your registered email to receive a reset link."
    >
      {sent ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Mail className="h-6 w-6" />
          </div>
          <p className="text-sm text-stone-700">
            Reset instructions have been sent to <strong>{email}</strong>. Check your inbox and spam folder.
          </p>
          <Link
            to="/login"
            className="inline-block w-full rounded-xl bg-[#131D18] py-2.5 text-sm font-medium text-white"
          >
            Back to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}
          <Input
            label="Email address"
            type="email"
            required
            placeholder="owner@restaurant.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? 'Sending...' : 'Send Reset Link'}
          </Button>
          <Link to="/login" className="block text-center text-xs font-medium text-stone-600 hover:underline">
            Return to login
          </Link>
        </form>
      )}
    </AuthShell>
  );
}

export function OnboardingWizardPage() {
  const navigate = useNavigate();
  const { user, refreshAccount } = useAuth();
  const { showToast } = useToast();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    trigger,
    watch,
    setValue,
    formState: { errors },
  } = useForm<OnboardingForm>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      name: '',
      logoUrl: '',
      description: '',
      address: '',
      phone: '',
      email: user?.email || '',
      cuisineType: 'Modern Indian & Fine Dining',
      openingHours: '11:00 AM – 11:30 PM',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      gstEnabled: true,
      gstRate: 5,
      serviceChargeEnabled: false,
      serviceChargeRate: 0,
      upiId: '',
      upiPayeeName: '',
      upiInstructions: 'Please pay the bill amount and share the 12-digit UTR number for quick verification.',
      accentColor: '#A87C28',
      themeMode: 'warm-ivory',
    },
  });

  const gstEnabled = watch('gstEnabled');
  const serviceChargeEnabled = watch('serviceChargeEnabled');
  const logoUrlValue = watch('logoUrl');
  const restaurantNameValue = watch('name');

  const goNext = async (fields: (keyof OnboardingForm)[], nextStep: 2 | 3) => {
    const valid = await trigger(fields);
    if (valid) setStep(nextStep);
  };

  const onSubmit = async (data: OnboardingForm) => {
    if (!user || user.isAnonymous) {
      showToast('Please sign in first', 'error');
      navigate('/login');
      return;
    }
    setSubmitting(true);
    try {
      await createRestaurantWithOnboarding({
        ownerUid: user.uid,
        ownerEmail: user.email || data.email,
        ownerName: user.displayName || 'Owner',
        data: {
          name: data.name,
          logoUrl: data.logoUrl || '',
          description: data.description || '',
          address: data.address,
          phone: data.phone,
          email: data.email,
          cuisineType: data.cuisineType,
          openingHours: data.openingHours,
          currency: data.currency,
          timezone: data.timezone,
          gstEnabled: data.gstEnabled,
          gstRate: data.gstEnabled ? data.gstRate : 0,
          serviceChargeEnabled: data.serviceChargeEnabled,
          serviceChargeRate: data.serviceChargeEnabled ? data.serviceChargeRate : 0,
          upiId: data.upiId || '',
          upiPayeeName: data.upiPayeeName || data.name,
          upiInstructions: data.upiInstructions || '',
          accentColor: data.accentColor || '#A87C28',
          themeMode: data.themeMode,
        },
      });
      await refreshAccount();
      showToast('Restaurant workspace created!', 'success', 'You can now build your menu and table QRs.');
      navigate('/dashboard');
    } catch (err) {
      showToast('Setup failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F8F6] px-6 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <Logo variant="dark" />
          <span className="font-mono text-xs font-medium text-stone-500">
            Step {step} of 3
          </span>
        </div>

        <div className="mt-6 rounded-3xl border border-[#E6E4DE] bg-white p-7 sm:p-10 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#131D18] text-[#D4AF5A]">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold text-stone-900">
                Set up your restaurant
              </h1>
              <p className="text-sm text-stone-500">
                Configure your branding, tax rules, and direct UPI settlement.
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-2">
            {[
              { id: 1, label: '01. Identity & Hours' },
              { id: 2, label: '02. Currency & Taxes' },
              { id: 3, label: '03. UPI & Theme' },
            ].map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                  step === item.id
                    ? 'border-[#A87C28] bg-[#FAF7F0] text-[#8E671F]'
                    : step > item.id
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
                      : 'border-stone-200 text-stone-400'
                }`}
              >
                {item.label}
              </div>
            ))}
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-5">
            {step === 1 && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Restaurant name"
                    placeholder="The Golden Courtyard"
                    error={errors.name?.message}
                    {...register('name')}
                  />
                  <Input
                    label="Cuisine type"
                    placeholder="Contemporary Indian"
                    error={errors.cuisineType?.message}
                    {...register('cuisineType')}
                  />
                </div>
                <RestaurantLogoField
                  value={logoUrlValue || ''}
                  restaurantName={restaurantNameValue}
                  onChange={(nextUrl) =>
                    setValue('logoUrl', nextUrl, { shouldDirty: true, shouldValidate: true })
                  }
                  error={errors.logoUrl?.message}
                />
                <Input
                  label="Short description"
                  placeholder="Warm neighborhood bistro serving wood-fired classics & craft chai."
                  error={errors.description?.message}
                  {...register('description')}
                />
                <Input
                  label="Full address"
                  placeholder="42 Park Avenue, Koregaon Park, Pune 411001"
                  error={errors.address?.message}
                  {...register('address')}
                />
                <div className="grid gap-4 sm:grid-cols-3">
                  <Input
                    label="Contact phone"
                    placeholder="+91 98200 12345"
                    error={errors.phone?.message}
                    {...register('phone')}
                  />
                  <Input
                    label="Restaurant email"
                    type="email"
                    placeholder="hello@restaurant.com"
                    error={errors.email?.message}
                    {...register('email')}
                  />
                  <Input
                    label="Opening hours"
                    placeholder="11:00 AM – 11:30 PM"
                    error={errors.openingHours?.message}
                    {...register('openingHours')}
                  />
                </div>
                <div className="flex justify-end pt-2">
                  <Button
                    type="button"
                    onClick={() =>
                      goNext(['name', 'cuisineType', 'logoUrl', 'address', 'phone', 'email', 'openingHours'], 2)
                    }
                  >
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Currency" {...register('currency')}>
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="AED">AED</option>
                    <option value="SGD">SGD (S$)</option>
                  </Select>
                  <Select label="Time zone" {...register('timezone')}>
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                    <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                    <option value="Europe/London">Europe/London (GMT/BST)</option>
                    <option value="America/New_York">America/New_York (EST/EDT)</option>
                  </Select>
                </div>

                <div className="rounded-2xl border border-stone-200 p-4 space-y-3">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <p className="text-sm font-semibold text-stone-900">Apply GST / Sales Tax</p>
                      <p className="text-xs text-stone-500">Automatically added to bills & invoices</p>
                    </div>
                    <input type="checkbox" className="h-4 w-4 accent-[#131D18]" {...register('gstEnabled')} />
                  </label>
                  {gstEnabled && (
                    <Input
                      label="GST Rate (%)"
                      type="number"
                      step="0.5"
                      error={errors.gstRate?.message}
                      {...register('gstRate', { valueAsNumber: true })}
                    />
                  )}
                </div>

                <div className="rounded-2xl border border-stone-200 p-4 space-y-3">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <p className="text-sm font-semibold text-stone-900">Apply Service Charge</p>
                      <p className="text-xs text-stone-500">Optional dine-in hospitality charge</p>
                    </div>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#131D18]"
                      {...register('serviceChargeEnabled')}
                    />
                  </label>
                  {serviceChargeEnabled && (
                    <Input
                      label="Service Charge Rate (%)"
                      type="number"
                      step="0.5"
                      error={errors.serviceChargeRate?.message}
                      {...register('serviceChargeRate', { valueAsNumber: true })}
                    />
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <Button type="button" variant="outline" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button type="button" onClick={() => goNext(['currency', 'timezone', 'gstRate', 'serviceChargeRate'], 3)}>
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Merchant UPI ID (VPA)"
                    placeholder="restaurant@okicici"
                    error={errors.upiId?.message}
                    {...register('upiId')}
                  />
                  <Input
                    label="UPI Payee Name"
                    placeholder="The Golden Courtyard Hospitality"
                    error={errors.upiPayeeName?.message}
                    {...register('upiPayeeName')}
                  />
                </div>
                <Input
                  label="Customer UPI payment instructions"
                  placeholder="Pay via any UPI app and enter your 12-digit UTR reference."
                  error={errors.upiInstructions?.message}
                  {...register('upiInstructions')}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Customer Menu Theme" {...register('themeMode')}>
                    <option value="warm-ivory">Warm Ivory & Champagne Gold</option>
                    <option value="midnight-gold">Midnight Espresso & Gold</option>
                  </Select>
                  <Input
                    label="Brand Accent Color (Hex)"
                    type="text"
                    placeholder="#A87C28"
                    {...register('accentColor')}
                  />
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-stone-100">
                  <Button type="button" variant="outline" onClick={() => setStep(2)}>
                    Back
                  </Button>
                  <Button type="submit" variant="gold" size="lg" disabled={submitting}>
                    <CheckCircle2 className="h-4 w-4" />
                    {submitting ? 'Creating Workspace...' : 'Complete Setup & Open Dashboard'}
                  </Button>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

export function JoinStaffPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, refreshAccount } = useAuth();
  const { showToast } = useToast();
  const [code, setCode] = useState(searchParams.get('code') || '');
  const [loading, setLoading] = useState(false);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || user.isAnonymous) {
      showToast('Please sign in with your invited email first', 'info');
      navigate('/login');
      return;
    }
    if (!code.trim()) return;
    setLoading(true);
    try {
      const invite = await acceptStaffInviteByCode({
        inviteCode: code,
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
      });
      await refreshAccount();
      showToast(`Joined ${invite.restaurantName} as ${invite.role}`, 'success');
      navigate('/dashboard');
    } catch (err) {
      showToast('Could not accept invite', 'error', formatReadableFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Join a restaurant team"
      subtitle="Enter the staff invite code shared by your restaurant owner or admin."
    >
      <form onSubmit={handleJoin} className="space-y-4">
        <Input
          label="Staff Invite Code"
          placeholder="e.g. X7K9P2M4Q1"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          required
        />
        {!user || user.isAnonymous ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            You must sign in or register with the exact email address on the invite before claiming it.
            <div className="mt-2 flex gap-3 font-semibold">
              <Link to="/login" className="underline">Sign In</Link>
              <Link to="/register" className="underline">Register</Link>
            </div>
          </div>
        ) : (
          <p className="text-xs text-stone-500">
            Signed in as <strong>{user.email}</strong>
          </p>
        )}
        <Button type="submit" className="w-full" size="lg" disabled={loading}>
          <KeyRound className="h-4 w-4" />
          {loading ? 'Verifying invite...' : 'Accept Invite & Enter Workspace'}
        </Button>
      </form>
    </AuthShell>
  );
}
