import { brandCard, cardSize } from "@blog/core/icon";

export const size = cardSize;
export const contentType = "image/png";
export const alt = "Alif Ramdani — Blog";

export default function Image() {
  return brandCard("Stories from building things, and my thoughts along the way.", "Blog");
}
