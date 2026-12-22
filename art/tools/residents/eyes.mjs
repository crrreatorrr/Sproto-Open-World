// A limbal ring, radiating iris, reflected sky and a pair of catchlights.
// Each animal samples this corner through a convex cap on the head.
export function eye(id) {
  if (!['bee','hen','pigeon','crow','gull','duck','egret','eagle'].includes(id)) return portraitEye(id);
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

// Paint the eyelid and the corneal reflection into the same 64 px island.
// The dark lash follows the lid even when the cap is reduced to a few faces.
function portraitEye(id) {
  const cat=id==='cat', water=['canal_fish','salmon','jump_fish','koi','frog'].includes(id);
  const [edge,iris,light] = cat ? ['313d21','78a342','e4f07a']
    : water ? ['674325','c68d33','ffe6a0']
    : id==='glow_snail' ? ['1c3b40','458387','c7efc3']
    : id==='snow_hare' ? ['432b2c','914835','ffaa75']
    : ['442125','995027','ffbb60'];
  const pupil = cat ? [11.5,17.8] : water ? [15,15.5] :
    ['goat','sheep','lost_lamb'].includes(id) ? [18.8,13.7] : [17.8,18.5];
  const strokes=Array.from({length:50},(_,i)=>
    '<path d="M32 54 l'+(.19+(i%4)*.33)+' -'+(3+i%6)+'" transform="rotate('+i*7.2+' 32 32)"/>').join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">
    <defs>
      <linearGradient id="glass" x2="0" y2="1">
        <stop stop-color="#302b38"/><stop offset=".37" stop-color="#${edge}"/>
        <stop offset=".75" stop-color="#${iris}"/><stop offset="1" stop-color="#${light}"/>
      </linearGradient>
      <linearGradient id="sky" x2=".15" y2="1">
        <stop stop-color="#adcce0" stop-opacity=".65"/>
        <stop offset="1" stop-color="#cbb8e2" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="lid" x2="0" y2="1">
        <stop stop-color="#422622"/><stop offset=".6" stop-color="#26171c"/>
        <stop offset="1" stop-color="#99624a"/>
      </linearGradient>
    </defs>
    <rect width="64" height="64" fill="url(#lid)"/>
    <path d="M3 32 Q10 3 32 4 Q55 5 61 31 Q55 56 32 58 Q9 56 3 32" fill="#1e1317"/>
    <circle cx="32" cy="33" r="22.5" fill="url(#glass)"/>
    <g stroke="#ffe1a6" opacity=".24" stroke-width="1.1">${strokes}</g>
    <ellipse cx="32" cy="31" rx="${pupil[0]}" ry="${pupil[1]}" fill="#160f18"/>
    <path d="M9 27 Q17 7 32 8 Q49 9 56 27 Q38 41 9 27" fill="url(#sky)"/>
    <path d="M10 22 Q31 -2 53 21 Q31 7 10 22" opacity=".38" fill="#fff8e6"/>
    <ellipse cx="23" cy="21" rx="6" ry="5.5" fill="#fffef6"/>
    <circle cx="43.5" cy="39" r="2.5" fill="#fff0bf"/>
    <path d="M30 53 Q42 54 48 45" stroke="#fff1b0" stroke-width="1.7" opacity=".55" fill="none"/>
    <path d="M12 48 Q33 69 53 46 Q36 72 12 48" fill="#ffc9a2" opacity=".68"/>
  </svg>`);
}
