// Little drawings of the camera / phone / film roll behind each Gavvy Cam look.
// <LookDefs /> goes on the page once; <LookIcon id="gold" /> draws one.

const can = (id, body, band, text, ink, cap = '#1a1a1a', extra = '') => `
<symbol id="look-${id}" viewBox="0 0 56 46">
  <rect x="22" y="2" width="12" height="5" rx="1" fill="${cap}"/>
  <rect x="16" y="7" width="24" height="33" rx="3" fill="${body}" stroke="rgba(0,0,0,.45)"/>
  <rect x="16" y="15" width="24" height="12" fill="${band}"/>
  <text x="28" y="23.6" text-anchor="middle" font-size="${text.length > 3 ? 6 : 7}" font-weight="700" font-family="sans-serif" fill="${ink}">${text}</text>
  <rect x="16" y="38" width="24" height="5" rx="1" fill="${cap}"/>
  <path d="M40 30h10v6H40" fill="#2a221c"/>${extra}
</symbol>`

const DEFS = `
<linearGradient id="look-ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".46" stop-color="#b5afac"/><stop offset=".54" stop-color="#f4f0ee"/><stop offset="1" stop-color="#7a7270"/></linearGradient>
<linearGradient id="look-gd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a6420"/><stop offset=".4" stop-color="#f0c766"/><stop offset="1" stop-color="#7a561a"/></linearGradient>
<linearGradient id="look-bw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#555"/><stop offset=".4" stop-color="#eee"/><stop offset="1" stop-color="#444"/></linearGradient>
<linearGradient id="look-pa" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b98e7c"/><stop offset=".4" stop-color="#f7dccd"/><stop offset="1" stop-color="#a77d6c"/></linearGradient>
<linearGradient id="look-ci" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0d2b30"/><stop offset=".4" stop-color="#3f8a92"/><stop offset="1" stop-color="#0b2226"/></linearGradient>
<linearGradient id="look-gr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1e4a26"/><stop offset=".4" stop-color="#5fb26d"/><stop offset="1" stop-color="#173a1e"/></linearGradient>
<linearGradient id="look-ex" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a4232"/><stop offset=".4" stop-color="#b08b6c"/><stop offset="1" stop-color="#4a3628"/></linearGradient>
<linearGradient id="look-mx" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1b2a78"/><stop offset=".4" stop-color="#5a76dd"/><stop offset="1" stop-color="#16205a"/></linearGradient>
<linearGradient id="look-po" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6f6290"/><stop offset=".4" stop-color="#cbbfe3"/><stop offset="1" stop-color="#5f5380"/></linearGradient>
<linearGradient id="look-vi" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d0f16"/><stop offset=".4" stop-color="#ee4b45"/><stop offset="1" stop-color="#6b0c12"/></linearGradient>
<linearGradient id="look-sl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#14566e"/><stop offset=".4" stop-color="#5cc3e2"/><stop offset="1" stop-color="#114759"/></linearGradient>
<linearGradient id="look-sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2c30"/><stop offset=".5" stop-color="#4a4a50"/><stop offset="1" stop-color="#1c1c20"/></linearGradient>
<linearGradient id="look-bl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe8f2"/><stop offset=".5" stop-color="#8fa3b8"/><stop offset="1" stop-color="#c9d6e4"/></linearGradient>

<symbol id="look-none" viewBox="0 0 56 46"><circle cx="28" cy="23" r="15" fill="none" stroke="#F4F0EE" stroke-width="2.8"/><path d="M17 34l22-22" fill="none" stroke="#F4F0EE" stroke-width="2.8" stroke-linecap="round"/></symbol>
<symbol id="look-4s" viewBox="0 0 56 46"><rect x="17" y="3" width="22" height="40" rx="4" fill="#f2efea" stroke="#9a928f"/><circle cx="23" cy="10" r="3.2" fill="#111" stroke="#666"/><circle cx="23" cy="10" r="1.2" fill="#2a3550"/><circle cx="29" cy="10" r="1" fill="#d8c79a"/><path d="M26 26c0-2 3-2.5 3-.5 0 1.5-2 2-3 3" stroke="#bbb" fill="none" stroke-width=".8"/></symbol>
<symbol id="look-xs" viewBox="0 0 56 46"><rect x="16" y="3" width="24" height="40" rx="5" fill="url(#look-sp)" stroke="#9a928f" stroke-width="1.4"/><rect x="19" y="6" width="7" height="13" rx="3.5" fill="#0c0c0e" stroke="#555"/><circle cx="22.5" cy="9.5" r="2" fill="#1d2840" stroke="#777" stroke-width=".6"/><circle cx="22.5" cy="15.5" r="2" fill="#1d2840" stroke="#777" stroke-width=".6"/><circle cx="29" cy="9" r=".9" fill="#e8d9a8"/></symbol>
<symbol id="look-six" viewBox="0 0 56 46"><rect x="17" y="2" width="22" height="42" rx="5.5" fill="#d9d8d6" stroke="#8d8885"/><path d="M17 8h22M17 38h22" stroke="#aaa6a3" stroke-width="1"/><circle cx="22" cy="5.6" r="1.9" fill="#111" stroke="#666" stroke-width=".6"/><circle cx="26.5" cy="5.6" r=".8" fill="#d8c79a"/><rect x="24" y="18" width="8" height="8" rx="4" fill="#b9b5b2"/></symbol>
<symbol id="look-compact08" viewBox="0 0 56 46"><rect x="6" y="10" width="44" height="28" rx="4" fill="url(#look-sp)" stroke="#77727c"/><rect x="6" y="15" width="44" height="2" fill="#a8121a"/><circle cx="33" cy="26" r="9" fill="#17171a" stroke="#b5afac" stroke-width="1.6"/><circle cx="33" cy="26" r="4.6" fill="#28325a"/><circle cx="31" cy="24" r="1.3" fill="#9db0dc"/><rect x="11" y="20" width="8" height="4" rx="1" fill="#f4f2e8"/><rect x="12" y="7" width="9" height="3" rx="1" fill="#4a4a50"/><text x="11" y="34" font-size="4" font-family="monospace" fill="#b5afac">12 MP</text></symbol>
<symbol id="look-early" viewBox="0 0 56 46"><path d="M6 12h30l3-3h9q3 0 3 3v24q0 3-3 3H9q-3 0-3-3z" fill="#cfcac2" stroke="#6a6260"/><path d="M39 9h9q3 0 3 3v24q0 3-3 3h-9z" fill="#55504e"/><circle cx="25" cy="26" r="9.5" fill="#2a2525" stroke="#8d8583" stroke-width="2"/><circle cx="25" cy="26" r="4.4" fill="#0d1018"/><rect x="10" y="14" width="7" height="4" rx="1" fill="#f4f2e8" stroke="#888"/><rect x="20" y="13" width="6" height="3" rx="1" fill="#26334a"/><text x="41" y="35" font-size="4" font-family="monospace" fill="#ddd">1.3</text></symbol>
<symbol id="look-dv" viewBox="0 0 56 46"><rect x="13" y="14" width="30" height="21" rx="4" fill="url(#look-ch)" stroke="#6a6260"/><rect x="4" y="17" width="11" height="14" rx="2" fill="#26262a" stroke="#777"/><circle cx="6" cy="24" r="4.4" fill="#0d1018" stroke="#888"/><rect x="38" y="9" width="12" height="7" rx="2" fill="#3a3a40"/><rect x="20" y="18" width="16" height="10" rx="1.5" fill="#1b1f28"/><circle cx="24.5" cy="23" r="2" fill="none" stroke="#b5afac"/><circle cx="31.5" cy="23" r="2" fill="none" stroke="#b5afac"/><text x="21" y="33" font-size="4" font-weight="700" font-family="sans-serif" fill="#444">DV</text><circle cx="40" cy="31" r="1.4" fill="#e33"/></symbol>
<symbol id="look-flip" viewBox="0 0 56 46"><rect x="18" y="2" width="20" height="20" rx="3" fill="url(#look-ch)" stroke="#6a6260"/><rect x="22" y="6" width="12" height="9" rx="1.5" fill="#1a2a30" stroke="#444"/><rect x="18" y="22" width="20" height="3" fill="#4a4442"/><rect x="18" y="25" width="20" height="19" rx="3" fill="url(#look-ch)" stroke="#6a6260"/><circle cx="28" cy="32" r="2.5" fill="#222"/><path d="M22 38h12M22 41h12" stroke="#8a8280" stroke-width="1"/></symbol>
<symbol id="look-vga" viewBox="0 0 56 46"><rect x="19" y="2" width="18" height="42" rx="6" fill="#2b3a4a" stroke="#6f8296"/><rect x="22" y="7" width="12" height="11" rx="1" fill="#9fc27a" stroke="#1a2430"/><g fill="#d8dde3"><rect x="22" y="22" width="3.4" height="2.4" rx=".8"/><rect x="26.3" y="22" width="3.4" height="2.4" rx=".8"/><rect x="30.6" y="22" width="3.4" height="2.4" rx=".8"/><rect x="22" y="26" width="3.4" height="2.4" rx=".8"/><rect x="26.3" y="26" width="3.4" height="2.4" rx=".8"/><rect x="30.6" y="26" width="3.4" height="2.4" rx=".8"/><rect x="22" y="30" width="3.4" height="2.4" rx=".8"/><rect x="26.3" y="30" width="3.4" height="2.4" rx=".8"/><rect x="30.6" y="30" width="3.4" height="2.4" rx=".8"/><rect x="22" y="34" width="3.4" height="2.4" rx=".8"/><rect x="26.3" y="34" width="3.4" height="2.4" rx=".8"/><rect x="30.6" y="34" width="3.4" height="2.4" rx=".8"/></g></symbol>
<symbol id="look-digicam" viewBox="0 0 56 46"><rect x="5" y="11" width="46" height="28" rx="5" fill="url(#look-ch)" stroke="#6a6260"/><circle cx="31" cy="25" r="10" fill="#2a2525" stroke="#8d8583" stroke-width="2"/><circle cx="31" cy="25" r="5.5" fill="#0d1018"/><circle cx="29" cy="23" r="1.6" fill="#7b8db8"/><rect x="9" y="15" width="8" height="5" rx="1" fill="#f4f2e8" stroke="#888"/><rect x="38" y="8" width="8" height="3" rx="1" fill="#9a9290"/><text x="9" y="35" font-size="4" font-family="monospace" fill="#555">CCD 5.0</text></symbol>
<symbol id="look-cyber" viewBox="0 0 56 46"><rect x="4" y="12" width="48" height="24" rx="3" fill="url(#look-bl)" stroke="#5d6f82"/><circle cx="12" cy="19" r="5" fill="#1b1f28" stroke="#c9d3de" stroke-width="1.2"/><circle cx="12" cy="19" r="2.2" fill="#3a5a96"/><rect x="21" y="16" width="9" height="4" rx="1" fill="#f6f8fb" stroke="#7d8da0"/><path d="M34 31h14" stroke="#5d6f82" stroke-width="1"/><text x="34" y="29" font-size="4.4" font-weight="700" font-family="sans-serif" fill="#2c3e57">CYBER</text><rect x="40" y="9" width="7" height="3" rx="1" fill="#8fa3b8"/></symbol>
<symbol id="look-party" viewBox="0 0 56 46"><circle cx="17" cy="15" r="10" fill="rgba(255,240,200,.35)"/><rect x="6" y="12" width="44" height="26" rx="5" fill="#1f1d22" stroke="#4d4a52"/><rect x="9" y="15" width="12" height="7" rx="1.5" fill="#fff8e2" stroke="#ffd96a"/><circle cx="33" cy="26" r="8" fill="#0c0c0e" stroke="#77727c" stroke-width="1.6"/><circle cx="33" cy="26" r="3.6" fill="#28325a"/><circle cx="45" cy="17" r="1.4" fill="#e33"/><path d="M15 6l2 4M9 8l3 3M21 7l-1 4" stroke="#ffd96a" stroke-width="1.2" stroke-linecap="round"/></symbol>
<symbol id="look-night" viewBox="0 0 56 46"><rect x="16" y="12" width="34" height="22" rx="4" fill="#222" stroke="#4a4444"/><rect x="4" y="15" width="14" height="16" rx="2" fill="#1a1a1a" stroke="#4a4444"/><circle cx="6" cy="23" r="5" fill="#0c0f0c" stroke="#555"/><circle cx="6" cy="23" r="2" fill="#2f6"/><rect x="34" y="6" width="12" height="6" rx="1" fill="#333"/><circle cx="44" cy="18" r="1.5" fill="#e33"/><text x="22" y="30" font-size="5" font-family="monospace" fill="#8fcb9f">NIGHT</text></symbol>
<symbol id="look-disposable" viewBox="0 0 56 46"><rect x="5" y="10" width="46" height="28" rx="3" fill="#f2c21b" stroke="#6b5400"/><rect x="5" y="10" width="46" height="9" rx="3" fill="#161616"/><rect x="10" y="12" width="9" height="5" rx="1" fill="#5d7aa0" stroke="#999"/><rect x="38" y="12" width="9" height="5" fill="#fff" opacity=".85"/><circle cx="28" cy="28" r="6.5" fill="#161616"/><circle cx="28" cy="28" r="3" fill="#2b3850"/><text x="9" y="35" font-size="4.5" font-weight="700" font-family="sans-serif" fill="#161616">27 EXP</text></symbol>
<symbol id="look-polaroid" viewBox="0 0 56 46"><path d="M8 14h40v26H8z" fill="#efebe4" stroke="#8a8480"/><path d="M12 6h32l4 8H8z" fill="#dcd6ce" stroke="#8a8480"/><rect x="8" y="34" width="40" height="6" fill="#1a1a1a"/><g stroke-width="2.4"><path d="M25 14v20" stroke="#e33b2e"/><path d="M27.5 14v20" stroke="#f39a1d"/><path d="M30 14v20" stroke="#f6d32a"/><path d="M32.5 14v20" stroke="#3aa655"/><path d="M35 14v20" stroke="#2b7fd0"/></g><circle cx="17" cy="23" r="6.5" fill="#1a1a1a" stroke="#666"/><circle cx="17" cy="23" r="2.8" fill="#283350"/><rect x="38" y="8" width="6" height="4" fill="#222"/></symbol>
${can('gold', 'url(#look-gd)', '#b31c1c', '200', '#ffd36b')}
${can('max400', 'url(#look-mx)', '#ffd23a', '400', '#1d2a6b', '#16204a')}
${can('portrait160', 'url(#look-po)', '#f6efe9', '160', '#6a5a86', '#2a2433')}
${can('vivid100', 'url(#look-vi)', '#f4f0ee', '100', '#a8121a', '#2a0a0c')}
${can('slide100', 'url(#look-sl)', '#f4f0ee', '100', '#1c6a86', '#0c2530')}
${can('monopush', 'url(#look-sp)', '#de2a31', '1600', '#fff', '#050505')}
${can('mono', 'url(#look-bw)', '#111', '400', '#fff', '#111')}
${can('pastel', 'url(#look-pa)', '#fff4ec', '400', '#c46a7a', '#3a2a2a')}
${can('cine', 'url(#look-ci)', '#0a1416', '800T', '#ffb46b', '#0a1416')}
${can('green', 'url(#look-gr)', '#f2f2ee', '400', '#1f7a35', '#102a16')}
${can('expired', 'url(#look-ex)', '#6b2a3a', 'EXP', '#f2c9a0', '#2a1e16', '<path d="M18 9l4 5M34 30l4 4M19 33l3-2" stroke="#3a2618" stroke-width=".8"/>')}
`

export function LookDefs() {
  return <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs dangerouslySetInnerHTML={{ __html: DEFS }} /></svg>
}

export function LookIcon({ id }) {
  return <svg className="look-ic" viewBox="0 0 56 46" aria-hidden="true"><use href={`#look-${id}`} /></svg>
}
