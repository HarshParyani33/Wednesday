import { useStepwiseStore } from '../store/useStepwiseStore';

export type PaceLogoVariant = 'full' | 'symbol' | 'horizontal' | 'monochrome';

interface PaceLogoProps {
  variant?: PaceLogoVariant;
  className?: string;
  alt?: string;
  decorative?: boolean;
}

export function PaceLogo({
  variant = 'full',
  className = 'h-9 w-auto',
  alt = 'PACE — Progress at your own pace',
  decorative = false,
}: PaceLogoProps) {
  const theme = useStepwiseStore((s) => s.theme);

  let src = '/branding/pace-logo-dark.svg';
  if (variant === 'symbol') {
    src = '/branding/pace-symbol.svg';
  } else if (variant === 'monochrome') {
    src = '/branding/pace-logo-monochrome.svg';
  } else if (variant === 'horizontal') {
    src = theme === 'light' ? '/branding/pace-logo-horizontal.svg' : '/branding/pace-logo-dark.svg';
  } else {
    src = theme === 'light' ? '/branding/pace-logo-light.svg' : '/branding/pace-logo-dark.svg';
  }

  return (
    <img
      src={src}
      alt={decorative ? '' : alt}
      aria-hidden={decorative ? true : undefined}
      draggable={false}
      className={`select-none object-contain ${className}`}
    />
  );
}
