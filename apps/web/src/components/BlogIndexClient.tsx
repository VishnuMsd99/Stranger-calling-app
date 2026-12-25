'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Mic, PhoneCall, ShieldCheck, Video } from 'lucide-react';
import { BLOG_CATEGORIES, type BlogCategory, type BlogPost } from '@/lib/blogPosts';

function CategoryIcon({ category }: { category: BlogCategory }) {
  if (category === 'Voice Calling') return <Mic className="h-4 w-4" />;
  if (category === 'Video Consent') return <Video className="h-4 w-4" />;
  if (category === 'Privacy & Safety') return <ShieldCheck className="h-4 w-4" />;
  return <PhoneCall className="h-4 w-4" />;
}

function categoryBadgeStyle(category: BlogCategory): string {
  if (category === 'Voice Calling') return 'bg-[#ecfdf5] text-[#107758]';
  if (category === 'Video Consent') return 'bg-[#fff1f4] text-[#f43f5e]';
  if (category === 'Privacy & Safety') return 'bg-[#ecfdf5] text-[#107758]';
  return 'bg-[#f3eeff] text-[#6d28d9]';
}

export default function BlogIndexClient({ posts }: { posts: BlogPost[] }) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | BlogCategory>('All');

  const filteredPosts = useMemo(() => {
    if (selectedCategory === 'All') return posts;
    return posts.filter((post) => post.category === selectedCategory);
  }, [posts, selectedCategory]);

  const leadPost = filteredPosts[0];
  const restPosts = filteredPosts.slice(1);

  return (
    <div className="space-y-8">
      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter articles by topic">
        {BLOG_CATEGORIES.map((category) => {
          const isActive = selectedCategory === category;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedCategory(category)}
              className={`btn-press rounded-full px-4 py-2 text-xs font-bold transition ${
                isActive
                  ? 'bg-[#161224] text-white shadow-xs'
                  : 'border border-[#e9e5f2] bg-white text-[#6b657d] hover:border-[#6d28d9]/30 hover:text-[#161224]'
              }`}
            >
              {category === 'All' ? 'All Guides' : category}
            </button>
          );
        })}
      </div>

      {/* Featured Lead Guide */}
      {leadPost ? (
        <article className="rounded-[26px] border border-[#e9e5f2] bg-white p-6 shadow-xs sm:p-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${categoryBadgeStyle(
                    leadPost.category,
                  )}`}
                >
                  <CategoryIcon category={leadPost.category} />
                  {leadPost.category}
                </span>
                <span className="text-[#6b657d]">{leadPost.readTime}</span>
              </div>

              <h2 className="font-brand text-2xl font-extrabold leading-tight tracking-tight text-[#161224] sm:text-3xl">
                <Link href={`/blog/${leadPost.slug}`} className="hover:text-[#6d28d9]">
                  {leadPost.title}
                </Link>
              </h2>

              <p className="max-w-[65ch] text-sm leading-relaxed text-[#6b657d]">{leadPost.excerpt}</p>

              <div className="pt-1">
                <Link
                  href={`/blog/${leadPost.slug}`}
                  className="btn-press inline-flex items-center gap-2 rounded-2xl bg-[#6d28d9] px-5 py-3 text-xs font-bold text-white hover:bg-[#5833c6]"
                >
                  Read full guide
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="rounded-[22px] border border-[#e9e5f2] bg-[#f9f8fc] p-5 lg:col-span-5">
              <p className="text-xs font-extrabold text-[#161224]">Key takeaways inside</p>
              <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#4b5563]">
                {leadPost.takeaways.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#6d28d9]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </article>
      ) : null}

      {/* Remaining Guides Grid */}
      {restPosts.length > 0 ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {restPosts.map((post) => (
            <article
              key={post.slug}
              className="card-interactive flex flex-col justify-between rounded-[24px] border border-[#e9e5f2] bg-white p-6 shadow-xs"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${categoryBadgeStyle(
                      post.category,
                    )}`}
                  >
                    <CategoryIcon category={post.category} />
                    {post.category}
                  </span>
                  <span className="text-[#6b657d]">{post.readTime}</span>
                </div>

                <h2 className="font-brand text-xl font-extrabold leading-snug tracking-tight text-[#161224]">
                  <Link href={`/blog/${post.slug}`} className="hover:text-[#6d28d9]">
                    {post.title}
                  </Link>
                </h2>

                <p className="text-xs leading-relaxed text-[#6b657d] sm:text-sm">{post.excerpt}</p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#f3eff9] pt-4">
                <span className="text-[11px] font-semibold text-[#6b657d]">Updated {post.updatedAt}</span>
                <Link
                  href={`/blog/${post.slug}`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6d28d9] hover:text-[#5833c6]"
                >
                  Read guide
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}
