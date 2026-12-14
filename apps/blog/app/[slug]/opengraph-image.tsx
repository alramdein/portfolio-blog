import { brandCard, cardSize } from "@blog/core/icon";
import { getPublished } from "@/lib/posts";

export const size = cardSize;
export const contentType = "image/png";
export const alt = "Alif Ramdani — Blog post";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getPublished((await params).slug);
  return brandCard(post?.title ?? "Alif Ramdani — Blog", "Blog post");
}
