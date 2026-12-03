import "server-only";

/**
 * The e-waybill sheet (and, behind it, the RS.ge integration) is a lab feature: the client version of 202 does not show it.
 * It is off unless `WAYBILL_ENABLED=1`. The AI assistant has its own switch, `voiceOrderEnabled()` (`VOICE_ORDER_ENABLED`).
 * Client deployment: neither is set. Lab deployment: both are set. See docs/editions.md.
 */
export function waybillEnabled(): boolean {
  return process.env.WAYBILL_ENABLED === "1";
}
