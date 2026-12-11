// 文章内容集合：统一校验 Markdown 的元数据，区分历史文章与新文章，保证静态构建前发现无效配置。
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// 分类和标签同时是 URL 路径片段，因此保留中英文名称，但禁止路径分隔符等非法字符。
const groupName = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine(
    (value) => !/[\/\\?#%\u0000-\u001f\u007f]/.test(value) && value !== '.' && value !== '..',
    'Invalid category/tag URL segment'
  );

// 从指定目录加载 Markdown；draft 默认为 false，历史文章必须保留原有元数据。
const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z
    .object({
      title: z.string().trim().min(1),
      pubDate: z.coerce.date(),
      category: groupName,
      tags: z.array(groupName).default([]),
      slug: z
        .string()
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
        .optional(),
      description: z.string().trim().min(1).optional(),
      draft: z.boolean().default(false),
      historical: z.boolean().default(false),
      // Gitee 历史归档可保留多个原始分类；旧 GitHub 文章仍使用受保护的映射。
      legacyCategories: z.array(groupName).optional(),
      legacyPath: z
        .string()
        .regex(/^\/2023\/\d{2}\/\d{2}\/(?:[^/\\?#%\u0000-\u001f]+\/)+$/)
        .refine((path) => !path.split('/').some((part) => part === '.' || part === '..'))
        .optional(),
      originalUrl: z.string().url().optional(),
      notionArchive: z.string().url().optional()
    })
    .superRefine((data, ctx) => {
      // 历史文章必须使用原地址且不得转为草稿；新文章必须提供规范 slug。
      if (data.historical) {
        for (const field of ['legacyPath', 'originalUrl', 'notionArchive'] as const) {
          if (!data[field])
            ctx.addIssue({
              code: 'custom',
              path: [field],
              message: 'Required for historical articles'
            });
        }
        if (data.draft)
          ctx.addIssue({
            code: 'custom',
            path: ['draft'],
            message: 'Historical articles must remain published'
          });
      } else {
        if (!data.slug)
          ctx.addIssue({
            code: 'custom',
            path: ['slug'],
            message: 'New articles require a lowercase hyphenated slug'
          });
        if (data.legacyCategories !== undefined)
          ctx.addIssue({
            code: 'custom',
            path: ['legacyCategories'],
            message: 'Reserved for historical articles'
          });
        if (data.legacyPath)
          ctx.addIssue({
            code: 'custom',
            path: ['legacyPath'],
            message: 'Reserved for historical articles'
          });
      }
      if (new Set(data.tags).size !== data.tags.length) {
        ctx.addIssue({ code: 'custom', path: ['tags'], message: 'Duplicate tags' });
      }
    })
});

export const collections = { blog };
