// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { inject, pageview } from "@vercel/analytics";
import posthog from "posthog-js";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import NotFound, { metadata } from "@/app/not-found";
import { generateMetadata } from "@/app/practice/[mode]/page";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { beforeSend } from "@/lib/analytics";
import { isValidModeId } from "@/lib/modes";

vi.mock("@/app/practice/[mode]/PracticePage", () => ({
  PracticePage: () => null,
}));
vi.mock("next/font/google", () => ({
  DM_Serif_Display: () => ({ variable: "serif" }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => location.pathname }));
vi.mock("@vercel/analytics", () => ({ inject: vi.fn(), pageview: vi.fn() }));
vi.mock("posthog-js", () => ({ default: { capture: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("identifies the missing page and offers working routes home and into Studio", () => {
  render(<NotFound />);
  expect(metadata.title).toMatch(/404.*page not found/i);
  const main = within(screen.getByRole("main"));
  expect(main.getByRole("heading", { level: 1 }).textContent).toMatch(
    /page went solo/i,
  );
  expect(main.getByText(/page not found/i)).toBeTruthy();
  expect(main.getByRole("link", { name: /home/i }).getAttribute("href")).toBe(
    "/",
  );
  expect(main.getByRole("link", { name: /studio/i }).getAttribute("href")).toBe(
    "/studio",
  );
});

function production(path: string) {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_TOKEN", "test");
  vi.stubGlobal("location", new URL(path, "https://fretpad.com"));
}

it("counts each missing page once without exposing the URL to either provider", async () => {
  production("/Private?name=Private#notes");
  const page = () => (
    <StrictMode>
      <NotFound />
      <SiteAnalytics />
    </StrictMode>
  );
  const view = render(page());
  await Promise.resolve();
  expect(pageview).toHaveBeenCalledExactlyOnceWith({
    route: "/404",
    path: "/404",
  });
  expect(
    vi.mocked(inject).mock.calls[0]?.[0]?.beforeSend?.({
      type: "pageview",
      url: "https://fretpad.com/404",
    }),
  ).toEqual({ type: "pageview", url: "https://fretpad.com/404" });
  expect(posthog.capture).toHaveBeenCalledExactlyOnceWith("404_view");
  const sent = beforeSend({
    uuid: "test",
    event: "404_view",
    properties: { $current_url: location.href },
  });
  expect(sent?.properties.$pathname).toBe("/404");
  expect(JSON.stringify(sent)).not.toContain("Private");
  production("/404");
  view.rerender(page());
  await Promise.resolve();
  expect(pageview).toHaveBeenCalledTimes(2);
  expect(posthog.capture).toHaveBeenCalledTimes(2);
  for (const destination of ["studio", "home"]) {
    const link = screen.getByRole("link", {
      name: new RegExp(destination, "i"),
    });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(posthog.capture).toHaveBeenLastCalledWith("404_link_click", {
      destination,
    });
    expect(
      beforeSend({
        uuid: "test",
        event: "404_link_click",
        properties: { destination },
      })?.properties.destination,
    ).toBe(destination);
  }
});

it("respects analytics opt-out even on a missing page", async () => {
  production("/lost#analytics-off");
  render(<NotFound />);
  await Promise.resolve();
  expect(pageview).not.toHaveBeenCalled();
  expect(posthog.capture).not.toHaveBeenCalled();
});

it("rejects inherited object keys as unknown practice modes", () => {
  expect(isValidModeId("constructor")).toBe(false);
});

it("respects the saved theme and counts the header logo as a route home", () => {
  // biome-ignore lint/suspicious/noDocumentCookie: simulate a previously saved Studio preference
  document.cookie = "fretpad-theme=dark; Path=/";
  production("/lost");
  render(<NotFound />);
  expect(
    screen.getByRole("button", { name: "Switch to light mode" }),
  ).toBeTruthy();
  const logo = screen.getByRole("link", { name: "FretPad" });
  logo.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(logo);
  expect(posthog.capture).toHaveBeenLastCalledWith("404_link_click", {
    destination: "home",
  });
});

it("keeps the 404 title when the practice route resolves its metadata", async () => {
  const missing = await generateMetadata({
    params: Promise.resolve({ mode: "unknown" }),
    searchParams: Promise.resolve({ name: "Private" }),
  });
  expect(missing.title).toEqual(metadata.title);
});
