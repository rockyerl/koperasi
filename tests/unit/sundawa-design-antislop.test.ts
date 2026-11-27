import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

function hexToRelativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const linearize = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = hexToRelativeLuminance(fgHex);
  const l2 = hexToRelativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("Sundawa Brand Palette, Anti-Slop Hard Gates & Accessibility Semantics", () => {
  const rootDir = path.resolve(__dirname, "../..");
  const srcDir = path.join(rootDir, "src");

  it("declares official Sundawa palette tokens, pointer affordances, focus rings, and reduced-motion in globals.css", () => {
    const css = fs.readFileSync(path.join(srcDir, "app/globals.css"), "utf-8");
    expect(css).toContain("--color-sundawa-navy: #0e1e30");
    expect(css).toContain("--color-sundawa-gold: #dbc977");
    expect(css).toContain("--color-brand-600: #0056aa");
    expect(css).toContain("cursor: pointer");
    expect(css).toContain("cursor: not-allowed");
    expect(css).toContain(":focus-visible");
    expect(css).toContain("tabular-nums");
    expect(css).toContain("prefers-reduced-motion: reduce");
  });

  it("documents Sundawa design direction and WCAG contrast table in docs/DESIGN.md", () => {
    const designDoc = fs.readFileSync(path.join(rootDir, "docs/DESIGN.md"), "utf-8");
    expect(designDoc).toContain("#0E1E30");
    expect(designDoc).toContain("#0056AA");
    expect(designDoc).toContain("#DBC977");
    expect(designDoc).toContain("WCAG");
  });

  it("satisfies WCAG 2.2 AA (>= 4.5:1) contrast on core Sundawa text and CTA token pairs", () => {
    expect(contrastRatio("#FFFFFF", "#0056AA")).toBeGreaterThanOrEqual(7.0);
    expect(contrastRatio("#DBC977", "#0E1E30")).toBeGreaterThanOrEqual(10.0);
    expect(contrastRatio("#17263B", "#F3F6FA")).toBeGreaterThanOrEqual(12.0);
    expect(contrastRatio("#4A5D75", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  });

  it("enforces zero generic indigo/purple/violet classes, Sparkles icons, or em-dashes across src/", () => {
    const files = collectSourceFiles(srcDir);
    const forbiddenPattern = /\b(indigo|purple|violet)-[0-9]{2,3}\b|\bSparkles\b|\u2014/;
    const violations: string[] = [];

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, "utf-8");
      if (forbiddenPattern.test(content)) {
        violations.push(path.relative(rootDir, filePath));
      }
    }

    expect(violations).toEqual([]);
  });

  it("preserves skip-to-content navigation and accessible ARIA dialog semantics", () => {
    const dashboardLayout = fs.readFileSync(path.join(srcDir, "app/dashboard/layout.tsx"), "utf-8");
    expect(dashboardLayout).toContain("#main-content");
    expect(dashboardLayout).toContain('id="main-content"');

    const modalSource = fs.readFileSync(path.join(srcDir, "shared/components/modal.tsx"), "utf-8");
    expect(modalSource).toContain('role="dialog"');
    expect(modalSource).toContain('aria-modal="true"');
    expect(modalSource).toContain("aria-labelledby=");
  });
});
