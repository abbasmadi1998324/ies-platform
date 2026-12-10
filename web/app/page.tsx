import { HomeFaq, HomeGrowth, HomeHero, HomeHow, HomeJoin, HomeProviders, HomeSectors, HomeServices, HomeTools } from "@/components/home/MarketHome";

/**
 * الصفحة الرئيسية للمنصة (الصفحة السابقة محفوظة في /legacy/home).
 * الترتيب: الهوية ← الأقسام ← الأدوات ← الخدمات ← المهندسون والشركات ← كيف يعمل ← التعلّم والمهن ← الانضمام ← الأسئلة.
 */
export default function Home() {
  return (
    <>
      <HomeHero />
      <HomeSectors />
      <HomeTools />
      <HomeServices />
      <HomeProviders />
      <HomeHow />
      <HomeGrowth />
      <HomeJoin />
      <HomeFaq />
    </>
  );
}
