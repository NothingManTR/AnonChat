interface IconProps {
  size?: number;
}

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': 'true' as const,
  style: { flexShrink: 0, display: 'inline-block' },
});

export function IconLock({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

export function IconGlobe({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18" />
    </svg>
  );
}

export function IconShuffle({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M16 3h5v5" />
      <path d="M4 20L21 3" />
      <path d="M21 16v5h-5" />
      <path d="M15 15l6 6" />
      <path d="M4 4l5 5" />
    </svg>
  );
}

export function IconShield({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 3l7 3v5c0 5-3.2 8.7-7 10-3.8-1.3-7-5-7-10V6l7-3z" />
    </svg>
  );
}

export function IconFlame({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 3c.5 3.5-2 5.5-2 8a4 4 0 0 0 8 0c0-3.5-2.5-6-6-8z" />
      <path d="M8.5 14.5A3.5 3.5 0 0 1 12 18" />
    </svg>
  );
}

export function IconEye({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z" />
      <circle cx="12" cy="12" r="2.75" />
    </svg>
  );
}

export function IconEyeOff({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5" />
      <path d="M6.4 6.7C4 8.3 2 12 2 12s3.8 6.5 10 6.5c2 0 3.7-.6 5.2-1.5" />
      <path d="M9.9 5.6A9.8 9.8 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a17 17 0 0 1-2.5 3.3" />
    </svg>
  );
}

export function IconMic({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
      <path d="M9 21h6" />
    </svg>
  );
}

export function IconMicOff({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M3 3l18 18" />
      <path d="M9 9v2a3 3 0 0 0 5.1 2.1" />
      <path d="M15 9.3V6a3 3 0 0 0-5.6-1.5" />
      <path d="M5 11a7 7 0 0 0 11.4 5.4" />
      <path d="M12 18v3" />
    </svg>
  );
}

export function IconVolume({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  );
}

export function IconVolumeOff({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M22 9l-6 6" />
      <path d="M16 9l6 6" />
    </svg>
  );
}

export function IconPhoneOff({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M10.7 13.3a16 16 0 0 0 3.7 2.2l1.8-1.8a1.5 1.5 0 0 1 1.6-.3l3.2 1.1a1.5 1.5 0 0 1 1 1.4V19a2 2 0 0 1-2.2 2A18 18 0 0 1 3 4.2 2 2 0 0 1 5 2h3.1a1.5 1.5 0 0 1 1.4 1l1.1 3.2a1.5 1.5 0 0 1-.3 1.6l-1.8 1.8" />
      <path d="M3 3l18 18" />
    </svg>
  );
}

export function IconLink({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M10 14a4 4 0 0 0 5.7 0l3.3-3.3a4 4 0 0 0-5.7-5.7L11.5 6.8" />
      <path d="M14 10a4 4 0 0 0-5.7 0L5 13.3a4 4 0 0 0 5.7 5.7l1.8-1.8" />
    </svg>
  );
}

export function IconPaperclip({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M21 11.5l-8.8 8.8a5 5 0 0 1-7.1-7.1l9.2-9.2a3.3 3.3 0 0 1 4.7 4.7l-9.2 9.2a1.7 1.7 0 0 1-2.4-2.4l8.5-8.5" />
    </svg>
  );
}

export function IconSend({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M22 2L11 13" />
      <path d="M22 2l-7 20-4-9-9-4 20-7z" />
    </svg>
  );
}

export function IconArrowLeft({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </svg>
  );
}

export function IconArrowRight({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M5 12h14" />
      <path d="M12 5l7 7-7 7" />
    </svg>
  );
}

export function IconSkip({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M5 4l10 8-10 8V4z" />
      <path d="M19 5v14" />
    </svg>
  );
}

export function IconClock({ size = 14 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function IconCopy({ size = 14 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function IconX({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </svg>
  );
}

export function IconUsers({ size = 14 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 19a6 6 0 0 1 12 0" />
      <circle cx="17" cy="9" r="2.2" />
      <path d="M17 14a4.5 4.5 0 0 1 4 4.5" />
    </svg>
  );
}

export function IconRadio({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="12" r="2" />
      <path d="M16.2 7.8a6 6 0 0 1 0 8.4" />
      <path d="M7.8 16.2a6 6 0 0 1 0-8.4" />
      <path d="M19.1 4.9a10 10 0 0 1 0 14.2" />
      <path d="M4.9 19.1a10 10 0 0 1 0-14.2" />
    </svg>
  );
}

export function IconExternal({ size = 14 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M14 4h6v6" />
      <path d="M10 14L20 4" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  );
}

export function IconReply({ size = 13 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M9 14L4 9l5-5" />
      <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
    </svg>
  );
}

export function IconBell({ size = 14 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

export function IconBellOff({ size = 14 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M3 3l18 18" />
      <path d="M8.7 3.9A6 6 0 0 1 18 8c0 2.6.6 4.7 1.3 6.2" />
      <path d="M6.2 6.2A6 6 0 0 0 6 8c0 7-3 9-3 9h14" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

export function IconMore({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}
