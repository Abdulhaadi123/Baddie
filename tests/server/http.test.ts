import { afterEach, describe, expect, it, vi } from "vitest";
import { addressFrom, clientInfoFrom, isSameOrigin } from "@/server/http";

const headers = (init: Record<string, string>) => new Headers(init);
const requestWith = (init: Record<string, string>) => ({ headers: headers(init) }) as unknown as Request;

describe("working out who is visiting", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("believes no address at all when no proxy is declared, whatever the headers say", () => {
    expect(addressFrom(headers({ "x-forwarded-for": "203.0.113.9" }), 0)).toBeNull();
    expect(addressFrom(headers({ "x-forwarded-for": "203.0.113.9" }), -1)).toBeNull();
  });

  it("takes the address the nearest proxy saw, which is the last entry", () => {
    expect(addressFrom(headers({ "x-forwarded-for": "203.0.113.9" }), 1)).toBe("203.0.113.9");
    // a visitor can add entries of their own at the front; those are never believed
    expect(addressFrom(headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2, 203.0.113.9" }), 1)).toBe("203.0.113.9");
  });

  it("counts back one entry per proxy it was told to trust", () => {
    const h = headers({ "x-forwarded-for": "198.51.100.7, 203.0.113.9, 10.0.0.4" });
    expect(addressFrom(h, 1)).toBe("10.0.0.4");
    expect(addressFrom(h, 2)).toBe("203.0.113.9");
    expect(addressFrom(h, 3)).toBe("198.51.100.7");
  });

  it("believes nothing when there are fewer entries than proxies, so the request did not come through them", () => {
    expect(addressFrom(headers({ "x-forwarded-for": "203.0.113.9" }), 2)).toBeNull();
    expect(addressFrom(headers({}), 1)).toBeNull();
    expect(addressFrom(headers({ "x-forwarded-for": "" }), 1)).toBeNull();
    expect(addressFrom(headers({ "x-forwarded-for": " , ," }), 1)).toBeNull();
  });

  it("ignores spaces and empty entries", () => {
    expect(addressFrom(headers({ "x-forwarded-for": "1.1.1.1,, 203.0.113.9 ," }), 1)).toBe("203.0.113.9");
  });

  it("accepts IPv6 and refuses anything that is not an address", () => {
    expect(addressFrom(headers({ "x-forwarded-for": "2001:db8::1" }), 1)).toBe("2001:db8::1");
    for (const junk of ["unknown", "not-an-ip", "203.0.113.9:8080", "999.1.1.1", "1.1.1.1; DROP TABLE", "<script>", "203.0.113.9/24"]) {
      expect(addressFrom(headers({ "x-forwarded-for": junk }), 1), junk).toBeNull();
    }
  });

  it("reads the number of proxies from the server settings when it is not told", () => {
    vi.stubEnv("TRUST_PROXY", undefined);
    vi.stubEnv("VERCEL", undefined);
    const h = headers({ "x-forwarded-for": "198.51.100.7, 203.0.113.9" });
    expect(addressFrom(h)).toBeNull();
    vi.stubEnv("TRUST_PROXY", "1");
    expect(addressFrom(h)).toBe("203.0.113.9");
    vi.stubEnv("TRUST_PROXY", "2");
    expect(addressFrom(h)).toBe("198.51.100.7");
    vi.stubEnv("TRUST_PROXY", "ture"); // a typo trusts nothing
    expect(addressFrom(h)).toBeNull();
  });

  it("describes the visitor, with a browser name cut to a sane length", () => {
    vi.stubEnv("TRUST_PROXY", "1");
    expect(clientInfoFrom(headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "Mozilla/5.0" }))).toEqual({ ip: "203.0.113.9", userAgent: "Mozilla/5.0" });
    expect(clientInfoFrom(headers({})).userAgent).toBeNull();
    expect(clientInfoFrom(headers({ "user-agent": "x".repeat(500) })).userAgent).toHaveLength(200);
    vi.stubEnv("TRUST_PROXY", "0");
    expect(clientInfoFrom(headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "UA" }))).toEqual({ ip: null, userAgent: "UA" });
  });
});

describe("refusing requests that come from another site", () => {
  afterEach(() => vi.unstubAllEnvs());
  const noProxy = () => {
    vi.stubEnv("TRUST_PROXY", "0");
    vi.stubEnv("VERCEL", undefined);
  };

  it("lets requests through that carry neither header, since they do not come from a web page", () => {
    noProxy();
    expect(isSameOrigin(requestWith({ host: "shop.test" }))).toBe(true);
  });

  it("lets a request through when the page that sent it is on the same host", () => {
    noProxy();
    expect(isSameOrigin(requestWith({ host: "shop.test", origin: "https://shop.test" }))).toBe(true);
    expect(isSameOrigin(requestWith({ host: "localhost:3100", origin: "http://localhost:3100" }))).toBe(true);
    expect(isSameOrigin(requestWith({ host: "shop.test", origin: "https://shop.test", "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(isSameOrigin(requestWith({ host: "shop.test", "sec-fetch-site": "none" }))).toBe(true);
  });

  it("refuses a page on another host, another port, or a made-up origin", () => {
    noProxy();
    expect(isSameOrigin(requestWith({ host: "shop.test", origin: "https://evil.test" }))).toBe(false);
    expect(isSameOrigin(requestWith({ host: "shop.test", origin: "https://shop.test.evil.test" }))).toBe(false);
    expect(isSameOrigin(requestWith({ host: "localhost:3100", origin: "http://localhost:3000" }))).toBe(false);
    expect(isSameOrigin(requestWith({ host: "shop.test", origin: "null" }))).toBe(false);
    expect(isSameOrigin(requestWith({ host: "shop.test", origin: "not a url" }))).toBe(false);
    expect(isSameOrigin(requestWith({ origin: "https://shop.test" }))).toBe(false); // an origin but no host to compare with
  });

  it("goes by what the browser says about the request, whatever the origin says", () => {
    noProxy();
    for (const site of ["cross-site", "same-site"]) {
      expect(isSameOrigin(requestWith({ host: "shop.test", origin: "https://shop.test", "sec-fetch-site": site })), site).toBe(false);
      expect(isSameOrigin(requestWith({ host: "shop.test", "sec-fetch-site": site })), site).toBe(false);
    }
  });

  it("compares against the host the proxy reports only when a proxy is trusted", () => {
    const behindProxy = { host: "internal:3000", "x-forwarded-host": "shop.test", origin: "https://shop.test" };
    noProxy();
    expect(isSameOrigin(requestWith(behindProxy))).toBe(false);
    vi.stubEnv("TRUST_PROXY", "1");
    expect(isSameOrigin(requestWith(behindProxy))).toBe(true);
    // and a visitor cannot make their own site match by sending the header themselves when no proxy is trusted
    noProxy();
    expect(isSameOrigin(requestWith({ host: "shop.test", "x-forwarded-host": "evil.test", origin: "https://evil.test" }))).toBe(false);
  });
});
