/**
 * Normalize an Indian mobile number to a WhatsApp JID.
 * Accepts: 10-digit (9876543210), 0-prefixed (09876543210),
 * 91-prefixed (919876543210) or +91 with spaces/dashes.
 * Returns null for anything that is not a valid Indian mobile
 * (10 digits starting 6-9).
 */
export function normalizeIndianPhoneToJid(input: string): string | null {
  let digits = input.replace(/\D/g, '');

  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  if (!/^91[6-9]\d{9}$/.test(digits)) {
    return null;
  }
  return `${digits}@s.whatsapp.net`;
}

export function buildOtpMessage(otp: string): string {
  return `*Hotspot De Wi-Fi*\nYour login OTP is *${otp}*. Valid for 5 minutes.`;
}
