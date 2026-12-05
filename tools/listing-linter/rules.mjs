// Listing linter rules — each rule names the failure it prevents.
//
// Grounding:
//  - WEBSITE_NOT_SOCIAL is the Paper Moon rejection (QC audit #13,
//    2026-10-27): the listing's "website" field held an X profile, which
//    is not a website; the dApp Store rejected the listing. Any social
//    profile URL in a website-class field fails, in every title, forever.
//  - The remaining FAIL rules are required-field/shape checks for the
//    Solana dApp Store listing manifest this kit stamps (see
//    templates/title-skeleton/listing.json). WARN rules are estate
//    policy: they advise, they do not block.

export const SOCIAL_HOSTS = [
  "x.com",
  "twitter.com",
  "t.me",
  "telegram.me",
  "discord.com",
  "discord.gg",
  "instagram.com",
  "facebook.com",
  "fb.com",
  "tiktok.com",
  "youtube.com",
  "youtu.be",
  "linkedin.com",
  "github.com",
  "medium.com",
  "substack.com",
];

export const CATEGORIES = [
  "games",
  "finance",
  "defi",
  "nfts",
  "collectibles",
  "entertainment",
  "social",
  "productivity",
  "utilities",
  "developer-tools",
  "music",
  "art",
  "sports",
  "other",
];

function isAbsoluteHttpUrl(value) {
  if (typeof value !== "string") return false;
  try {
    const u = new URL(value);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
  } catch {
    return false;
  }
}

