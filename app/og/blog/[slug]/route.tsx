import { readFile } from "fs/promises";
import path from "path";
import { notFound } from "next/navigation";
import {
  coverStaticParams,
  getCoverPost,
  renderCover,
} from "@/app/blog-cover/cover";
import { uploadedBanner } from "@/lib/blog-cover";
import { OG_SIZE } from "@/lib/og";

type Props = {
  params: Promise<{ slug: string }>;
};

export const runtime = "nodejs";
export const dynamic = "force-static";

export function generateStaticParams() {
  return coverStaticParams();
}

/**
 * The uploaded banner as a 1200x630 PNG, cropped to fill the card (a 16:9
 * banner loses about 3% at the top and bottom). Null when it can't be read,
 * so the card falls back to the generated cover.
 */
async function bannerCard(banner: string) {
  // Read from public/blog/uploads only (the path is checked by uploadedBanner),
  // so the build doesn't trace the whole of public/ into this route.
  const [folder, file] = banner.split("/").slice(-2);
  try {
    const input = await readFile(
      path.join(process.cwd(), "public", "blog", "uploads", folder, file),
    );
    const { default: sharp } = await import("sharp");
    return await sharp(input, { limitInputPixels: 80_000_000 })
      .resize(OG_SIZE.width, OG_SIZE.height, {
        fit: "cover",
        position: "centre",
      })
      .png()
      .toBuffer();
  } catch (error) {
    console.error(`[og] couldn't use the banner ${banner}: ${String(error)}`);
    return null;
  }
}

/** A post's share card at 1200x630, built with the post: its uploaded banner, or its banner art. */
export async function GET(_: Request, { params }: Props) {
  const { slug } = await params;
  const post = getCoverPost(slug);
  if (!post) notFound();
  const banner = uploadedBanner(post.bannerImage);
  const card = banner ? await bannerCard(banner) : null;
  if (card)
    return new Response(new Uint8Array(card), {
      headers: { "Content-Type": "image/png" },
    });
  return renderCover(post, OG_SIZE);
}
