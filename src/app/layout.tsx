import "./globals.css";
import { I18nProvider } from "@/i18n";
import { ImpersonationBanner } from "@/shared/ui/ImpersonationBanner";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <I18nProvider>
          <ImpersonationBanner />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}