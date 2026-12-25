import { getTranslations } from "next-intl/server";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { products } from "@/constants/products";
import ProductHero from "@/components/product/product-hero";
import RaahChapter from "@/components/product/raah-chapter";
import AssetSnipChapter from "@/components/product/assetsnip-chapter";
import WhyWeBuild from "@/components/product/why-we-build";
import NextProduct from "@/components/product/next-product";
import { PaperCta } from "@/components/paper/paper-sections";
import { productListJsonLd } from "@/lib/seo";
import { PAPER_SCOPE } from "@/lib/paper";

export default async function ProductPage() {
  const t = await getTranslations({
    locale: DEFAULT_LOCALE,
    namespace: "ProductPage.cta",
  });
  const productsSchema = productListJsonLd(
    products.filter((product) => product.status !== "upcoming"),
  );

  return (
    <div className="relative overflow-x-clip" style={PAPER_SCOPE}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productsSchema) }}
      />
      <ProductHero />
      <RaahChapter index={1} />
      <AssetSnipChapter index={2} />
      <WhyWeBuild index={3} />
      <NextProduct index={4} />
      <PaperCta index={5} title={t("title")} description={t("description")} />
    </div>
  );
}
