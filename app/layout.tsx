import type { Metadata } from "next";
//@ts-ignore
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";

export const metadata: Metadata = {
    title: "k6 Dashboard",
    description: "k6 Load Test Results Visualizer",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="fr" suppressHydrationWarning>
            <body>
                <ThemeProvider
                    attribute="class"
                    defaultTheme="dark"
                    enableSystem={false}
                    themes={["light", "dark"]}
                >
                    {children}
                </ThemeProvider>
            </body>
        </html>
    );
}