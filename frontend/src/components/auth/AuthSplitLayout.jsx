import React from 'react';

/**
 * Synchronized full-bleed split auth layout:
 * - Left pure-white column holds the auth form card with subtle sky-blue corner food doodles.
 * - Right vibrant sky/ocean-blue column displays the Vietnamese food showcase.
 * - Both columns are equal-height CSS Grid siblings so card height/width and background stretch together.
 */
export default function AuthSplitLayout({ children, variant = 'login' }) {
  const cardWidthClass =
    variant === 'register'
      ? 'max-w-[clamp(24.5rem,36vw,32rem)]'
      : 'max-w-[clamp(23rem,34vw,29.5rem)]';

  return (
    <section
      data-auth-split
      className="relative w-full flex-1 min-h-screen flex flex-col lg:grid lg:grid-cols-[minmax(460px,44%)_1fr] xl:grid-cols-[minmax(520px,42.5%)_1fr] 2xl:grid-cols-[minmax(560px,40.5%)_1fr] items-stretch overflow-x-clip bg-white"
    >
      {/* Mobile & Tablet top vibrant blue food showcase banner (y = 0 behind floating header) */}
      <div
        className="lg:hidden relative w-full h-64 sm:h-72 md:h-80 overflow-hidden bg-gradient-to-br from-[#1CA3FF] via-[#0B74E5] to-[#0284C7] shrink-0"
        aria-hidden="true"
      >
        <img
          src="/images/auth-food-blue-bg.jpg"
          alt=""
          className="w-full h-full object-cover object-[50%_78%] select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B74E5]/20 via-transparent to-transparent" />
        <svg
          viewBox="0 0 1440 90"
          preserveAspectRatio="none"
          className="absolute -bottom-px inset-x-0 w-full h-8 sm:h-11 text-white fill-current pointer-events-none"
        >
          <path d="M0,36 C320,92 640,4 960,44 C1180,70 1330,62 1440,34 L1440,90 L0,90 Z" />
        </svg>
      </div>

      {/* Left pure-white form column with subtle sunken sky-blue corner food sketches */}
      <div
        data-auth-left
        className="relative flex-1 bg-white flex items-center justify-center overflow-hidden px-4 sm:px-6 lg:px-[clamp(1.5rem,3vw,3.5rem)] pt-5 pb-10 lg:pt-[clamp(5.75rem,8.5vh,7rem)] lg:pb-[clamp(2rem,4.5vh,3.5rem)]"
      >
        {/* Ambient corner washes & fine line-art food doodles anchored away from form center */}
        <div
          className="absolute inset-0 pointer-events-none select-none overflow-hidden"
          aria-hidden="true"
        >
          {/* Bottom-left soft sky-blue ambient radial wash */}
          <div className="absolute -bottom-16 -left-16 w-72 h-72 rounded-full bg-[radial-gradient(circle_at_35%_65%,rgba(186,230,253,0.45)_0%,rgba(224,242,254,0.22)_46%,transparent_74%)]" />

          {/* Bottom-left delicate line-art noodle bowl & mushroom sketch */}
          <svg
            viewBox="0 0 180 150"
            fill="none"
            className="absolute bottom-0 left-0 w-36 sm:w-44 h-auto text-[#7DD3FC] opacity-40"
          >
            {/* Noodle bowl */}
            <path
              d="M14 94 C14 128 42 144 74 144 C106 144 134 128 134 94 Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <ellipse
              cx="74"
              cy="94"
              rx="60"
              ry="14"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <path
              d="M32 94 C44 86 58 100 72 92 C86 84 100 98 116 92"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
            <path
              d="M42 100 C56 93 70 104 86 96 C98 90 108 98 118 96"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            {/* Chopsticks */}
            <path
              d="M84 86 L128 52 M92 90 L138 62"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            {/* Floating tiny mushroom */}
            <path
              d="M126 34 C126 22 146 22 146 34 Z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M133 34 L132 44 C132 46 140 46 140 44 L139 34"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            {/* Small herb sprig */}
            <path
              d="M28 54 C36 44 48 44 50 56 C40 60 32 58 28 54 Z"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <circle cx="96" cy="40" r="2.2" fill="currentColor" />
            <circle cx="156" cy="68" r="1.8" fill="currentColor" />
          </svg>

          {/* Bottom-center-right tilted sky-blue dot cluster */}
          <svg
            viewBox="0 0 88 54"
            fill="currentColor"
            className="hidden sm:block absolute bottom-4 left-[36%] lg:left-[42%] w-16 h-auto text-[#38BDF8] opacity-30 -rotate-12"
          >
            {[0, 1, 2, 3, 4].map((col) =>
              [0, 1, 2].map((row) => (
                <circle
                  key={`${col}-${row}`}
                  cx={8 + col * 16}
                  cy={8 + row * 16}
                  r="3.2"
                />
              ))
            )}
          </svg>

          {/* Mid-left faint basil leaf outline */}
          <svg
            viewBox="0 0 56 76"
            fill="none"
            className="hidden sm:block absolute top-[44%] -left-2 w-10 h-auto text-[#7DD3FC] opacity-35"
          >
            <path
              d="M10 10 C34 12 46 30 38 56 C22 52 8 36 10 10 Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M12 12 C22 28 30 42 38 56"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>

          {/* Upper-left subtle spice & leaf outline */}
          <svg
            viewBox="0 0 90 90"
            fill="none"
            className="hidden lg:block absolute top-24 left-3 w-16 h-auto text-[#93C5FD] opacity-35"
          >
            <path
              d="M14 54 C14 34 36 22 48 34 C44 52 28 60 14 54 Z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M14 54 L42 36"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <circle cx="62" cy="24" r="2.2" fill="currentColor" />
            <circle cx="70" cy="36" r="1.5" fill="currentColor" />
          </svg>

          {/* Upper-right edge (near white-to-blue seam): light dipping bowl & lime slice */}
          <svg
            viewBox="0 0 120 120"
            fill="none"
            className="hidden lg:block absolute top-20 right-2 w-24 h-auto text-[#7DD3FC] opacity-35"
          >
            <ellipse
              cx="66"
              cy="34"
              rx="34"
              ry="18"
              transform="rotate(24 66 34)"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <ellipse
              cx="66"
              cy="34"
              rx="22"
              ry="10"
              transform="rotate(24 66 34)"
              stroke="currentColor"
              strokeWidth="1.15"
              strokeDasharray="3 3"
            />
            <path
              d="M44 74 C44 90 60 98 76 98 C92 98 106 90 106 74 Z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <ellipse
              cx="75"
              cy="74"
              rx="31"
              ry="7"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <circle cx="28" cy="88" r="2.5" fill="currentColor" />
            <circle cx="88" cy="108" r="2" fill="currentColor" />
          </svg>
        </div>

        {/* Fluid Form Frame Container: scales synchronously with the white column */}
        <div data-auth-card className={`relative z-10 w-full ${cardWidthClass}`}>
          {children}
        </div>
      </div>

      {/* Right vibrant sky/ocean-blue Vietnamese food showcase column */}
      <div
        data-auth-right
        className="hidden lg:block relative min-h-full overflow-hidden bg-gradient-to-br from-[#1CA3FF] via-[#0B74E5] to-[#0284C7]"
        aria-hidden="true"
      >
        <img
          src="/images/auth-food-blue-bg.jpg"
          alt=""
          className="absolute inset-0 w-full h-full object-cover object-center select-none"
        />
        {/* Subtle vertical light veil along the far-left seam so #FFFFFF merges softly */}
        <div
          className="absolute inset-y-0 left-0 w-6 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 100%)',
          }}
        />
      </div>
    </section>
  );
}
