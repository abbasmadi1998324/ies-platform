import Hero from "@/components/sections/Hero";
import Services from "@/components/sections/Services";
import HowItWorks from "@/components/sections/HowItWorks";
import About from "@/components/sections/About";
import ContactCta from "@/components/sections/ContactCta";

export const metadata = { title: "الصفحة الرئيسية السابقة", robots: { index: false } };

export default function LegacyHome() {
  return (
    <>
      <Hero />
      <Services />
      <HowItWorks />
      <About />
      <ContactCta />
    </>
  );
}
