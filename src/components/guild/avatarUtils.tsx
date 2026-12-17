import React from 'react';
import { User, Cat, Dog, Ghost, Bot, Skull } from 'lucide-react';

export const renderAvatar = (avatarValue: string | undefined, size: number = 14) => {
  if (!avatarValue) {
    return <User size={size} className="text-slate-500 m-auto" />;
  }
  const icons: Record<string, React.ComponentType<{ size: number; className?: string }>> = {
    User,
    Cat,
    Dog,
    Ghost,
    Bot,
    Skull,
  };

  const safeAvatarValue = avatarValue.charAt(0).toUpperCase() + avatarValue.slice(1).toLowerCase();

  const IconComponent = icons[safeAvatarValue] || icons[avatarValue];
  if (IconComponent) {
    return <IconComponent size={size} className="text-indigo-400 m-auto drop-shadow-md" />;
  }
  if (avatarValue.startsWith('http') || avatarValue.startsWith('data:')) {
    return <img src={avatarValue} className="w-full h-full object-cover rounded-full" alt="" />;
  }
  return <User size={size} className="text-slate-500 m-auto" />;
};
