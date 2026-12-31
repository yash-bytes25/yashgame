import React, { useState } from 'react';
import { FighterProfile } from '../game/types';

interface FighterPortraitProps {
  fighter: FighterProfile;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  corner?: 'red' | 'blue' | 'gold' | 'neutral';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<FighterPortraitProps['size']>, string> = {
  xs: 'h-8 w-8 rounded',
  sm: 'h-10 w-10 rounded-md',
  md: 'h-12 w-12 rounded-md',
  lg: 'h-24 w-24 rounded-lg',
};

const BORDER_CLASSES: Record<NonNullable<FighterPortraitProps['corner']>, string> = {
  red: 'border-[#d93829]',
  blue: 'border-[#2563eb]',
  gold: 'border-[#d4a24c]',
  neutral: 'border-white/20',
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export const FighterPortrait: React.FC<FighterPortraitProps> = ({
  fighter,
  size = 'sm',
  corner = 'neutral',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  const rotateDeg = fighter.portraitRotate ?? 0;
  const scale = fighter.portraitScale ?? (rotateDeg !== 0 ? 1.32 : 1.04);
  const objectPosition = fighter.portraitPosition ?? 'center 25%';

  return (
    <div
      className={`relative shrink-0 overflow-hidden border bg-[#1a1d26] ${SIZE_CLASSES[size]} ${BORDER_CLASSES[corner]} ${className}`}
      title={fighter.name}
    >
      {fighter.portraitUrl && !failed ? (
        <img
          src={fighter.portraitUrl}
          alt={`${fighter.name} portrait`}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
          style={{
            objectPosition,
            transform: rotateDeg !== 0 || scale !== 1
              ? `rotate(${rotateDeg}deg) scale(${scale})`
              : undefined,
            transformOrigin: 'center center',
          }}
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center font-display text-xs font-extrabold tracking-wider text-white/90"
          style={{
            background: `linear-gradient(135deg, ${fighter.appearance.shortsPrimary} 0%, #0f1218 100%)`,
          }}
        >
          {getInitials(fighter.name)}
        </div>
      )}
    </div>
  );
};