function hostOf(value) {
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function isSocialUrl(value) {
  const host = hostOf(value);
  return SOCIAL_HOSTS.some((h) => host === h || host.endsWith("." + h));
}

// Each rule: { id, level: "FAIL" | "WARN", check(listing, ctx) -> string | null }
// check returns a plain-language problem statement, or null when the rule passes.
// ctx = { fileExists(relPath), imageSize(relPath) -> {width,height,format} | null }
export const RULES = [
  {
    id: "APP_NAME_PRESENT",
    level: "FAIL",
    prevents: "A listing submitted with a missing/blank app name is rejected at intake.",
    check: (l) =>
      typeof l.app_name === "string" && l.app_name.trim().length > 0
        ? null
        : "app_name is missing or blank.",
  },
  {
    id: "PACKAGE_SHAPE",
    level: "FAIL",
    prevents: "A malformed package name desyncs the listing from the APK the lineage pin verified.",
    check: (l) =>
      typeof l.package_name === "string" &&
      /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(l.package_name)
        ? null
        : `package_name '${l.package_name}' is not a valid reverse-domain package name.`,
  },
  {
    id: "CATEGORY_KNOWN",
    level: "FAIL",
    prevents: "An unknown category string is rejected by the store's intake validation.",
    check: (l) =>
      CATEGORIES.includes(l.category)
        ? null
        : `category '${l.category}' is not a recognised dApp Store category (${CATEGORIES.join(", ")}).`,
  },
  {
    id: "SHORT_DESCRIPTION_PRESENT",
    level: "FAIL",
    prevents: "A missing short description fails store intake.",
    check: (l) =>
      typeof l.short_description === "string" && l.short_description.trim().length >= 10
        ? null
        : "short_description is missing or under 10 characters.",
  },
  {
    id: "LONG_DESCRIPTION_PRESENT",
    level: "FAIL",
    prevents: "A missing long description fails store intake.",
    check: (l) =>
      typeof l.long_description === "string" && l.long_description.trim().length >= 50
        ? null
        : "long_description is missing or under 50 characters.",
  },
  {
    id: "WEBSITE_IS_A_WEBSITE",
    level: "FAIL",
    prevents:
      "QC audit #13 — Paper Moon rejected: the website field held an X profile, which is not a website.",
    check: (l) => {
      if (!isAbsoluteHttpUrl(l.website))
        return `website '${l.website}' is not an absolute http(s) URL.`;
      if (isSocialUrl(l.website))
        return `website '${l.website}' is a social-media profile, not a website. This exact defect got Paper Moon rejected on 2026-10-27 (QC audit #13). Put the product's real website here; socials belong in social links, not the website field.`;
      return null;
    },
  },
  {
    id: "PRIVACY_POLICY_REAL",
    level: "FAIL",
    prevents:
      "A privacy-policy link that is a social profile or a dead shape fails store review (same class as QC audit #13).",
    check: (l) => {
      if (l.privacy_policy_url == null) return null; // optional field; absence is a WARN below
      if (!isAbsoluteHttpUrl(l.privacy_policy_url))
        return `privacy_policy_url '${l.privacy_policy_url}' is not an absolute http(s) URL.`;
      if (isSocialUrl(l.privacy_policy_url))
        return `privacy_policy_url '${l.privacy_policy_url}' is a social-media profile, not a policy page.`;
      return null;
    },
  },
  {
    id: "PRIVACY_POLICY_PRESENT",
    level: "WARN",
    prevents: "Store reviewers look for a privacy policy; shipping without one invites a review round-trip.",
    check: (l) => (l.privacy_policy_url == null ? "privacy_policy_url is not set." : null),
  },
  {
    id: "ICON_EXISTS_AND_512",
    level: "FAIL",
    prevents: "A missing or wrong-sized store icon fails intake; the dApp Store icon spec is 512x512 PNG.",
    check: (l, ctx) => {
      if (typeof l.icon !== "string" || !l.icon)
        return "icon path is missing from the listing.";
      const img = ctx.imageInfo(l.icon);
      if (!img) return `icon file '${l.icon}' does not exist or is not a readable image.`;
      if (img.format !== "png")
        return `icon '${l.icon}' is ${img.format}, not PNG.`;
      if (img.width !== 512 || img.height !== 512)
        return `icon '${l.icon}' is ${img.width}x${img.height}, not 512x512.`;
      return null;
    },
  },
  {
    id: "SCREENSHOTS_PRESENT_AND_VALID",
    level: "FAIL",
    prevents: "A listing with no screenshots, or screenshot files that do not exist, fails intake.",
    check: (l, ctx) => {
      if (!Array.isArray(l.screenshots) || l.screenshots.length === 0)
        return "screenshots list is empty — at least one screenshot is required.";
      for (const shot of l.screenshots) {
        const img = ctx.imageInfo(shot);
        if (!img) return `screenshot '${shot}' does not exist or is not a readable image.`;
        if (img.width < 720 || img.height < 720)
          return `screenshot '${shot}' is ${img.width}x${img.height} — under the 720px minimum dimension.`;
      }
      return null;
    },
  },
  {
    id: "SCREENSHOTS_FOUR_OR_MORE",
    level: "WARN",
    prevents: "Thin screenshot sets convert poorly and draw reviewer questions; the store showcases up to 4+.",
    check: (l) =>
      Array.isArray(l.screenshots) && l.screenshots.length >= 4
        ? null
        : `only ${Array.isArray(l.screenshots) ? l.screenshots.length : 0} screenshot(s) — 4 or more recommended.`,
  },
  {
    id: "MEDIA_MATCHES_PINNED_BUILD",
    level: "FAIL",
    prevents:
      "Listing media that did not come from the pinned build — a screenshot of a different build than the one the lineage pin armed is the wrong-lineage failure (QC audit #7/#8) in media form. Active only when a ship-canon.json is supplied (--canon); the canon's media hashes are the pinned build's media, and the listing's files must hash to them.",
    check: (l, ctx) => {
      if (!ctx.canon || !Array.isArray(ctx.canon.media)) return null; // no canon supplied — the rule is inert
      const pinned = new Map(ctx.canon.media.map((m) => [m.path, m.sha256]));
      for (const rel of [l.icon, ...(Array.isArray(l.screenshots) ? l.screenshots : [])]) {
        if (typeof rel !== "string" || !pinned.has(rel)) continue;
        const actual = ctx.sha256File(rel);
        if (!actual)
          return `listing media '${rel}' is pinned in the canon but cannot be read — its bytes cannot be proven to be the pinned build's.`;
        if (actual.toLowerCase() !== String(pinned.get(rel)).toLowerCase())
          return `listing media '${rel}' hashes to ${actual}, but the canon record pins ${pinned.get(rel)} for the armed build. This file did not come from the pinned build — media lineage is build lineage.`;
      }
      return null;
    },
  },
  {
    id: "PUBLISHER_IDENTITY_PRESENT",
    level: "FAIL",
    prevents: "A listing without a publisher name and contact email cannot clear store intake.",
    check: (l) =>
      l.publisher &&
      typeof l.publisher.name === "string" &&
      l.publisher.name.trim().length > 0 &&
      typeof l.publisher.email === "string" &&
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.publisher.email)
        ? null
        : "publisher.name / publisher.email missing or malformed.",
  },
];
