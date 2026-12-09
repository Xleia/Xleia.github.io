import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Group names are also single URL segments. Preserve existing Chinese and ASCII names.
const groupName = z.string().trim().min(1).max(80)
  .refine(value => !/[\/\\?#%\u0000-\u001f\u007f]/.test(value) && value !== '.' && value !== '..', 'Invalid category/tag URL segment');

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string().trim().min(1),
    pubDate: z.coerce.date(),
    category: groupName,
    tags: z.array(groupName).default([]),
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
    description: z.string().trim().min(1).optional(),
    draft: z.boolean().default(false),
    historical: z.boolean().default(false),
    legacyPath: z.string().regex(/^\/2023\/\d{2}\/\d{2}\/[^\/\\?#%]+\/$/).optional(),
    originalUrl: z.string().url().optional(),
    notionArchive: z.string().url().optional(),
  }).superRefine((data, ctx) => {
    if (data.historical) {
      for (const field of ['legacyPath', 'originalUrl', 'notionArchive'] as const) {
        if (!data[field]) ctx.addIssue({ code: 'custom', path: [field], message: 'Required for historical articles' });
      }
      if (data.draft) ctx.addIssue({ code: 'custom', path: ['draft'], message: 'Historical articles must remain published' });
    } else {
      if (!data.slug) ctx.addIssue({ code: 'custom', path: ['slug'], message: 'New articles require a lowercase hyphenated slug' });
      if (data.legacyPath) ctx.addIssue({ code: 'custom', path: ['legacyPath'], message: 'Reserved for historical articles' });
    }
    if (new Set(data.tags).size !== data.tags.length) {
      ctx.addIssue({ code: 'custom', path: ['tags'], message: 'Duplicate tags' });
    }
  }),
});

export const collections = { blog };
