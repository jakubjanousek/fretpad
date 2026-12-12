import type { Metadata } from "next";
import { MissingPage } from "./MissingPage";
import { sheetFont } from "./studio/theme";

export const metadata: Metadata = {
  title: "404 — Page not found",
  description:
    "We couldn’t find this page. Head home or start improvising in FretPad Studio.",
};

export default function NotFound() {
  return (
    <div className={sheetFont.variable}>
      <MissingPage />
    </div>
  );
}
