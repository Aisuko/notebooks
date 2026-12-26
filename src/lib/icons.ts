// Fixed drawings only: these strings are safe for {@html} because no data goes into them.
import type { Status } from "./shared"

export const svg = (d: string, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
export const LOGO = `<svg width="28" height="28" viewBox="0 0 30 30" aria-hidden="true"><rect x="1" y="1" width="28" height="28" rx="5" fill="var(--tile,#16191d)"/><path d="M9 22V8h2.600l7 9.500V8H21v14h-2.600l-7-9.500V22z" fill="#ffd21f"/></svg>`
export const GLYPH: Record<Status, string> = {
  queued: svg('<circle cx="12" cy="12" r="8.5" stroke-dasharray="3 4"/>', 17),
  running: svg('<circle cx="12" cy="12" r="8.5" opacity=".3"/><path class="spin" d="M12 3.500a8.500 8.500 0 0 1 8.500 8.500"/>', 17),
  done: svg('<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M7.500 12.300l3 3 6-6.300" stroke="var(--panel)" stroke-width="2.400"/>', 17),
  failed: svg('<path d="M12 2l10 10-10 10L2 12z" fill="currentColor" stroke="none"/><path d="M12 7.500v5.500M12 16.300v.1" stroke="var(--panel)" stroke-width="2.400"/>', 17),
  stopped: svg('<circle cx="12" cy="12" r="9"/><rect x="8.500" y="8.500" width="7" height="7" fill="currentColor"/>', 17),
}
export const ICON = {
  gh: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0a8 8 0 0 0-2.530 15.590c.4.070.550-.170.550-.380v-1.490c-2.230.480-2.700-.950-2.700-.950-.360-.930-.890-1.170-.890-1.170-.730-.500.050-.490.050-.490.800.060 1.230.830 1.230.830.720 1.220 1.870.870 2.330.660.070-.520.280-.870.500-1.070-1.770-.200-3.640-.890-3.640-3.950 0-.870.310-1.590.820-2.150-.080-.200-.360-1.020.080-2.120 0 0 .670-.210 2.200.820a7.600 7.600 0 0 1 4 0c1.530-1.040 2.200-.820 2.200-.820.440 1.100.160 1.920.080 2.120.510.560.820 1.270.820 2.150 0 3.070-1.870 3.750-3.650 3.950.290.250.540.730.540 1.480v2.200c0 .210.150.460.550.380A8 8 0 0 0 8 0Z"/></svg>',
  bell: svg('<path d="M6 9a6 6 0 0 1 12 0c0 6 2.500 7 2.500 7h-17S6 15 6 9M10 20h4"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 18),
  list: svg('<path d="M3 5h18M3 12h18M3 19h18"/>'),
  find: svg('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l5 5"/>', 16),
  up: svg('<path d="M6 15l6-6 6 6"/>', 14),
  down: svg('<path d="M6 9l6 6 6-6"/>', 14),
}
