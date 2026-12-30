import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Velo — Creator & Brand Marketplace",
    short_name: "Velo",
    description:
      "Transparent CPM, fixed, and hybrid creator campaigns with verified view tracking and Razorpay escrow payouts.",
    start_url: "/",
    display: "standalone",
    background_color: "#08090D",
    theme_color: "#0071E3",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
