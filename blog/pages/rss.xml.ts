import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';
import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';

// Render inline HTML so the sanitizer can retain figures and captions.
const parser = new MarkdownIt({ html: true });

export const GET: APIRoute = async ({ site }) => {
  const posts = (await getCollection('blog', ({ data }) => !data.draft))
    .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());

  return rss({
    title: 'Donald Lee’s Blog',
    description: 'Posts by Donald Lee.',
    site: site!,
    items: posts.map((post) => {
      const canonical = new URL(`/${post.id}/`, site);
      const feedLink = new URL(canonical);
      feedLink.searchParams.set('utm_campaign', 'rss');

      return {
        title: post.data.title,
        description: post.data.description || undefined,
        pubDate: post.data.pubDate,
        link: feedLink.href,
        // Keep existing readers from treating posts as new when their links gain a campaign tag.
        customData: `<guid isPermaLink="true">${canonical.href.replaceAll('&', '&amp;')}</guid>`,
        content: sanitizeHtml(parser.render(post.body ?? ''), {
          allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img'],
          transformTags: {
            a: (tagName, attribs) => ({
              tagName,
              attribs: {
                ...attribs,
                ...(attribs.href && { href: new URL(attribs.href, canonical).href }),
              },
            }),
            img: (tagName, attribs) => ({
              tagName,
              attribs: {
                ...attribs,
                ...(attribs.src && { src: new URL(attribs.src, canonical).href }),
              },
            }),
          },
        }),
      };
    }),
    customData: '<language>en</language>',
  });
};
