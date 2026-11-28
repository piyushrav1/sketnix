const COMMON_WEAK = new Set([
  "password123!",
  "password@123",
  "qwerty@123",
  "admin@123",
  "welcome@123",
  "sketnix@123",
  "letmein@123",
  "12345678@a"
]);

export function validatePasswordStrength(password: string, email?: string) {
  const pw = String(password || "");
  const checks = {
    length: pw.length >= 8 && pw.length <= 128,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /[0-9]/.test(pw),
    special: /[^A-Za-z0-9\s]/.test(pw),
    noSpaces: !/\s/.test(pw)
  };

  const passedCount = [checks.length, checks.upper, checks.lower, checks.number, checks.special].filter(Boolean).length;
  const score = pw.length === 0 ? 0 : Math.min(4, Math.max(1, passedCount - 1));
  const label = score <= 1 ? "Weak" : score === 2 ? "Fair" : score === 3 ? "Good" : "Strong";

  if (!checks.length) {
    return { valid: false, score, label, checks, reason: "Password must be between 8 and 128 characters." };
  }
  if (!checks.noSpaces) {
    return { valid: false, score, label, checks, reason: "Password cannot contain spaces." };
  }
  if (!checks.upper || !checks.lower || !checks.number || !checks.special) {
    return {
      valid: false,
      score,
      label,
      checks,
      reason: "Password must include uppercase, lowercase, a number, and a special character."
    };
  }

  const lowerPw = pw.toLowerCase();
  if (COMMON_WEAK.has(lowerPw)) {
    return { valid: false, score: 1, label: "Weak", checks, reason: "This password is too common. Choose a more unique password." };
  }

  const emailLocal = String(email || "").trim().toLowerCase().split("@")[0];
  if (emailLocal && emailLocal.length >= 4 && lowerPw.includes(emailLocal)) {
    return { valid: false, score: 1, label: "Weak", checks, reason: "Password should not contain your email address." };
  }

  return { valid: true, score: 4, label: "Strong", checks };
}

