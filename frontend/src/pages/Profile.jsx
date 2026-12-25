import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { api, getErrorMessage } from '@/api/client';
import { Alert, Button, Card, PageHeader } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { formatDate } from '@/utils/format';

function initials(name = '') {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'U'
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Profile() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({ name: user?.name || '', email: user?.email || '' });
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setProfile({ name: user?.name || '', email: user?.email || '' });
  }, [user]);

  const profileDirty = useMemo(() => {
    return profile.name.trim() !== (user?.name || '') || profile.email.trim().toLowerCase() !== (user?.email || '').toLowerCase();
  }, [profile, user]);

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    setProfileError('');
    setProfileSuccess('');
    const name = profile.name.trim();
    const email = profile.email.trim();
    if (!name) {
      setProfileError('Name cannot be empty.');
      return;
    }
    if (name.length > 120) {
      setProfileError('Name must be 120 characters or fewer.');
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      setProfileError('Enter a valid email address.');
      return;
    }
    if (!profileDirty) {
      setProfileSuccess('Your profile is already up to date.');
      return;
    }
    setSavingProfile(true);
    try {
      await api.patch('/users/me', { name, email });
      await refreshUser();
      setProfileSuccess('Profile updated.');
    } catch (err) {
      setProfileError(getErrorMessage(err, 'Could not update your profile. Please try again.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const updatePasswordField = (field) => (event) => {
    setPasswords((current) => ({ ...current, [field]: event.target.value }));
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');
    const { current, next, confirm } = passwords;
    if (!current || !next || !confirm) {
      setPasswordError('Fill in your current password and the new password twice.');
      return;
    }
    if (next.length < 8) {
      setPasswordError('The new password must be at least 8 characters long.');
      return;
    }
    if (new TextEncoder().encode(next).length > 72) {
      setPasswordError('The new password must be at most 72 bytes long.');
      return;
    }
    if (next !== confirm) {
      setPasswordError('The new passwords do not match.');
      return;
    }
    if (next === current) {
      setPasswordError('The new password must be different from your current password.');
      return;
    }
    setSavingPassword(true);
    try {
      await api.post('/users/me/change-password', {
        current_password: current,
        new_password: next,
      });
      setPasswords({ current: '', next: '', confirm: '' });
      setPasswordSuccess('Password updated. Use your new password the next time you sign in.');
    } catch (err) {
      setPasswordError(getErrorMessage(err, 'Could not change your password. Please try again.'));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="Profile"
        description="Manage your account details and password. Your reviews and projects are tied to this account."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
                <UserRound className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Account details</h2>
                <p className="mt-0.5 text-sm text-slate-500">Update your display name or the email you sign in with.</p>
              </div>
            </div>

            {profileError && (
              <Alert tone="error" className="mb-5">
                {profileError}
              </Alert>
            )}
            {profileSuccess && (
              <Alert tone="success" className="mb-5">
                {profileSuccess}
              </Alert>
            )}

            <form onSubmit={handleProfileSubmit} className="space-y-5" noValidate>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-name" className="field-label">
                    Full name
                  </label>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input
                      id="profile-name"
                      type="text"
                      autoComplete="name"
                      value={profile.name}
                      onChange={(event) => {
                        setProfileSuccess('');
                        setProfile((current) => ({ ...current, name: event.target.value }));
                      }}
                      maxLength={120}
                      className="field-input pl-10"
                      placeholder="Your name"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="profile-email" className="field-label">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input
                      id="profile-email"
                      type="email"
                      autoComplete="email"
                      value={profile.email}
                      onChange={(event) => {
                        setProfileSuccess('');
                        setProfile((current) => ({ ...current, email: event.target.value }));
                      }}
                      className="field-input pl-10"
                      placeholder="you@example.com"
                    />
                  </div>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-500">
                Changing your email changes the address you use to sign in. It must be unique to your account.
              </p>
              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                <Button type="submit" loading={savingProfile} disabled={!profileDirty}>
                  {savingProfile ? 'Saving…' : 'Save changes'}
                </Button>
                {profileDirty && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setProfile({ name: user?.name || '', email: user?.email || '' });
                      setProfileError('');
                      setProfileSuccess('');
                    }}
                    disabled={savingProfile}
                  >
                    Reset
                  </Button>
                )}
              </div>
            </form>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100">
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Change password</h2>
                  <p className="mt-0.5 text-sm text-slate-500">Use at least 8 characters and avoid reusing old passwords.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswords((current) => !current)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-indigo-500/30"
                aria-pressed={showPasswords}
              >
                {showPasswords ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                {showPasswords ? 'Hide' : 'Show'}
              </button>
            </div>

            {passwordError && (
              <Alert tone="error" className="mb-5">
                {passwordError}
              </Alert>
            )}
            {passwordSuccess && (
              <Alert tone="success" className="mb-5">
                {passwordSuccess}
              </Alert>
            )}

            <form onSubmit={handlePasswordSubmit} className="space-y-5" noValidate>
              <div>
                <label htmlFor="current-password" className="field-label">
                  Current password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input
                    id="current-password"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={passwords.current}
                    onChange={updatePasswordField('current')}
                    className="field-input pl-10"
                    placeholder="Your current password"
                  />
                </div>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="new-password" className="field-label">
                    New password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input
                      id="new-password"
                      type={showPasswords ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={passwords.next}
                      onChange={updatePasswordField('next')}
                      className="field-input pl-10"
                      placeholder="8+ characters"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="confirm-password" className="field-label">
                    Confirm new password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input
                      id="confirm-password"
                      type={showPasswords ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={passwords.confirm}
                      onChange={updatePasswordField('confirm')}
                      className="field-input pl-10"
                      placeholder="Repeat new password"
                    />
                  </div>
                </div>
              </div>
              <div className="border-t border-slate-100 pt-5">
                <Button type="submit" loading={savingPassword}>
                  {savingPassword ? 'Updating…' : 'Update password'}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="relative overflow-hidden bg-slate-950 px-5 py-6 text-center">
              <div className="bg-grid pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_75%)]" />
              <div className="pointer-events-none absolute -left-10 top-0 h-40 w-40 rounded-full bg-indigo-600/30 blur-3xl" />
              <div className="relative">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-xl font-bold text-white shadow-lg shadow-indigo-950/40">
                  {initials(user?.name)}
                </span>
                <p className="mt-3 truncate text-base font-semibold text-white">{user?.name}</p>
                <p className="mt-0.5 truncate text-xs text-slate-400">{user?.email}</p>
              </div>
            </div>
            <div className="space-y-3 p-5 text-sm">
              <div className="flex items-center gap-2.5 text-slate-600">
                <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>
                  Member since <span className="font-medium text-slate-800">{formatDate(user?.created_at, { withTime: false })}</span>
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-slate-600">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                <span className="text-xs leading-relaxed text-slate-500">
                  Reviews and projects are private to your account. Passwords are stored as salted bcrypt hashes.
                </span>
              </div>
              <div className="border-t border-slate-100 pt-3">
                <Button variant="secondary" icon={LogOut} onClick={handleLogout} className="w-full">
                  Sign out
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
