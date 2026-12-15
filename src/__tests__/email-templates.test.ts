import { describe, expect, it } from "vitest";
import { inviteEmailHtml, newLeadAlert } from "@/lib/email-templates";

describe("email templates", () => {
  it("escapes user-controlled content in lead alerts", () => {
    const html = newLeadAlert(
      "<Agent & Co>",
      '"Mallory"',
      "m@example.com",
      "<script>alert(1)</script>",
    );
    expect(html).toContain("&lt;Agent &amp; Co&gt;");
    expect(html).toContain("&quot;Mallory&quot;");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("escapes tenant names and invite URLs", () => {
    const html = inviteEmailHtml("Agency <One>", "https://app.example.com/invite/1?a=1&b=2");
    expect(html).toContain("Agency &lt;One&gt;");
    expect(html).toContain("https://app.example.com/invite/1?a=1&amp;b=2");
  });
});
