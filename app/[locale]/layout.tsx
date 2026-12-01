import "@fontsource-variable/space-grotesk/wght.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "../globals.css";
import "../theme.css";
import { themeBootstrap } from "@/lib/theme";
import { locales, readLocale, shell } from "@/lib/locale";
import { Header } from "@/components/Header";
import { BackgroundMusic } from "@/components/BackgroundMusic";
import { Footer } from "@/components/Footer";
import { getSettings, getSocials } from "@/lib/content";
import { cv } from "@/lib/links";
import { SocialLinks } from "@/components/ContactLinks";

export const revalidate = 60;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function Layout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const locale = readLocale((await params).locale);
  const [profile, socials] = await Promise.all([getSettings(), getSocials()]);
  return (
    <html lang={locale} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeBootstrap }} /></head>
      <body>
        <a className="skip-link" href="#main">
          {shell[locale].skip}
        </a>
        <Header locale={locale} resume={cv(profile, locale)} />
        {profile?.musicUrl && (
          <BackgroundMusic key={profile.musicUrl} src={profile.musicUrl} locale={locale} />
        )}
        <main id="main" tabIndex={-1} className="container">
          {children}
        </main>
        <Footer locale={locale} name={profile?.name}>
          <SocialLinks locale={locale} links={socials} />
        </Footer>
      </body>
    </html>
  );
}
