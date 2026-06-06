import { useState, useRef } from 'react';
import { ArrowLeft, Camera, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { useAuthStore } from '@/stores/authStore';
import { supabase } from '@/lib/supabase';
import { AvatarCropModal } from '@/components/AvatarCropModal';

export default function SettingsPage() {
  const navigate = useAnimatedNavigate();
  const { profile, user, fetchProfile } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);

  const initials = displayName
    ? displayName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : (profile?.email?.charAt(0) ?? 'U').toUpperCase();

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image must be under 10MB');
      return;
    }

    // Read file and open crop modal
    const reader = new FileReader();
    reader.onload = () => setCropSrc(reader.result as string);
    reader.readAsDataURL(file);

    // Reset input so same file can be re-selected
    e.target.value = '';
  };

  const handleCroppedUpload = async (blob: Blob) => {
    if (!user) return;

    setUploading(true);
    // Close modal immediately so the user isn't blocked
    setCropSrc(null);

    const path = `${user.id}/avatar.jpg`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });

    if (uploadError) {
      toast.error('Upload failed');
      setUploading(false);
      return;
    }

    const { data: { publicUrl } } = supabase.storage
      .from('avatars')
      .getPublicUrl(path);

    const avatarUrl = `${publicUrl}?t=${Date.now()}`;

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', user.id);

    if (updateError) {
      toast.error('Failed to update profile');
    } else {
      // Optimistic update — set the new URL directly instead of refetching
      useAuthStore.setState((state) => ({
        profile: state.profile ? { ...state.profile, avatar_url: avatarUrl } : state.profile,
      }));
      toast.success('Avatar updated');
    }

    setUploading(false);
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);

    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName.trim() })
      .eq('id', user.id);

    if (error) {
      toast.error('Failed to save');
    } else {
      await fetchProfile(user.id);
      toast.success('Profile updated');
    }

    setSaving(false);
  };

  const hasChanges = displayName.trim() !== (profile?.display_name ?? '');

  return (
    <div className="page-transition flex min-h-screen flex-col bg-white">
      {/* Header */}
      <header className="border-b border-gray-200 px-6 py-3.5">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <button
            onClick={() => navigate('/')}
            className="rounded-md p-1 text-gray-400 transition-colors hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h1 className="text-sm font-medium tracking-tight text-gray-900">Settings</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl px-6 py-10">
        <div className="space-y-10">
          {/* Avatar */}
          <section className="space-y-4">
            <div>
              <h2 className="text-sm font-medium tracking-tight text-gray-900">Avatar</h2>
              <p className="mt-0.5 text-xs font-normal tracking-tight text-gray-500">
                Click to upload a new photo.
              </p>
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className={`group relative h-20 w-20 rounded-full bg-gray-100 transition-all hover:ring-2 hover:ring-gray-300 hover:ring-offset-2 ${uploading ? 'avatar-uploading' : ''}`}
            >
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt=""
                  className="h-20 w-20 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-lg font-semibold text-gray-400">
                  {initials}
                </span>
              )}
              <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/0 transition-all group-hover:bg-black/40">
                <Camera className="h-5 w-5 text-white opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
              />
            </button>
          </section>

          <div className="h-px bg-gray-200" />

          {/* Display Name */}
          <section className="space-y-4">
            <div>
              <h2 className="text-sm font-medium tracking-tight text-gray-900">Display name</h2>
              <p className="mt-0.5 text-xs font-normal tracking-tight text-gray-500">
                This is how your name appears across the app.
              </p>
            </div>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="w-full max-w-xs rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-normal tracking-tight outline-none transition-all placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-foreground/10"
            />
          </section>

          <div className="h-px bg-gray-200" />

          {/* Email (read-only) */}
          <section className="space-y-4">
            <div>
              <h2 className="text-sm font-medium tracking-tight text-gray-900">Email</h2>
              <p className="mt-0.5 text-xs font-normal tracking-tight text-gray-500">
                Your email address is managed through your auth provider.
              </p>
            </div>
            <p className="text-sm font-normal tracking-tight text-gray-700">
              {profile?.email}
            </p>
          </section>

          <div className="h-px bg-gray-200" />

          {/* Save */}
          <div className="flex items-center gap-3">
            <button
              onClick={handleSave}
              disabled={!hasChanges || saving}
              className="rounded-xl bg-foreground px-5 py-2.5 text-sm font-medium tracking-tight text-white transition-all hover:bg-zinc-900 active:scale-[0.98] disabled:opacity-30 disabled:pointer-events-none"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save changes'}
            </button>
            {hasChanges && (
              <span className="text-xs font-normal tracking-tight text-gray-400">Unsaved changes</span>
            )}
          </div>
        </div>
      </main>

      {/* Crop Modal */}
      {cropSrc && (
        <AvatarCropModal
          imageSrc={cropSrc}
          onCrop={handleCroppedUpload}
          onClose={() => setCropSrc(null)}
        />
      )}
    </div>
  );
}
