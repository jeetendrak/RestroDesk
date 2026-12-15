import React, { useEffect, useState } from 'react';
import { Copy, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { RestaurantLogoField } from '../../components/common/RestaurantLogoField';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonRows,
} from '../../components/common/UiPrimitives';
import { useAuth } from '../../contexts/AuthContext';
import { useRestaurant } from '../../contexts/RestaurantContext';
import { useToast } from '../../contexts/ToastContext';
import { resendVerificationEmail, sendResetPassword } from '../../lib/firebase/auth';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import { isValidLogoSource } from '../../lib/utils/logoImage';
import { updateRestaurantSettings } from '../../services/restaurantService';
import {
  createStaffInvite,
  listStaffInvites,
  listStaffMembers,
  removeMember,
  revokeStaffInvite,
  updateMemberRoleOrStatus,
} from '../../services/staffService';
import type { RestaurantMember, StaffInvite, StaffRole } from '../../types';

export function StaffPage() {
  const { user } = useAuth();
  const { activeRestaurant } = useRestaurant();
  const { showToast } = useToast();
  const [members, setMembers] = useState<RestaurantMember[]>([]);
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<StaffRole, 'owner'>>('waiter');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!activeRestaurant) return;
    setLoading(true);
    try {
      const [m, inv] = await Promise.all([
        listStaffMembers(activeRestaurant.id),
        listStaffInvites(activeRestaurant.id),
      ]);
      setMembers(m);
      setInvites(inv.filter((i) => i.status === 'pending'));
    } catch (err) {
      showToast('Failed to load staff', 'error', formatReadableFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [activeRestaurant?.id]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !user) return;
    setSaving(true);
    try {
      const inv = await createStaffInvite({
        restaurantId: activeRestaurant.id,
        restaurantName: activeRestaurant.name,
        email,
        name,
        role,
        invitedByUid: user.uid,
      });
      showToast('Staff invite created', 'success', `Share invite code ${inv.inviteCode} with ${inv.name}.`);
      setModalOpen(false);
      setName('');
      setEmail('');
      await load();
    } catch (err) {
      showToast('Invite failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (member: RestaurantMember, nextRole: StaffRole) => {
    if (!activeRestaurant || member.role === 'owner') return;
    try {
      await updateMemberRoleOrStatus(activeRestaurant.id, member.uid, { role: nextRole });
      showToast(`Updated ${member.name} to ${nextRole}`, 'success');
      await load();
    } catch (err) {
      showToast('Update failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const handleToggleActive = async (member: RestaurantMember) => {
    if (!activeRestaurant || member.role === 'owner') return;
    try {
      await updateMemberRoleOrStatus(activeRestaurant.id, member.uid, { isActive: !member.isActive });
      await load();
    } catch (err) {
      showToast('Update failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const handleRemove = async (member: RestaurantMember) => {
    if (!activeRestaurant || member.role === 'owner') return;
    try {
      await removeMember(activeRestaurant.id, member.uid);
      showToast('Staff member removed', 'info');
      await load();
    } catch (err) {
      showToast('Remove failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const handleRevoke = async (code: string) => {
    if (!activeRestaurant) return;
    try {
      await revokeStaffInvite(activeRestaurant.id, code);
      showToast('Invite revoked', 'info');
      await load();
    } catch (err) {
      showToast('Revoke failed', 'error', formatReadableFirebaseError(err));
    }
  };

  return (
    <DashboardLayout
      title="Staff & Role Permissions"
      actions={
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Invite Staff
        </Button>
      }
    >
      <div className="space-y-6">
        {loading ? (
          <SkeletonRows count={4} />
        ) : members.length === 0 ? (
          <EmptyState
            icon={<UserPlus className="h-6 w-6" />}
            title="No staff members yet"
            description="Invite kitchen staff, waiters, cashiers, or managers with scoped role permissions."
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {members.map((m) => (
                    <tr key={m.uid}>
                      <td className="px-4 py-3.5 font-medium text-stone-900">{m.name}</td>
                      <td className="px-4 py-3.5 text-stone-600">{m.email}</td>
                      <td className="px-4 py-3.5">
                        {m.role === 'owner' ? (
                          <span className="font-semibold capitalize text-[#8E671F]">Owner</span>
                        ) : (
                          <select
                            value={m.role}
                            onChange={(e) => void handleRoleChange(m, e.target.value as StaffRole)}
                            className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs capitalize"
                          >
                            <option value="admin">Admin</option>
                            <option value="manager">Manager</option>
                            <option value="kitchen">Kitchen</option>
                            <option value="waiter">Waiter</option>
                            <option value="cashier">Cashier</option>
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={m.isActive ? 'text-emerald-700 font-semibold' : 'text-red-600 font-semibold'}>
                          {m.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {m.role !== 'owner' && (
                          <div className="inline-flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void handleToggleActive(m)}
                            >
                              {m.isActive ? 'Suspend' : 'Activate'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleRemove(m)}
                              className="text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {invites.length > 0 && (
          <Card className="p-5">
            <h2 className="font-display text-base font-semibold text-stone-900 mb-3">
              Pending Staff Invites
            </h2>
            <div className="space-y-2.5">
              {invites.map((inv) => {
                const joinUrl = `${window.location.origin}/join-staff?code=${inv.inviteCode}`;
                return (
                  <div
                    key={inv.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-stone-200 p-3.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-stone-900">
                        {inv.name} ({inv.email}) · <span className="capitalize text-[#8E671F]">{inv.role}</span>
                      </p>
                      <p className="mt-0.5 font-mono text-stone-500">Invite Code: {inv.inviteCode}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          void navigator.clipboard.writeText(joinUrl);
                          showToast('Invite link copied', 'info');
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy Join Link
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void handleRevoke(inv.inviteCode)}>
                        Revoke
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Invite Team Member"
        subtitle="Staff sign up or log in with their invited email and claim this role via the invite code."
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <Input
            label="Full Name"
            required
            placeholder="Rohan Verma"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            label="Email Address"
            type="email"
            required
            placeholder="rohan@restaurant.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Select
            label="Assigned Role"
            value={role}
            onChange={(e) => setRole(e.target.value as Exclude<StaffRole, 'owner'>)}
          >
            <option value="kitchen">Kitchen Staff (KDS & Order Prep)</option>
            <option value="waiter">Waiter (Service Calls & Tables)</option>
            <option value="cashier">Cashier (Billing, UPI Verification & Finance)</option>
            <option value="manager">Manager (Operations, Menu & Billing)</option>
            <option value="admin">Administrator (Full Management)</option>
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating Invite...' : 'Generate Invite Code'}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}

export function SettingsPage() {
  const { activeRestaurant } = useRestaurant();
  const { refreshAccount } = useAuth();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    logoUrl: '',
    description: '',
    address: '',
    phone: '',
    email: '',
    cuisineType: '',
    openingHours: '',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    gstEnabled: true,
    gstRate: 5,
    serviceChargeEnabled: false,
    serviceChargeRate: 0,
    upiId: '',
    upiPayeeName: '',
    upiInstructions: '',
    themeMode: 'warm-ivory' as 'warm-ivory' | 'midnight-gold',
    accentColor: '#A87C28',
  });

  useEffect(() => {
    if (!activeRestaurant) return;
    setForm({
      name: activeRestaurant.name,
      logoUrl: activeRestaurant.logoUrl || '',
      description: activeRestaurant.description || '',
      address: activeRestaurant.address || '',
      phone: activeRestaurant.phone || '',
      email: activeRestaurant.email || '',
      cuisineType: activeRestaurant.cuisineType || '',
      openingHours: activeRestaurant.openingHours || '',
      currency: activeRestaurant.currency || 'INR',
      timezone: activeRestaurant.timezone || 'Asia/Kolkata',
      gstEnabled: activeRestaurant.gstEnabled,
      gstRate: activeRestaurant.gstRate,
      serviceChargeEnabled: activeRestaurant.serviceChargeEnabled,
      serviceChargeRate: activeRestaurant.serviceChargeRate,
      upiId: activeRestaurant.upiId || '',
      upiPayeeName: activeRestaurant.upiPayeeName || '',
      upiInstructions: activeRestaurant.upiInstructions || '',
      themeMode: activeRestaurant.themeMode || 'warm-ivory',
      accentColor: activeRestaurant.accentColor || '#A87C28',
    });
  }, [activeRestaurant]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant) return;
    const trimmedLogo = form.logoUrl.trim();
    if (!isValidLogoSource(trimmedLogo)) {
      showToast(
        'Invalid logo image or URL',
        'error',
        'Enter a valid http(s) image URL or upload a logo image.',
      );
      return;
    }
    setSaving(true);
    try {
      await updateRestaurantSettings(activeRestaurant.id, {
        ...form,
        logoUrl: trimmedLogo,
        gstRate: form.gstEnabled ? Number(form.gstRate) : 0,
        serviceChargeRate: form.serviceChargeEnabled ? Number(form.serviceChargeRate) : 0,
      });
      await refreshAccount();
      showToast('Restaurant settings saved', 'success');
    } catch (err) {
      showToast('Failed to save settings', 'error', formatReadableFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="Restaurant Settings">
      <form onSubmit={handleSave} className="max-w-3xl space-y-6">
        <Card className="p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-stone-900">
            Identity & Branding
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Restaurant Name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              label="Cuisine Type"
              value={form.cuisineType}
              onChange={(e) => setForm({ ...form, cuisineType: e.target.value })}
            />
          </div>
          <RestaurantLogoField
            value={form.logoUrl}
            restaurantName={form.name || activeRestaurant?.name}
            onChange={(nextUrl) => setForm((prev) => ({ ...prev, logoUrl: nextUrl }))}
            onUploadMessage={(type, message) => showToast(message, type)}
          />
          <Input
            label="Address"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <Input
              label="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="Opening Hours"
              value={form.openingHours}
              onChange={(e) => setForm({ ...form, openingHours: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Customer QR Menu Theme"
              value={form.themeMode}
              onChange={(e) =>
                setForm({ ...form, themeMode: e.target.value as 'warm-ivory' | 'midnight-gold' })
              }
            >
              <option value="warm-ivory">Warm Ivory & Champagne Gold</option>
              <option value="midnight-gold">Midnight Espresso & Gold</option>
            </Select>
            <Input
              label="Brand Accent Hex"
              value={form.accentColor}
              onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
            />
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-stone-900">
            Locale, Taxes & Charges
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Currency"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="AED">AED</option>
              <option value="SGD">SGD (S$)</option>
            </Select>
            <Select
              label="Time Zone"
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="Asia/Dubai">Asia/Dubai (GST)</option>
              <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
              <option value="Europe/London">Europe/London</option>
              <option value="America/New_York">America/New_York</option>
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-stone-200 p-4 space-y-2">
              <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                <span>Enable GST / Tax</span>
                <input
                  type="checkbox"
                  checked={form.gstEnabled}
                  onChange={(e) => setForm({ ...form, gstEnabled: e.target.checked })}
                />
              </label>
              {form.gstEnabled && (
                <Input
                  label="GST %"
                  type="number"
                  step="0.5"
                  value={form.gstRate}
                  onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })}
                />
              )}
            </div>

            <div className="rounded-xl border border-stone-200 p-4 space-y-2">
              <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                <span>Enable Service Charge</span>
                <input
                  type="checkbox"
                  checked={form.serviceChargeEnabled}
                  onChange={(e) =>
                    setForm({ ...form, serviceChargeEnabled: e.target.checked })
                  }
                />
              </label>
              {form.serviceChargeEnabled && (
                <Input
                  label="Service Charge %"
                  type="number"
                  step="0.5"
                  value={form.serviceChargeRate}
                  onChange={(e) =>
                    setForm({ ...form, serviceChargeRate: Number(e.target.value) })
                  }
                />
              )}
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-stone-900">
            Direct UPI Payment Configuration
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Merchant UPI ID (VPA)"
              placeholder="merchant@okicici"
              value={form.upiId}
              onChange={(e) => setForm({ ...form, upiId: e.target.value })}
            />
            <Input
              label="UPI Payee Name"
              value={form.upiPayeeName}
              onChange={(e) => setForm({ ...form, upiPayeeName: e.target.value })}
            />
          </div>
          <Input
            label="Customer Payment Instructions"
            value={form.upiInstructions}
            onChange={(e) => setForm({ ...form, upiInstructions: e.target.value })}
          />
        </Card>

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={saving}>
            {saving ? 'Saving Settings...' : 'Save Configuration'}
          </Button>
        </div>
      </form>
    </DashboardLayout>
  );
}

export function ProfilePage() {
  const { user, isPlatformAdmin } = useAuth();
  const { activeRestaurant, role } = useRestaurant();
  const { showToast } = useToast();
  const [sending, setSending] = useState(false);

  const handleVerifyEmail = async () => {
    setSending(true);
    try {
      await resendVerificationEmail();
      showToast('Verification email sent', 'success', 'Check your inbox and reload after clicking the link.');
    } catch (err) {
      showToast('Could not send email', 'error', formatReadableFirebaseError(err));
    } finally {
      setSending(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setSending(true);
    try {
      await sendResetPassword(user.email);
      showToast('Password reset link sent', 'success');
    } catch (err) {
      showToast('Failed to send reset link', 'error', formatReadableFirebaseError(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <DashboardLayout title="My Profile">
      <div className="max-w-xl space-y-5">
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#131D18] text-[#D4AF5A]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-stone-900">
                {user?.displayName || 'Team Member'}
              </h2>
              <p className="text-xs text-stone-500">{user?.email}</p>
            </div>
          </div>

          <div className="border-t border-stone-100 pt-4 text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-stone-500">Active Restaurant</span>
              <span className="font-semibold text-stone-900">{activeRestaurant?.name || 'None'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Assigned Role</span>
              <span className="font-semibold capitalize text-[#8E671F]">
                {isPlatformAdmin ? 'Platform Admin' : role || '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Email Verified</span>
              <span className={user?.emailVerified ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {user?.emailVerified ? 'Verified' : 'Pending Verification'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            {!user?.emailVerified && (
              <Button variant="gold" size="sm" onClick={() => void handleVerifyEmail()} disabled={sending}>
                Resend Verification Email
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => void handlePasswordReset()} disabled={sending}>
              Send Password Reset Email
            </Button>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
