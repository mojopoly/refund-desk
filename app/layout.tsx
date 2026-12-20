import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "Refund Desk: a policy bound support agent",
  description: "A Claude agent that issues refunds under a written policy, with every tool call visible and an eval harness behind it.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
