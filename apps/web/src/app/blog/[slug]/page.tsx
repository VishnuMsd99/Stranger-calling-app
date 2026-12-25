import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, CheckCircle2, Download, ShieldCheck, Shuffle } from 'lucide-react';
import { BrandWordmark, WaveMarkLogo } from '@/components/AvatarArt';
import { BLOG_POSTS, getBlogPostBySlug, getRelatedBlogPosts } from '@/lib/blogPosts';

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'CareNlove';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://carenlove.in';
const ANDROID_APP_URL =
  process.env.NEXT_PUBLIC_ANDROID_APP_URL ||
  'https://play.google.com/store/apps/details?id=com.webtooliner.webtooliner_mobile';

type PageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) {
    return {
      title: `Article Not Found | ${APP_NAME}`,
    };
  }

  return {
    title: post.metaTitle,
    description: post.metaDescription,
    keywords: post.keywords,
    alternates: {
      canonical: `/blog/${post.slug}`,
    },
    openGraph: {
      type: 'article',
      url: `${SITE_URL}/blog/${post.slug}`,
      siteName: APP_NAME,
      title: post.metaTitle,
      description: post.metaDescription,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      images: [{ url: '/carenlove-icon.png', width: 512, height: 512, alt: post.title }],
    },
    twitter: {
      card: 'summary',
      title: post.metaTitle,
      description: post.metaDescription,
      images: ['/carenlove-icon.png'],
    },
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) {
    notFound();
  }

  const relatedPosts = getRelatedBlogPosts(post.slug, 3);

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        headline: post.title,
        description: post.metaDescription,
        keywords: post.keywords.join(', '),
        datePublished: post.publishedAt,
        dateModified: post.updatedAt,
        mainEntityOfPage: `${SITE_URL}/blog/${post.slug}`,
        author: {
          '@type': 'Organization',
          name: APP_NAME,
          url: SITE_URL,
        },
        publisher: {
          '@type': 'Organization',
          name: APP_NAME,
          url: SITE_URL,
          logo: {
            '@type': 'ImageObject',
            url: `${SITE_URL}/carenlove-icon.png`,
          },
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog` },
          { '@type': 'ListItem', position: 3, name: post.title, item: `${SITE_URL}/blog/${post.slug}` },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: post.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />

      <header className="sticky top-0 z-30 border-b border-[#e9e5f2]/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-[#161224]">
            <WaveMarkLogo size={34} />
            <BrandWordmark appName={APP_NAME} />
          </Link>
          <nav aria-label="Article navigation" className="flex items-center gap-2 text-xs font-bold">
            <Link href="/" className="hidden rounded-full px-3 py-2 text-[#6b657d] hover:text-[#161224] sm:inline-block">
              Home
            </Link>
            <Link href="/blog" className="rounded-full bg-[#f3eeff] px-3.5 py-2 text-[#6d28d9]">
              All Guides
            </Link>
            <Link
              href="/#stranger-call"
              className="btn-press inline-flex items-center gap-1.5 rounded-full bg-[#6d28d9] px-3.5 py-2 text-white hover:bg-[#5833c6]"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Try Call
            </Link>
          </nav>
        </div>
      </header>

      <main className="animate-page-enter mx-auto max-w-4xl space-y-10 px-4 py-8 sm:px-6 sm:py-12">
        <article className="space-y-8 rounded-[28px] border border-[#e9e5f2] bg-white p-6 shadow-xs sm:p-10">
          {/* Breadcrumb & Header */}
          <div className="space-y-4">
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#6b657d]">
              <Link href="/" className="hover:text-[#161224]">
                Home
              </Link>
              <span>/</span>
              <Link href="/blog" className="hover:text-[#161224]">
                Blog
              </Link>
              <span>/</span>
              <span className="text-[#161224]">{post.category}</span>
            </nav>

            <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
              <span className="rounded-full bg-[#f3eeff] px-3 py-1 text-[#6d28d9]">{post.category}</span>
              <span className="text-[#6b657d]">{post.readTime}</span>
              <time dateTime={post.updatedAt} className="text-[#6b657d]">
                Updated {post.updatedAt}
              </time>
            </div>

            <h1 className="font-brand text-2xl font-extrabold leading-tight tracking-tight text-[#161224] sm:text-4xl">
              {post.title}
            </h1>

            <p className="max-w-[68ch] text-base leading-relaxed text-[#4b5563]">{post.excerpt}</p>
          </div>

          {/* Takeaways & Table of Contents */}
          <div className="grid grid-cols-1 gap-4 rounded-[22px] border border-[#e9e5f2] bg-[#f9f8fc] p-5 md:grid-cols-2">
            <div>
              <p className="text-xs font-extrabold text-[#161224]">Key takeaways</p>
              <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[#4b5563]">
                {post.takeaways.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10b981]" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs font-extrabold text-[#161224]">In this guide</p>
              <ul className="mt-2.5 space-y-2 text-xs font-semibold text-[#6d28d9]">
                {post.sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`} className="hover:underline">
                      {section.heading}
                    </a>
                  </li>
                ))}
                <li>
                  <a href="#article-faqs" className="hover:underline">
                    Common questions
                  </a>
                </li>
              </ul>
            </div>
          </div>

          {/* Article Body Sections */}
          <div className="space-y-8">
            {post.sections.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-24 space-y-3.5">
                <h2 className="font-brand text-xl font-extrabold tracking-tight text-[#161224] sm:text-2xl">
                  {section.heading}
                </h2>
                {section.paragraphs.map((paragraph, pIdx) => (
                  <p key={pIdx} className="max-w-[68ch] text-sm leading-relaxed text-[#4b5563] sm:text-base">
                    {paragraph}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 ? (
                  <ul className="max-w-[68ch] space-y-2 rounded-2xl border border-[#e9e5f2] bg-[#f9f8fc] p-4 text-xs leading-relaxed text-[#242035] sm:p-5 sm:text-sm">
                    {section.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#107758]" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </div>

          {/* Contextual Product Callout */}
          <aside className="hero-banner rounded-[24px] p-6 text-white sm:p-8">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-[#8ff0c9]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  18+ Verified & Alias Protected
                </div>
                <h3 className="font-brand text-xl font-extrabold text-white">
                  Try free random stranger voice calling on CareNlove
                </h3>
                <p className="text-xs leading-relaxed text-[#efeaff]">
                  Choose your language, start audio-first with 15s free intro preview, and never share your real phone number.
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-2.5 sm:items-end">
                <Link
                  href="/#stranger-call"
                  className="btn-press inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-xs font-extrabold text-[#161224] hover:bg-[#f3eeff]"
                >
                  <Shuffle className="h-4 w-4 text-[#6d28d9]" />
                  Start Free Call
                </Link>
                <a
                  href={ANDROID_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-press inline-flex items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  Get Android App
                </a>
              </div>
            </div>
          </aside>

          {/* Article FAQs */}
          <section id="article-faqs" className="scroll-mt-24 space-y-3 border-t border-[#e9e5f2] pt-6">
            <h2 className="font-brand text-xl font-extrabold text-[#161224]">Frequently asked questions</h2>
            <div className="divide-y divide-[#e9e5f2]">
              {post.faqs.map((faq) => (
                <details key={faq.question} className="group py-3.5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-[#161224]">
                    <span>{faq.question}</span>
                    <span className="shrink-0 text-xs font-extrabold text-[#6d28d9] transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-2 max-w-[68ch] text-xs leading-relaxed text-[#6b657d] sm:text-sm">{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>
        </article>

        {/* Related Guides */}
        <section aria-labelledby="related-guides-heading" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="related-guides-heading" className="font-brand text-xl font-extrabold text-[#161224]">
              More stranger calling guides
            </h2>
            <Link href="/blog" className="inline-flex items-center gap-1 text-xs font-bold text-[#6d28d9] hover:underline">
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {relatedPosts.map((related) => (
              <article
                key={related.slug}
                className="card-interactive flex flex-col justify-between rounded-[22px] border border-[#e9e5f2] bg-white p-5 shadow-xs"
              >
                <div className="space-y-2">
                  <span className="inline-block rounded-full bg-[#f3eeff] px-2.5 py-0.5 text-[11px] font-bold text-[#6d28d9]">
                    {related.category}
                  </span>
                  <h3 className="text-sm font-extrabold leading-snug text-[#161224]">
                    <Link href={`/blog/${related.slug}`} className="hover:text-[#6d28d9]">
                      {related.title}
                    </Link>
                  </h3>
                </div>
                <Link
                  href={`/blog/${related.slug}`}
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#6d28d9] hover:underline"
                >
                  Read guide
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </article>
            ))}
          </div>
        </section>

        <footer className="flex flex-col items-center justify-between gap-4 border-t border-[#e9e5f2] pt-6 text-xs text-[#6b657d] sm:flex-row">
          <div className="flex items-center gap-2 font-bold text-[#161224]">
            <WaveMarkLogo size={26} />
            <BrandWordmark appName={APP_NAME} />
            <span className="font-normal text-[#6b657d]">18+ Private Stranger Calling</span>
          </div>
          <nav aria-label="Footer links" className="flex flex-wrap items-center justify-center gap-4 font-semibold">
            <Link href="/" className="hover:text-[#161224]">
              Home
            </Link>
            <Link href="/blog" className="hover:text-[#161224]">
              Blog
            </Link>
            <Link href="/privacy" className="hover:text-[#161224]">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[#161224]">
              Terms
            </Link>
          </nav>
        </footer>
      </main>
    </div>
  );
}
