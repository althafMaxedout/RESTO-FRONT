// Original menu illustration. The outline and tablecloth pick up the restaurant's palette.
function ServiceIllustration() {
  return <svg className="menu-illustration" viewBox="0 0 260 212" fill="none" aria-hidden="true">
    <g fill="currentColor">
      <path d="M47 19q2 13 13 15-11 2-13 15Q45 36 34 34q11-2 13-15ZM95 55q1 9 9 10-8 2-9 11-2-9-10-11 8-1 10-10ZM234 78q2 12 12 14-10 2-12 14-2-12-12-14 10-2 12-14Z" />
      <circle cx="18" cy="72" r="3"/><circle cx="80" cy="24" r="2.3"/><circle cx="221" cy="123" r="2.8" />
    </g>
    <g stroke="var(--drawing)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="#fff9e9">
      {/* Jacket and raised sleeve */}
      <path d="M110 219c-29-1-48-16-57-46l28-12 17 13q9-28 47-33l30-4c37-1 59 26 67 81z"/>
      <path d="M86 211q29 6 43-19l-1 25H89Zm112-40q-4 26 17 45h-27z" fill="var(--drawing)" stroke="none" opacity=".14"/>
      <path d="M97 174q12 10 10 17m16-24-5 10m75-9q-3 26 18 46m-95 0q9-15 12-30" fill="none"/>
      <path d="M99 175q2-10 11-12m78 22-5 28M135 157l21 15-7 44" fill="none" strokeWidth="2.3"/>
      <g fill="var(--drawing)" stroke="none">
        <circle cx="139" cy="181" r="3.2"/><circle cx="137" cy="201" r="3.2"/>
        <circle cx="167" cy="183" r="3.2"/><circle cx="165" cy="203" r="3.2"/>
      </g>
      {/* Fingers, cuff and serving tray */}
      <path fill="#ffc985" d="M57 162q-4-11-14-14l-16-9q-6-6 0-8l22 6-11-6 2-6 31 8q-4-10 3-10l18 12q4 6-3 10l-14 9-1 9z"/>
      <path d="M51 137q11 0 15 7m4-11 7 5M36 139l10 5" strokeWidth="2.4" fill="none"/>
      <path d="m43 162 33-15q3-1 5 3l7 13-34 17-11-13q-2-4 0-5Z"/>
      <path d="m52 167 28-13" strokeWidth="2"/>
      <path d="M10 119h104q3 0 2 4l-10 9H22l-14-9q-2-4 2-4Z"/>
      <path d="M14 125h96" strokeWidth="2"/>
      <path fill="#f6aa39" d="M17 118q3-43 45-43t46 43z"/>
      <path fill="#ffcf67" d="M22 116q0-33 38-39 22 6 21 39Z" stroke="none"/>
      <path d="M30 106q4-11 13-16m5-3 4-1" stroke="#fff8db" strokeWidth="5" fill="none"/>
      <path d="M57 75c-12-14 19-15 10 0Z" fill="#ffcf67"/>
      <path d="M18 114h88" strokeWidth="2"/>
      {/* Neckerchief */}
      <path d="m136 121-9 23 32 15 31-19-10-23Z" fill="#ffc985"/>
      <path d="M130 129q14 18 54-1l9 13q-19 16-43 15l-27-13Z" fill="#ed6340"/>
      <path d="M145 150q-13-10-30-4 6 17 27 13-13 10-12 18 18 0 21-20Z" fill="#ff8052"/>
      <path d="M144 146q9-5 13 3t-6 11q-8 1-11-6Z" fill="#ffc453"/>
      {/* Face */}
      <path d="M132 61q-11 12-9 32c-11 21 3 41 28 43q24 4 40-22 18-35-4-51Z" fill="#ffd19a"/>
      <path d="M175 62q-5 14 6 21-4 10 5 14l8 15q20-14 10-29 6-24-29-21Z" fill="var(--drawing)"/>
      <path d="M185 97q9-15 19-5t-2 19q-6 4-13 1" fill="#ffd19a"/>
      <path d="M193 104q3-9 8-5" strokeWidth="2.5"/>
      <path d="M170 113q-8 18-23 10" fill="none"/>
      <path d="M136 107c-2 9-18 13-26 1q2 17 20 14 9-1 13-8c13 18 37 3 33-8-5 7-12 7-17 2q-10-11-23-1Z" fill="var(--drawing)"/>
      <path d="M132 94q-14-1-14 8 0 9 16 7 9 0 10-9" fill="#ffac73"/>
      <path d="M128 88q4-7 9-1m14 3q7-9 15 0" fill="none"/>
      <path d="M127 80q5-6 11-4m14 2q8-1 14 4" strokeWidth="4.5" fill="none"/>
      <ellipse cx="175" cy="99" rx="8.5" ry="5.5" fill="#fa9365" stroke="none"/>
      {/* Pleated toque */}
      <path d="M122 68 117 55c-24-4-23-34-4-40q12-4 23 6c4-22 49-23 55 5 20-7 42 8 32 30q-4 9-19 10l-6 14q-37-18-76-12Z"/>
      <path d="M119 58q47-7 83 12m-49-16q-2-6-1-13m21 15 5-15m9 20 7-8m-57 1-5-8M136 21l4 6m51-1 1 6" strokeWidth="2.4" fill="none"/>
      <path d="M130 183v8m90 8-4-15" strokeWidth="2"/>
    </g>
  </svg>;
}

export default function MenuBanner({ title, heading: Heading = "h1" }) {
  return <div className="menu-banner" data-long={title.length > 16 || undefined}>
    <div className="menu-banner-copy">
      <span className="service-label">Dine in</span>
      <Heading>{title}</Heading>
      <svg className="menu-flourish" viewBox="0 0 104 10" aria-hidden="true">
        <path d="M2 9C24 2 76-2 102 4 69 2 27 5 2 9Z" fill="currentColor" stroke="currentColor" strokeLinecap="round" />
      </svg>
    </div>
    <ServiceIllustration />
  </div>;
}
