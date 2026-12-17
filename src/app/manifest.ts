import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BiharMed Admin Console",
    short_name: "BiharMed Admin",
    description:
      "Administration portal for managing BiharMed healthcare listings, doctors, enquiries, and appointments.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F7FA",
    theme_color: "#28328C",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/biharmed-icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/biharmed-icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
