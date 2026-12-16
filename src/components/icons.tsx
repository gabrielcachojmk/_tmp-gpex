type IconProps = { className?: string };

function base(path: string, className?: string) {
  return (
    <svg viewBox="0 0 24 24" className={className ?? "h-5 w-5"} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={path} />
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return base("M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16ZM21 21l-4.3-4.3", props.className);
}
export function IconUser(props: IconProps) {
  return base("M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", props.className);
}
export function IconCalendar(props: IconProps) {
  return base("M8 3v3M16 3v3M4 8h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z", props.className);
}
export function IconPhone(props: IconProps) {
  return base("M7 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2Z", props.className);
}
export function IconPencil(props: IconProps) {
  return base("M4 20h4l10-10-4-4L4 16v4ZM13 7l4 4", props.className);
}
export function IconTrash(props: IconProps) {
  return base("M4 7h16M9 7V5h6v2M8 7l1 13h6l1-13", props.className);
}
export function IconPlus(props: IconProps) {
  return base("M12 5v14M5 12h14", props.className);
}
export function IconLock(props: IconProps) {
  return base("M8 11V8a4 4 0 0 1 8 0v3M7 11h10a1 1 0 0 1 1 1v7H6v-7a1 1 0 0 1 1-1Z", props.className);
}
export function IconDisk(props: IconProps) {
  return base("M5 4h11l3 3v13H5V4ZM8 4v5h7M8 20v-6h8v6", props.className);
}
export function IconX(props: IconProps) {
  return base("M6 6l12 12M18 6 6 18", props.className);
}
export function IconCheck(props: IconProps) {
  return base("M5 12.5 9.2 17 19 7", props.className);
}
export function IconUpload(props: IconProps) {
  return base("M12 16V5M8 8l4-4 4 4M5 19h14", props.className);
}
export function IconClipboard(props: IconProps) {
  return base("M9 5h6a2 2 0 0 1 2 2h1v12H6V7h1a2 2 0 0 1 2-2ZM9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2", props.className);
}
export function IconChevron({ className, left }: IconProps & { left?: boolean }) {
  return base(left ? "M15 6 9 12l6 6" : "M9 6l6 6-6 6", className);
}
export function IconWhatsApp(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={props.className ?? "h-5 w-5"} fill="currentColor" aria-hidden>
      <path d="M12.04 3C7.31 3 3.5 6.7 3.5 11.28c0 1.46.39 2.88 1.14 4.14L3.4 21l5.74-1.2a8.7 8.7 0 0 0 2.9.49h.01c4.73 0 8.54-3.7 8.54-8.28C20.59 6.7 16.77 3 12.04 3Zm4.96 11.73c-.2.57-1.17 1.04-1.63 1.1-.42.06-.95.08-1.53-.1-.35-.1-.8-.26-1.38-.51-2.43-1.05-4.01-3.5-4.13-3.66-.12-.17-.98-1.3-.98-2.48 0-1.17.62-1.75.84-1.99.22-.23.48-.29.64-.29h.46c.15 0 .35-.05.54.41.2.48.68 1.66.74 1.78.06.12.1.26.02.42-.08.17-.12.26-.24.4-.12.14-.25.32-.36.43-.12.12-.24.24-.1.46.13.23.6.99 1.29 1.6.89.79 1.64 1.04 1.87 1.15.23.12.37.1.5-.06.14-.16.58-.67.74-.9.15-.23.31-.19.52-.11.21.07 1.35.64 1.58.75.23.12.39.17.45.27.06.1.06.58-.14 1.15Z" />
    </svg>
  );
}
