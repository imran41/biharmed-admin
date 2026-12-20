export function isTelemedicineEnabled(): boolean {
  return process.env.FEATURE_TELEMEDICINE === "true";
}
