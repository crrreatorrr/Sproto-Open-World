// A limbal ring, radiating iris, reflected sky and a pair of catchlights.
// Each animal samples this corner through a convex cap on the head.
export function eye(id) {
  const cat = id === 'cat';
  const amber = ['koi','salmon','jump_fish','canal_fish','frog','eagle','pigeon','hen','goat'].includes(id);
  const [shadow,mid,gold] = cat ? ['23412d','97a93b','ffe36c']
    : amber ? ['77340c','d4851a','ffdf80'] : ['592717','b47438','ffca70'];
  const r = amber ? 14 : 16;
  const horizontal = ['goat','sheep','lost_lamb'].includes(id);
  const rx = cat ? 10 : horizontal ? 18 : r;
  const ry = cat ? 19 : horizontal ? 11 : r;
  const rays = Array.from({length: 28},(_,i) =>
    `<path d="M32 54 l${i%2 ? -.35 : .6} -${3+i%4}" transform="rotate(${i*360/28} 32 32)" />`).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">
    <defs>
      <linearGradient id="iris" x2="0" y2="1">
        <stop stop-color="#211119"/><stop offset=".39" stop-color="#${shadow}"/>
        <stop offset=".72" stop-color="#${mid}"/><stop offset="1" stop-color="#${gold}"/>
      </linearGradient>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="#7a8594" stop-opacity=".8"/><stop offset="1" stop-color="#756691" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect width="64" height="64" fill="#2f1717"/>
    <circle cx="32" cy="32" r="26" fill="#160e13"/>
    <circle cx="32" cy="32" r="22" fill="url(#iris)"/>
    <g stroke="#fff0a1" opacity=".27" stroke-width="1.3">${rays}</g>
    <ellipse cx="32" cy="30" rx="${rx}" ry="${ry}" fill="#110e16" />
    <ellipse cx="32" cy="22" rx="18" ry="11" fill="url(#sky)"/>
    <path d="M11 22 Q23 1 46 16 Q28 10 11 22Z" fill="#f9efe7" opacity=".46"/>
    <circle cx="23" cy="21" r="6" fill="#fffdf5"/>
    <circle cx="40" cy="37" r="2.9" fill="#ffeecf"/>
    <path d="M24 48 q8 4 16 -1" stroke="#ffe8a8" stroke-width="2" opacity=".5" fill="none"/>
  </svg>`);
}
