import type { MetadataRoute } from 'next';

/** app.propforce.io is the private CRM; the public, indexable site is propforce.io. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
