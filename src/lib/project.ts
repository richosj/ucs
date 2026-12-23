export const PROJECT_TYPES = [
  "WEB SITE", "RESPONSIVE WEB", "WEB SERVICE", "SYSTEM", "APP",
] as const;

export const IMAGE_FIELDS = ["img", "bg", "main", "sub", "tp", "tpm"] as const;

export type Project = {
  id: string;
  y: string;
  nm: string;
  cl: string;
  ty: string;
  dt: string;
  dc: string;
  sn: string;
  url: string;
  vurl: string;
} & Record<(typeof IMAGE_FIELDS)[number], string>;

// The archive also contains bare hostnames, including some with a port.
export function projectUrl(input: string): string {
  const value = input.trim();
  if (!value || /[\s\\]/.test(value) || value.startsWith("/")) return "";
  const hasScheme = /^https?:\/\//i.test(value);
  if (!hasScheme && !/^[^/:?#]+\.[^/:?#]+(?::\d+)?(?:[/?#]|$)/.test(value)) return "";
  try {
    const url = new URL(hasScheme ? value : "https://" + value);
    if (url.username || url.password || !["https:", "http:"].includes(url.protocol)) return "";
    return url.href;
  } catch {
    return "";
  }
}

export const uploadFilePattern = /^[a-f0-9-]{36}\.(?:jpg|png|webp|gif)$/;

export function imageUrl(input: string): string {
  const value = input.trim();
  if (value.startsWith("/ucs/uploads/")) {
    return uploadFilePattern.test(value.slice("/ucs/uploads/".length)) ? value : "";
  }
  if (/^https?:\/\//i.test(value)) return projectUrl(value);
  const name = value.replace(/^\/ucs\/images\/db\//, "");
  if (!name || name === "." || name === ".." || /[\\/:?#]/.test(name)) return "";
  return "https://ucs.all4land.com/ucs/images/db/" + encodeURIComponent(name);
}
