import type { UserProfile } from '@opelaris/shared';
import type { User } from './user.entity.js';

export function toUserProfile(user: User, pendingEmail: string | null): UserProfile {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    emailVerified: user.emailVerifiedAt !== null,
    pendingEmail,
    hasAvatar: user.avatarKey !== null,
    timezone: user.timezone,
    createdAt: user.createdAt.toISOString(),
    isDemo: user.isDemo,
    demoExpiresAt: user.demoExpiresAt?.toISOString() ?? null,
  };
}
