import "./globals.css";

export const metadata = {
  title: "Discord Command Bot — Admin",
  description: "Dashboard for the Discord slash-command bot",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
