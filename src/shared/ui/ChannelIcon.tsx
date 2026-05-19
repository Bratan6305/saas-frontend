"use client";

// Brand/channel icon component — inline SVG, no external dependencies.
// Renders a colored circle with a white icon inside.

type Size = "xs" | "sm" | "md";

const SIZE_PX: Record<Size, number> = { xs: 14, sm: 18, md: 24 };

const CHANNEL_BG: Record<string, string> = {
  instagram: "#C13584",
  whatsapp:  "#25D366",
  telegram:  "#229ED9",
  email:     "#6b7280",
  website:   "#475569",
  manual:    "#3b82f6",
};

// Minimal recognizable SVG paths (24×24 viewBox, fill="currentColor")
const ICONS: Record<string, React.ReactNode> = {
  instagram: (
    // Rounded square outline + inner circle + corner dot
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 2C4.69 2 2 4.69 2 8v8c0 3.31 2.69 6 6 6h8c3.31 0 6-2.69 6-6V8c0-3.31-2.69-6-6-6H8zm0 2h8c2.21 0 4 1.79 4 4v8c0 2.21-1.79 4-4 4H8c-2.21 0-4-1.79-4-4V8c0-2.21 1.79-4 4-4zm8 1.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM12 7a5 5 0 1 0 0 10A5 5 0 0 0 12 7zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" />
    </svg>
  ),
  whatsapp: (
    // WhatsApp phone-in-bubble
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12c0 1.82.5 3.52 1.38 4.98L2 22l5.16-1.35C8.54 21.5 10.24 22 12 22c5.52 0 10-4.48 10-10S17.52 2 12 2zm0 18c-1.66 0-3.2-.47-4.51-1.28l-.29-.17-3.01.79.81-2.93-.19-.3C3.46 14.8 3 13.45 3 12c0-4.96 4.04-9 9-9s9 4.04 9 9-4.04 9-9 9zm5.18-6.38c-.28-.14-1.65-.82-1.9-.91-.26-.09-.44-.14-.63.14-.18.28-.72.91-.88 1.1-.16.18-.32.2-.6.07-.28-.14-1.17-.43-2.23-1.37-.82-.73-1.38-1.64-1.54-1.92-.16-.28-.02-.43.12-.57.13-.13.28-.32.42-.48.14-.16.18-.27.28-.46.09-.18.05-.34-.02-.48C9 8.54 8.5 7.35 8.3 6.87c-.2-.46-.41-.4-.56-.41-.14 0-.32 0-.5 0-.18 0-.46.07-.7.34-.24.27-.94.92-.94 2.24s.97 2.6 1.1 2.78c.14.18 1.89 2.88 4.58 4.04 2.69 1.16 2.69.77 3.18.72.49-.05 1.59-.65 1.82-1.28.22-.63.22-1.17.15-1.28-.06-.11-.24-.17-.52-.31z" />
    </svg>
  ),
  telegram: (
    // Telegram paper plane
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8l-1.7 8.01c-.12.56-.46.7-.93.43l-2.57-1.9-1.24 1.2c-.14.13-.26.25-.53.25l.19-2.66 4.83-4.36c.21-.19-.05-.29-.32-.1L7.45 14.6l-2.53-.79c-.55-.17-.56-.55.12-.82l9.84-3.8c.46-.16.86.11.76.61z" />
    </svg>
  ),
  email: (
    // Envelope
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z" />
    </svg>
  ),
  website: (
    // Globe
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41C17.92 5.77 20 8.65 20 12c0 2.08-.8 3.97-2.1 5.39z" />
    </svg>
  ),
  manual: (
    // Person
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
    </svg>
  ),
};

export const ChannelIcon = ({
  channel,
  size = "sm",
  className = "",
}: {
  channel: string;
  size?: Size;
  className?: string;
}) => {
  const px = SIZE_PX[size];
  const bg = CHANNEL_BG[channel] ?? CHANNEL_BG.manual;
  const icon = ICONS[channel] ?? ICONS.manual;

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full shrink-0 ${className}`}
      style={{ width: px, height: px, background: bg, color: "#fff" }}
      title={channel}
    >
      <span style={{ width: px * 0.65, height: px * 0.65, display: "flex" }}>
        {icon}
      </span>
    </span>
  );
};
