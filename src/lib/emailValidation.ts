const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "tempmail.com",
  "temp-mail.org",
  "guerrillamail.com",
  "10minutemail.com",
  "yopmail.com",
  "sharklasers.com",
  "trashmail.com",
  "throwawaymail.com",
  "fakeinbox.com",
  "dispostable.com",
  "getnada.com"
]);

const STRICT_EMAIL_RE =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

export function validateEmailFormat(rawEmail: string): { valid: boolean; reason?: string } {
  const email = String(rawEmail || "").trim().toLowerCase();
  if (!email || email.length > 160 || !STRICT_EMAIL_RE.test(email)) {
    return { valid: false, reason: "Please enter a valid email address." };
  }

  const [local, domain] = email.split("@");
  if (!local || !domain || local.length > 64) {
    return { valid: false, reason: "Please enter a valid email address." };
  }

  const labels = domain.split(".");
  const tld = labels[labels.length - 1];
  const sld = labels[labels.length - 2];
  if (!sld || sld.length < 1 || !tld || tld.length < 2) {
    return { valid: false, reason: "Please enter a valid email address." };
  }

  const rootDomain = labels.slice(-2).join(".");
  if (DISPOSABLE_DOMAINS.has(domain) || DISPOSABLE_DOMAINS.has(rootDomain)) {
    return { valid: false, reason: "Disposable email addresses are not allowed. Please enter a valid email address." };
  }

  return { valid: true };
}

