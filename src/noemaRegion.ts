// Where Noema is offered. It runs on Gemini's unpaid service, which Google's terms do not allow for apps offered to
// people in the European Economic Area, Switzerland or the United Kingdom. The Worker refuses before anything is read
// or sent; the app only hides what would be refused.

/** The EEA with the places that are part of the EU under their own code (French overseas regions, Åland), CH and GB. */
const NOT_OFFERED = new Set(
  (
    'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE ' +
    'IS LI NO CH GB AX GF GP MF MQ RE YT'
  ).split(' '),
)

export const NOT_HERE = 'Noema isn’t available in your region.'

/** The Worker's own word for the country, on requests it has rebuilt. Always set by the Worker, never by the caller. */
export const PLACE_HEADER = 'x-noesis-place'

/** Cloudflare's country for the connection: "XX" when it does not know, empty when not on Cloudflare (local tests). */
export function countryOf(request: Request): string {
  const cf = (request as Request & { cf?: { country?: unknown } }).cf
  if (!cf) return ''
  return typeof cf.country === 'string' && cf.country ? cf.country.toUpperCase() : 'XX'
}

/** Unknown places and Tor ("T1") are refused too: they may be one of the above. */
export function noemaOffered(request: Request): boolean {
  const place = countryOf(request) || (request.headers.get(PLACE_HEADER) ?? '')
  return place !== 'XX' && place !== 'T1' && !NOT_OFFERED.has(place)
}
