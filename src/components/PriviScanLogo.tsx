export function PriviScanLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M16 2.5L5 7.2V15.4C5 22.3 9.7 28.5 16 30.2C22.3 28.5 27 22.3 27 15.4V7.2L16 2.5Z"
        fill="#0B162C"
      />
      <path
        d="M16 5.5L8 8.9V15.3C8 20.6 11.4 25.4 16 27C20.6 25.4 24 20.6 24 15.3V8.9L16 5.5Z"
        stroke="#06B6D4"
        strokeWidth="1.75"
      />
      <path
        d="M12.2 15.8L14.9 18.5L20.2 12.8"
        stroke="#22D3EE"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
