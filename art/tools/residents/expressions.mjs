// Each pair of eyes is drawn in portrait space. The last three measures
// control the smile width, rise at the corners, and asymmetry.
import { readFileSync } from 'node:fs';
const expressions = JSON.parse(readFileSync(new URL('../../../src/render/fx/portraitLayout.json',import.meta.url),'utf8'));

export function expression(role, hair) {
  const [spacing,open,vertical,w,rise,tilt]=expressions[role];
  const warden=role==='alder'||role==='rowan';
  const elder=!warden && open<.85 && !['monk','suds','brother_rake'].includes(role);
  const light=['honey_pepe','herder_brindle','villager'].includes(role);
  const dark=['ferro_boatman','porter','knotwell','guard','ice_fisher_a'].includes(role);
  const brow=role==='alder'?'2b1e21':elder?'d9c1a4':light?'99532b':hair;
  const freckles=['rowan','honey_pepe','herder_brindle','dock_kid_a','child','villager','tuck'].includes(role);
  const ink=dark?'#431f21':'#853d31';
  const tiltLid=({alder:6,rowan:4,guard:9,ice_fisher_a:7,old_rook:6,miss_quill:-6,shopper:-5,suds:4})[role]??0;
  const eyeColor=role==='rowan'?'#54847c':['miss_quill','dock_kid_b','villager'].includes(role)?'#4a7570':light?'#a6662a':elder?'#59615b':'#834029';
  const lid='M-33 10 Q-23 -32 2 -30 Q26 -31 33 5 Q27 24 -1 25 Q-26 23 -33 10Z';
  const eyes=[-1,1].map(s=>`
    <g transform="translate(${210+s*spacing} ${119+vertical}) scale(${s} 1)">
      <ellipse cx="16" cy="56" rx="78" ry="45" fill="url(#blush)"/>
      ${freckles?`<g fill="${ink}" opacity=".52"><circle cx="16" cy="54" r="3.6"/><circle cx="35" cy="48" r="3"/><circle cx="47" cy="61" r="2.6"/><circle cx="-4" cy="47" r="2.5"/></g>`:''}
      <g transform="rotate(${-tiltLid}) scale(1 ${open})">
        <path d="${lid}" fill="#fff1d9"/>
        <g clip-path="url(#eye)">
          <ellipse cx="-3" cy="-3" rx="25" ry="31" fill="url(#iris)" stroke="#422020" stroke-width="3"/>
          <ellipse cx="-3" cy="-6" rx="16" ry="23" fill="#2c1920"/>
          <circle cx="${-3-s*10}" cy="-14" r="6.7" fill="#fffae7"/>
          <circle cx="${-3+s*9}" cy="12" r="2.9" fill="#ffd990" opacity=".85"/>
        </g>
        <path d="M-34 11 C-26 -38 21 -52 34 -4 L40 -9 Q40 -1 32 5 C19 -39 -17 -31 -34 11Z" fill="#462226"/>
      </g>
      <g transform="${warden?'translate(0 10) rotate(-6 0 -55) scale(1.12 1)':''}">
      <path transform="translate(0 ${-42-15*open-s*tilt*.6})" d="M-34 2 Q-6 -18 35 4 Q8 -1 -28 12 Q-39 15 -34 2" fill="#6d3524" opacity=".55"/>
      <path transform="translate(0 ${-45-15*open-s*tilt*.6})" d="M-34 2 Q-4 -19 35 4 Q8 -1 -28 12 Q-39 15 -34 2" fill="#${brow}"/>
      </g>
      ${elder?'<path d="M25 25 q12 -1 17 -9 M33 30 l10 -4" stroke="#954629" opacity=".55" stroke-width="3" fill="none"/>':''}
    </g>`).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="420" height="312">
    <defs>
      <clipPath id="eye"><path d="${lid}"/></clipPath>
      <linearGradient id="iris" x2="0%" y2="100%"><stop stop-color="#311920"/><stop offset=".58" stop-color="#522824"/><stop offset="1" stop-color="${eyeColor}"/></linearGradient>
      <radialGradient id="blush"><stop stop-color="#e65035" stop-opacity="${warden?.13:dark?.18:.32}"/><stop offset="1" stop-color="#ee5138" stop-opacity="0"/></radialGradient>
    </defs>
    ${eyes}
    <ellipse cx="210" cy="178" rx="42" ry="30" fill="url(#blush)"/>
    <ellipse cx="204" cy="170" rx="9" ry="4.5" fill="#ffedbc" opacity="${dark?.31:.48}"/>
    <path d="M193 189 Q210 199 227 188 Q212 206 193 189" fill="${ink}" opacity=".54"/>
    <g transform="translate(210 230) scale(1.09 .79)">
      <path d="M${-w} ${-rise+tilt} Q0 ${rise} ${w} ${-rise-tilt} Q2 ${rise+14} ${-w} ${-rise+tilt}" fill="${ink}" stroke="${ink}" stroke-width="3.5" stroke-linejoin="round"/>
      <ellipse cx="0" cy="14" rx="14" ry="3" fill="#ffce9c" opacity=".22"/>
    </g>
  </svg>`);
}
