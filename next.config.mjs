/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  serverExternalPackages: ['@react-pdf/renderer'],
  // Les polices du PDF sont lues sur le disque : on les inclut dans la fonction Vercel.
  outputFileTracingIncludes: { '/admin/pdf/[id]': ['./assets/pdf-fonts/**'] }
};

export default nextConfig;
