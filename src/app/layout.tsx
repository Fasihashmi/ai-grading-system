import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import AssessmentChatbot from "./components/AssessmentChatbot";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI Code Assessment Console",
  description: "Strict repository evaluator with task-based scoring and code review workflow.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <AssessmentChatbot />
      </body>
    </html>
  );
}
