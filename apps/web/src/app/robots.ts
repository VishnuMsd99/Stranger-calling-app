import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/blog', '/privacy', '/terms', '/refund-policy', '/contact', '/child-safety', '/delete-account'],
        disallow: ['/admin', '/api/'],
      },
    ],
    sitemap: 'https://carenlove.in/sitemap.xml',
  };
}
