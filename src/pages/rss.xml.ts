import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';

export async function GET(context: APIContext) {
  const posts = (await getCollection('news')).sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
  return rss({
    title: 'From 3D7',
    description: 'Updates from 3D7 Technologies on AI transformation, our free tools and our products.',
    site: context.site ?? 'https://3d7tech.com',
    items: posts.map((p) => ({
      title: p.data.title,
      description: p.data.description,
      pubDate: p.data.pubDate,
      link: `/news/${p.id}/`,
    })),
    customData: '<language>en-gb</language>',
    trailingSlash: true,
  });
}
