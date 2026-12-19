import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-jp";
import "./globals.css";
export const metadata = {
  title: "Pitchly — AI Presentation Coach",
  description: "資料と話し方を同時にチェックできるAIプレゼンコーチ",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
